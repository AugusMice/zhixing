import os
from PIL import Image
ROOT = r'C:\Users\lenovo\Documents\deepseek-harness\zhixing-v08-workspace'
OUT = os.path.join(ROOT, 'public', 'assets', 'characters', 'v2_candidates', '04_zhouheng_actions_v1')
crops = [
  ('happy','badge_fixed',(1340,1330,1600,1650)),
  ('shy','badge_fixed',(1300,990,1560,1290)),
  ('happy','right_hand',(2050,700,2730,1750)),
  ('shy','boots',(700,2950,2050,4096)),
]
for key,name,box in crops:
    im = Image.open(os.path.join(OUT, f'04_zhouheng_action_{key}_v1.png')).convert('RGBA')
    W,H = im.size; box = (max(0,box[0]),max(0,box[1]),min(W,box[2]),min(H,box[3]))
    bg = Image.new('RGBA', im.size, (18,20,26,255)); bg.alpha_composite(im)
    c = bg.crop(box).convert('RGB')
    s = min(3.0, 1500 / max(c.size))
    if s > 1.0: c = c.resize((int(c.width*s), int(c.height*s)), Image.Resampling.LANCZOS)
    p = os.path.join(OUT, f'_zoom_{key}_{name}.png'); c.save(p); print(p, c.size)