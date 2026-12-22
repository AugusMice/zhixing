import os, json
import numpy as np
from PIL import Image, ImageDraw, ImageFont
ROOT = r'C:\Users\lenovo\Documents\deepseek-harness\zhixing-v08-workspace'
BASE = os.path.join(ROOT, 'public', 'assets', 'characters', 'final_v2', '04_zhouheng', 'base.png')
OUT = os.path.join(ROOT, 'public', 'assets', 'characters', 'v2_candidates', '04_zhouheng_actions_v1')
ITEMS = [('base (idle)', BASE), ('happy: STAR-LEAP CHEER', os.path.join(OUT, '04_zhouheng_action_happy_v1.png')), ('shy: FOLIO PEEK-A-BOO', os.path.join(OUT, '04_zhouheng_action_shy_v1.png'))]
FONT = 'C:/Windows/Fonts/msyh.ttc'
try:
    fb = ImageFont.truetype(FONT, 32); fh = ImageFont.truetype(FONT, 40)
except Exception:
    fb = fh = None
def premult_resize(im, size):
    arr = np.array(im.convert('RGBA'), dtype=np.float32)
    a = arr[:, :, 3:4] / 255.0
    pm = np.concatenate([arr[:, :, :3] * a, arr[:, :, 3:4]], axis=2)
    pim = Image.fromarray(np.clip(pm, 0, 255).astype(np.uint8), 'RGBA').resize(size, Image.Resampling.LANCZOS)
    p = np.array(pim, dtype=np.float32); pa = p[:, :, 3:4] / 255.0
    rgb = np.where(pa > 1e-4, p[:, :, :3] / np.maximum(pa, 1e-4), 0.0)
    return Image.fromarray(np.concatenate([np.clip(rgb, 0, 255), p[:, :, 3:4]], axis=2).astype(np.uint8), 'RGBA')
loaded = [(lab, Image.open(p).convert('RGBA')) for lab, p in ITEMS]
W, H = 660, 990
M, G, HEAD, CAP = 20, 16, 84, 52
cols, rows = 3, 2
sheet = Image.new('RGB', (M*2 + cols*W + (cols-1)*G, HEAD + M + rows*(H+CAP) + (rows-1)*G), '#15161a')
d = ImageDraw.Draw(sheet)
d.text((M, 20), 'ZHOU HENG V2 — ACTION PILOT QA (top dark #0A0D14 / bottom light #F6F4EE)', fill='white', font=fh)
for row, (bg, tag) in enumerate([((10, 13, 20), 'DARK'), ((246, 244, 238), 'LIGHT')]):
    for col, (lab, im) in enumerate(loaded):
        x = M + col*(W+G); y = HEAD + M + row*(H+CAP+G)
        tile = Image.new('RGBA', (W, H), bg + (255,))
        r = min(W / im.width, H / im.height)
        nw, nh = max(1, int(im.width*r)), max(1, int(im.height*r))
        ri = premult_resize(im, (nw, nh))
        tile.alpha_composite(ri, ((W-nw)//2, (H-nh)//2))
        sheet.paste(tile.convert('RGB'), (x, y))
        d.text((x+4, y+H+8), f'{lab} [{tag}]', fill='white' if row == 0 else '#20242e', font=fb)
out = os.path.join(OUT, '_actions_qa_dark_light.png'); sheet.save(out); print('saved', out)
for lab, im in loaded[1:]:
    key = 'happy' if 'happy' in lab else 'shy'
    for bgname, bg in [('dark', (10, 13, 20)), ('light', (246, 244, 238))]:
        tile = Image.new('RGBA', (1000, 1500), bg + (255,))
        r = min(1000 / im.width, 1500 / im.height)
        nw, nh = max(1, int(im.width*r)), max(1, int(im.height*r))
        tile.alpha_composite(premult_resize(im, (nw, nh)), ((1000-nw)//2, (1500-nh)//2))
        p = os.path.join(OUT, f'_preview_{key}_{bgname}.png'); tile.convert('RGB').save(p); print('saved', p)