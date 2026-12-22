import os, numpy as np, cv2
from PIL import Image
ROOT = r'C:\Users\lenovo\Documents\deepseek-harness\zhixing-v08-workspace'
OUT = os.path.join(ROOT, 'public', 'assets', 'characters', 'v2_candidates', '04_zhouheng_actions_v1')
p = os.path.join(OUT, '04_zhouheng_action_serious_v1.png')
print('path', p, 'size', os.path.getsize(p), 'mtime', os.path.getmtime(p))
im = Image.open(p).convert('RGBA'); arr = np.array(im); a = arr[:,:,3]
for thr in [0, 4, 8]:
    n,lab,stats,cent = cv2.connectedComponentsWithStats((a>thr).astype(np.uint8),8)
    sizes = sorted([int(stats[k,4]) for k in range(1,n)], reverse=True)
    print('thr', thr, 'n', n, 'count>1', len(sizes), 'top', sizes[:8], 'sum small', sum(s for s in sizes if s<30))
# try keyword connectivity
n,lab,stats,cent = cv2.connectedComponentsWithStats((a>8).astype(np.uint8), connectivity=8)
sizes = sorted([int(stats[k,4]) for k in range(1,n)], reverse=True)
print('keyword conn thr8 n', n, 'count', len(sizes), 'top', sizes[:8])