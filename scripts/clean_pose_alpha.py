import os, shutil, json
import numpy as np, cv2
from PIL import Image

ROOT = r'C:\Users\lenovo\Documents\deepseek-harness\zhixing-v08-workspace'
OUT = os.path.join(ROOT, 'public', 'assets', 'characters', 'v2_candidates', '04_zhouheng_poses_v1')
PRE_DIR = os.path.join(OUT, 'raw', 'pre_alpha_clean')
os.makedirs(PRE_DIR, exist_ok=True)
report={}
for label in ['praise','guide','focus']:
    path = os.path.join(OUT, f'04_zhouheng_pose_{label}_v1.png')
    bak = os.path.join(PRE_DIR, f'04_zhouheng_pose_{label}_v1_badgefix.png')
    if not os.path.exists(bak):
        shutil.copy2(path, bak)
    im = Image.open(bak).convert('RGBA')
    arr = np.array(im)
    a = arr[:,:,3].astype(np.int32)
    # 1) keep only main connected component of alpha>8 (removes stray specks)
    n, lab, stats, cent = cv2.connectedComponentsWithStats((a>8).astype(np.uint8), 8)
    if n > 1:
        main = 1 + int(np.argmax(stats[1:, 4]))
        keep = (lab == main)
        removed = int(((a>8) & ~keep).sum())
    else:
        keep = np.ones_like(a, dtype=bool); removed = 0
    a_new = a.copy()
    a_new[~keep] = 0
    # 2) clip near-transparent halo (alpha <= 7) to 0; snap opaque body/edges (>=252) to 255
    low_removed = int(((a_new > 0) & (a_new <= 7)).sum())
    a_new[a_new <= 7] = 0
    a_new[a_new >= 252] = 255
    # 3) zero RGB where fully transparent
    rgb = arr[:,:,:3].copy()
    rgb[a_new == 0] = 0
    out = np.dstack([rgb, a_new.astype(np.uint8)])
    Image.fromarray(out, 'RGBA').save(path, optimize=True)
    report[label] = {'file': path, 'removed_specks_px': removed, 'removed_low_alpha_px': low_removed, 'size': list(im.size)}
    print(label, 'removed specks', removed, 'removed low-alpha', low_removed, 'saved', path)
with open(os.path.join(OUT, 'alpha_clean_report.json'), 'w', encoding='utf-8') as f:
    json.dump(report, f, ensure_ascii=False, indent=2)