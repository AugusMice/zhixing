import os
from PIL import Image
ROOT = r'C:\Users\lenovo\Documents\deepseek-harness\zhixing-v08-workspace'
OUT = os.path.join(ROOT, 'public', 'assets', 'characters', 'v2_candidates', '04_zhouheng_actions_v1')
for eid in ['serious','thinking','meme_aru','meme_derp','meme_dizzy']:
    im = Image.open(os.path.join(OUT, f'04_zhouheng_action_{eid}_v1.png')).convert('RGBA')
    bg = Image.new('RGBA', im.size, (246,244,238,255)); bg.alpha_composite(im)
    c = bg.convert('RGB').resize((1000,1500), Image.Resampling.LANCZOS)
    o=os.path.join(OUT, f'_raw_full_{eid}_light.png'); c.save(o); print(o)