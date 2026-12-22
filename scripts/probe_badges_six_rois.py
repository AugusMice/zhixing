import os
import numpy as np, cv2
OUT = r'C:\Users\lenovo\Documents\deepseek-harness\zhixing-v08-workspace\public\assets\characters\v2_candidates'
ROIS = {'01_shenyan': (1460, 760, 400, 360), '02_luwei': (1380, 760, 420, 420), '03_jianglan': (1500, 1040, 360, 380), '05_qinxian': (1680, 1000, 300, 380)}
for id_, (rx, ry, rw, rh) in ROIS.items():
    raw = os.path.join(OUT, id_, 'raw_pre_alpha_v1', id_ + '_base_v1_raw.png')
    im = cv2.imread(raw, cv2.IMREAD_UNCHANGED)
    reg = im[ry:ry + rh, rx:rx + rw]
    B, G, R = reg[:, :, 0].astype(int), reg[:, :, 1].astype(int), reg[:, :, 2].astype(int)
    m = ((B > R + 25) & (R < 90) & (G < 110) & (B > 55) & (B < 165) & (reg[:, :, 3] > 200)).astype(np.uint8)
    m = cv2.morphologyEx(m, cv2.MORPH_CLOSE, np.ones((5, 5), np.uint8))
    n, lab, st, cen = cv2.connectedComponentsWithStats(m, 8)
    comps = []
    for j in range(1, n):
        ar = int(st[j, cv2.CC_STAT_AREA])
        if ar < 250: continue
        comps.append((ar, int(rx + st[j, cv2.CC_STAT_LEFT]), int(ry + st[j, cv2.CC_STAT_TOP]), int(st[j, cv2.CC_STAT_WIDTH]), int(st[j, cv2.CC_STAT_HEIGHT])))
    comps.sort(reverse=True)
    print(id_, 'ROI', (rx, ry, rw, rh))
    for c in comps[:8]: print('   navy', c)
    hsv = cv2.cvtColor(reg[:, :, :3], cv2.COLOR_BGR2HSV)
    for name, lo, hi in [('rose', (160, 60, 150), (179, 255, 255)), ('blue', (104, 110, 150), (124, 255, 255)), ('green', (58, 80, 120), (86, 255, 255)), ('cyan', (82, 100, 140), (98, 255, 255))]:
        mm = cv2.inRange(hsv, np.array(lo), np.array(hi))
        mm = cv2.morphologyEx(mm, cv2.MORPH_CLOSE, np.ones((5, 5), np.uint8))
        n2, lab2, st2, _ = cv2.connectedComponentsWithStats(mm, 8)
        cc = []
        for j in range(1, n2):
            ar = int(st2[j, cv2.CC_STAT_AREA])
            if ar < 400: continue
            cc.append((ar, int(rx + st2[j, cv2.CC_STAT_LEFT]), int(ry + st2[j, cv2.CC_STAT_TOP]), int(st2[j, cv2.CC_STAT_WIDTH]), int(st2[j, cv2.CC_STAT_HEIGHT])))
        cc.sort(reverse=True)
        if cc: print('   ' + name, cc[:4])