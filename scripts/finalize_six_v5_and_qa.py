# -*- coding: utf-8 -*-
"""
知星 V5 六科立绘：透明通道去飞点 + 统一边距归一化 + 三套 QA 对照验收图。

用法（在 workspace 根目录执行）：
    D:\\AI\\venv\\Scripts\\python.exe scripts/finalize_six_v5_and_qa.py
可选：
    --sheets-only   只重绘三张对照图（跳过收边阶段）

收边逻辑（finalize_core）逐行对齐 scripts/finalize_six_v1_alpha.py：
  1) alpha>8 连通域，面积>=60px 的保留（浮空道具/星点），5x5 膨胀成保护区后清除区外 alpha；
     alpha<=7 归零、alpha>=252 归 255；
  2) 取 alpha>8 的内容包围盒，scale=min(1, 2634/bw, 4038/bh)，premultiplied LANCZOS4 缩放，
     安全反预乘，alpha<5 归零、alpha=0 处 RGB 归零，居中贴入 2730x4096 的 (48,32,2634,4038) 框；
  3) 贴入后二次清扫：alpha>8 连通域面积>=30px 保留，5x5 膨胀成保护区，区外整像素清零，
     最后再次确保 alpha=0 处 RGB=0。
原始 V5 成品先原字节备份到 <id>/raw_pre_alpha_v5/<id>_base_v5_raw.png，重跑时从备份恢复计算（幂等）。
"""
import argparse
import hashlib
import json
import os
import shutil
import sys
import time

import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFont

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(SCRIPT_DIR)
OUT = os.path.join(ROOT, 'public', 'assets', 'characters', 'v2_candidates')
ZH_REF = os.path.join(ROOT, 'public', 'assets', 'characters', 'final_v2', '04_zhouheng', 'base.png')
REPORT = os.path.join(OUT, '_six_v5_finalize_alpha_report.json')
SHEET_CONTACT = os.path.join(OUT, '_v5_contact_dark_light.png')
SHEET_FACES = os.path.join(OUT, '_v5_faces_closeup.png')
SHEET_COMPARE = os.path.join(OUT, '_v5_vs_v1_compare.png')

# ---- 与 V1 完全一致的归一化参数 ----
CANVAS_W, CANVAS_H = 2730, 4096
BOX_X, BOX_Y, BOX_W, BOX_H = 48, 32, 2634, 4038
KEEP_AREA_PRE = 60     # 去飞点：浮空道具/星点保留阈值
KEEP_AREA_POST = 30    # 归一化后二次清理阈值

CHARS = [
    ('01_shenyan', '01 沈砚', '语文'),
    ('02_luwei', '02 陆微', '数学'),
    ('03_jianglan', '03 江岚', '地理'),
    ('05_qinxian', '05 秦弦', '物理'),
    ('06_suli', '06 苏璃', '化学'),
    ('07_linyu', '07 林语', '英语'),
]
REF_NAME = '周衡'
REF_TAG = '基准 REF · 画风锚点'

GOLD = (232, 176, 74)
DARK = (10, 13, 20)        # #0A0D14
LIGHT = (246, 244, 238)    # #F6F4EE
CARD = LIGHT
GALLERY = (14, 17, 24)


# --------------------------------------------------------------------------- #
# 基础工具
# --------------------------------------------------------------------------- #
def v5_path(id_):
    return os.path.join(OUT, id_, id_ + '_base_v5.png')


def v1_path(id_):
    return os.path.join(OUT, id_, id_ + '_base_v1.png')


def raw_backup_path(id_):
    return os.path.join(OUT, id_, 'raw_pre_alpha_v5', id_ + '_base_v5_raw.png')


def sha256_file(path):
    h = hashlib.sha256()
    with open(path, 'rb') as fh:
        for chunk in iter(lambda: fh.read(1024 * 1024), b''):
            h.update(chunk)
    return h.hexdigest()


def now_str():
    return time.strftime('%Y-%m-%d %H:%M:%S')


_FONT_CACHE = {}


def font(sz, bold=True):
    key = (sz, bold)
    if key in _FONT_CACHE:
        return _FONT_CACHE[key]
    cands = ([r'C:\Windows\Fonts\msyhbd.ttc', r'C:\Windows\Fonts\msyh.ttc', r'C:\Windows\Fonts\simhei.ttf']
             if bold else
             [r'C:\Windows\Fonts\msyh.ttc', r'C:\Windows\Fonts\msyhbd.ttc', r'C:\Windows\Fonts\simhei.ttf'])
    for fp in cands:
        if os.path.exists(fp):
            try:
                _FONT_CACHE[key] = ImageFont.truetype(fp, sz)
                return _FONT_CACHE[key]
            except OSError:
                continue
    raise RuntimeError('未找到可用的中文 TrueType 字体（msyh.ttc / msyhbd.ttc / simhei.ttf）')


