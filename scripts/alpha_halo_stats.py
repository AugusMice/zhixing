import os, numpy as np, cv2
from PIL import Image
ROOT = r'C:\Users\lenovo\Documents\deepseek-harness\zhixing-v08-workspace'
OUT = os.path.join(ROOT, 'public', 'assets', 'characters', 'v2_candidates', '04_zhouheng_poses_v1')
for label,p in [('base', os.path.join(ROOT,'public/assets/characters/final_v2/04_zhouheng/base.png')),
                ('praise', os.path.join(OUT,'04_zhouheng_pose_praise_v1.png')),
                ('guide', os.path.join(OUT,'04_zhouheng_pose_guide_v1.png')),
                ('focus', os.path.join(OUT,'04_zhouheng_pose_focus_v1.png'))]:
    arr=np.array(Image.open(p).convert('RGBA')); a=arr[:,:,3]
    solid=(a>=128).astype(np.uint8)
    dist=cv2.distanceTransform(1-solid, cv2.DIST_L2, 5)
    low=(a>=1)&(a<=7)
    d=dist[low]
    print(label, 'lowalpha n', int(low.sum()), 'dist percentiles', np.percentile(d,[10,50,75,90,99]).round(1).tolist(), 'far>10', int((d>10).sum()), 'far>50', int((d>50).sum()), 'max', round(float(d.max()),1))
    # sample far low-alpha pixel RGBA
    far=low & (dist>10); ys,xs=np.where(far)
    if len(xs): print('  far sample', [(int(x),int(y),tuple(int(v) for v in arr[y,x])) for x,y in list(zip(xs,ys))[:6]])