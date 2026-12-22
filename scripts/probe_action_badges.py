import os, numpy as np, cv2
from PIL import Image, ImageDraw, ImageFont
ROOT = r'C:\Users\lenovo\Documents\deepseek-harness\zhixing-v08-workspace'
OUT = os.path.join(ROOT, 'public', 'assets', 'characters', 'v2_candidates', '04_zhouheng_actions_v1')
for label in ['happy','shy']:
    p = os.path.join(OUT, f'04_zhouheng_action_{label}_v1.png')
    arr = np.array(Image.open(p).convert('RGBA'))
    r,g,b,a = [arr[:,:,i].astype(int) for i in range(4)]
    indigo = (a>200)&(r<95)&(g<105)&(b>35)&(b<160)&(b>r+5)
    region = np.zeros_like(indigo); region[500:2000, 700:2100] = True
    indigo &= region
    n, lab, stats, cent = cv2.connectedComponentsWithStats(indigo.astype(np.uint8), 8)
    print('===', label, 'indigo comps:', n-1)
    comps = []
    for i in range(1, n):
        x,y,w,h,area = [int(v) for v in stats[i]]
        if area >= 200:
            comps.append((area,x,y,w,h))
    for c in sorted(comps, reverse=True)[:6]: print('  ', c)
    if not comps: continue
    area,x,y,w,h = sorted(comps, reverse=True)[0]
    # coral/red bar below header in same x range
    rx0, rx1 = x-20, x+w+20; ry0, ry1 = y+h-10, y+h+220
    sub = arr[ry0:ry1, max(0,rx0):min(arr.shape[1],rx1)]
    sr,sg,sb,sa = [sub[:,:,i].astype(int) for i in range(4)]
    bar = (sa>200)&(sr>150)&(sg>50)&(sg<160)&(sb>40)&(sb<140)&(sr>sg+40)
    bn, blab, bstats, bcent = cv2.connectedComponentsWithStats(bar.astype(np.uint8), 8)
    bcomps=[]
    for i in range(1,bn):
        bx,by,bw,bh,ba = [int(v) for v in bstats[i]]
        if ba >= 150: bcomps.append((ba, max(0,rx0)+bx, ry0+by, bw, bh))
    print('  bar comps:', sorted(bcomps, reverse=True)[:5])
    # probe crop
    bx0, by0, bx1, by1 = x-80, y-80, x+w+80, y+h+240
    im = Image.open(p).convert('RGBA')
    crop = im.crop((bx0,by0,bx1,by1))
    bg = Image.new('RGBA', crop.size, (10,13,20,255)); bg.alpha_composite(crop); c = bg.convert('RGB')
    d = ImageDraw.Draw(c); font = ImageFont.truetype('C:/Windows/Fonts/arialbd.ttf', 14)
    for gx in range((bx0//50)*50, bx1, 50):
        xx = gx-bx0; d.line([(xx,0),(xx,c.height)], fill=(0,255,255), width=1); d.text((xx+2,2), str(gx), fill=(255,255,0), font=font)
    for gy in range((by0//50)*50, by1, 50):
        yy = gy-by0; d.line([(0,yy),(c.width,yy)], fill=(0,255,255), width=1); d.text((2,yy+2), str(gy), fill=(255,255,0), font=font)
    c = c.resize((c.width*2, c.height*2), Image.Resampling.LANCZOS)
    out = os.path.join(OUT, f'_badge_probe_{label}.png'); c.save(out); print('  saved', out, c.size)