# --------------------------------------------------------------------------- #
# 阶段一：透明通道收边 + 归一化
# --------------------------------------------------------------------------- #
def finalize_core(im):
    """输入 cv2 BGRA uint8 原始成品；返回 (canvas BGRA uint8, metrics dict)。"""
    if im is None or im.ndim != 3 or im.shape[2] != 4:
        raise ValueError('raw 成品不是 4 通道 RGBA：shape=%s' % (None if im is None else im.shape,))
    if im.dtype != np.uint8:
        raise ValueError('raw 成品位深不是 uint8：dtype=%s' % im.dtype)
    H, W = im.shape[:2]
    a = im[:, :, 3]
    ys_r, xs_r = np.where(a > 8)
    raw_original_bbox = [int(xs_r.min()), int(ys_r.min()), int(xs_r.max()) + 1, int(ys_r.max()) + 1] if len(xs_r) else None

    # 1) connected components on alpha>8, keep >= 60 px (intentional floating props/stars), union mask
    n, lab, st, _ = cv2.connectedComponentsWithStats((a > 8).astype(np.uint8), 8)
    lut = np.zeros(n, dtype=np.uint8)
    kept, dropped = [], []
    for j in range(1, n):
        ar = int(st[j, cv2.CC_STAT_AREA])
        if ar >= KEEP_AREA_PRE:
            lut[j] = 255
            kept.append(ar)
        else:
            dropped.append(ar)
    keep = lut[lab]                       # 等价于 V1 的 keep[lab == j] = 255 循环
    keep = cv2.dilate(keep, np.ones((5, 5), np.uint8))
    a2 = a.copy()
    a2[keep == 0] = 0
    a2[a2 <= 7] = 0
    a2[a2 >= 252] = 255

    # 2) crop bbox and normalize margins/scale
    ys, xs = np.where(a2 > 8)
    if len(xs) == 0:
        raise RuntimeError('清除飞点后 alpha 为空')
    x0, x1, y0, y1 = int(xs.min()), int(xs.max()) + 1, int(ys.min()), int(ys.max()) + 1
    bw, bh = x1 - x0, y1 - y0
    scale = min(1.0, BOX_W / bw, BOX_H / bh)
    crop = im[y0:y1, x0:x1].astype(np.float32)
    ca = (a2[y0:y1, x0:x1].astype(np.float32)) / 255.0
    pm = np.dstack([crop[:, :, :3] * ca[:, :, None], ca * 255.0])
    nw, nh = max(1, int(round(bw * scale))), max(1, int(round(bh * scale)))
    if scale != 1.0:
        pm = cv2.resize(pm, (nw, nh), interpolation=cv2.INTER_LANCZOS4)
    rgb = np.clip(pm[:, :, :3], 0, 255)
    al = np.clip(pm[:, :, 3], 0, 255)
    # unpremultiply safely
    out_rgb = np.zeros_like(rgb)
    m = al > 0.5
    out_rgb[m] = np.clip(rgb[m] / (al[m, None] / 255.0), 0, 255)
    al[al < 5] = 0
    out_rgb[al == 0] = 0
    canvas = np.zeros((CANVAS_H, CANVAS_W, 4), np.uint8)
    ox = BOX_X + (BOX_W - nw) // 2
    oy = BOX_Y + (BOX_H - nh) // 2
    canvas[oy:oy + nh, ox:ox + nw, :3] = out_rgb.astype(np.uint8)
    canvas[oy:oy + nh, ox:ox + nw, 3] = al.astype(np.uint8)

    # 3) post speck clean
    a3 = canvas[:, :, 3]
    n3, lab3, st3, _ = cv2.connectedComponentsWithStats((a3 > 8).astype(np.uint8), 8)
    keep2 = np.zeros_like(a3, dtype=np.uint8)
    for j in range(1, n3):
        if int(st3[j, cv2.CC_STAT_AREA]) >= KEEP_AREA_POST:
            keep2[lab3 == j] = 255
    keep2 = cv2.dilate(keep2, np.ones((5, 5), np.uint8))
    canvas[keep2 == 0] = 0
    canvas[canvas[:, :, 3] == 0, :3] = 0

    # metrics（V1 同名键 + 额外证据字段）
    ys2, xs2 = np.where(canvas[:, :, 3] > 8)
    bb = [int(xs2.min()), int(ys2.min()), int(xs2.max()) + 1, int(ys2.max()) + 1]
    aF = canvas[:, :, 3]
    nF, _, stF, _ = cv2.connectedComponentsWithStats((aF > 8).astype(np.uint8), 8)
    comp_areas = sorted([int(stF[j, cv2.CC_STAT_AREA]) for j in range(1, nF)], reverse=True)
    zero = int((aF == 0).sum())
    rgb_nz = int((canvas[:, :, :3][aF == 0].max(axis=1) > 0).sum()) if zero else 0
    metrics = dict(
        kept_comps=kept,                 # 保持与 V1 报告相同的连通域 label 顺序
        scale=round(float(scale), 4),
        raw_bbox=[x0, y0, x1, y1],
        final_bbox=bb,
        margins=[bb[0], bb[1], CANVAS_W - bb[2], CANVAS_H - bb[3]],
        halo1_7=int(((aF > 0) & (aF <= 7)).sum()),
        alpha0=zero,
        rgb_nonzero_at_a0=rgb_nz,
        full255=int((aF == 255).sum()),
        # ---- 额外证据 ----
        canvas=[CANVAS_W, CANVAS_H],
        raw_dims=[int(W), int(H)],
        raw_original_bbox=raw_original_bbox,
        raw_alpha_gt8=int((a > 8).sum()),
        raw_components=int(n - 1),
        dropped_specks=len(dropped),
        dropped_area=int(sum(dropped)),
        dropped_max_area=int(max(dropped)) if dropped else 0,
        crop_size=[bw, bh],
        resized=bool(scale != 1.0),
        pasted_size=[nw, nh],
        paste_origin=[ox, oy],
        final_components=int(nF - 1),
        final_comp_areas=comp_areas[:12],
        semi_transparent=int(((aF > 0) & (aF < 255)).sum()),
        total_pixels=int(CANVAS_W * CANVAS_H),
    )
    return canvas, metrics


