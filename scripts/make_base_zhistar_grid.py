from PIL import Image, ImageDraw, ImageFont
import os

DIR = 'public/assets/characters/base_v1_zhistar'
ITEMS = [
    ('01_shenyan_base.png', '01 语文·沈砚 [ZS-01]'),
    ('02_luwei_base.png', '02 数学·陆微 [ZS-02]'),
    ('03_jianglan_base.png', '03 地理·江岚 [ZS-07]'),
    ('04_zhouheng_base.png', '04 政治·周衡 [ZS-06]'),
    ('05_qinxian_base.png', '05 物理·秦弦 [ZS-04]'),
    ('06_suli_base.png', '06 化学·苏璃 [ZS-05]'),
    ('07_linyu_base.png', '07 英语·林语 [ZS-03]'),
]

font = None
for fp in ['C:/Windows/Fonts/msyhbd.ttc', 'C:/Windows/Fonts/msyh.ttc', 'C:/Windows/Fonts/simhei.ttf']:
    if os.path.exists(fp):
        font = ImageFont.truetype(fp, 24)
        break
if font is None:
    font = ImageFont.load_default()

# 1) 全员 7 人全身总览图（4+3 两行）
cell_w, cell_h, hdr, pad = 420, 630, 44, 12
W = 4 * cell_w + 5 * pad
H = 2 * (cell_h + hdr) + 3 * pad
canvas = Image.new('RGB', (W, H), (14, 18, 28))
draw = ImageDraw.Draw(canvas)

for idx, (fname, title) in enumerate(ITEMS):
    r = 0 if idx < 4 else 1
    c = idx if idx < 4 else idx - 4
    x0 = pad + c * (cell_w + pad)
    if r == 1:
        # 居中放 3 张
        x0 = pad + int((cell_w + pad) * 0.5) + c * (cell_w + pad)
    y0 = pad + r * (cell_h + hdr + pad)
    draw.rectangle([x0, y0, x0 + cell_w, y0 + hdr], fill=(24, 30, 46))
    draw.text((x0 + 12, y0 + 8), title, fill=(240, 242, 248), font=font)
    im = Image.open(os.path.join(DIR, fname)).convert('RGB').resize((cell_w, cell_h), Image.Resampling.LANCZOS)
    canvas.paste(im, (x0, y0 + hdr))

out_all = os.path.join(DIR, 'all7_zhistar_base_grid.png')
canvas.save(out_all, quality=92)
print('Saved:', out_all)

# 2) 上半身/工牌高清放大核验图（便于检查每个工牌上的 ZHISTAR 与配色）
crop_w, crop_h = 420, 420
H2 = 2 * (crop_h + hdr) + 3 * pad
canvas2 = Image.new('RGB', (W, H2), (14, 18, 28))
draw2 = ImageDraw.Draw(canvas2)

for idx, (fname, title) in enumerate(ITEMS):
    r = 0 if idx < 4 else 1
    c = idx if idx < 4 else idx - 4
    x0 = pad + c * (crop_w + pad)
    if r == 1:
        x0 = pad + int((crop_w + pad) * 0.5) + c * (crop_w + pad)
    y0 = pad + r * (crop_h + hdr + pad)
    draw2.rectangle([x0, y0, x0 + crop_w, y0 + hdr], fill=(24, 30, 46))
    draw2.text((x0 + 12, y0 + 8), title + ' 特写', fill=(240, 242, 248), font=font)
    im = Image.open(os.path.join(DIR, fname)).convert('RGB')
    # 裁取上半身含脸部和胸/臂工牌区域 (1024x1536 -> 取 x:[140..884], y:[80..824])
    box = (160, 120, 864, 824)
    cropped = im.crop(box).resize((crop_w, crop_h), Image.Resampling.LANCZOS)
    canvas2.paste(cropped, (x0, y0 + hdr))

out_zoom = os.path.join(DIR, 'all7_badge_closeup_grid.png')
canvas2.save(out_zoom, quality=92)
print('Saved:', out_zoom)
