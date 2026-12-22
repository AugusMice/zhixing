import os, numpy as np
from PIL import Image
ROOT = r'C:\Users\lenovo\Documents\deepseek-harness\zhixing-v08-workspace'
OUT = os.path.join(ROOT, 'public', 'assets', 'characters', 'v2_candidates', '04_zhouheng_poses_v1')
FILES = [('base', os.path.join(ROOT,'public/assets/characters/final_v2/04_zhouheng/base.png'), 1398, 940),
         ('praise', os.path.join(OUT,'04_zhouheng_pose_praise_v1.png'), 1461, 959),
         ('guide', os.path.join(OUT,'04_zhouheng_pose_guide_v1.png'), 1427, 949),
         ('focus', os.path.join(OUT,'04_zhouheng_pose_focus_v1.png'), 1450, 932)]
for label,p,cx,ytop in FILES:
    arr=np.array(Image.open(p).convert('RGBA'))[:,:,:3].astype(int)
    print('===',label,'cx',cx,'ytop',ytop)
    for y in range(ytop-5, ytop+240, 4):
        row = arr[y, cx-35:cx+35]
        # classify mean color
        m = row.mean(axis=0)
        print(y, tuple(int(v) for v in m))