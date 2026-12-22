import os, numpy as np
from PIL import Image, ImageDraw, ImageFont
ROOT = r'C:\Users\lenovo\Documents\deepseek-harness\zhixing-v08-workspace'
OUT = os.path.join(ROOT, 'public', 'assets', 'characters', 'v2_candidates', '04_zhouheng_actions_v1')
font = ImageFont.truetype('C:/Windows/Fonts/msyh.ttc', 28)
tiles=[]
for eid in ['serious','thinking','meme_aru','meme_derp','meme_dizzy']:
    im = Image.open(os.path.join(OUT, f'04_zhouheng_action_{eid}_v1.png')).convert('RGBA')
    a = np.array(im)[:,:,3]
    for y in [0,1,2,5,10,17,41]:
        xs = np.where(a[y] > 8)[0]
        if len(xs): print(eid, 'row', y, 'alpha>8 px', len(xs), 'x range', int(xs.min()), int(xs.max()))
    ys, xs = np.where(a > 8); ymin=int(ys.min()); xsel = xs[ys < ymin+12]
    x0=max(0,int(xsel.min())-120); x1=min(im.width,int(xsel.max())+120)
    box=(x0,0,x1,180)
    cr=im.crop(box); bg=Image.new('RGBA', cr.size, (20,22,30,255)); bg.alpha_composite(cr); c=bg.convert('RGB'); sc=3; c=c.resize((c.width*sc, c.height*sc), Image.Resampling.NEAREST)
    tiles.append((eid,c,box))
H=max(t[1].height for t in tiles)+60; W=max(t[1].width for t in tiles)+40
sheet=Image.new('RGB',(W,H*len(tiles)),'#15161a'); d=ImageDraw.Draw(sheet); y=0
for eid,c,box in tiles:
    sheet.paste(c,(20,y+10)); d.text((20,y+c.height+18), f'{eid} top crop {box}', fill='white', font=font); y+=H
o=os.path.join(OUT,'_raw_rest5_top_edges.png'); sheet.save(o); print('saved',o,sheet.size)