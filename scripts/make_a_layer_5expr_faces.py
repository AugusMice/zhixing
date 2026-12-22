import os
from PIL import Image, ImageDraw, ImageFont
ROOT = r'C:\Users\lenovo\Documents\deepseek-harness\zhixing-v08-workspace'
EXPR = os.path.join(ROOT, 'public', 'assets', 'characters', 'final_v2', '04_zhouheng', 'expressions')
OUT = os.path.join(ROOT, 'public', 'assets', 'characters', 'v2_candidates', '04_zhouheng_actions_v1')
ids = ['serious','thinking','meme_aru','meme_derp','meme_dizzy']
font = ImageFont.truetype('C:/Windows/Fonts/msyh.ttc', 30)
tiles=[]
for eid in ids:
    im = Image.open(os.path.join(EXPR, f'base_{eid}.png')).convert('RGBA')
    bg = Image.new('RGBA', im.size, (246,244,238,255)); bg.alpha_composite(im)
    # face box approx: x 950..1800, y 480..1350 (scale consistent with expression body)
    c = bg.crop((900, 60, 1900, 1160)).convert('RGB').resize((540,540), Image.Resampling.LANCZOS)
    tiles.append((eid, c))
W = 5*540 + 6*12; H = 540 + 30 + 60 + 12
sheet = Image.new('RGB', (W, H), '#15161a'); d = ImageDraw.Draw(sheet)
for i,(eid,c) in enumerate(tiles):
    x = 12 + i*(540+12); sheet.paste(c, (x, 12)); d.text((x+6, 12+540+8), eid, fill='white', font=font)
o = os.path.join(OUT, '_ref_a_layer_5expr_faces.png'); sheet.save(o); print(o, sheet.size)