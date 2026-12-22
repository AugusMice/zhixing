import os
from PIL import Image, ImageDraw, ImageFont
RAW_DIR = 'public/assets/characters/v2_candidates/04_zhouheng_expressions_raw'
font = ImageFont.truetype('C:/Windows/Fonts/consolab.ttf', 22)
files = [('v2_prev', '04_zhouheng_expr_meme_dizzy_raw.png'), ('v3a_thin_spiral', '04_zhouheng_expr_meme_dizzy_v3a.png'), ('v3b_soft_swirl', '04_zhouheng_expr_meme_dizzy_v3b.png')]
W, H = 3 * 460 + 20, 480 + 360 + 30
canvas = Image.new('RGB', (W, H), (242, 239, 232))
d = ImageDraw.Draw(canvas)
for i, (lbl, fn) in enumerate(files):
    im = Image.open(os.path.join(RAW_DIR, fn)).convert('RGBA')
    gx = 10 + i * 460
    c1 = Image.new('RGBA', (440, 440), (246, 244, 238, 255))
    c1.alpha_composite(im.crop((380, 0, 1420, 1040)).resize((440, 440), Image.Resampling.LANCZOS), (0, 0))
    canvas.paste(c1.convert('RGB'), (gx, 34))
    d.text((gx+8, 6), lbl, fill=(35,40,50), font=font)
    c2 = Image.new('RGBA', (440, 330), (246, 244, 238, 255))
    c2.alpha_composite(im.crop((540, 500, 1260, 1040)).resize((440, 330), Image.Resampling.LANCZOS), (0, 0))
    canvas.paste(c2.convert('RGB'), (gx, 490))
out = os.path.join(RAW_DIR, '_dizzy_v3_compare.png')
canvas.save(out, quality=95)
