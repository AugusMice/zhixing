import os, json
import numpy as np
from PIL import Image, ImageDraw, ImageFont
ROOT = r'C:\Users\lenovo\Documents\deepseek-harness\zhixing-v08-workspace'
OUT = os.path.join(ROOT, 'public', 'assets', 'characters', 'v2_candidates', '04_zhouheng_actions_v1')
rep = json.load(open(os.path.join(OUT, 'rest5_finalize_report.json')))
font = ImageFont.truetype('C:/Windows/Fonts/msyh.ttc', 26)
specs = [
 ('serious','pointing hand',(200,280,720,780)),
 ('thinking','chin + stylus hands',(930,450,1900,1080)),
 ('meme_aru','left splayed hand',(520,600,1050,1120)),
 ('meme_aru','right splayed hand',(1450,750,2000,1280)),
 ('meme_derp','scratch-head hand',(720,100,1200,620)),
 ('meme_derp','folio hand',(1350,1200,1900,1750)),
 ('meme_dizzy','folio pinching hand',(280,1050,800,1550)),
 ('meme_dizzy','balance hand',(2250,100,2730,560)),
]
tiles=[]
for eid,label,(rx0,ry0,rx1,ry1) in specs:
    r = rep[eid]; sc = r['scale']; px,py = r['paste_xy']; pb = r['pre_bbox']
    fx0 = int(round(px + (rx0 - pb[0])*sc)); fy0 = int(round(py + (ry0 - pb[1])*sc))
    fx1 = int(round(px + (rx1 - pb[0])*sc)); fy1 = int(round(py + (ry1 - pb[1])*sc))
    fx0=max(0,fx0); fy0=max(0,fy0); fx1=min(2730,fx1); fy1=min(4096,fy1)
    im = Image.open(os.path.join(OUT, f'04_zhouheng_action_{eid}_v1.png')).convert('RGBA')
    bg = Image.new('RGBA', im.size, (246,244,238,255)); bg.alpha_composite(im); c = bg.convert('RGB').crop((fx0,fy0,fx1,fy1))
    th = 430; tw = max(1, int(round(c.width * th / c.height))); c = c.resize((tw, th), Image.Resampling.LANCZOS)
    tiles.append((f'{eid} - {label}', c))
row1 = tiles[:4]; row2 = tiles[4:]
W1 = sum(c.width for _,c in row1)+10*(len(row1)+1); W2 = sum(c.width for _,c in row2)+10*(len(row2)+1); W=max(W1,W2)
H = 2*(430+34+10)+10
sheet = Image.new('RGB',(W,H),'#111318'); d = ImageDraw.Draw(sheet)
for ri,row in enumerate([row1,row2]):
    x=10; y=10+ri*(430+44)
    for label,c in row:
        sheet.paste(c,(x,y)); d.text((x+4,y+432),label,fill='white',font=font); x += c.width+10
o = os.path.join(OUT,'_rest5_final_hands_sheet.png'); sheet.save(o); print(o, sheet.size)