import os
from PIL import Image
ROOT = r'C:\Users\lenovo\Documents\deepseek-harness\zhixing-v08-workspace'
RES = os.path.join(ROOT, 'local_addon_test', 'results')
def load(n): return Image.open(os.path.join(RES, n))
orig = load('zztest_zhouheng_rgb.png') if os.path.exists(os.path.join(RES,'zztest_zhouheng_rgb.png')) else Image.open(os.path.join(ROOT,'local_addon_test','zztest_zhouheng_rgb.png'))
mask = load('birefnet_zztest_birefnet_mask_00001_.png').convert('RGB')
rgba = load('birefnet_zztest_birefnet_rgba_00001_.png')
print('rgba', rgba.size, rgba.mode)
if rgba.mode == 'RGBA':
    a = rgba.split()[3]
    hist = a.histogram(); tot = rgba.size[0]*rgba.size[1]
    print('alpha 0', hist[0]/tot, 'alpha 255', hist[255]/tot, 'mid', 1-(hist[0]+hist[255])/tot)
# composite cutout on green/magenta checker-ish solid
bg = Image.new('RGB', rgba.size, (40, 180, 120))
comp = Image.new('RGB', rgba.size, (40, 180, 120))
comp.paste(rgba, mask=rgba.split()[3] if rgba.mode=='RGBA' else None)
esr = load('esrgan_zztest_esrgan_x4_00001_.png').convert('RGB')
dw = load('dwpose_zztest_dwpose_00001_.png').convert('RGB')
cn = load('canny_zztest_canny_00001_.png').convert('RGB')
un = load('union_openpose_zztest_union_openpose_00001_.png').convert('RGB')
panels = [('input', orig), ('birefnet mask', mask), ('cutout on green', comp), ('esrgan x4', esr), ('DWPreprocessor', dw), ('canny', cn), ('union openpose gen', un)]
W = 420
thumbs = []
for name, im in panels:
    r = W / im.size[0]
    thumbs.append((name, im.resize((W, max(1, int(im.size[1]*r))), Image.LANCZOS)))
H = max(t.size[1] for _, t in thumbs)
cols = 4; rows = 2
sheet = Image.new('RGB', (cols*W, rows*H), (30,30,30))
from PIL import ImageDraw
d = ImageDraw.Draw(sheet)
for i, (name, t) in enumerate(thumbs):
    x = (i % cols) * W; y = (i // cols) * H
    sheet.paste(t, (x, y + 22))
    d.text((x + 6, y + 4), name, fill=(255,255,255))
out = os.path.join(RES, '_all_addons_qa.png')
sheet.save(out)
print('saved', out, sheet.size)