import os
from PIL import Image, ImageDraw, ImageFont
ROOT = r'C:\Users\lenovo\Documents\deepseek-harness\zhixing-v08-workspace'
OUT = os.path.join(ROOT, 'public', 'assets', 'characters', 'v2_candidates', '04_zhouheng_actions_v1')
font = ImageFont.truetype('C:/Windows/Fonts/arialbd.ttf', 13)
PROBES = {'happy_v2a': (1270, 1370, 1500, 1620), 'happy_v2b': (1300, 1220, 1530, 1470)}
for label, box in PROBES.items():
    im = Image.open(os.path.join(OUT, f'04_zhouheng_action_{label}.png')).convert('RGBA').crop(box)
    bg = Image.new('RGBA', im.size, (10,13,20,255)); bg.alpha_composite(im); c = bg.convert('RGB')
    sc = 4; c = c.resize((c.width*sc, c.height*sc), Image.Resampling.LANCZOS)
    d = ImageDraw.Draw(c)
    for gx in range(((box[0]+24)//25)*25, box[2], 25):
        xx=(gx-box[0])*sc; d.line([(xx,0),(xx,c.height)], fill=(0,255,255), width=1); d.text((xx+2,2), str(gx), fill=(255,255,0), font=font)
    for gy in range(((box[1]+24)//25)*25, box[3], 25):
        yy=(gy-box[1])*sc; d.line([(0,yy),(c.width,yy)], fill=(0,255,255), width=1); d.text((2,yy+2), str(gy), fill=(255,255,0), font=font)
    o = os.path.join(OUT, f'_badge_probe2_{label}.png'); c.save(o); print(o, c.size)