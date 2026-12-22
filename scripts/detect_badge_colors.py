import os, numpy as np
try:
    import cv2; print('cv2', cv2.__version__)
except Exception as e:
    print('no cv2', e)
from PIL import Image
ROOT = r'C:\Users\lenovo\Documents\deepseek-harness\zhixing-v08-workspace'
OUT = os.path.join(ROOT, 'public', 'assets', 'characters', 'v2_candidates', '04_zhouheng_poses_v1')
FILES = [('base', os.path.join(ROOT,'public/assets/characters/final_v2/04_zhouheng/base.png')),
         ('praise', os.path.join(OUT,'04_zhouheng_pose_praise_v1.png')),
         ('guide', os.path.join(OUT,'04_zhouheng_pose_guide_v1.png')),
         ('focus', os.path.join(OUT,'04_zhouheng_pose_focus_v1.png'))]
samples = {'base': [(1400,980),(1400,1070),(1400,1125)], 'praise': [(1460,985),(1460,1080),(1460,1135)], 'guide': [(1435,975),(1435,1070),(1435,1125)], 'focus': [(1455,965),(1455,1055),(1455,1105)]}
for label,p in FILES:
    im = Image.open(p).convert('RGBA'); arr=np.array(im)
    print(label, [tuple(int(v) for v in arr[y,x,:3]) for x,y in samples[label]])
    r,g,b = [arr[:,:,i].astype(int) for i in range(3)]
    # indigo header: dark navy; restrict to chest band
    ind = (r<80)&(g<90)&(b>40)&(b<140)&(b>r+10)&(arr[:,:,3]>200)
    ind[:850,:]=False; ind[1250:,:]=False; ind[:,:1200]=False; ind[:,1700:]=False
    # terracotta bar: red-salmon; restrict below header region
    ter = (r>160)&(g>60)&(g<140)&(b>45)&(b<120)&(r>g+50)&(arr[:,:,3]>200)
    ter[:850,:]=False; ter[1250:,:]=False; ter[:,:1200]=False; ter[:,1700:]=False
    for nm, m in [('ind',ind),('ter',ter)]:
        ys,xs=np.where(m)
        if len(xs)==0: print(' ',nm,'none'); continue
        # keep rows with dense pixels: find the densest cluster via median
        mx,my = np.median(xs), np.median(ys)
        sel = (np.abs(xs-mx)<120)&(np.abs(ys-my)<140)
        xs2,ys2=xs[sel],ys[sel]
        print(' ', nm, 'bbox', (int(xs2.min()),int(ys2.min()),int(xs2.max()),int(ys2.max())), 'n', len(xs2))