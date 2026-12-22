import os, json
import numpy as np
from PIL import Image, ImageDraw, ImageFont
ROOT = r'C:\Users\lenovo\Documents\deepseek-harness\zhixing-v08-workspace'
OUT = os.path.join(ROOT, 'public', 'assets', 'characters', 'v2_candidates', '04_zhouheng_poses_v1')
FILES = [('base', os.path.join(ROOT,'public/assets/characters/final_v2/04_zhouheng/base.png')),
         ('praise', os.path.join(OUT,'04_zhouheng_pose_praise_v1.png')),
         ('guide', os.path.join(OUT,'04_zhouheng_pose_guide_v1.png')),
         ('focus', os.path.join(OUT,'04_zhouheng_pose_focus_v1.png'))]
try:
    fb = ImageFont.truetype('C:/Windows/Fonts/arialbd.ttf', 24); fs = ImageFont.truetype('C:/Windows/Fonts/arialbd.ttf', 18)
except Exception:
    fb = fs = None
def bbox(im):
    a = np.array(im.split()[3]); ys, xs = np.where(a > 8)
    return int(xs.min()), int(ys.min()), int(xs.max())+1, int(ys.max())+1
def comp_crop(im, box, bg=(10,13,20,255)):
    c = im.crop(box).convert('RGBA'); b = Image.new('RGBA', c.size, bg); b.alpha_composite(c); return b.convert('RGB')
# For each image, compute relative crops and stitch per region across all 4
regions = [('face', 0.5, 0.075, 760, 760), ('badge_torso', 0.5, 0.235, 760, 760), ('prop_hand', 0.68, 0.30, 1050, 900)]
for name, cx_f, cy_f, cw, ch in regions:
    # special prop crop for guide/praise: viewer right; focus/base: center
    panels = []
    for label, p in FILES:
        im = Image.open(p).convert('RGBA'); x0,y0,x1,y1 = bbox(im); w=x1-x0; h=y1-y0
        cx = x0 + int(w*cx_f) if label in ('praise','guide') else (x0+x1)//2
        if name != 'prop_hand': cx = (x0+x1)//2
        cy = y0 + int(h*cy_f)
        box = (max(0, cx-cw//2), max(0, cy-ch//2), min(im.width, cx+cw//2), min(im.height, cy+ch//2))
        panels.append((label, comp_crop(im, box), box))
    gap=12; head=54; W=sum(p[1].width for p in panels)+gap*(len(panels)+1); H=max(p[1].height for p in panels)+head+gap*2+30
    sheet=Image.new('RGB',(W,H),'#15161a'); d=ImageDraw.Draw(sheet)
    d.text((gap,12), f'ZHOU HENG POSE V1 — 1:1 QA ({name})', fill='white', font=fb)
    x=gap
    for label, cim, box in panels:
        sheet.paste(cim,(x,head+gap)); d.text((x, head+gap+cim.height+4), f'{label}  crop={box}', fill='#c8d0e0', font=fs); x+=cim.width+gap
    out=os.path.join(OUT, f'_zoom_{name}.png'); sheet.save(out); print('saved', out, sheet.size)