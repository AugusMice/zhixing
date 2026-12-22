import os, sys, json
import numpy as np
from PIL import Image, ImageDraw, ImageFont

ROOT = r'C:\Users\lenovo\Documents\deepseek-harness\zhixing-v08-workspace'
BASE = os.path.join(ROOT, 'public', 'assets', 'characters', 'final_v2', '04_zhouheng', 'base.png')
OUT = os.path.join(ROOT, 'public', 'assets', 'characters', 'v2_candidates', '04_zhouheng_poses_v1')
POSES = [
    ('base (lobby_idle)', BASE),
    ('pose_praise', os.path.join(OUT, '04_zhouheng_pose_praise_v1.png')),
    ('pose_guide', os.path.join(OUT, '04_zhouheng_pose_guide_v1.png')),
    ('pose_focus', os.path.join(OUT, '04_zhouheng_pose_focus_v1.png')),
]
FONT = 'C:/Windows/Fonts/arialbd.ttf'
try:
    fb = ImageFont.truetype(FONT, 24); fs = ImageFont.truetype(FONT, 20); fh = ImageFont.truetype(FONT, 32)
except Exception:
    fb = fs = fh = None

def alpha_bbox(im):
    if im.mode != 'RGBA': return None
    return im.split()[3].getbbox()

def premult_resize(im, size):
    arr = np.array(im.convert('RGBA'), dtype=np.float32)
    a = arr[:, :, 3:4] / 255.0
    pm = np.concatenate([arr[:, :, :3] * a, arr[:, :, 3:4]], axis=2)
    pim = Image.fromarray(np.clip(pm, 0, 255).astype(np.uint8), 'RGBA').resize(size, Image.Resampling.LANCZOS)
    p = np.array(pim, dtype=np.float32)
    pa = p[:, :, 3:4] / 255.0
    rgb = np.where(pa > 1e-4, p[:, :, :3] / np.maximum(pa, 1e-4), 0.0)
    return Image.fromarray(np.concatenate([np.clip(rgb, 0, 255), p[:, :, 3:4]], axis=2).astype(np.uint8), 'RGBA')

def bbox_metrics(im):
    a = np.array(im.split()[3]) if im.mode == 'RGBA' else None
    if a is None: return {}
    ys, xs = np.where(a > 8)
    return {'alpha_bbox': alpha_bbox(im), 'size': im.size, 'mode': im.mode,
            'alpha_nonzero_frac': float((a > 8).mean()),
            'alpha_partial_frac': float(((a > 8) & (a < 247)).mean()),
            'bottom_max_y': int(ys.max()) if len(ys) else None,
            'left_x': int(xs.min()) if len(xs) else None, 'right_x': int(xs.max()) if len(xs) else None}

loaded = []
for label, p in POSES:
    if not os.path.exists(p):
        print('MISSING', label, p); continue
    im = Image.open(p).convert('RGBA')
    print(label, json.dumps(bbox_metrics(im)))
    loaded.append((label, im))
if len(loaded) < 4:
    print('Not all 4 images present; QA sheets will be skipped.'); sys.exit(0)

# Full-body dark/light QA sheet: 4 columns x 2 rows
W, H = 620, 930
M, G, HEAD, CAP = 20, 14, 62, 40
cols, rows = 4, 2
sheet = Image.new('RGB', (M*2 + cols*W + (cols-1)*G, HEAD + M*2 + rows*(H+CAP) + (rows-1)*G), '#15161a')
d = ImageDraw.Draw(sheet)
d.text((M, 16), 'ZHOU HENG V2 — POSE MASTER QA (top: dark #0A0D14 / bottom: light #F6F4EE)', fill='white', font=fh)
for row, (bg, tag) in enumerate([((10, 13, 20), 'DARK #0A0D14'), ((246, 244, 238), 'LIGHT #F6F4EE')]):
    for col, (label, im) in enumerate(loaded):
        x = M + col*(W+G); y = HEAD + M + row*(H+CAP+G)
        tile = Image.new('RGBA', (W, H), bg + (255,))
        # fit full image in tile, keep aspect
        r = min(W / im.width, H / im.height)
        nw, nh = max(1, int(im.width*r)), max(1, int(im.height*r))
        ri = premult_resize(im, (nw, nh))
        tile.alpha_composite(ri, ((W-nw)//2, (H-nh)//2))
        sheet.paste(tile.convert('RGB'), (x, y))
        txt = f'{label}  [{tag}]'
        d.text((x+4, y+H+6), txt, fill='white' if row == 0 else '#20242e', font=fb)
out = os.path.join(OUT, '_poses_qa_dark_light.png'); sheet.save(out); print('saved', out)

# Detail QA: for each pose, a 640x640 crop around the head/badge (upper 45% center) and around hands/prop (center 45%-78%)
for kind, yr in [('upper', (0.0, 0.46)), ('hands', (0.28, 0.76))]:
    tw = 640; th = 640; head = 56
    sheet = Image.new('RGB', (M*2 + cols*tw + (cols-1)*G, head + M*2 + th + 40), '#15161a')
    d = ImageDraw.Draw(sheet)
    d.text((M, 14), f'ZHOU HENG V2 — POSE DETAIL QA ({kind}: head/badge or hands/prop)', fill='white', font=fh)
    for col, (label, im) in enumerate(loaded):
        arr = np.array(im); a = arr[:, :, 3]
        ys, xs = np.where(a > 8)
        if len(xs) == 0: continue
        x0, x1, y0, y1 = int(xs.min()), int(xs.max()), int(ys.min()), int(ys.max())
        cw, ch = x1-x0, y1-y0
        cx = (x0 + x1)//2; cy = y0 + int(ch*(yr[0]+yr[1])/2)
        half = int(max(cw*0.42, ch*(yr[1]-yr[0])*0.5))
        box = (max(0, cx-half), max(0, cy-half), min(im.width, cx+half), min(im.height, cy+half))
        crop = im.crop(box)
        bg = Image.new('RGBA', (tw, th), (10, 13, 20, 255))
        r = min(tw / crop.width, th / crop.height)
        nw, nh = max(1, int(crop.width*r)), max(1, int(crop.height*r))
        rc = premult_resize(crop, (nw, nh))
        bg.alpha_composite(rc, ((tw-nw)//2, (th-nh)//2))
        x = M + col*(tw+G); y = head + M
        sheet.paste(bg.convert('RGB'), (x, y)); d.text((x+4, y+th+6), label, fill='white', font=fb)
    out = os.path.join(OUT, f'_poses_qa_detail_{kind}.png'); sheet.save(out); print('saved', out)