def finalize_all():
    missing = [v5_path(i) for i, _, _ in CHARS if not os.path.exists(v5_path(i))]
    if missing:
        raise RuntimeError('以下 V5 成品尚不存在，拒绝部分收边：\n  ' + '\n  '.join(missing))
    report = {}
    for id_, label, _subj in CHARS:
        p = v5_path(id_)
        bk = raw_backup_path(id_)
        os.makedirs(os.path.dirname(bk), exist_ok=True)
        backup_created = False
        if not os.path.exists(bk):
            shutil.copy2(p, bk)
            backup_created = True
        raw = cv2.imread(bk, cv2.IMREAD_UNCHANGED)
        if raw is None:
            raise RuntimeError('%s: 无法解码 raw 备份 %s' % (id_, bk))
        canvas, met = finalize_core(raw)
        tmp = p + '.tmp.png'
        if not cv2.imwrite(tmp, canvas):
            raise RuntimeError('%s: 写入临时成品失败 %s' % (id_, tmp))
        os.replace(tmp, p)

        # 落盘回读核验（PIL 判模式/尺寸，cv2 重算透明区 RGB）
        with Image.open(p) as fim:
            fim.load()
            if fim.mode != 'RGBA' or fim.size != (CANVAS_W, CANVAS_H):
                raise RuntimeError('%s: 落盘成品规格异常 mode=%s size=%s' % (id_, fim.mode, fim.size))
        rb = cv2.imread(p, cv2.IMREAD_UNCHANGED)
        if rb is None or rb.shape != (CANVAS_H, CANVAS_W, 4):
            raise RuntimeError('%s: 落盘成品无法回读为 2730x4096 RGBA' % id_)
        ar = rb[:, :, 3]
        disk_rgb_nz = int((rb[:, :, :3][ar == 0].max(axis=1) > 0).sum())
        disk_alpha0 = int((ar == 0).sum())
        if disk_rgb_nz != 0 or disk_alpha0 != met['alpha0']:
            raise RuntimeError('%s: 回读校验失败 rgb_nonzero_at_a0=%d alpha0=%d' % (id_, disk_rgb_nz, disk_alpha0))

        rep = dict(met)
        rep.update(
            id=id_,
            source=os.path.relpath(p, ROOT).replace('\\', '/'),
            raw_backup=os.path.relpath(bk, ROOT).replace('\\', '/'),
            raw_backup_created_this_run=backup_created,
            raw_backup_sha256=sha256_file(bk),
            final_sha256=sha256_file(p),
            disk_mode='RGBA',
            disk_dims=[CANVAS_W, CANVAS_H],
            disk_rgb_nonzero_at_a0=disk_rgb_nz,
            disk_alpha0=disk_alpha0,
            size=int(os.path.getsize(p)),
        )
        report[id_] = rep
        print('[finalize] %s  raw%s -> final 2730x4096 RGBA | kept=%s dropped=%d scale=%s margins=%s alpha0=%d rgb_nz_at_a0=%d halo1_7=%d size=%d' % (
            id_, rep['raw_dims'], rep['kept_comps'], rep['dropped_specks'], rep['scale'], rep['margins'],
            rep['alpha0'], rep['disk_rgb_nonzero_at_a0'], rep['halo1_7'], rep['size']))
        del raw, canvas, rb
    with open(REPORT, 'w', encoding='utf-8') as fh:
        json.dump(report, fh, ensure_ascii=False, indent=2)
    print('[finalize] report -> %s' % REPORT)
    return report


