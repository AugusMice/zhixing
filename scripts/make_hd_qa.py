import os
from PIL import Image, ImageDraw, ImageFont

root = 'public/assets/characters/v2_candidates/04_zhouheng_hd_r3'
files = ['04_zhouheng_R3_HD_1_vibrant_chestnut.png', '04_zhouheng_R3_HD_2_crimson_inner_glow.png']

def make_hd_qa(fname):
    src = os.path.join(root, fname)
    im = Image.open(src).convert('RGBA')
    W, H = im.size
    # Build a crisp 1800x1000 QA sheet: Dark full | Light full | 1:1 Face+Eyes crop | 1:1 Hand+Badge crop
    canvas = Image.new('RGB', (1800, 1000), (14, 18, 26))
    draw = ImageDraw.Draw(canvas)
    try:
        font = ImageFont.truetype('C:/Windows/Fonts/consolab.ttf', 18)
    except Exception:
        font = ImageFont.load_default()

    # Panel 1: Dark full (0..560)
    full_h = 940
    full_w = int(W * (full_h / H))
    small = im.resize((full_w, full_h), Image.Resampling.LANCZOS)
    dark_bg = Image.new('RGBA', (560, 1000), (10, 13, 20, 255))
    dark_bg.alpha_composite(small, ((560 - full_w)//2, 40))
    canvas.paste(dark_bg.convert('RGB'), (0, 0))
    draw.text((12, 10), f'DARK #0A0D14  {fname} ({W}x{H})', fill=(235, 220, 195), font=font)

    # Panel 2: Light full (570..1130)
    light_bg = Image.new('RGBA', (560, 1000), (246, 244, 238, 255))
    light_bg.alpha_composite(small, ((560 - full_w)//2, 40))
    canvas.paste(light_bg.convert('RGB'), (570, 0))
    draw.text((582, 10), 'LIGHT #F6F4EE (Native Alpha)', fill=(40, 44, 52), font=font)

    # Panel 3 (top-right): 1:1 HD Face & Eyes Zoom (1140..1800, 0..500)
    # Crop around head in 2048x3072: x=620..1420, y=60..660
    head_crop = im.crop((620, 60, 1420, 660))
    head_fit = head_crop.resize((640, 480), Image.Resampling.LANCZOS)
    p3 = Image.new('RGBA', (660, 500), (12, 16, 24, 255))
    p3.alpha_composite(head_fit, (10, 18))
    canvas.paste(p3.convert('RGB'), (1140, 0))
    draw.text((1152, 4), 'HD ZOOM: EYES (E4 5-STAR) & HAIR TIPS', fill=(240, 205, 135), font=font)

    # Panel 4 (bottom-right): 1:1 HD Hand + Stylus + Badge Zoom (1140..1800, 500..1000)
    hand_crop = im.crop((620, 480, 1420, 1080))
    hand_fit = hand_crop.resize((640, 480), Image.Resampling.LANCZOS)
    p4 = Image.new('RGBA', (660, 500), (12, 16, 24, 255))
    p4.alpha_composite(hand_fit, (10, 18))
    canvas.paste(p4.convert('RGB'), (1140, 500))
    draw.text((1152, 504), 'HD ZOOM: RIGHT HAND / STYLUS / BADGE', fill=(240, 205, 135), font=font)

    out = os.path.join(root, fname.replace('.png', '_hdqa.png'))
    canvas.save(out)
    print('Saved HD QA:', out)

for f in files:
    make_hd_qa(f)
