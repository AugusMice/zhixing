import os
from PIL import Image, ImageDraw, ImageFont

root = 'public/assets/characters/v2_candidates/04_zhouheng_modules'

def make_grid(items, cols, cell_w, cell_h, out_path, title_color=(245, 240, 232)):
    rows = (len(items) + cols - 1) // cols
    pad = 20
    label_h = 44
    W = cols * cell_w + (cols + 1) * pad
    H = rows * (cell_h + label_h) + (rows + 1) * pad
    canvas = Image.new('RGB', (W, H), (16, 20, 29))
    draw = ImageDraw.Draw(canvas)
    try:
        font = ImageFont.truetype('C:/Windows/Fonts/consolab.ttf', 22)
    except Exception:
        font = ImageFont.load_default()
    for idx, (label, fpath) in enumerate(items):
        r = idx // cols
        c = idx % cols
        x = pad + c * (cell_w + pad)
        y = pad + r * (cell_h + label_h + pad)
        draw.rectangle([x, y, x + cell_w, y + label_h], fill=(28, 34, 48))
        draw.text((x + 12, y + 10), label, fill=title_color, font=font)
        img = Image.open(fpath).convert('RGB')
        img.thumbnail((cell_w, cell_h), Image.Resampling.LANCZOS)
        ix = x + (cell_w - img.width) // 2
        iy = y + label_h + (cell_h - img.height) // 2
        canvas.paste(img, (ix, iy))
    canvas.save(out_path, quality=92)
    print('Saved:', out_path, canvas.size)

make_grid([
    ('E1: Diamond + Astrolabe', f'{root}/eyes/E1_diamond_astrolabe.png'),
    ('E2: Dual-Balance Dots', f'{root}/eyes/E2_dual_balance_dots.png'),
    ('E3: BA Concentric Terracotta', f'{root}/eyes/E3_ba_concentric_terracotta.png'),
    ('E4: Gold 5-Pointed Star', f'{root}/eyes/E4_pentagram_gold_refined.png'),
    ('E5: Crimson-Gold 5-Star', f'{root}/eyes/E5_pentagram_crimson_spark.png'),
    ('E6: 5-Star + Astrolabe Orbit', f'{root}/eyes/E6_pentagram_astrolabe_fusion.png'),
], 3, 520, 520, f'{root}/grid_eyes_6.png')

make_grid([
    ('H1: Long Side Locks + Fine Braid', f'{root}/hair/H1_sidebraid_longlocks.png'),
    ('H2: Terracotta Inner Ear-Dye', f'{root}/hair/H2_terracotta_inner_dye.png'),
    ('H3: Asym Half-Up Side Twist', f'{root}/hair/H3_halfup_side_twists.png'),
    ('H4: 2-Tier Cheek-Cut Flipped Bob', f'{root}/hair/H4_hime_layered_flip.png'),
], 2, 620, 620, f'{root}/grid_hair_4.png')

make_grid([
    ('L1: Thigh Strap + Scale Socks + 2Tone', f'{root}/legs/L1_thighring_scaleticks_twotone.png'),
    ('L2: Modest Honor Socks + Brass Boots', f'{root}/legs/L2_modest_brass_buckle_boots.png'),
    ('L3: BA Asym Socks + 2Tone Boots', f'{root}/legs/L3_asym_socks_lively.png'),
    ('L4: Sheer Tights + Lace-Up Boots', f'{root}/legs/L4_sheer_tights_white_accent_boots.png'),
], 4, 420, 630, f'{root}/grid_legs_4.png')
