#!/usr/bin/env python3
"""
scripts/cutout_v2.py
知星 V2 零白边透明抠图与深浅双底验收工具。
支持：
  1) 原生透明 PNG 校验与轻微去杂边
  2) 高对比绿幕 (#00FF55) / 品红幕 (#FF00FF) 全图色键抠图（含内部封闭镂空区）+ 边缘去溢色 (Despill)
  3) 纯白底兜底（增强版，仅在未用色键底时使用）
  4) 自动生成深空 (#0A0D14) + 晨曦 (#F6F4EE) 双底色及边缘放大验收图
"""
import argparse
from collections import deque
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw

DARK_BG = (10, 13, 20)      # 空夜深空 #0A0D14
LIGHT_BG = (246, 244, 238)  # 晨曦宣纸 #F6F4EE


def detect_mode(arr: np.ndarray) -> str:
    h, w = arr.shape[:2]
    corners_a = [arr[0, 0, 3], arr[0, w - 1, 3], arr[h - 1, 0, 3], arr[h - 1, w - 1, 3]]
    if all(a < 10 for a in corners_a):
        return "alpha"
    # 采样四条边框像素判断背景主色
    border = np.concatenate([arr[0, :, :3], arr[-1, :, :3], arr[:, 0, :3], arr[:, -1, :3]], axis=0).astype(np.float32)
    med = np.median(border, axis=0)  # R, G, B
    r, g, b = med[0], med[1], med[2]
    if g > 140 and (g - max(r, b)) > 45:
        return "green"
    if r > 140 and b > 140 and (min(r, b) - g) > 45:
        return "magenta"
    return "white"


def box_blur_3x3(mat: np.ndarray) -> np.ndarray:
    p = np.pad(mat, 1, mode='edge')
    return (
        p[:-2, :-2] + p[:-2, 1:-1] + p[:-2, 2:]
        + p[1:-1, :-2] + p[1:-1, 1:-1] + p[1:-1, 2:]
        + p[2:, :-2] + p[2:, 1:-1] + p[2:, 2:]
    ) / 9.0


def dilate_mask(mask: np.ndarray, iters: int = 1) -> np.ndarray:
    m = mask.copy()
    for _ in range(iters):
        p = np.pad(m, 1, mode='constant', constant_values=False)
        m = (
            p[:-2, :-2] | p[:-2, 1:-1] | p[:-2, 2:]
            | p[1:-1, :-2] | p[1:-1, 1:-1] | p[1:-1, 2:]
            | p[2:, :-2] | p[2:, 1:-1] | p[2:, 2:]
        )
    return m


