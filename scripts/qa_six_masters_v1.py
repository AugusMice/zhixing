import json, os, sys
import numpy as np, cv2
from PIL import Image, ImageDraw, ImageFont

ROOT = r'C:\Users\lenovo\Documents\deepseek-harness\zhixing-v08-workspace'
OUT = os.path.join(ROOT, 'public', 'assets', 'characters', 'v2_candidates')
IDS = ['01_shenyan', '02_luwei', '03_jianglan', '05_qinxian', '06_suli', '07_linyu']
NAMES = ['01 沈砚', '02 陆微', '03 江岚', '05 秦弦', '06 苏璃', '07 林语']

def load(id_):
    p = os.path.join(OUT, id_, id_ + '_base_v1.png')
    im = cv2.imread(p, cv2.IMREAD_UNCHANGED)
    return p, im

def font(sz):
    for fp in [r'C:\Windows\Fonts\msyhbd.ttc', r'C:\Windows\Fonts\msyh.ttc', r'C:\Windows\Fonts\simhei.ttf']:
        if os.path.exists(fp):
            try: return ImageFont.truetype(fp, sz)
            except Exception: pass
    return ImageFont.load_default()

def alpha_stats(im):
    h, w = im.shape[:2]
    a = im[:, :, 3]
    ys, xs = np.where(a > 8)
    bbox = [int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1]
    halo = int(((a > 0) & (a <= 7)).sum())
    zero = int((a == 0).sum())
    rgb_nz = int((im[:, :, :3][a == 0].max(axis=1) > 0).sum()) if zero else 0
    n, lab, st, _ = cv2.connectedComponentsWithStats((a > 8).astype(np.uint8), 8)
    comps = sorted([int(st[i, cv2.CC_STAT_AREA]) for i in range(1, n)], reverse=True)[:8]
    return dict(w=int(w), h=int(h), bbox=bbox, alpha0=zero, halo1_7=halo, full255=int((a >= 255).sum()), rgb_nonzero_at_a0=rgb_nz, comps=comps, ncomp=int(n - 1))

stats = {}
for id_ in IDS:
    p, im = load(id_)
    st = alpha_stats(im)
    stats[id_] = st
    print(id_, json.dumps(st))
json.dump(stats, open(os.path.join(OUT, '_six_v1_stats.json'), 'w'), indent=2)

def composite_cell(im, cw, ch, bg):
    h, w = im.shape[:2]
    a = im[:, :, 3]
    ys, xs = np.where(a > 8)
    x0, x1, y0, y1 = xs.min(), xs.max() + 1, ys.min(), ys.max() + 1
    pad = 14
    crop = im[max(0, y0 - pad):min(h, y1 + pad), max(0, x0 - pad):min(w, x1 + pad)]
    chh, cww = crop.shape[:2]
    scale = min((cw - 20) / cww, (ch - 20) / chh)
    nw, nh = max(1, int(cww * scale)), max(1, int(chh * scale))
    rs = cv2.resize(crop, (nw, nh), interpolation=cv2.INTER_AREA)
    canvas = np.zeros((ch, cw, 3), np.uint8); canvas[:] = bg
    ox, oy = (cw - nw) // 2, (ch - nh) // 2
    rgb = rs[:, :, :3].astype(np.float32); al = (rs[:, :, 3:4].astype(np.float32)) / 255.0
    bgc = np.array(bg, np.float32).reshape(1, 1, 3)
    comp = (rgb * al + bgc * (1 - al)).astype(np.uint8)
    canvas[oy:oy + nh, ox:ox + nw] = comp
    return canvas

# contact sheet
CW, CH, HDR = 420, 640, 44
DARK = (10, 13, 20); LIGHT = (246, 244, 238)
sheet = Image.new('RGB', (CW * 6, HDR + CH * 2), (30, 30, 34))
dr = ImageDraw.Draw(sheet)
f = font(22)
for i, id_ in enumerate(IDS):
    _, im = load(id_)
    dr.rectangle([i * CW, 0, (i + 1) * CW - 1, HDR], fill=(24, 28, 38))
    dr.text((i * CW + 12, 8), NAMES[i] + '  v1 (raw)', font=f, fill=(255, 255, 255))
    cd = composite_cell(im, CW, CH, DARK)
    cl = composite_cell(im, CW, CH, LIGHT)
    sheet.paste(Image.fromarray(cv2.cvtColor(cd, cv2.COLOR_RGB2BGR)), (i * CW, HDR))
    sheet.paste(Image.fromarray(cv2.cvtColor(cl, cv2.COLOR_RGB2BGR)), (i * CW, HDR + CH))
sheet.save(os.path.join(OUT, '_six_v1_contact_dark_light.png'))
print('contact saved', sheet.size)

