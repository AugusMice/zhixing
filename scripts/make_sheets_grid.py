from PIL import Image, ImageDraw, ImageFont
import os

DIR = 'public/assets/characters/stage3_sheets'

font = None
for fp in ['C:/Windows/Fonts/msyhbd.ttc', 'C:/Windows/Fonts/msyh.ttc', 'C:/Windows/Fonts/simhei.ttf']:
    if os.path.exists(fp):
        font = ImageFont.truetype(fp, 24)
        break
if font is None:
    font = ImageFont.load_default()

def build_grid(items, out_name):
    # 2 cols x 2 rows (or 2x2 with 3 items) -> each cell 780x520
    cols = 2
    rows = (len(items) + 1) // 2
    cw, ch, hdr, pad = 780, 520, 44, 14
    W = cols * cw + (cols + 1) * pad
    H = rows * (ch + hdr) + (rows + 1) * pad
    canvas = Image.new('RGB', (W, H), (14, 18, 28))
    draw = ImageDraw.Draw(canvas)
    for idx, (fname, title) in enumerate(items):
        r, c = idx // cols, idx % cols
        x0 = pad + c * (cw + pad)
        y0 = pad + r * (ch + hdr + pad)
        draw.rectangle([x0, y0, x0 + cw, y0 + hdr], fill=(24, 30, 46))
        draw.text((x0 + 14, y0 + 8), title, fill=(240, 242, 248), font=font)
        im = Image.open(os.path.join(DIR, fname)).convert('RGB').resize((cw, ch), Image.Resampling.LANCZOS)
        canvas.paste(im, (x0, y0 + hdr))
    out = os.path.join(DIR, out_name)
    canvas.save(out, quality=92)
    print('Saved:', out)

build_grid([
    ('01_shenyan_sheet.png', '01 语文·沈砚 [ZS-01] 三视图'),
    ('02_luwei_sheet.png', '02 数学·陆微 [ZS-02] 三视图'),
    ('03_jianglan_sheet.png', '03 地理·江岚 [ZS-07] 三视图'),
    ('04_zhouheng_sheet.png', '04 政治·周衡 [ZS-06] 三视图'),
], 'sheets_grid_part1.png')

build_grid([
    ('05_qinxian_sheet.png', '05 物理·秦弦 [ZS-04] 三视图'),
    ('06_suli_sheet.png', '06 化学·苏璃 [ZS-05] 三视图'),
    ('07_linyu_sheet.png', '07 英语·林语 [ZS-03] 三视图'),
], 'sheets_grid_part2.png')
