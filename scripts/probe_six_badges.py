import os, json
import numpy as np, cv2
OUT = r'C:\Users\lenovo\Documents\deepseek-harness\zhixing-v08-workspace\public\assets\characters\v2_candidates'
for id_ in ['01_shenyan', '02_luwei', '03_jianglan', '05_qinxian']:
    im = cv2.imread(os.path.join(OUT, id_, id_ + '_base_v1.png'), cv2.IMREAD_UNCHANGED)
    h, w = im.shape[:2]; a = im[:, :, 3]
    ys, xs = np.where(a > 8)
    y0, y1, x0, x1 = int(ys.min()), int(ys.max()) + 1, int(xs.min()), int(xs.max()) + 1
    H = y1 - y0; W = x1 - x0; cx = (x0 + x1) // 2
    # chest zone
    zy0, zy1 = y0 + int(0.16 * H), y0 + int(0.42 * H)
    zx0, zx1 = cx - int(0.10 * W), min(w, cx + int(0.26 * W))
    reg = im[zy0:zy1, zx0:zx1]
    B, G, R = reg[:, :, 0].astype(int), reg[:, :, 1].astype(int), reg[:, :, 2].astype(int)
    m = ((B > R + 25) & (R < 85) & (G < 100) & (B > 55) & (B < 150) & (reg[:, :, 3] > 200)).astype(np.uint8)
    m = cv2.morphologyEx(m, cv2.MORPH_CLOSE, np.ones((7, 7), np.uint8))
    n, lab, st, cen = cv2.connectedComponentsWithStats(m, 8)
    comps = []
    for j in range(1, n):
        ar = int(st[j, cv2.CC_STAT_AREA])
        if ar < 400: continue
        comps.append((ar, int(zx0 + st[j, cv2.CC_STAT_LEFT]), int(zy0 + st[j, cv2.CC_STAT_TOP]), int(st[j, cv2.CC_STAT_WIDTH]), int(st[j, cv2.CC_STAT_HEIGHT])))
    comps.sort(reverse=True)
    print(id_, 'zone', [zx0, zy0, zx1, zy1])
    for c in comps[:6]: print('   ', c)

# 06 component check
id_ = '06_suli'
im = cv2.imread(os.path.join(OUT, id_, id_ + '_base_v1.png'), cv2.IMREAD_UNCHANGED)
a = im[:, :, 3]
n, lab, st, cen = cv2.connectedComponentsWithStats((a > 8).astype(np.uint8), 8)
comps = []
for j in range(1, n):
    ar = int(st[j, cv2.CC_STAT_AREA])
    if ar >= 10: comps.append((ar, int(st[j, cv2.CC_STAT_LEFT]), int(st[j, cv2.CC_STAT_TOP]), int(st[j, cv2.CC_STAT_WIDTH]), int(st[j, cv2.CC_STAT_HEIGHT])))
comps.sort(reverse=True)
print('06 comps:', comps[:14])