# face crops
FW, FH, FHDR = 380, 500, 40
fsheet = Image.new('RGB', (FW * 6, FHDR + FH), (24, 28, 38))
fdr = ImageDraw.Draw(fsheet); f2 = font(20)
for i, id_ in enumerate(IDS):
    _, im = load(id_)
    h, w = im.shape[:2]; a = im[:, :, 3]
    ys, xs = np.where(a > 8)
    y0, y1, x0, x1 = int(ys.min()), int(ys.max()) + 1, int(xs.min()), int(xs.max()) + 1
    H = y1 - y0; W = x1 - x0
    topH = y0 + int(0.24 * H)
    sub = a[y0:topH, :]
    colsum = sub.sum(axis=0).astype(np.float64)
    cx = int((colsum * np.arange(w)).sum() / max(1.0, colsum.sum()))
    cw_ = int(0.40 * W); ch_ = int(cw_ * 1.32)
    fx0 = max(0, min(w - cw_, cx - cw_ // 2)); fy0 = max(0, y0 - int(0.015 * H))
    crop = im[fy0:fy0 + ch_, fx0:fx0 + cw_]
    rs = cv2.resize(crop, (FW - 16, FH - 16), interpolation=cv2.INTER_AREA)
    rgb = rs[:, :, :3].astype(np.float32); al = rs[:, :, 3:4].astype(np.float32) / 255.0
    comp = (rgb * al + np.array(LIGHT, np.float32).reshape(1, 1, 3) * (1 - al)).astype(np.uint8)
    fsheet.paste(Image.fromarray(cv2.cvtColor(comp, cv2.COLOR_RGB2BGR)), (i * FW + 8, FHDR + 8))
    fdr.text((i * FW + 10, 8), NAMES[i] + ' face', font=f2, fill=(255, 255, 255))
fsheet.save(os.path.join(OUT, '_six_v1_faces_sheet.png'))
print('faces saved', fsheet.size)

# badge crops
BW, BH, BHDR = 340, 360, 40
bsheet = Image.new('RGB', (BW * 6, BHDR + BH), (24, 28, 38))
bdr = ImageDraw.Draw(bsheet)
badge_info = {}
for i, id_ in enumerate(IDS):
    _, im = load(id_)
    h, w = im.shape[:2]; a = im[:, :, 3]
    ys, xs = np.where(a > 8)
    y0, y1, x0, x1 = int(ys.min()), int(ys.max()) + 1, int(xs.min()), int(xs.max()) + 1
    H = y1 - y0; W = x1 - x0; cx = (x0 + x1) // 2
    ry0, ry1 = y0 + int(0.17 * H), y0 + int(0.36 * H)
    rx0, rx1 = max(0, cx - int(0.24 * W)), min(w, cx + int(0.24 * W))
    reg = im[ry0:ry1, rx0:rx1]
    B, G, R = reg[:, :, 0].astype(int), reg[:, :, 1].astype(int), reg[:, :, 2].astype(int)
    m = ((B > R + 12) & (R < 95) & (G < 110) & (B < 175) & (B > 28) & (reg[:, :, 3] > 200)).astype(np.uint8)
    m = cv2.morphologyEx(m, cv2.MORPH_CLOSE, np.ones((5, 5), np.uint8))
    n, lab, st, cen = cv2.connectedComponentsWithStats(m, 8)
    best = None
    for j in range(1, n):
        area = int(st[j, cv2.CC_STAT_AREA])
        if area < 600: continue
        if best is None or area > best[0]: best = (area, j)
    if best is None:
        bx, by, bw_, bh_ = rx0 + 40, ry0 + 40, 200, 200
        badge_info[id_] = dict(found=False)
    else:
        j = best[1]
        bx = int(rx0 + st[j, cv2.CC_STAT_LEFT]); by = int(ry0 + st[j, cv2.CC_STAT_TOP])
        bw_ = int(st[j, cv2.CC_STAT_WIDTH]); bh_ = int(st[j, cv2.CC_STAT_HEIGHT])
        badge_info[id_] = dict(found=True, area=best[0], box=[bx, by, bw_, bh_])
    padx = int(bw_ * 0.35) + 30; pady = int(bh_ * 0.45) + 40
    sx0 = max(0, bx - padx); sy0 = max(0, by - pady); sx1 = min(w, bx + bw_ + padx); sy1 = min(h, by + bh_ + pady)
    crop = im[sy0:sy1, sx0:sx1]
    sc = min((BW - 16) / crop.shape[1], (BH - 16) / crop.shape[0])
    nw_, nh_ = int(crop.shape[1] * sc), int(crop.shape[0] * sc)
    rs = cv2.resize(crop, (nw_, nh_), interpolation=cv2.INTER_LANCZOS4)
    bg = np.zeros((BH, BW, 3), np.uint8); bg[:] = LIGHT
    ox, oy = (BW - nw_) // 2, (BH - nh_) // 2
    rgb = rs[:, :, :3].astype(np.float32); al = rs[:, :, 3:4].astype(np.float32) / 255.0
    comp = (rgb * al + np.array(LIGHT, np.float32).reshape(1, 1, 3) * (1 - al)).astype(np.uint8)
    bg[oy:oy + nh_, ox:ox + nw_] = comp
    bsheet.paste(Image.fromarray(cv2.cvtColor(bg, cv2.COLOR_RGB2BGR)), (i * BW, BHDR))
    bdr.text((i * BW + 10, 8), NAMES[i] + ' badge', font=f2, fill=(255, 255, 255))
bsheet.save(os.path.join(OUT, '_six_v1_badge_sheet.png'))
print('badge saved', bsheet.size)
print(json.dumps(badge_info, ensure_ascii=False))
json.dump(badge_info, open(os.path.join(OUT, '_six_v1_badge_info.json'), 'w'), indent=2, ensure_ascii=False)