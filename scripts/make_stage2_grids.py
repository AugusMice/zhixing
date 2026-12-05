from PIL import Image, ImageDraw, ImageFont
import os, json

DIR = 'public/assets/characters/stage2_candidates'
with open(os.path.join(DIR, 'manifest.json'), 'r', encoding='utf-8') as f:
    manifest = json.load(f)

# Load a Windows Chinese font
font = None
for fp in [
    'C:/Windows/Fonts/msyhbd.ttc',
    'C:/Windows/Fonts/msyh.ttc',
    'C:/Windows/Fonts/simhei.ttf',
]:
    if os.path.exists(fp):
        font = ImageFont.truetype(fp, 24)
        break
if font is None:
    font = ImageFont.load_default()

by_key = {item['fileKey']: item for item in manifest}

def make_grid(groups, out_name, cell_w=440, cell_h=660):
    # Each group is one column: row 0 = v1, row 1 = v2
    cols = len(groups)
    rows = 2
    hdr = 46
    pad = 12
    W = cols * (cell_w + pad) + pad
    H = rows * (cell_h + hdr + pad) + pad
    canvas = Image.new('RGB', (W, H), (14, 18, 28))
    draw = ImageDraw.Draw(canvas)

    for c, (cid, title) in enumerate(groups):
        for r, tag in enumerate(['v1', 'v2']):
            key = f'{cid}_{tag}'
            fpath = os.path.join(DIR, f'{key}.png')
            x0 = pad + c * (cell_w + pad)
            y0 = pad + r * (cell_h + hdr + pad)

            # Header bar
            draw.rectangle([x0, y0, x0 + cell_w, y0 + hdr], fill=(24, 30, 46))
            label = f'{title}  [{tag.upper()}]'
            draw.text((x0 + 14, y0 + 8), label, fill=(238, 240, 246), font=font)

            if os.path.exists(fpath):
                im = Image.open(fpath).convert('RGB')
                im = im.resize((cell_w, cell_h), Image.Resampling.LANCZOS)
                canvas.paste(im, (x0, y0 + hdr))

    out_path = os.path.join(DIR, out_name)
    canvas.save(out_path, quality=92)
    print('Saved:', out_path)

make_grid([
    ('01_shenyan', '01 语文·沈砚'),
    ('02_luwei', '02 数学·陆微'),
    ('03_jianglan', '03 地理·江岚'),
    ('04_zhouheng', '04 政治·周衡'),
], 'grid_part1_older.png', 420, 630)

make_grid([
    ('05_qinxian', '05 物理·秦弦(双子姐)'),
    ('06_suli', '06 化学·苏璃(双子妹)'),
    ('07_linyu', '07 英语·林语(黄)'),
], 'grid_part2_younger.png', 460, 690)
