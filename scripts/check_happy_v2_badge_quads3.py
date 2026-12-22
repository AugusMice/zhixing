import os
from PIL import Image, ImageDraw
ROOT = r'C:\Users\lenovo\Documents\deepseek-harness\zhixing-v08-workspace'
OUT = os.path.join(ROOT, 'public', 'assets', 'characters', 'v2_candidates', '04_zhouheng_actions_v1')
QUADS = {
 'happy_v2a': [(1328,1393),(1452,1406),(1434,1581),(1307,1564)],
 'happy_v2b': [(1353,1246),(1483,1261),(1464,1440),(1334,1422)],
}
for label, q in QUADS.items():
    im = Image.open(os.path.join(OUT, f'04_zhouheng_action_{label}.png')).convert('RGBA')
    xs = [p[0] for p in q]; ys = [p[1] for p in q]
    box = (min(xs)-25, min(ys)-25, max(xs)+25, max(ys)+25)
    cr = im.crop(box); bg = Image.new('RGBA', cr.size, (10,13,20,255)); bg.alpha_composite(cr); c = bg.convert('RGB')
    sc=4; c=c.resize((c.width*sc,c.height*sc), Image.Resampling.LANCZOS); d=ImageDraw.Draw(c)
    pts=[((x-box[0])*sc,(y-box[1])*sc) for x,y in q]; d.polygon(pts, outline=(0,255,0), width=3)
    for px,py in pts: d.ellipse([px-6,py-6,px+6,py+6], fill=(255,0,255))
    o=os.path.join(OUT, f'_badge_quad_check3_{label}.png'); c.save(o); print(o, c.size)