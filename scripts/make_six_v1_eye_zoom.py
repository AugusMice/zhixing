import os
import numpy as np, cv2
from PIL import Image
ROOT = r'C:\Users\lenovo\Documents\deepseek-harness\zhixing-v08-workspace'
OUT = os.path.join(ROOT, 'public', 'assets', 'characters', 'v2_candidates')
LIGHT = (246, 244, 238)
def comp_crop(im, cw, ch):
    h, w = im.shape[:2]
    sc = min(cw / w, ch / h)
    nw, nh = int(w * sc), int(h * sc)
    rs = cv2.resize(im, (nw, nh), interpolation=cv2.INTER_LANCZOS4)
    bg = np.zeros((ch, cw, 3), np.uint8); bg[:] = LIGHT
    ox, oy = (cw - nw) // 2, (ch - nh) // 2
    rgb = rs[:, :, :3].astype(np.float32); al = rs[:, :, 3:4].astype(np.float32) / 255.0
    bg[oy:oy + nh, ox:ox + nw] = (rgb * al + np.array(LIGHT, np.float32).reshape(1, 1, 3) * (1 - al)).astype(np.uint8)
    return bg
ids = ['01_shenyan', '02_luwei', '05_qinxian', '06_suli', '03_jianglan', '07_linyu']
panels = []
for id_ in ids:
    im = cv2.imread(os.path.join(OUT, id_, id_ + '_base_v1.png'), cv2.IMREAD_UNCHANGED)
    h, w = im.shape[:2]; a = im[:, :, 3]
    ys, xs = np.where(a > 8)
    y0, y1, x0, x1 = int(ys.min()), int(ys.max()) + 1, int(xs.min()), int(xs.max()) + 1
    H = y1 - y0; W = x1 - x0
    topH = y0 + int(0.24 * H)
    sub = a[y0:topH, :]; colsum = sub.sum(axis=0).astype(np.float64)
    cx = int((colsum * np.arange(w)).sum() / max(1.0, colsum.sum()))
    ew = int(0.40 * W); eh = int(ew * 0.52)
    ex0 = max(0, min(w - ew, cx - ew // 2)); ey0 = max(0, min(h - eh, y0 + int(0.075 * H)))
    pan = comp_crop(im[ey0:ey0 + eh, ex0:ex0 + ew], 1200, 620)
    Image.fromarray(cv2.cvtColor(pan, cv2.COLOR_RGB2BGR)).save(os.path.join(OUT, '_six_v1_eyes_' + id_ + '.png'))
    print(id_, [ex0, ey0, ew, eh])