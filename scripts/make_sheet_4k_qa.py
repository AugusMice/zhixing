import os
from PIL import Image, ImageDraw, ImageFont

root = 'public/assets/characters/v2_candidates/04_zhouheng_sheet_4k'
files = ['04_zhouheng_sheet_v2_A_clean_orthographic.png', '04_zhouheng_sheet_v2_B_studio_blueprint.png']

for fname in files:
    im = Image.open(os.path.join(root, fname)).convert('RGB')
    W, H = im.size
    # Build a 1800x1200 preview: top half = full sheet scaled (1800x1200? let's make 1800x1100: top 1200x800? No: top full sheet 1620x1080, or separate full + detail strip)
    # Let's make a clean 1800x1600 inspection sheet: top (1800x1200) full sheet + bottom (1800x400) 3 zoom crops (Front Head/Badge, Back, Right Callout)
    canvas = Image.new('RGB', (1800, 1620), (14, 18, 26))
    full = im.resize((1800, 1200), Image.Resampling.LANCZOS)
    canvas.paste(full, (0, 0))
    draw = ImageDraw.Draw(canvas)
    try:
        font = ImageFont.truetype('C:/Windows/Fonts/consolab.ttf', 18)
    except Exception:
        font = ImageFont.load_default()
    # Crop 1: Front head & chest badge (x=150..1150, y=150..1200)
    c1 = im.crop((150, 180, 1150, 1250))
    c1.thumbnail((580, 380), Image.Resampling.LANCZOS)
    canvas.paste(c1, (10 + (580 - c1.width)//2, 1230))
    draw.text((14, 1205), 'ZOOM 1: FRONT HEAD / EYES / BADGE', fill=(240, 210, 145), font=font)
    # Crop 2: Back & Side check (x=1850..3050, y=180..1800)
    c2 = im.crop((1850, 180, 3050, 1600))
    c2.thumbnail((580, 380), Image.Resampling.LANCZOS)
    canvas.paste(c2, (610 + (580 - c2.width)//2, 1230))
    draw.text((614, 1205), 'ZOOM 2: BACK VIEW CAPELET / SKIRT', fill=(240, 210, 145), font=font)
    # Crop 3: Right Callouts (x=2950..4096, y=150..2550)
    c3 = im.crop((2950, 150, 4096, 2550))
    c3.thumbnail((580, 380), Image.Resampling.LANCZOS)
    canvas.paste(c3, (1210 + (580 - c3.width)//2, 1230))
    draw.text((1214, 1205), 'ZOOM 3: RIGHT CALLOUTS / PROPS', fill=(240, 210, 145), font=font)
    out = os.path.join(root, fname.replace('.png', '_qa.png'))
    canvas.save(out, quality=95)
    print('Saved:', out)
