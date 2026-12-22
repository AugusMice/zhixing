import os
from PIL import Image, ImageDraw
ROOT = r'C:\Users\lenovo\Documents\deepseek-harness\zhixing-v08-workspace'
OUT = os.path.join(ROOT, 'public', 'assets', 'characters', 'v2_candidates', '04_zhouheng_actions_v1')
QUADS = {
  'happy': ([(1400,1386),(1538,1396),(1523,1589),(1385,1580)], (1340,1330,1600,1650)),
  'shy': ([(1353,1059),(1476,1039),(1512,1221),(1381,1240)], (1300,990,1560,1290)),
}
for label,(quad,box) in QUADS.items():
    im = Image.open(os.path.join(OUT, f'04_zhouheng_action_{label}_v1.png')).convert('RGBA').crop(box)
    bg = Image.new('RGBA', im.size, (10,13,20,255)); bg.alpha_composite(im); c = bg.convert('RGB')
    sc = 4; c = c.resize((c.width*sc, c.height*sc), Image.Resampling.LANCZOS)
    d = ImageDraw.Draw(c)
    pts = [((x-box[0])*sc, (y-box[1])*sc) for x,y in quad]
    d.polygon(pts, outline=(0,255,0), width=2)
    for i,(x,y) in enumerate(pts): d.ellipse([x-5,y-5,x+5,y+5], fill=(255,0,255))
    out = os.path.join(OUT, f'_badge_quad_check_{label}.png'); c.save(out); print(out)