import os
from PIL import Image, ImageDraw, ImageFont
ROOT = r'C:\Users\lenovo\Documents\deepseek-harness\zhixing-v08-workspace'
OUT = os.path.join(ROOT, 'public', 'assets', 'characters', 'v2_candidates', '04_zhouheng_actions_v1')
ids = ['serious','thinking','meme_aru','meme_derp','meme_dizzy']
font = ImageFont.truetype('C:/Windows/Fonts/msyh.ttc', 32)
tiles=[]
for eid in ids:
    im = Image.open(os.path.join(OUT, f'04_zhouheng_action_{eid}_v1.png')).convert('RGBA')
    bg = Image.new('RGBA', im.size, (246,244,238,255)); bg.alpha_composite(im)
    c = bg.convert('RGB').crop((500, 0, 2200, 1700)).resize((680,680), Image.Resampling.LANCZOS)
    tiles.append((eid,c))
sheet = Image.new('RGB', (5*680 + 6*10, 680+30+50), '#15161a'); d = ImageDraw.Draw(sheet)
for i,(eid,c) in enumerate(tiles):
    x=10+i*690; sheet.paste(c,(x,10)); d.text((x+8,10+680+4), eid, fill='white', font=font)
o=os.path.join(OUT,'_raw_rest5_face_sheet.png'); sheet.save(o); print(o, sheet.size)