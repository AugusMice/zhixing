import os, numpy as np, cv2
from PIL import Image
ROOT = r'C:\Users\lenovo\Documents\deepseek-harness\zhixing-v08-workspace'
OUT = os.path.join(ROOT, 'public', 'assets', 'characters', 'v2_candidates', '04_zhouheng_poses_v1')
FILES = [('base', os.path.join(ROOT,'public/assets/characters/final_v2/04_zhouheng/base.png')),
         ('praise', os.path.join(OUT,'04_zhouheng_pose_praise_v1.png')),
         ('guide', os.path.join(OUT,'04_zhouheng_pose_guide_v1.png')),
         ('focus', os.path.join(OUT,'04_zhouheng_pose_focus_v1.png'))]
for label,p in FILES:
    im = Image.open(p).convert('RGBA'); arr=np.array(im); r,g,b=[arr[:,:,i].astype(int) for i in range(3)]
    ind = ((r<80)&(g<90)&(b>40)&(b<140)&(b>r+10)&(arr[:,:,3]>200)).astype(np.uint8)
    ind[:850,:]=0; ind[1250:,:]=0; ind[:,:1200]=0; ind[:,1800:]=0
    n, lab, stats, cent = cv2.connectedComponentsWithStats(ind, 8)
    print(label, 'indigo components:')
    best=None
    for i in range(1,n):
        x,y,w,h,area = stats[i]
        if area>1000:
            print('  ', i, (int(x),int(y),int(w),int(h)), int(area), tuple(np.round(cent[i],1)))
            if 80<w<180 and 35<h<110 and 1300<x<1550:
                if best is None or area>best[4]: best=(x,y,w,h,area)
    if not best: print('  no header'); continue
    x,y,w,h,area = best; print('  HEADER', (int(x),int(y),int(w),int(h)), int(area))
    # terracotta bar within header x +/- 15, y header bottom+90 .. +170
    x0,x1 = int(x)-12, int(x+w)+12; y0,y1 = int(y+h)+80, int(y+h)+170
    ter = (r>160)&(g>50)&(g<150)&(b>40)&(b<130)&(r>g+45)&(arr[:,:,3]>200)
    sub = ter[y0:y1, x0:x1]
    ys,xs = np.where(sub)
    if len(xs):
        print('  BAR bbox', (x0+int(xs.min()), y0+int(ys.min()), x0+int(xs.max()), y0+int(ys.max())), 'n', len(xs))
    else: print('  BAR none')