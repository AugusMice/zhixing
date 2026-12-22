import os
from PIL import Image, ImageDraw, ImageFont
ROOT = r'C:\Users\lenovo\Documents\deepseek-harness\zhixing-v08-workspace'
OUT = os.path.join(ROOT, 'local_tests', 'zhouheng_wai_repro')
items = [('REF', os.path.join(OUT, 'zz_zhouheng_ref_full_832x1216.png'))]
for n, lab in [('d025','img2img d0.25'), ('d035','img2img d0.35'), ('d045','img2img d0.45'), ('d060','img2img d0.60'), ('d075','img2img d0.75')]:
    items.append((lab, os.path.join(OUT, f'zhouheng_wai_{n}.png')))
W, H = 520, 760
cols, rows = 3, 2
M, G, HEAD, CAP = 18, 12, 58, 36
sheet = Image.new('RGB', (M*2 + cols*W + (cols-1)*G, HEAD + M*2 + rows*(H+CAP) + (rows-1)*G), '#1b1b1f')
d = ImageDraw.Draw(sheet)
try:
    fb = ImageFont.truetype('C:/Windows/Fonts/arialbd.ttf', 22)
    fh = ImageFont.truetype('C:/Windows/Fonts/arialbd.ttf', 26)
except Exception:
    fb = fh = None
d.text((M, 14), 'ZHOU HENG V2 -> LOCAL WAI v14 img2img sweep (832x1216, seed 20261241)', fill='white', font=fh)
for i, (lab, p) in enumerate(items):
    r, c = divmod(i, cols)
    x = M + c*(W+G); y = HEAD + M + r*(H+CAP+G)
    im = Image.open(p).convert('RGB'); im.thumbnail((W, H), Image.Resampling.LANCZOS)
    tile = Image.new('RGB', (W, H), '#f4f4f6'); tile.paste(im, ((W-im.width)//2, (H-im.height)//2))
    sheet.paste(tile, (x, y)); d.text((x+4, y+H+4), lab, fill='white', font=fb)
out = os.path.join(OUT, 'contact_sheet_denoise.png')
sheet.save(out)
print(out, sheet.size)