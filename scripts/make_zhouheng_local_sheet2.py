import os
from PIL import Image, ImageDraw, ImageFont
ROOT = r'C:\Users\lenovo\Documents\deepseek-harness\zhixing-v08-workspace'
OUT = os.path.join(ROOT, 'local_tests', 'zhouheng_wai_repro')
for n in ['zz_zhouheng_ref_full_832x1216.png','zhouheng_wai_d025.png','zhouheng_wai_d035.png','zhouheng_wai_d045.png','zhouheng_wai_d035_hires.png','zhouheng_wai_ipadapter_head_080.png']:
    im = Image.open(os.path.join(OUT, n)); print(n, im.size, im.mode)
items = [('REF (cloud V2 master)', 'zz_zhouheng_ref_full_832x1216.png'),
         ('img2img d0.25', 'zhouheng_wai_d025.png'),
         ('img2img d0.35', 'zhouheng_wai_d035.png'),
         ('img2img d0.45', 'zhouheng_wai_d045.png'),
         ('img2img d0.35 + hires', 'zhouheng_wai_d035_hires.png'),
         ('IP-Adapter head ref 0.80 (text2img)', 'zhouheng_wai_ipadapter_head_080.png')]
W, H = 520, 760
M, G, HEAD, CAP = 18, 12, 58, 36
cols, rows = 3, 2
sheet = Image.new('RGB', (M*2 + cols*W + (cols-1)*G, HEAD + M*2 + rows*(H+CAP) + (rows-1)*G), '#1b1b1f')
d = ImageDraw.Draw(sheet)
try:
    fb = ImageFont.truetype('C:/Windows/Fonts/arialbd.ttf', 22); fh = ImageFont.truetype('C:/Windows/Fonts/arialbd.ttf', 26)
except Exception:
    fb = fh = None
d.text((M, 14), 'ZHOU HENG V2: local WAI v14 reference reproduction vs IP-Adapter (seed 20261241)', fill='white', font=fh)
for i, (lab, fn) in enumerate(items):
    r, c = divmod(i, cols); x = M + c*(W+G); y = HEAD + M + r*(H+CAP+G)
    im = Image.open(os.path.join(OUT, fn)).convert('RGB'); im.thumbnail((W, H), Image.Resampling.LANCZOS)
    tile = Image.new('RGB', (W, H), '#f4f4f6'); tile.paste(im, ((W-im.width)//2, (H-im.height)//2))
    sheet.paste(tile, (x, y)); d.text((x+4, y+H+4), lab, fill='white', font=fb)
out = os.path.join(OUT, 'contact_sheet_extra.png'); sheet.save(out); print(out, sheet.size)
# crop comparison: face+upper body of ref vs hires, normalized to same display height
ref = Image.open(os.path.join(OUT, 'zz_zhouheng_ref_full_832x1216.png')).convert('RGB')
hire = Image.open(os.path.join(OUT, 'zhouheng_wai_d035_hires.png')).convert('RGB')
# crop upper 55% width central
def crop_upper(im, frac_h=0.52):
    w, h = im.size; return im.crop((int(w*0.15), int(h*0.02), int(w*0.85), int(h*frac_h)))
ca, cb = crop_upper(ref), crop_upper(hire)
th = 900
ca = ca.resize((int(ca.width*th/ca.height), th), Image.Resampling.LANCZOS); cb = cb.resize((int(cb.width*th/cb.height), th), Image.Resampling.LANCZOS)
cs = Image.new('RGB', (ca.width + cb.width + 60, th + 110), '#1b1b1f'); dd = ImageDraw.Draw(cs)
cs.paste(ca, (20, 70)); cs.paste(cb, (40 + ca.width, 70))
dd.text((20, 14), 'REF upper body', fill='white', font=fh); dd.text((40 + ca.width, 14), 'd0.35 + hires upper body', fill='white', font=fh)
out2 = os.path.join(OUT, 'contact_sheet_hires_zoom.png'); cs.save(out2); print(out2, cs.size)