import os
from PIL import Image, ImageDraw, ImageFont

root = 'public/assets/characters/v2_candidates/04_zhouheng_playbook_v1'
files = [
    '04_zhouheng_P1_1hop_4K_arona_shell.png',
    '04_zhouheng_P2_1hop_4K_arona_sharp_lining.png',
    '04_zhouheng_P3_0hop_4K_native_playbook.png',
]

def find_char_bbox(im):
    alpha = im.getchannel('A')
    return alpha.getbbox() or (0, 0, im.width, im.height)

def make_4k_qa(fname):
    src = os.path.join(root, fname)
    im = Image.open(src).convert('RGBA')
    W, H = im.size
    bx0, by0, bx1, by1 = find_char_bbox(im)
    bw, bh = bx1 - bx0, by1 - by0
    cx = (bx0 + bx1) // 2

    canvas = Image.new('RGB', (1800, 1000), (14, 18, 26))
    draw = ImageDraw.Draw(canvas)
    try:
        font = ImageFont.truetype('C:/Windows/Fonts/consolab.ttf', 17)
    except Exception:
        font = ImageFont.load_default()

    # Panel 1: Dark full
    full_h = 940
    full_w = int(W * (full_h / H))
    small = im.resize((full_w, full_h), Image.Resampling.LANCZOS)
    dark_bg = Image.new('RGBA', (560, 1000), (10, 13, 20, 255))
    dark_bg.alpha_composite(small, ((560 - full_w)//2, 42))
    canvas.paste(dark_bg.convert('RGB'), (0, 0))
    draw.text((10, 10), f'DARK {fname} ({W}x{H})', fill=(235, 220, 195), font=font)

    # Panel 2: Light full
    light_bg = Image.new('RGBA', (560, 1000), (246, 244, 238, 255))
    light_bg.alpha_composite(small, ((560 - full_w)//2, 42))
    canvas.paste(light_bg.convert('RGB'), (570, 0))
    draw.text((582, 10), 'LIGHT #F6F4EE (Native Alpha)', fill=(40, 44, 52), font=font)

    # Panel 3 (top-right): Head / Eyes / Arona Two-Sided Hair Zoom
    hw = int(bh * 0.27)
    hh = int(hw * 0.75)
    hx0 = max(0, cx - hw // 2)
    hy0 = max(0, by0 - int(bh * 0.01))
    head_crop = im.crop((hx0, hy0, min(W, hx0 + hw), min(H, hy0 + hh)))
    head_fit = head_crop.resize((640, 480), Image.Resampling.LANCZOS)
    p3 = Image.new('RGBA', (660, 500), (12, 16, 24, 255))
    p3.alpha_composite(head_fit, (10, 18))
    canvas.paste(p3.convert('RGB'), (1140, 0))
    draw.text((1152, 3), '4K ZOOM: E4 5-STAR EYES + ARONA 2-SIDED HAIR', fill=(240, 205, 135), font=font)

    # Panel 4 (bottom-right): Right Hand / Stylus / Badge Zoom
    mw = int(bh * 0.27)
    mh = int(mw * 0.75)
    mx0 = max(0, cx - mw // 2)
    my0 = max(0, by0 + int(bh * 0.14))
    mid_crop = im.crop((mx0, my0, min(W, mx0 + mw), min(H, my0 + mh)))
    mid_fit = mid_crop.resize((640, 480), Image.Resampling.LANCZOS)
    p4 = Image.new('RGBA', (660, 500), (12, 16, 24, 255))
    p4.alpha_composite(mid_fit, (10, 18))
    canvas.paste(p4.convert('RGB'), (1140, 500))
    draw.text((1152, 503), '4K ZOOM: RIGHT HAND / STYLUS / ZHISTAR BADGE', fill=(240, 205, 135), font=font)

    out = os.path.join(root, fname.replace('.png', '_4kqa.png'))
    canvas.save(out)
    print('Saved 4K QA:', out, 'char_bbox=', (bx0, by0, bx1, by1))

for f in files:
    make_4k_qa(f)