# --------------------------------------------------------------------------- #
# 阶段二：三套 QA 对照图（premultiplied 缩放 + 正确 alpha 合成）
# --------------------------------------------------------------------------- #
def load_rgba(path):
    im = cv2.imread(path, cv2.IMREAD_UNCHANGED)
    if im is None:
        raise FileNotFoundError('无法读取图像：%s' % path)
    if im.dtype != np.uint8 or im.ndim != 3 or im.shape[2] != 4:
        raise ValueError('需要 8bit RGBA 图像：%s dtype=%s shape=%s' % (path, im.dtype, im.shape))
    rgb = np.ascontiguousarray(im[:, :, :3][:, :, ::-1]).astype(np.float32)
    a = im[:, :, 3].astype(np.float32) / 255.0
    return rgb, a


def alpha_bbox(a, thr=8.0 / 255.0):
    ys, xs = np.where(a > thr)
    if len(xs) == 0:
        raise ValueError('alpha 为空，无法取包围盒')
    return int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1


def premult_resize(rgb, a, nw, nh, interp=cv2.INTER_AREA):
    pm = rgb * a[:, :, None]
    pm2 = cv2.resize(pm, (nw, nh), interpolation=interp)
    a2 = cv2.resize(a, (nw, nh), interpolation=interp)
    return pm2, np.clip(a2, 0.0, 1.0)


def composite_pm(pm, a, bg):
    bgarr = np.array(bg, dtype=np.float32).reshape(1, 1, 3)
    out = pm + bgarr * (1.0 - a[:, :, None])
    return np.clip(np.rint(out), 0, 255).astype(np.uint8)


def fit_sprite_to_cell(path, cell_w, cell_h, bg, pad_x=10, pad_y=12):
    """整身立绘：按 alpha 包围盒裁切，等比 fit 进 cell，直接合成到纯色底。"""
    rgb, a = load_rgba(path)
    x0, y0, x1, y1 = alpha_bbox(a)
    rgb, a = rgb[y0:y1, x0:x1], a[y0:y1, x0:x1]
    ch, cw = rgb.shape[:2]
    s = min((cell_w - 2 * pad_x) / cw, (cell_h - 2 * pad_y) / ch)
    nw, nh = max(1, int(round(cw * s))), max(1, int(round(ch * s)))
    pm, ar = premult_resize(rgb, a, nw, nh)
    arr = composite_pm(pm, ar, bg)
    out = np.empty((cell_h, cell_w, 3), np.uint8)
    out[:] = np.array(bg, np.uint8)
    ox, oy = (cell_w - nw) // 2, (cell_h - nh) // 2
    out[oy:oy + nh, ox:ox + nw] = arr
    return out


def face_crop(path, fx0=0.12, fx1=0.88, fy0=0.0, fy1=0.40):
    """脸部+胸牌特写取景：内容包围盒顶部 40% × 横向 12%–88%。

    V5 成品中胸牌落位比 V4 更低/更靠外（03/05/06/07 在顶部 30% × 横向 22%–78% 内
    会被裁切），因此统一放宽到顶部 40% × 横向 12%–88%，保证七人脸部与整枚胸牌完整同框。
    """
    rgb, a = load_rgba(path)
    x0, y0, x1, y1 = alpha_bbox(a)
    W, H = x1 - x0, y1 - y0
    cx0, cx1 = x0 + int(W * fx0), x0 + int(W * fx1)
    cy0, cy1 = y0 + int(H * fy0), y0 + int(H * fy1)
    cx0, cx1 = max(0, cx0), min(a.shape[1], cx1)
    cy0, cy1 = max(0, cy0), min(a.shape[0], cy1)
    meta = dict(content_bbox=[x0, y0, x1, y1], content_size=[W, H], crop_box=[cx0, cy0, cx1, cy1], crop_size=[cx1 - cx0, cy1 - cy0])
    return rgb[cy0:cy1, cx0:cx1], a[cy0:cy1, cx0:cx1], meta


