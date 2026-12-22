import os, json
import numpy as np, cv2
from PIL import Image, ImageDraw
ROOT = r'C:\Users\lenovo\Documents\deepseek-harness\zhixing-v08-workspace'
OUT = os.path.join(ROOT, 'public', 'assets', 'characters', 'v2_candidates', '04_zhouheng_actions_v1')
ids = ['serious','thinking','meme_aru','meme_derp','meme_dizzy']
cands={}
for eid in ids:
    im = Image.open(os.path.join(OUT, f'04_zhouheng_action_{eid}_v1.png')).convert('RGBA')
    arr = np.array(im); r,g,b = arr[:,:,0].astype(int), arr[:,:,1].astype(int), arr[:,:,2].astype(int)
    yy,xx = np.indices(arr.shape[:2])
    reg = (yy>350)&(yy<2000)&(xx>600)&(xx<2150)&(arr[:,:,3]>200)
    navy = reg & (b>r+15)&(b>35)&(b<170)&(r<95)&(g<115)
    n,lab,stats,cent = cv2.connectedComponentsWithStats(navy.astype(np.uint8),8)
    rows=[]
    for k in range(1,n):
        x,y,w,h,area = [int(v) for v in stats[k]]
        if area>=500 and 50<=w<=320 and 30<=h<=260 and w/h<2.0:
            fill=area/(w*h)
            rows.append((area, x,y,w,h, round(fill,2)))
    rows.sort(reverse=True)
    print(eid, 'navy candidates:', rows[:8])
    if rows:
        k=rows[0]; _,x,y,w,h,_=k; cands[eid]={'bbox':[x,y,x+w,y+h],'rows':rows[:5]}
        box=(max(0,x-40), max(0,y-40), min(im.width,x+w+40), min(im.height,y+h+110))
        cr=im.crop(box); bg=Image.new('RGBA', cr.size, (10,13,20,255)); bg.alpha_composite(cr); c=bg.convert('RGB').resize((cr.width*4, cr.height*4), Image.Resampling.LANCZOS)
        o=os.path.join(OUT, f'_badge_detect_{eid}.png'); c.save(o); print('  crop', o, box)
json.dump(cands, open(os.path.join(OUT,'badge_detect_rest5.json'),'w'), indent=2)