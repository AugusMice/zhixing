import os, numpy as np
from PIL import Image
ROOT = r'C:\Users\lenovo\Documents\deepseek-harness\zhixing-v08-workspace'
OUT = os.path.join(ROOT, 'public', 'assets', 'characters', 'v2_candidates', '04_zhouheng_poses_v1')
for label,p in [('base', os.path.join(ROOT,'public/assets/characters/final_v2/04_zhouheng/base.png')),
                ('praise', os.path.join(OUT,'04_zhouheng_pose_praise_v1.png')),
                ('guide', os.path.join(OUT,'04_zhouheng_pose_guide_v1.png')),
                ('focus', os.path.join(OUT,'04_zhouheng_pose_focus_v1.png'))]:
    arr=np.array(Image.open(p).convert('RGBA')); a=arr[:,:,3]; rgb=arr[:,:,:3].astype(int)
    print('===',label)
    vals,counts=np.unique(a, return_counts=True)
    top=sorted(zip(counts,vals), reverse=True)[:10]
    print(' alpha histogram top10 (val:count):', [(int(v),int(c)) for c,v in top])
    for lo,hi in [(0,0),(1,7),(8,63),(64,191),(192,249),(250,255)]:
        m=(a>=lo)&(a<=hi); n=int(m.sum())
        if n==0: continue
        sub=rgb[m]; sat=(sub.max(axis=1)-sub.min(axis=1))
        print(f' alpha {lo}-{hi}: n={n} rgb_mean={sub.mean(axis=0).round(1).tolist()} colored(sat>30)={int((sat>30).sum())} max={sub.max(axis=0).tolist()}')