def cutout_chroma_green(arr: np.ndarray) -> np.ndarray:
    out = arr.copy()
    rgb = arr[:, :, :3].astype(np.float32)
    r, g, b = rgb[:, :, 0], rgb[:, :, 1], rgb[:, :, 2]
    rb_max = np.maximum(r, b)
    # 绿色优势度：纯绿幕约为 150~255
    greenness = g - rb_max

    # 背景主色估计（用四边像素中位数）
    border = np.concatenate([rgb[0, :, :], rgb[-1, :, :], rgb[:, 0, :], rgb[:, -1, :]], axis=0)
    bg_rgb = np.median(border, axis=0)
    bg_dist = np.linalg.norm(rgb - bg_rgb[None, None, :], axis=2)

    # 全图色键：直接覆盖外部与内部封闭镂空区
    # 1) 明确背景：高绿色优势且接近绿幕色
    sure_bg = ((greenness > 58) & (g > 115)) | (bg_dist < 52)
    # 2) 软过渡区：抗锯齿绿边
    soft_bg = (greenness > 16) & (g > 75) & (~sure_bg)

    alpha = np.full(arr.shape[:2], 255.0, dtype=np.float32)
    alpha[sure_bg] = 0.0
    # 线性过渡
    t = np.clip((58.0 - greenness[soft_bg]) / (58.0 - 16.0), 0.0, 1.0)
    alpha[soft_bg] = 255.0 * t

    # 仅在靠近透明区的 3px 边缘带做强化去绿溢色 (Despill)，保护人物内部任何微弱绿色反光
    bg_zone = alpha < 250.0
    edge_band = dilate_mask(bg_zone, iters=3) & (alpha > 0.0)

    r_new = r.copy()
    g_new = g.copy()
    b_new = b.copy()

    # 先对纯净不透明内部像素 (alpha >= 250 且非边缘带) 做邻域扩散，用来回填半透明边缘，彻底消灭灰紫/绿残边
    clean_fg = (alpha >= 250.0) & (~dilate_mask(bg_zone, iters=1))
    fg_r = np.where(clean_fg, r, 0.0)
    fg_g = np.where(clean_fg, g, 0.0)
    fg_b = np.where(clean_fg, b, 0.0)
    fg_w = clean_fg.astype(np.float32)
    for _ in range(4):
        w_blur = box_blur_3x3(fg_w)
        r_blur = box_blur_3x3(fg_r)
        g_blur = box_blur_3x3(fg_g)
        b_blur = box_blur_3x3(fg_b)
        need = (fg_w < 1e-4) & (w_blur > 1e-4)
        fg_r[need] = r_blur[need] / w_blur[need]
        fg_g[need] = g_blur[need] / w_blur[need]
        fg_b[need] = b_blur[need] / w_blur[need]
        fg_w[need] = 1.0

    # 对半透明边缘与 1px 紧贴透明带的像素用纯净邻域前景色回填 RGB
    outer_1px = dilate_mask(bg_zone, iters=1) & (alpha > 0.0)
    replace_mask = (outer_1px | (alpha < 245.0)) & (fg_w > 0.5)
    blend = np.clip((255.0 - alpha) / 255.0, 0.45, 1.0)
    r_new[replace_mask] = r_new[replace_mask] * (1.0 - blend[replace_mask]) + fg_r[replace_mask] * blend[replace_mask]
    g_new[replace_mask] = g_new[replace_mask] * (1.0 - blend[replace_mask]) + fg_g[replace_mask] * blend[replace_mask]
    b_new[replace_mask] = b_new[replace_mask] * (1.0 - blend[replace_mask]) + fg_b[replace_mask] * blend[replace_mask]

    # 硬去绿溢色兜底
    spill = edge_band & (g_new > np.maximum(r_new, b_new))
    rb_cap = 0.5 * (r_new[spill] + b_new[spill]) * 0.35 + np.maximum(r_new[spill], b_new[spill]) * 0.65
    g_new[spill] = np.minimum(g_new[spill], rb_cap)

    # 清理极低 alpha 噪点与 1px 轻度羽化收边
    alpha[alpha < 20.0] = 0.0

    out[:, :, 0] = np.clip(r_new, 0, 255).astype(np.uint8)
    out[:, :, 1] = np.clip(g_new, 0, 255).astype(np.uint8)
    out[:, :, 2] = np.clip(b_new, 0, 255).astype(np.uint8)
    out[:, :, 3] = np.clip(alpha, 0, 255).astype(np.uint8)
    return out


def cutout_chroma_magenta(arr: np.ndarray) -> np.ndarray:
    out = arr.copy()
    rgb = arr[:, :, :3].astype(np.float32)
    r, g, b = rgb[:, :, 0], rgb[:, :, 1], rgb[:, :, 2]
    magentaness = np.minimum(r, b) - g

    border = np.concatenate([rgb[0, :, :], rgb[-1, :, :], rgb[:, 0, :], rgb[:, -1, :]], axis=0)
    bg_rgb = np.median(border, axis=0)
    bg_dist = np.linalg.norm(rgb - bg_rgb[None, None, :], axis=2)

    sure_bg = ((magentaness > 58) & (r > 115) & (b > 115)) | (bg_dist < 52)
    soft_bg = (magentaness > 16) & (r > 75) & (b > 75) & (~sure_bg)

    alpha = np.full(arr.shape[:2], 255.0, dtype=np.float32)
    alpha[sure_bg] = 0.0
    t = np.clip((58.0 - magentaness[soft_bg]) / (58.0 - 16.0), 0.0, 1.0)
    alpha[soft_bg] = 255.0 * t

    bg_zone = alpha < 250.0
    edge_band = dilate_mask(bg_zone, iters=3) & (alpha > 0.0)
    r_new, g_new, b_new = r.copy(), g.copy(), b.copy()

    semi = edge_band & (alpha < 245.0) & (alpha > 10.0)
    a_norm = np.clip(alpha / 255.0, 0.12, 1.0)
    r_new[semi] = np.clip((r[semi] - (1.0 - a_norm[semi]) * bg_rgb[0]) / a_norm[semi], 0, 255)
    g_new[semi] = np.clip((g[semi] - (1.0 - a_norm[semi]) * bg_rgb[1]) / a_norm[semi], 0, 255)
    b_new[semi] = np.clip((b[semi] - (1.0 - a_norm[semi]) * bg_rgb[2]) / a_norm[semi], 0, 255)

    spill = edge_band & (np.minimum(r_new, b_new) > g_new + 10.0)
    cap = g_new[spill] + 8.0
    r_new[spill] = np.minimum(r_new[spill], cap)
    b_new[spill] = np.minimum(b_new[spill], cap)

    alpha[alpha < 14.0] = 0.0
    out[:, :, 0] = np.clip(r_new, 0, 255).astype(np.uint8)
    out[:, :, 1] = np.clip(g_new, 0, 255).astype(np.uint8)
    out[:, :, 2] = np.clip(b_new, 0, 255).astype(np.uint8)
    out[:, :, 3] = np.clip(alpha, 0, 255).astype(np.uint8)
    return out