def scaled_card(rgb, a, fh, bg, card_w=None, pad_x=0):
    """把一块 RGBA 裁片等比缩放到固定高度 fh，合成到 bg，并在 card_w 宽的卡片内水平居中。"""
    ch, cw = rgb.shape[:2]
    nw = max(1, int(round(cw * fh / ch)))
    nh = fh
    interp = cv2.INTER_AREA if (nw <= cw and nh <= ch) else cv2.INTER_LANCZOS4
    pm, ar = premult_resize(rgb, a, nw, nh, interp=interp)
    arr = composite_pm(pm, ar, bg)
    if card_w is None:
        card_w = nw + 2 * pad_x
    if nw > card_w:
        raise ValueError('裁片宽度 %d 超过卡片宽度 %d' % (nw, card_w))
    out = np.empty((fh, card_w, 3), np.uint8)
    out[:] = np.array(bg, np.uint8)
    ox = (card_w - nw) // 2
    out[:, ox:ox + nw] = arr
    return out, nw


def _verify_sheet(path, exp_w, exp_h):
    with Image.open(path) as im:
        im.load()
        if im.mode != 'RGB' or im.size != (exp_w, exp_h):
            raise RuntimeError('%s: 落盘校验失败 mode=%s size=%s expected=%sx%s' % (path, im.mode, im.size, exp_w, exp_h))
    return dict(path=path, rel=os.path.relpath(path, ROOT).replace('\\', '/'), size=[exp_w, exp_h], bytes=int(os.path.getsize(path)), sha256=sha256_file(path))


