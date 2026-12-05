from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT = Path('public/assets/characters/final')
OUT = ROOT / '_previews'
OUT.mkdir(parents=True, exist_ok=True)

CHARS = [
    ('01_shenyan', '01 沈砚 (语文 ZS-01)'),
    ('02_luwei', '02 陆微 (数学 ZS-02)'),
    ('03_jianglan', '03 江岚 (地理 ZS-07)'),
    ('04_zhouheng', '04 周衡 (政治 ZS-06)'),
    ('05_qinxian', '05 秦弦 (物理 ZS-04)'),
    ('06_suli', '06 苏璃 (化学 ZS-05)'),
    ('07_linyu', '07 林语 (英语 ZS-03)'),
]

def get_font(size):
    for p in [
        'C:/Windows/Fonts/msyhbd.ttc',
        'C:/Windows/Fonts/msyh.ttc',
        'C:/Windows/Fonts/simhei.ttf',
    ]:
        if Path(p).exists():
            return ImageFont.truetype(p, size)
    return ImageFont.load_default()

def make_grid(title, items, cell_w, cell_h, cols, out_name):
    rows = (len(items) + cols - 1) // cols
    pad = 16
    header_h = 54
    label_h = 34
    W = cols * cell_w + (cols + 1) * pad
    H = header_h + rows * (cell_h + label_h) + (rows + 1) * pad
    canvas = Image.new('RGB', (W, H), (242, 244, 248))
    draw = ImageDraw.Draw(canvas)
    f_title = get_font(26)
    f_lbl = get_font(18)
    draw.text((pad, 14), title, fill=(24, 30, 44), font=f_title)

    for idx, (label, path) in enumerate(items):
        r, c = divmod(idx, cols)
        x = pad + c * (cell_w + pad)
        y = header_h + pad + r * (cell_h + label_h + pad)
        draw.rectangle([x, y, x + cell_w, y + cell_h + label_h], fill=(255, 255, 255), outline=(210, 216, 226))
        if path.exists():
            im = Image.open(path).convert('RGB')
            im.thumbnail((cell_w - 8, cell_h - 8), Image.Resampling.LANCZOS)
            ox = x + (cell_w - im.width) // 2
            oy = y + (cell_h - im.height) // 2
            canvas.paste(im, (ox, oy))
        else:
            draw.text((x + 20, y + cell_h // 2 - 12), 'MISSING (quota)', fill=(180, 70, 70), font=f_lbl)
        draw.text((x + 10, y + cell_h + 6), label, fill=(35, 42, 58), font=f_lbl)

    out_path = OUT / out_name
    canvas.save(out_path, quality=92)
    print('Saved', out_path)

make_grid(
    'T2 赞许态 (pose_praise) — 7/7 完成',
    [(lbl, ROOT / cid / 'pose_praise.png') for cid, lbl in CHARS],
    420, 420, 4, 'grid_T2_praise.jpg'
)
make_grid(
    'T3 纠偏思索态 (pose_guide) — 7/7 完成',
    [(lbl, ROOT / cid / 'pose_guide.png') for cid, lbl in CHARS],
    420, 420, 4, 'grid_T3_guide.jpg'
)
ult_items = [(lbl + ' Cut-in', ROOT / cid / 'pose_ult.png') for cid, lbl in CHARS[:6]]
ult_items.append(('01 沈砚 Q版小人 (T5)', ROOT / '01_shenyan' / 'chibi_idle.png'))
make_grid(
    'T4 高能 Cut-in (6/7) + T5 Q版首张 (沈砚)',
    ult_items,
    540, 360, 3, 'grid_T4_ult_and_chibi.jpg'
)
