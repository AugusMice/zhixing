import os, numpy as np, cv2
from PIL import Image
ROOT = r'C:\Users\lenovo\Documents\deepseek-harness\zhixing-v08-workspace'
OUT = os.path.join(ROOT, 'public', 'assets', 'characters', 'v2_candidates', '04_zhouheng_poses_v1')
FILES = [('base', os.path.join(ROOT,'public/assets/characters/final_v2/04_zhouheng/base.png')),
         ('praise', os.path.join(OUT,'04_zhouheng_pose_praise_v1.png')),
         ('guide', os.path.join(OUT,'04_zhouheng_pose_guide_v1.png')),
         ('focus', os.path.join(OUT,'04_zhouheng_pose_focus_v1.png'))]
for label,p in FILES:
    arr=np.array(Image.open(p).convert('RGBA')); a=arr[:,:,3]; rgb=arr[:,:,:3]
    print('===', label, 'size', arr.shape[:2])
    print(' corners RGBA', [tuple(int(v) for v in arr[y,x]) for y,x in [(0,0),(0,arr.shape[1]-1),(arr.shape[0]-1,0),(arr.shape[0]-1,arr.shape[1]-1)]])
    for th in [0,8,32,128,250]:
        print(f' alpha>={th}: {int((a>=th).sum())} frac={float((a>=th).mean()):.4f}')
    # connected components of alpha>8
    n,lab,stats,cent = cv2.connectedComponentsWithStats((a>8).astype(np.uint8), 8)
    order=sorted(range(1,n), key=lambda i: stats[i,4], reverse=True)
    print(' components', n-1, 'top5 areas', [int(stats[i,4]) for i in order[:5]])
    main_area = int(stats[order[0],4])
    small = sum(int(stats[i,4]) for i in order[1:])
    print(' main area', main_area, 'other components total px', small, 'count', len(order)-1)
    # sample specks: pixels in small components with alpha>8 and bbox far from main
    if len(order)>1:
        specks = np.isin(lab, order[1:])
        ys,xs=np.where(specks)
        print(' speck bbox', (int(xs.min()),int(ys.min()),int(xs.max()),int(ys.max())), 'sample RGBA', [tuple(int(v) for v in arr[y,x]) for y,x in list(zip(ys,xs))[:8]])
    # RGB of fully transparent pixels: are they black/white/colored?
    tr = a==0
    if tr.any():
        tr_rgb = rgb[tr]; print(' alpha0 RGB mean', tr_rgb.mean(axis=0).round(1), 'min', tr_rgb.min(axis=0), 'max', tr_rgb.max(axis=0))
    # partially transparent pixel RGB saturation
    part=(a>0)&(a<255)
    if part.any():
        pr=rgb[part]; pa=a[part]
        print(' partial count', int(part.sum()), 'alpha percentiles', np.percentile(pa,[1,10,50,90,99]).round(1).tolist(), 'rgb mean', pr.mean(axis=0).round(1).tolist())