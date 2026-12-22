import os, json
from PIL import Image, ImageDraw, ImageFont
import numpy as np
from scipy import ndimage
ROOT = r'C:\Users\lenovo\Documents\deepseek-harness\zhixing-v08-workspace'
OUT = os.path.join(ROOT, 'public', 'assets', 'characters', 'v2_candidates', '04_zhouheng_actions_v1')
ids = ['serious','thinking','meme_aru','meme_derp','meme_dizzy']
font = ImageFont.truetype('C:/Windows/Fonts/msyh.ttc', 34)
tiles=[]
for eid in ids:
    p = os.path.join(OUT, f'04_zhouheng_action_{eid}_v1.png')
    im = Image.open(p).convert('RGBA')
    a = np.array(im)[:,:,3]
    lab, n = ndimage.label(a > 8)
    sizes = np.bincount(lab.ravel())[1:]
    big = int((sizes >= 120).sum())
    ys, xs = np.where(a > 8)
    bbox = [int(xs.min()), int(ys.min()), int(xs.max()), int(ys.max())]
    print(eid, im.size, 'alpha>8 bbox', bbox, 'components>=120:', big, 'total comps:', n, 'largest:', sorted(sizes.tolist(), reverse=True)[:5])
    bg = Image.new('RGBA', im.size, (246,244,238,255)); bg.alpha_composite(im)
    th = 1050; tw = int(im.width * th / im.height)
    c = bg.convert('RGB').resize((tw, th), Image.Resampling.LANCZOS)
    tiles.append((eid, c))
W = sum(t[1].width for t in tiles) + 12*(len(tiles)+1); H = 1050 + 60 + 24
sheet = Image.new('RGB', (W, H), '#15161a'); d = ImageDraw.Draw(sheet)
x=12
for eid,c in tiles:
    sheet.paste(c, (x, 12)); d.text((x+8, 12+1050+6), eid, fill='white', font=font); x += c.width + 12
o = os.path.join(OUT, '_raw_rest5_preview_light.png'); sheet.save(o); print('saved', o, sheet.size)