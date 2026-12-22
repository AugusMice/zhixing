import os
from PIL import Image
ROOT = r'C:\Users\lenovo\Documents\deepseek-harness\zhixing-v08-workspace'
OUT = os.path.join(ROOT, 'public', 'assets', 'characters', 'v2_candidates', '04_zhouheng_actions_v1')
for label in ['happy_v2a', 'happy_v2b']:
    p = os.path.join(OUT, f'04_zhouheng_action_{label}.png')
    im = Image.open(p).convert('RGBA')
    bg = Image.new('RGBA', im.size, (246,244,238,255)); bg.alpha_composite(im)
    # find head based on approximate area: crop 900..1850 x 300..1300
    c = bg.crop((950, 350, 1850, 1200)).convert('RGB')
    c = c.resize((1350, 1275), Image.Resampling.LANCZOS)
    o = os.path.join(OUT, f'_zoom_{label}_face.png'); c.save(o); print(o, c.size)
    # full preview thumb
    t = bg.convert('RGB'); t.thumbnail((900,1350), Image.Resampling.LANCZOS)
    o2 = os.path.join(OUT, f'_preview_{label}_light.png'); t.save(o2); print(o2, t.size)