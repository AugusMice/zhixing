import os, numpy as np
from PIL import Image, ImageDraw, ImageFont
ROOT = r'C:\Users\lenovo\Documents\deepseek-harness\zhixing-v08-workspace'
OUT = os.path.join(ROOT, 'public', 'assets', 'characters', 'v2_candidates', '04_zhouheng_poses_v1')
FILES = [('base', os.path.join(ROOT,'public/assets/characters/final_v2/04_zhouheng/base.png')),
         ('praise', os.path.join(OUT,'04_zhouheng_pose_praise_v1.png')),
         ('guide', os.path.join(OUT,'04_zhouheng_pose_guide_v1.png')),
         ('focus', os.path.join(OUT,'04_zhouheng_pose_focus_v1.png'))]
for label, p in FILES:
    im = Image.open(p).convert('RGBA'); arr = np.array(im)
    r,g,b,a = arr[:,:,0].astype(int), arr[:,:,1].astype(int), arr[:,:,2].astype(int), arr[:,:,3]
    # dark indigo badge header pixels: blue-dominant dark, opaque, in chest zone
    mask = (a>200) & (r<75) & (g<80) & (b>45) & (b<140) & (b>r+8)
    ys,xs = np.where(mask)
    sel = (ys>450)&(ys<1500)&(xs>900)&(xs<1900)
    ys,xs = ys[sel],xs[sel]
    print(label, 'indigo candidate bbox', (int(xs.min()),int(ys.min()),int(xs.max()),int(ys.max())) if len(xs) else None, 'count', len(xs))
    # find densest 120x120 window? Instead print median/mean
    if len(xs):
        cx,cy = int(np.median(xs)), int(np.median(ys))
        print('  median', cx, cy)
        box=(cx-180, cy-140, cx+180, cy+240)
        crop = im.crop(box).convert('RGBA')
        bg = Image.new('RGBA', crop.size, (10,13,20,255)); bg.alpha_composite(crop); c=bg.convert('RGB')
        d=ImageDraw.Draw(c); font=ImageFont.truetype('C:/Windows/Fonts/arialbd.ttf', 12)
        for gx in range(box[0], box[2], 50):
            x=gx-box[0]; d.line([(x,0),(x,c.height)], fill=(0,255,255), width=1); d.text((x+2,2), str(gx), fill=(255,255,0), font=font)
        for gy in range(box[1], box[3], 50):
            y=gy-box[1]; d.line([(0,y),(c.width,y)], fill=(0,255,255), width=1); d.text((2,y+2), str(gy), fill=(255,255,0), font=font)
        c=c.resize((c.width*2,c.height*2), Image.Resampling.NEAREST)
        out=os.path.join(OUT, f'_badge_probe_{label}.png'); c.save(out); print('  saved', out, c.size)