def refine_native_alpha(arr: np.ndarray) -> np.ndarray:
    out = arr.copy()
    alpha = out[:, :, 3].astype(np.float32)
    # 清理极低噪点，保持原生平滑边缘
    alpha[alpha < 10.0] = 0.0
    out[:, :, 3] = alpha.astype(np.uint8)
    return out


def cutout_white_fallback(arr: np.ndarray) -> np.ndarray:
    out = arr.copy()
    h, w = arr.shape[:2]
    rgb = arr[:, :, :3].astype(np.int16)
    lum = rgb.mean(axis=2)
    sat = rgb.max(axis=2) - rgb.min(axis=2)
    is_bg = (lum >= 232) & (sat <= 22)
    visited = np.zeros((h, w), dtype=bool)
    q = deque()
    for x in range(w):
        for y in (0, h - 1):
            if is_bg[y, x] and not visited[y, x]:
                visited[y, x] = True
                q.append((y, x))
    for y in range(h):
        for x in (0, w - 1):
            if is_bg[y, x] and not visited[y, x]:
                visited[y, x] = True
                q.append((y, x))
    while q:
        cy, cx = q.popleft()
        for dy, dx in ((-1, 0), (1, 0), (0, -1), (0, 1)):
            ny, nx = cy + dy, cx + dx
            if 0 <= ny < h and 0 <= nx < w and not visited[ny, nx] and is_bg[ny, nx]:
                visited[ny, nx] = True
                q.append((ny, nx))
    alpha = arr[:, :, 3].astype(np.float32)
    alpha[visited] = 0.0
    edge = dilate_mask(visited, 2) & (~visited)
    bright_edge = edge & (lum >= 200) & (sat <= 40)
    t = np.clip((242.0 - lum[bright_edge]) / 42.0, 0.0, 1.0)
    alpha[bright_edge] *= t
    out[:, :, 3] = np.clip(alpha, 0, 255).astype(np.uint8)
    return out


def composite_on(rgba_im: Image.Image, bg_rgb: tuple[int, int, int]) -> Image.Image:
    bg = Image.new('RGBA', rgba_im.size, bg_rgb + (255,))
    return Image.alpha_composite(bg, rgba_im).convert('RGB')


