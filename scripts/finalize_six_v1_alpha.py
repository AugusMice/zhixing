import os, json, shutil
import numpy as np, cv2
ROOT = r'C:\Users\lenovo\Documents\deepseek-harness\zhixing-v08-workspace'
OUT = os.path.join(ROOT, 'public', 'assets', 'characters', 'v2_candidates')
IDS = ['01_shenyan', '02_luwei', '03_jianglan', '05_qinxian', '06_suli', '07_linyu']
CANVAS_W, CANVAS_H = 2730, 4096
BOX_X, BOX_Y, BOX_W, BOX_H = 48, 32, 2634, 4038
report = {}
for id_ in IDS:
    p = os.path.join(OUT, id_, id_ + '_base_v1.png')
    bkdir = os.path.join(OUT, id_, 'raw_pre_alpha_v1')
    os.makedirs(bkdir, exist_ok=True)
    bk = os.path.join(bkdir, id_ + '_base_v1_raw.png')
    if not os.path.exists(bk): shutil.copy2(p, bk)
    im = cv2.imread(bk, cv2.IMREAD_UNCHANGED)
    assert im is not None and im.shape[2] == 4, id_
    # 1) connected components on alpha>8, keep >= 60 px (intentional floating props/stars), union mask
    a = im[:, :, 3]
    n, lab, st, _ = cv2.connectedComponentsWithStats((a > 8).astype(np.uint8), 8)
    keep = np.zeros_like(a, dtype=np.uint8)
    kept = []
    for j in range(1, n):
        ar = int(st[j, cv2.CC_STAT_AREA])
        if ar >= 60:
            keep[lab == j] = 255
            kept.append(ar)
    keep = cv2.dilate(keep, np.ones((5, 5), np.uint8))
    a2 = a.copy()
    a2[keep == 0] = 0
    a2[a2 <= 7] = 0
    a2[a2 >= 252] = 255
    # 2) crop bbox and normalize margins/scale
    ys, xs = np.where(a2 > 8)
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
        if int(st3[j, cv2.CC_STAT_AREA]) >= 30: keep2[lab3 == j] = 255
    keep2 = cv2.dilate(keep2, np.ones((5, 5), np.uint8))
    canvas[keep2 == 0] = 0
    canvas[canvas[:, :, 3] == 0, :3] = 0
    cv2.imwrite(p, canvas)
    # metrics
    ys2, xs2 = np.where(canvas[:, :, 3] > 8)
    bb = [int(xs2.min()), int(ys2.min()), int(xs2.max()) + 1, int(ys2.max()) + 1]
    aF = canvas[:, :, 3]
    rep = dict(kept_comps=kept, scale=round(scale, 4), raw_bbox=[x0, y0, x1, y1], final_bbox=bb, margins=[bb[0], bb[1], CANVAS_W - bb[2], CANVAS_H - bb[3]], halo1_7=int(((aF > 0) & (aF <= 7)).sum()), alpha0=int((aF == 0).sum()), rgb_nonzero_at_a0=int((canvas[:, :, :3][aF == 0].max(axis=1) > 0).sum()), full255=int((aF == 255).sum()), size=int(os.path.getsize(p)))
    report[id_] = rep
    print(id_, json.dumps(rep))
json.dump(report, open(os.path.join(OUT, '_six_v1_finalize_alpha_report.json'), 'w'), indent=2)