def build_contact_sheet(out_path=SHEET_CONTACT, items=None, stamp=None):
    """全员深浅底对照：7 列（周衡 REF + 六科 V5），上排深底 #0A0D14，下排浅底 #F6F4EE。"""
    if items is None:
        items = [(REF_NAME, REF_TAG, ZH_REF)] + [(label, subj + ' · V5 成品', v5_path(id_)) for id_, label, subj in CHARS]
    N = len(items)
    CW, CH, G, M = 540, 800, 12, 36
    W = 2 * M + N * CW + (N - 1) * G
    TITLE_H, HDR_H, RCAP_H, ROWGAP, FOOT_H = 112, 86, 56, 22, 60
    y_hdr = TITLE_H
    y_dcap = y_hdr + HDR_H
    y_dstage = y_dcap + RCAP_H
    y_lcap = y_dstage + CH + ROWGAP
    y_lstage = y_lcap + RCAP_H
    FOOT_Y = y_lstage + CH
    H = FOOT_Y + FOOT_H
    ts = stamp or now_str()

    sheet = Image.new('RGB', (W, H), (22, 25, 34))
    d = ImageDraw.Draw(sheet)
    # 标题带
    d.rectangle([0, 0, W - 1, TITLE_H - 1], fill=(13, 16, 24))
    d.rectangle([M, 31, M + 7, TITLE_H - 31], fill=GOLD)
    d.text((M + 28, TITLE_H // 2), '知星 V5 六科立绘 · 全员深浅底对照（04 周衡基准 + 六科成品）', font=font(46, True), fill=(244, 246, 250), anchor='lm')
    d.text((W - M, TITLE_H // 2), 'ZHISTAR ｜ V5 FINAL ｜ 2730×4096 RGBA', font=font(27, False), fill=(150, 164, 188), anchor='rm')
    # 列标题
    d.rectangle([0, y_hdr, W - 1, y_dcap - 1], fill=(24, 28, 40))
    for i, (name, tag, _path) in enumerate(items):
        x0 = M + i * (CW + G)
        cx = x0 + CW // 2
        d.text((cx, y_hdr + 29), name, font=font(40, True), fill=(247, 248, 251), anchor='mm')
        d.text((cx, y_hdr + 65), tag, font=font(25, False), fill=(GOLD if i == 0 else (148, 186, 235)), anchor='mm')

    # 深底排
    d.rectangle([0, y_dcap, W - 1, y_dcap + RCAP_H - 1], fill=DARK)
    d.text((M + 8, y_dcap + RCAP_H // 2), 'DARK ｜ 深底  #0A0D14', font=font(27, True), fill=(238, 242, 248), anchor='lm')
    d.text((W - M - 4, y_dcap + RCAP_H // 2), '上排 · 同一批透明底成品在深色界面上的表现', font=font(25, False), fill=(136, 148, 170), anchor='rm')
    d.rectangle([0, y_dstage, W - 1, y_dstage + CH - 1], fill=DARK)
    for i in range(1, N):
        xs = M + i * (CW + G) - G // 2
        d.line([(xs, y_dstage), (xs, y_dstage + CH - 1)], fill=(27, 32, 45), width=1)
    for i, (_name, _tag, path) in enumerate(items):
        x0 = M + i * (CW + G)
        arr = fit_sprite_to_cell(path, CW, CH, DARK, pad_x=10, pad_y=12)
        sheet.paste(Image.fromarray(arr, 'RGB'), (x0, y_dstage))

    # 浅底排
    d.rectangle([0, y_lcap, W - 1, y_lcap + RCAP_H - 1], fill=LIGHT)
    d.text((M + 8, y_lcap + RCAP_H // 2), 'LIGHT ｜ 浅底  #F6F4EE', font=font(27, True), fill=(26, 30, 42), anchor='lm')
    d.text((W - M - 4, y_lcap + RCAP_H // 2), '下排 · 同一批成品在浅色纸面上的表现', font=font(25, False), fill=(106, 110, 122), anchor='rm')
    d.rectangle([0, y_lstage, W - 1, y_lstage + CH - 1], fill=LIGHT)
    for i in range(1, N):
        xs = M + i * (CW + G) - G // 2
        d.line([(xs, y_lstage), (xs, y_lstage + CH - 1)], fill=(228, 224, 214), width=1)
    for i, (_name, _tag, path) in enumerate(items):
        x0 = M + i * (CW + G)
        arr = fit_sprite_to_cell(path, CW, CH, LIGHT, pad_x=10, pad_y=12)
        sheet.paste(Image.fromarray(arr, 'RGB'), (x0, y_lstage))
        del arr

    # 页脚
    d.rectangle([0, FOOT_Y, W - 1, H - 1], fill=(13, 16, 24))
    d.text((M + 2, FOOT_Y + FOOT_H // 2), '透明收边：去飞点 → 保留面积≥60px 浮空道具 → 内容居中于安全框 (48,32,2634,4038) → alpha=0 处 RGB 归零', font=font(24, False), fill=(150, 162, 184), anchor='lm')
    d.text((W - M - 2, FOOT_Y + FOOT_H // 2), '生成于 ' + ts, font=font(23, False), fill=(120, 132, 154), anchor='rm')

    # 底色精确性自检（像素级）
    if tuple(sheet.getpixel((4, y_dstage + 4))) != DARK:
        raise RuntimeError('深底排底色不是 #0A0D14')
    if tuple(sheet.getpixel((4, y_lstage + 4))) != LIGHT:
        raise RuntimeError('浅底排底色不是 #F6F4EE')
    sheet.save(out_path)
    info = _verify_sheet(out_path, W, H)
    info['layout'] = dict(columns=N, cell=[CW, CH], dark_row=[y_dstage, y_dstage + CH], light_row=[y_lstage, y_lstage + CH], bg_dark='#0A0D14', bg_light='#F6F4EE')
    return info


def build_faces_closeup(out_path=SHEET_FACES, specs=None, stamp=None, fh=960):
    """七人脸部+胸牌特写横条：周衡 REF + 六科 V5，逐列按同一取景规则等比等高。"""
    if specs is None:
        specs = [(REF_NAME, REF_TAG, ZH_REF)] + [(label, subj + ' · V5 成品', v5_path(id_)) for id_, label, subj in CHARS]
    M, G, TITLE_H, HDR_H, FOOT_H = 36, 14, 116, 112, 72
    BG = GALLERY
    ts = stamp or now_str()
    cards = []
    for name, tag, path in specs:
        rgb, a, meta = face_crop(path)
        ch, cw = rgb.shape[:2]
        fw = max(1, int(round(cw * fh / ch)))
        arr, nw = scaled_card(rgb, a, fh, CARD, card_w=fw)
        cards.append(dict(name=name, tag=tag, arr=arr, w=nw, meta=meta, src=path))
    W = 2 * M + sum(c['w'] for c in cards) + G * (len(cards) - 1)
    y_cards = TITLE_H + HDR_H
    FOOT_Y = y_cards + fh
    H = FOOT_Y + FOOT_H
    sheet = Image.new('RGB', (W, H), BG)
    d = ImageDraw.Draw(sheet)
    d.rectangle([M, 32, M + 7, TITLE_H - 32], fill=GOLD)
    d.text((M + 28, TITLE_H // 2), '知星 V5 · 七人脸部 + 胸牌特写对照条（04 周衡 REF + 六科成品）', font=font(46, True), fill=(244, 246, 250), anchor='lm')
    d.text((W - M, TITLE_H // 2), '同一取景规则 ｜ 内容顶部 40% × 横向 12%–88% ｜ 逐列等比等高', font=font(26, False), fill=(150, 164, 188), anchor='rm')
    x = M
    for idx, c in enumerate(cards):
        cx = x + c['w'] // 2
        d.text((cx, TITLE_H + 40), c['name'], font=font(42, True), fill=(247, 248, 251), anchor='mm')
        d.text((cx, TITLE_H + 84), c['tag'], font=font(27, False), fill=(GOLD if idx == 0 else (150, 184, 232)), anchor='mm')
        sheet.paste(Image.fromarray(c['arr'], 'RGB'), (x, y_cards))
        c['x'] = x
        x += c['w'] + G
    d.rectangle([0, FOOT_Y, W - 1, H - 1], fill=(13, 16, 24))
    d.text((M + 2, FOOT_Y + FOOT_H // 2), '特写内容：脸部五官与神态 · 发型/发饰/瞳色 · 左胸三段式胸牌（ZHISTAR / 编号）· 线条与平涂明度', font=font(25, False), fill=(158, 170, 192), anchor='lm')
    d.text((W - M - 2, FOOT_Y + FOOT_H // 2), '生成于 ' + ts, font=font(23, False), fill=(120, 132, 154), anchor='rm')
    if tuple(sheet.getpixel((4, y_cards + 4))) != BG:
        raise RuntimeError('特写横条外框底色异常')
    sheet.save(out_path)
    info = _verify_sheet(out_path, W, H)
    info['columns'] = [dict(name=c['name'], tag=c['tag'], x=c['x'], w=c['w'], content_bbox=c['meta']['content_bbox'], crop_box=c['meta']['crop_box'], src=os.path.relpath(c['src'], ROOT).replace('\\', '/')) for c in cards]
    return info


def build_compare_sheet(out_path=SHEET_COMPARE, pairs=None, stamp=None, fh=900):
    """V1 vs V5 六科上下对照：每列同一角色、同取景区域、同卡片宽度与高度，上 V1 下 V5。"""
    if pairs is None:
        pairs = [(id_, label, subj, v1_path(id_), v5_path(id_)) for id_, label, subj in CHARS]
    M, G, TITLE_H, HDR_H, RCAP_H, ROWGAP, FOOT_H = 36, 14, 116, 92, 60, 24, 72
    BG = GALLERY
    ts = stamp or now_str()
    cols = []
    for id_, label, subj, p1, p5 in pairs:
        r1, a1, m1 = face_crop(p1)
        r5, a5, m5 = face_crop(p5)
        fw1 = max(1, int(round(r1.shape[1] * fh / r1.shape[0])))
        fw5 = max(1, int(round(r5.shape[1] * fh / r5.shape[0])))
        cw = max(fw1, fw5)
        arr1, nw1 = scaled_card(r1, a1, fh, CARD, card_w=cw)
        arr5, nw5 = scaled_card(r5, a5, fh, CARD, card_w=cw)
        cols.append(dict(id=id_, label=label, subj=subj, cw=cw, fw1=nw1, fw5=nw5, arr1=arr1, arr5=arr5, m1=m1, m5=m5))
    N = len(cols)
    W = 2 * M + sum(c['cw'] for c in cols) + G * (N - 1)
    y_hdr = TITLE_H
    y_cap1 = y_hdr + HDR_H
    y_row1 = y_cap1 + RCAP_H
    y_cap2 = y_row1 + fh + ROWGAP
    y_row2 = y_cap2 + RCAP_H
    FOOT_Y = y_row2 + fh
    H = FOOT_Y + FOOT_H
    sheet = Image.new('RGB', (W, H), BG)
    d = ImageDraw.Draw(sheet)
    d.rectangle([M, 32, M + 7, TITLE_H - 32], fill=GOLD)
    d.text((M + 28, TITLE_H // 2), '知星 · 六科立绘 V1 → V5 对比（脸部 + 上半身特写）', font=font(46, True), fill=(244, 246, 250), anchor='lm')
    d.text((W - M, TITLE_H // 2), '同角色 · 同取景区域 · 同倍率 ｜ 上排 V1 上一版，下排 V5 本版成品', font=font(26, False), fill=(150, 164, 188), anchor='rm')
    x = M
    for c in cols:
        cx = x + c['cw'] // 2
        d.text((cx, y_hdr + HDR_H // 2), '%s · %s' % (c['label'], c['subj']), font=font(38, True), fill=(244, 246, 250), anchor='mm')
        c['x'] = x
        x += c['cw'] + G
    # V1 caption + row
    d.rectangle([0, y_cap1, W - 1, y_cap1 + RCAP_H - 1], fill=(33, 40, 58))
    d.rectangle([M, y_cap1 + 13, M + 6, y_cap1 + RCAP_H - 14], fill=(124, 157, 222))
    d.text((M + 22, y_cap1 + RCAP_H // 2), 'V1 ｜ 上一版成品（收边归一化后）', font=font(30, True), fill=(240, 243, 250), anchor='lm')
    d.text((W - M - 6, y_cap1 + RCAP_H // 2), '观察点：原始神态 · 线条粗细与灰度 · 平涂色块明度', font=font(25, False), fill=(160, 174, 204), anchor='rm')
    for c in cols:
        sheet.paste(Image.fromarray(c['arr1'], 'RGB'), (c['x'], y_row1))
    # V5 caption + row
    d.rectangle([0, y_cap2 - 1, W - 1, y_cap2 + RCAP_H - 1], fill=(46, 38, 24))
    d.rectangle([M, y_cap2 + 13, M + 6, y_cap2 + RCAP_H - 14], fill=GOLD)
    d.text((M + 22, y_cap2 + RCAP_H // 2), 'V5 ｜ 本版成品（周衡级画风拉齐 + 神态生动化）', font=font(30, True), fill=(245, 197, 104), anchor='lm')
    d.text((W - M - 6, y_cap2 + RCAP_H // 2), '观察点：眼神通透度 · 硬边赛璐璐阴影 · 胸牌/道具清晰度', font=font(25, False), fill=(214, 188, 144), anchor='rm')
    for c in cols:
        sheet.paste(Image.fromarray(c['arr5'], 'RGB'), (c['x'], y_row2))
    d.rectangle([0, FOOT_Y, W - 1, H - 1], fill=(13, 16, 24))
    d.text((M + 2, FOOT_Y + FOOT_H // 2), '取景：成品内容包围盒顶部 40% × 横向 12%–88%（脸部 + 胸牌同框）｜ 每列上下同宽、同高、同倍率，可直接对比线条、瞳色与胸牌清晰度', font=font(24, False), fill=(150, 162, 184), anchor='lm')
    d.text((W - M - 2, FOOT_Y + FOOT_H // 2), '生成于 ' + ts, font=font(23, False), fill=(120, 132, 154), anchor='rm')
    sheet.save(out_path)
    info = _verify_sheet(out_path, W, H)
    info['rows'] = dict(v1=[y_row1, y_row1 + fh], v5=[y_row2, y_row2 + fh])
    info['columns'] = [dict(id=c['id'], x=c['x'], w=c['cw'], v1_scaled_w=c['fw1'], v5_scaled_w=c['fw5'],
                            v1_crop_box=c['m1']['crop_box'], v5_crop_box=c['m5']['crop_box']) for c in cols]
    return info


def main():
    try:
        sys.stdout.reconfigure(encoding='utf-8', errors='replace')
    except Exception:
        pass
    ap = argparse.ArgumentParser()
    ap.add_argument('--sheets-only', action='store_true', help='只重绘三张对照图，不重跑收边')
    args = ap.parse_args()
    if not args.sheets_only:
        finalize_all()
    print('\n=== QA SHEETS ===')
    s1 = build_contact_sheet()
    print('[sheet] dark/light contact: %s %s %d bytes' % (s1['rel'], s1['size'], s1['bytes']))
    s2 = build_faces_closeup()
    print('[sheet] faces closeup: %s %s %d bytes' % (s2['rel'], s2['size'], s2['bytes']))
    for c in s2['columns']:
        print('        %s  x=%d w=%d crop=%s' % (c['name'], c['x'], c['w'], c['crop_box']))
    s3 = build_compare_sheet()
    print('[sheet] v1 vs v5 compare: %s %s %d bytes' % (s3['rel'], s3['size'], s3['bytes']))
    for c in s3['columns']:
        print('        %s  x=%d card_w=%d v1_w=%d v5_w=%d' % (c['id'], c['x'], c['w'], c['v1_scaled_w'], c['v5_scaled_w']))
    # 终检：三图可正常读取 + 六张成品透明区 RGB 归零
    for p in (SHEET_CONTACT, SHEET_FACES, SHEET_COMPARE):
        with Image.open(p) as im:
            im.load()
            print('[verify] readable %s mode=%s size=%s' % (os.path.basename(p), im.mode, im.size))
    if os.path.exists(REPORT):
        rep = json.load(open(REPORT, encoding='utf-8'))
        bad = [k for k, v in rep.items() if v.get('rgb_nonzero_at_a0') != 0 or v.get('disk_rgb_nonzero_at_a0') != 0]
        print('[verify] report entries=%d  rgb_nonzero_at_a0!=0: %s' % (len(rep), bad or 'none'))
    print('[done] V5 finalize + QA sheets complete at %s' % now_str())


if __name__ == '__main__':
    main()
