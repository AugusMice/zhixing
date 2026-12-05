from PIL import Image, ImageDraw, ImageFont
import os

DIR = 'public/assets/badges'
items = [
    ('badge_A_optical_glass.png', '方案 A · 星盘透明光学卡'),
    ('badge_B_obsidian_brass.png', '方案 B · 深空黑金仪器铭牌'),
    ('badge_C_cloud_white.png', '方案 C · 云雾白极简学院观测证'),
    ('badge_D_dual_system.png', '方案 D · 几何双件套（挂牌+礼服胸徽）'),
]

font = None
for fp in ['C:/Windows/Fonts/msyhbd.ttc', 'C:/Windows/Fonts/msyh.ttc', 'C:/Windows/Fonts/simhei.ttf']:
    if os.path.exists(fp):
        font = ImageFont.truetype(fp, 24)
        break
if font is None:
    font = ImageFont.load_default()

cell = 560
hdr = 48
pad = 14
W = 2 * cell + 3 * pad
H = 2 * (cell + hdr) + 3 * pad
canvas = Image.new('RGB', (W, H), (14, 18, 28))
draw = ImageDraw.Draw(canvas)

for idx, (fname, title) in enumerate(items):
    r, c = idx // 2, idx % 2
    x0 = pad + c * (cell + pad)
    y0 = pad + r * (cell + hdr + pad)
    draw.rectangle([x0, y0, x0 + cell, y0 + hdr], fill=(24, 30, 46))
    draw.text((x0 + 16, y0 + 9), title, fill=(240, 242, 248), font=font)
    im = Image.open(os.path.join(DIR, fname)).convert('RGB').resize((cell, cell), Image.Resampling.LANCZOS)
    canvas.paste(im, (x0, y0 + hdr))

out = os.path.join(DIR, 'badge_comparison_grid.png')
canvas.save(out, quality=92)
print('Saved:', out)
