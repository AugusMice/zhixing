import os, json
import numpy as np, cv2
from PIL import Image, ImageDraw, ImageFont
ROOT = r'C:\Users\lenovo\Documents\deepseek-harness\zhixing-v08-workspace'
OUT = os.path.join(ROOT, 'public', 'assets', 'characters', 'v2_candidates')
IDS = ['01_shenyan', '02_luwei', '03_jianglan', '05_qinxian', '06_suli', '07_linyu']
PW, PH = 760, 900
LIGHT = (246, 244, 238)
def font(sz):
    for fp in [r'C:\Windows\Fonts\msyhbd.ttc', r'C:\Windows\Fonts\msyh.ttc']:
        if os.path.exists(fp): return ImageFont.truetype(fp, sz)
    return ImageFont.load_default()
def comp(im, cw, ch):
    h, w = im.shape[:2]
    sc = min(cw / w, ch / h)
    nw, nh = int(w * sc), int(h * sc)
    rs = cv2.resize(im, (nw, nh), interpolation=cv2.INTER_AREA if sc < 1 else cv2.INTER_LANCZOS4)
    bg = np.zeros((ch, cw, 3), np.uint8); bg[:] = LIGHT
    ox, oy = (cw - nw) // 2, (ch - nh) // 2
    rgb = rs[:, :, :3].astype(np.float32); al = rs[:, :, 3:4].astype(np.float32) / 255.0
    bg[oy:oy + nh, ox:ox + nw] = (rgb * al + np.array(LIGHT, np.float32).reshape(1, 1, 3) * (1 - al)).astype(np.uint8)
    return bg
f2 = font(18)
for id_ in IDS:
    p = os.path.join(OUT, id_, id_ + '_base_v1.png')
    im = cv2.imread(p, cv2.IMREAD_UNCHANGED)
    h, w = im.shape[:2]; a = im[:, :, 3]
    ys, xs = np.where(a > 8)
    y0, y1, x0, x1 = int(ys.min()), int(ys.max()) + 1, int(xs.min()), int(xs.max()) + 1
    H = y1 - y0; W = x1 - x0
    topH = y0 + int(0.24 * H)
    sub = a[y0:topH, :]; colsum = sub.sum(axis=0).astype(np.float64)
    cx = int((colsum * np.arange(w)).sum() / max(1.0, colsum.sum()))
    # face crop
    fw = int(0.36 * W); fh = int(fw * 1.18)
    fx0 = max(0, min(w - fw, cx - fw // 2)); fy0 = max(0, y0 - int(0.02 * H))
    face = comp(im[fy0:fy0 + fh, fx0:fx0 + fw], PW, PH)
    # torso crop (chest to waist)
    tw = int(0.50 * W); th = int(tw * 0.85)
    tx0 = max(0, min(w - tw, cx - tw // 2)); ty0 = min(h - th, y0 + int(0.19 * H))
    torso = comp(im[ty0:ty0 + th, tx0:tx0 + tw], PW, PH)
    sheet = Image.new('RGB', (PW * 2 + 20, PH + 34), (24, 28, 38))
    d = ImageDraw.Draw(sheet)
    d.text((10, 6), id_ + '  face (native crop)', font=f2, fill=(255, 255, 255))
    d.text((PW + 30, 6), id_ + '  torso / badge (native crop)', font=f2, fill=(255, 255, 255))
    sheet.paste(Image.fromarray(cv2.cvtColor(face, cv2.COLOR_RGB2BGR)), (0, 34))
    sheet.paste(Image.fromarray(cv2.cvtColor(torso, cv2.COLOR_RGB2BGR)), (PW + 20, 34))
    op = os.path.join(OUT, '_six_v1_detail_' + id_ + '.png')
    sheet.save(op)
    nz = a[a > 8]
    print(id_, 'alpha p1/p50/p99:', np.percentile(nz, [1, 50, 99]).tolist(), 'saved', op)