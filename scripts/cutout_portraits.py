"""
scripts/cutout_portraits.py
为 public/assets/characters/final/{id}/{pose}.png 做边缘泛洪透明抠图，
消除 AI 生成白底（同时保护角色内部白色衣物/高光）。
"""
from collections import deque
from pathlib import Path
import numpy as np
from PIL import Image

ROOT = Path("public/assets/characters/final")
# 需要透明抠图的立绘与 Q 版图（sheet / cg_room / expr_grid 本身是带背景整图，不处理）
TARGET_FILES = {
    "base.png",
    "pose_focus.png",
    "pose_guide.png",
    "pose_praise.png",
    "pose_rest.png",
    "pose_ult.png",
    "chibi_idle.png",
    "chibi_cheer.png",
}


def cutout_rgba(im: Image.Image) -> Image.Image:
    rgba = im.convert("RGBA")
    arr = np.array(rgba)
    h, w = arr.shape[:2]
    rgb = arr[:, :, :3].astype(np.int16)

    lum = rgb.mean(axis=2)
    sat = rgb.max(axis=2) - rgb.min(axis=2)
    # 浅灰/纯白背景候选：高亮度且低饱和度
    is_bg_cand = (lum >= 228) & (sat <= 26)

    visited = np.zeros((h, w), dtype=bool)
    q = deque()
    for x in range(w):
        if is_bg_cand[0, x] and not visited[0, x]:
            visited[0, x] = True
            q.append((0, x))
        if is_bg_cand[h - 1, x] and not visited[h - 1, x]:
            visited[h - 1, x] = True
            q.append((h - 1, x))
    for y in range(h):
        if is_bg_cand[y, 0] and not visited[y, 0]:
            visited[y, 0] = True
            q.append((y, 0))
        if is_bg_cand[y, w - 1] and not visited[y, w - 1]:
            visited[y, w - 1] = True
            q.append((y, w - 1))

    while q:
        cy, cx = q.popleft()
        for dy, dx in ((-1, 0), (1, 0), (0, -1), (0, 1)):
            ny, nx = cy + dy, cx + dx
            if 0 <= ny < h and 0 <= nx < w and not visited[ny, nx] and is_bg_cand[ny, nx]:
                visited[ny, nx] = True
                q.append((ny, nx))

    # 背景区域 alpha 设为 0；紧邻背景 1px 的浅色抗锯齿边缘做半透明羽化
    alpha = arr[:, :, 3].copy()
    alpha[visited] = 0

    # 找紧邻背景的 1px 边界像素（非背景但4邻域有背景）
    dilated = np.zeros_like(visited)
    dilated[1:, :] |= visited[:-1, :]
    dilated[:-1, :] |= visited[1:, :]
    dilated[:, 1:] |= visited[:, :-1]
    dilated[:, :-1] |= visited[:, 1:]
    fringe = dilated & (~visited)
    # 对边界浅色像素按亮度平滑衰减 alpha，避免白边锯齿
    fringe_bright = fringe & (lum >= 195) & (sat <= 45)
    t = np.clip((245.0 - lum[fringe_bright]) / 50.0, 0.0, 1.0)
    alpha[fringe_bright] = (alpha[fringe_bright].astype(np.float32) * t).astype(np.uint8)

    # 第二层外缘轻微去白晕（去溢色）
    arr[:, :, 3] = alpha
    return Image.fromarray(arr, mode="RGBA")


def main():
    count = 0
    for char_dir in sorted(ROOT.iterdir()):
        if not char_dir.is_dir():
            continue
        for p in sorted(char_dir.iterdir()):
            if p.name not in TARGET_FILES:
                continue
            with Image.open(p) as im:
                # 已经是 RGBA 且四角全透明则跳过，避免重复侵蚀边缘
                if im.mode == "RGBA":
                    tl = im.getpixel((0, 0))[3]
                    tr = im.getpixel((im.width - 1, 0))[3]
                    if tl == 0 and tr == 0:
                        print(f"skip (already transparent): {p}")
                        continue
                out = cutout_rgba(im)
            out.save(p, format="PNG", optimize=True)
            count += 1
            print(f"cutout: {p}")
    print(f"done: {count} files updated")


if __name__ == "__main__":
    main()
