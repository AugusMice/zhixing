import os
from PIL import Image, ImageDraw, ImageFont
RAW_DIR = 'public/assets/characters/v2_candidates/04_zhouheng_expressions_raw'
EXPR_DIR = 'public/assets/characters/final_v2/04_zhouheng/expressions'
FINAL_DIR = 'public/assets/characters/final_v2/04_zhouheng'
ids = ['default', 'serious', 'meme_aru', 'meme_derp', 'meme_dizzy']
font = ImageFont.truetype('C:/Windows/Fonts/consolab.ttf', 20)
# 2 rows x 5 cols: Row 1 = locked crown+ahoge+face close-up (x=420..1360, y=0..1040 -> 360x398), Row 2 = super-zoom eyes+mouth (x=540..1260, y=500..1040 -> 360x270)
W, H = 5 * 370 + 20, 440 + 310 + 40
canvas = Image.new('RGB', (W, H), (242, 239, 232))
d = ImageDraw.Draw(canvas)
for i, eid in enumerate(ids):
    p = os.path.join(FINAL_DIR, 'upper_master_2048.png') if eid == 'default' else os.path.join(EXPR_DIR, f'base_{eid}_upper_2048.png')
    im = Image.open(p).convert('RGBA')
    gx = 10 + i * 370
    c1 = Image.new('RGBA', (360, 398), (246, 244, 238, 255))
    c1.alpha_composite(im.crop((420, 0, 1360, 1040)).resize((360, 398), Image.Resampling.LANCZOS), (0, 0))
    canvas.paste(c1.convert('RGB'), (gx, 36))
    d.rectangle([gx, 36, gx+360, 434], outline=(180,175,165), width=2)
    d.text((gx+8, 10), f'{eid} (crown+face)', fill=(35,40,50), font=font)
    c2 = Image.new('RGBA', (360, 270), (246, 244, 238, 255))
    c2.alpha_composite(im.crop((540, 500, 1260, 1040)).resize((360, 270), Image.Resampling.LANCZOS), (0, 0))
    canvas.paste(c2.convert('RGB'), (gx, 476))
    d.rectangle([gx, 476, gx+360, 746], outline=(180,175,165), width=2)
    d.text((gx+8, 450), f'{eid} (eyes zoom)', fill=(35,40,50), font=font)
    # Draw vertical red guide line at default ahoge root (x=760 in 2048 -> (760-420)/940*360 = 130px)
    d.line([(gx+130, 36), (gx+130, 145)], fill=(220, 50, 50), width=1)
out = os.path.join(RAW_DIR, '_fix4_zoom_qa.png')
canvas.save(out, quality=95)
print('Saved', out)
