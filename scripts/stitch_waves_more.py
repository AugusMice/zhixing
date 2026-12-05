from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

OUT = Path('public/assets/_galleries')
OUT.mkdir(parents=True, exist_ok=True)

def get_font(size):
    for p in ['C:/Windows/Fonts/msyhbd.ttc', 'C:/Windows/Fonts/msyh.ttc', 'C:/Windows/Fonts/simhei.ttf']:
        if Path(p).exists():
            return ImageFont.truetype(p, size)
    return ImageFont.load_default()

def make_grid(title, items, cell_w, cell_h, cols, out_name):
    rows = (len(items) + cols - 1) // cols
    pad = 14
    header_h = 52
    label_h = 30
    W = cols * cell_w + (cols + 1) * pad
    H = header_h + rows * (cell_h + label_h) + (rows + 1) * pad
    canvas = Image.new('RGB', (W, H), (242, 244, 248))
    draw = ImageDraw.Draw(canvas)
    f_title = get_font(24)
    f_lbl = get_font(16)
    draw.text((pad, 13), title, fill=(24, 30, 44), font=f_title)
    for idx, (label, path) in enumerate(items):
        r, c = divmod(idx, cols)
        x = pad + c * (cell_w + pad)
        y = header_h + pad + r * (cell_h + label_h + pad)
        draw.rectangle([x, y, x + cell_w, y + cell_h + label_h], fill=(255, 255, 255), outline=(210, 216, 226))
        p = Path(path)
        if p.exists():
            im = Image.open(p).convert('RGB')
            im.thumbnail((cell_w - 6, cell_h - 6), Image.Resampling.LANCZOS)
            canvas.paste(im, (x + (cell_w - im.width) // 2, y + (cell_h - im.height) // 2))
        draw.text((x + 8, y + cell_h + 5), label, fill=(35, 42, 58), font=f_lbl)
    out_path = OUT / out_name
    canvas.save(out_path, quality=90)
    print('Saved', out_path)

chars = [
    ('01_shenyan', '01 沈砚'),
    ('02_luwei', '02 陆微'),
    ('03_jianglan', '03 江岚'),
    ('04_zhouheng', '04 周衡'),
    ('05_qinxian', '05 秦弦'),
    ('06_suli', '06 苏璃'),
    ('07_linyu', '07 林语'),
]
F = Path('public/assets/characters/final')

# 5. New character poses: focus(7) + rest(7) + cheer chibi(7) -> 7 cols x 3 rows!
pose_items = []
for slot, tag in [('pose_focus.png', '专注态'), ('pose_rest.png', '休憩态'), ('chibi_cheer.png', '欢呼Q版')]:
    for cid, lbl in chars:
        pose_items.append((f'{lbl}·{tag}', F / cid / slot))
make_grid('全员扩展立绘与Q版 (21张)：专注演算态 / 泊驿港休憩态 / 欢呼Q版', pose_items, 260, 260, 7, '05_poses_focus_rest_cheer.jpg')

# 6. Cards + Ships + Reserved seats (08 bio, 09 history)
misc_items = [
    ('语文·韵律卡面', 'public/assets/cards/card_chinese_rhythm.png'),
    ('数学·晶格卡面', 'public/assets/cards/card_math_lattice.png'),
    ('英语·声波卡面', 'public/assets/cards/card_english_wave.png'),
    ('物理·场域卡面', 'public/assets/cards/card_physics_field.png'),
    ('化学·键链卡面', 'public/assets/cards/card_chemistry_chain.png'),
    ('政治·均衡卡面', 'public/assets/cards/card_politics_balance.png'),
    ('地理·等高卡面', 'public/assets/cards/card_geography_contour.png'),
    ('通用·3费超频卡面', 'public/assets/cards/card_overclock_3cost.png'),
    ('我方旗舰·知星号', 'public/assets/ships/ship_zhistar_flagship.png'),
    ('勘探球形探测器', 'public/assets/ships/ship_probe_drone.png'),
    ('预留ZS-08·生物', 'public/assets/characters/extra/08_biology_base.png'),
    ('预留ZS-09·历史', 'public/assets/characters/extra/09_history_base.png'),
]
make_grid('学科技能卡面(8) + 舰船探测器(2) + 生物/历史预留角色(2)', misc_items, 360, 360, 4, '06_cards_ships_reserved.jpg')
