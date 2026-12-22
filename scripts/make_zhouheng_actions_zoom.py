import os
from PIL import Image
ROOT = r'C:\Users\lenovo\Documents\deepseek-harness\zhixing-v08-workspace'
OUT = os.path.join(ROOT, 'public', 'assets', 'characters', 'v2_candidates', '04_zhouheng_actions_v1')
crops = [
  ('happy', 'upper', (0.10, 0.00, 0.90, 0.42)),
  ('happy', 'face', (0.30, 0.10, 0.70, 0.30)),
  ('happy', 'folio', (0.08, 0.01, 0.45, 0.20)),
  ('happy', 'badge_hand', (0.25, 0.26, 0.75, 0.48)),
  ('happy', 'boots', (0.25, 0.75, 0.80, 1.00)),
  ('shy', 'upper', (0.15, 0.00, 0.85, 0.42)),
  ('shy', 'face', (0.30, 0.05, 0.70, 0.28)),
  ('shy', 'badge_hand', (0.22, 0.22, 0.78, 0.46)),
  ('shy', 'boots', (0.25, 0.72, 0.80, 1.00)),
]
for key, name, (fx0, fy0, fx1, fy1) in crops:
    im = Image.open(os.path.join(OUT, f'04_zhouheng_action_{key}_v1.png')).convert('RGBA')
    W, H = im.size
    bg = Image.new('RGBA', (W, H), (18, 20, 26, 255))
    bg.alpha_composite(im)
    box = (int(W*fx0), int(H*fy0), int(W*fx1), int(H*fy1))
    c = bg.crop(box).convert('RGB')
    # scale to fit 1500 max side
    s = min(1.0, 1500 / max(c.size))
    if s < 1.0:
        c = c.resize((int(c.width*s), int(c.height*s)), Image.Resampling.LANCZOS)
    p = os.path.join(OUT, f'_zoom_{key}_{name}.png')
    c.save(p); print(p, c.size)