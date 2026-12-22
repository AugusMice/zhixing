import os, sys, json
from PIL import Image
ROOT = r'C:\Users\lenovo\Documents\deepseek-harness\zhixing-v08-workspace'
SRC = os.path.join(ROOT, 'public', 'assets', 'characters', 'final_v2', '04_zhouheng', 'expressions', 'base_default.png')
OUT = os.path.join(ROOT, 'local_tests', 'zhouheng_wai_repro')
os.makedirs(OUT, exist_ok=True)
im = Image.open(SRC)
print('master', im.size, im.mode, flush=True)
if im.mode == 'RGBA':
    alpha = im.split()[3]
    bbox = alpha.getbbox()
    print('alpha bbox', bbox, flush=True)
    bg = Image.new('RGB', im.size, (255,255,255))
    bg.paste(im, mask=alpha)
    rgb = bg
else:
    rgb = im.convert('RGB')
# fit into 832x1216 with 24px margin
canvas = Image.new('RGB', (832, 1216), (255,255,255))
m = 24
r = min((832-2*m)/rgb.width, (1216-2*m)/rgb.height)
nw, nh = int(rgb.width*r), int(rgb.height*r)
res = rgb.resize((nw, nh), Image.LANCZOS)
canvas.paste(res, ((832-nw)//2, (1216-nh)//2))
ref_full = os.path.join(OUT, 'zz_zhouheng_ref_full_832x1216.png')
canvas.save(ref_full)
print('ref_full', ref_full, os.path.getsize(ref_full), flush=True)
# head/shoulder square ref for ipadapter if needed
w, h = rgb.size
crop = rgb.crop((int(w*0.18), 0, int(w*0.82), int(w*0.64)))
side = max(crop.size)
sq = Image.new('RGB', (side, side), (255,255,255)); sq.paste(crop, ((side-crop.width)//2, 0))
sq = sq.resize((1024, 1024), Image.LANCZOS)
ref_head = os.path.join(OUT, 'zz_zhouheng_ref_head_1024.png')
sq.save(ref_head)
print('ref_head', ref_head, os.path.getsize(ref_head), flush=True)