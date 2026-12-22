import os, shutil, json
import numpy as np, cv2
from PIL import Image

ROOT = r'C:\Users\lenovo\Documents\deepseek-harness\zhixing-v08-workspace'
OUT = os.path.join(ROOT, 'public', 'assets', 'characters', 'v2_candidates', '04_zhouheng_actions_v1')
BAK = os.path.join(OUT, 'raw', 'pre_alpha_clean')
os.makedirs(BAK, exist_ok=True)
report = {}
for label in ['happy', 'shy']:
    path = os.path.join(OUT, f'04_zhouheng_action_{label}_v1.png')
    bak = os.path.join(BAK, f'04_zhouheng_action_{label}_v1_raw.png')
    if not os.path.exists(bak):
        shutil.copy2(path, bak)
    im = Image.open(bak).convert('RGBA')
    arr = np.array(im)
    a = arr[:, :, 3].astype(np.int32)
    n, lab, stats, cent = cv2.connectedComponentsWithStats((a > 8).astype(np.uint8), 8)
    keep = np.zeros_like(a, dtype=bool)
    kept_comp = 0; removed_comp = 0; removed_px = 0
    for i in range(1, n):
        area = int(stats[i, 4])
        if area >= 120:
            keep |= (lab == i)
            kept_comp += 1
        else:
            removed_comp += 1
            removed_px += area
    a_new = a.copy()
    a_new[~keep] = 0
    low_removed = int(((a_new > 0) & (a_new <= 7)).sum())
    a_new[a_new <= 7] = 0
    a_new[a_new >= 252] = 255
    rgb = arr[:, :, :3].copy()
    rgb[a_new == 0] = 0
    out = np.dstack([rgb, a_new.astype(np.uint8)])
    Image.fromarray(out, 'RGBA').save(path, optimize=True)
    ys, xs = np.where(a_new > 8)
    report[label] = {'file': path, 'size': list(im.size), 'kept_components': kept_comp, 'removed_components': removed_comp, 'removed_component_px': removed_px, 'removed_low_alpha_px': low_removed, 'alpha_bbox': [int(xs.min()), int(ys.min()), int(xs.max())+1, int(ys.max())+1], 'bottom_max_y': int(ys.max())}
    print(label, report[label])
with open(os.path.join(OUT, 'alpha_clean_report.json'), 'w', encoding='utf-8') as f:
    json.dump(report, f, ensure_ascii=False, indent=2)