def make_qa_sheet(rgba_im: Image.Image, out_path: Path, title: str = '') -> None:
    w, h = rgba_im.size
    scale = 768 / h
    pw, ph = int(w * scale), 768
    dark_full = composite_on(rgba_im, DARK_BG).resize((pw, ph), Image.LANCZOS)
    light_full = composite_on(rgba_im, LIGHT_BG).resize((pw, ph), Image.LANCZOS)

    # 裁剪两块边缘细节放大图（头部发丝/呆毛 + 躯干/手部/道具边缘），在深空底上 2x 放大检视
    dark_orig = composite_on(rgba_im, DARK_BG)
    # 找人物非透明外接框
    alpha = np.array(rgba_im)[:, :, 3]
    ys, xs = np.where(alpha > 20)
    if len(xs) > 0:
        x0, x1 = int(xs.min()), int(xs.max())
        y0, y1 = int(ys.min()), int(ys.max())
        cx = (x0 + x1) // 2
        crop_sz = min(384, w, h)
        # 头部区
        hx0 = max(0, min(w - crop_sz, cx - crop_sz // 2))
        hy0 = max(0, min(h - crop_sz, max(0, y0 - 20)))
        head_crop = dark_orig.crop((hx0, hy0, hx0 + crop_sz, hy0 + crop_sz)).resize((384, 384), Image.NEAREST)
        # 中段/道具/裙摆区
        my0 = max(0, min(h - crop_sz, y0 + int((y1 - y0) * 0.32)))
        mid_crop = dark_orig.crop((hx0, my0, hx0 + crop_sz, my0 + crop_sz)).resize((384, 384), Image.NEAREST)
    else:
        head_crop = Image.new('RGB', (384, 384), DARK_BG)
        mid_crop = Image.new('RGB', (384, 384), DARK_BG)

    pad = 16
    canvas_w = pw * 2 + 384 + pad * 4
    canvas_h = ph + pad * 2
    canvas = Image.new('RGB', (canvas_w, canvas_h), (24, 28, 38))
    canvas.paste(dark_full, (pad, pad))
    canvas.paste(light_full, (pad * 2 + pw, pad))
    canvas.paste(head_crop, (pad * 3 + pw * 2, pad))
    canvas.paste(mid_crop, (pad * 3 + pw * 2, pad + 384))

    draw = ImageDraw.Draw(canvas)
    draw.rectangle([pad, pad, pad + 210, pad + 26], fill=(10, 13, 20))
    draw.text((pad + 8, pad + 6), f'DARK #0A0D14  {title}', fill=(216, 184, 132))
    draw.rectangle([pad * 2 + pw, pad, pad * 2 + pw + 210, pad + 26], fill=(246, 244, 238))
    draw.text((pad * 2 + pw + 8, pad + 6), 'LIGHT #F6F4EE', fill=(22, 31, 48))
    draw.rectangle([pad * 3 + pw * 2, pad, pad * 3 + pw * 2 + 190, pad + 24], fill=(10, 13, 20))
    draw.text((pad * 3 + pw * 2 + 6, pad + 5), 'EDGE QA: HEAD (DARK)', fill=(216, 184, 132))
    draw.rectangle([pad * 3 + pw * 2, pad + 384, pad * 3 + pw * 2 + 190, pad + 408], fill=(10, 13, 20))
    draw.text((pad * 3 + pw * 2 + 6, pad + 389), 'EDGE QA: TORSO/PROP', fill=(216, 184, 132))

    canvas.save(out_path, format='PNG', optimize=True)


def process_file(src: Path, dst: Path, qa_path: Path | None = None, force_mode: str = 'auto') -> dict:
    with Image.open(src) as im:
        rgba = im.convert('RGBA')
        arr = np.array(rgba)
    mode = detect_mode(arr) if force_mode == 'auto' else force_mode
    if mode == 'alpha':
        out_arr = refine_native_alpha(arr)
    elif mode == 'green':
        out_arr = cutout_chroma_green(arr)
    elif mode == 'magenta':
        out_arr = cutout_chroma_magenta(arr)
    else:
        out_arr = cutout_white_fallback(arr)

    out_im = Image.fromarray(out_arr, mode='RGBA')
    dst.parent.mkdir(parents=True, exist_ok=True)
    out_im.save(dst, format='PNG', optimize=True)

    if qa_path is not None:
        qa_path.parent.mkdir(parents=True, exist_ok=True)
        make_qa_sheet(out_im, qa_path, title=src.stem)

    a = out_arr[:, :, 3]
    total = a.size
    trans_pct = 100.0 * float(np.sum(a == 0)) / total
    semi_pct = 100.0 * float(np.sum((a > 0) & (a < 255))) / total
    return {'src': str(src), 'dst': str(dst), 'mode': mode, 'transparent_pct': round(trans_pct, 1), 'semi_pct': round(semi_pct, 2)}


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('inputs', nargs='+', help='Input PNG file(s) or directory')
    parser.add_argument('--out-dir', type=str, default=None, help='Output directory (default: same dir with _cutout suffix)')
    parser.add_argument('--qa', action='store_true', help='Generate dark/light QA sheet for each image')
    parser.add_argument('--mode', choices=['auto', 'alpha', 'green', 'magenta', 'white'], default='auto')
    args = parser.parse_args()

    files: list[Path] = []
    for inp in args.inputs:
        p = Path(inp)
        if p.is_dir():
            files.extend(sorted(x for x in p.glob('*.png') if not x.stem.endswith(('_cutout', '_qa', '_grid'))))
        elif p.exists():
            files.append(p)

    for f in files:
        if args.out_dir:
            out_dir = Path(args.out_dir)
            dst = out_dir / f'{f.stem}_cutout.png'
            qa = (out_dir / f'{f.stem}_qa.png') if args.qa else None
        else:
            dst = f.with_name(f'{f.stem}_cutout.png')
            qa = f.with_name(f'{f.stem}_qa.png') if args.qa else None
        info = process_file(f, dst, qa, force_mode=args.mode)
        print(info)


if __name__ == '__main__':
    main()
