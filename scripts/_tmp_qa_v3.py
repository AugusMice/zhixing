import numpy as np
from PIL import Image, ImageDraw, ImageFont
FINAL = 'public/assets/characters/final_v2/04_zhouheng'
EXPR = FINAL + '/expressions'
font = ImageFont.truetype('C:/Windows/Fonts/consolab.ttf', 22)
items = [('default', FINAL + '/upper_master_2048.png'), ('serious_fixed', EXPR + '/base_serious_upper_2048.png'), ('meme_aru_fixed', EXPR + '/base_meme_aru_upper_2048.png')]
W, H = 3*640 + 20, 700
canvas = Image.new('RGB', (W, H), (242,239,232))
d = ImageDraw.Draw(canvas)
for i, (lbl, p) in enumerate(items):
    im = Image.open(p).convert('RGBA')
    gx = 10 + i*640
    if 'meme_aru' in lbl:
        crop_box = (560, 520, 1240, 1020)
    else:
        crop_box = (380, 0, 1060, 500)
    t = Image.new('RGBA', (620, 440), (246,244,238,255))
    t.alpha_composite(im.crop(crop_box).resize((620,440), Image.Resampling.LANCZOS), (0,0))
    canvas.paste(t.convert('RGB'), (gx, 40))
    d.text((gx+6, 8), lbl, fill=(30,35,45), font=font)
# second row: 1:1 extreme zoom of meme_aru eyes from locked 2048
ar = Image.open(EXPR + '/base_meme_aru_upper_2048.png').convert('RGBA')
t2 = Image.new('RGBA', (1260, 220), (246,244,238,255))
t2.alpha_composite(ar.crop((700, 640, 1210, 950)).resize((630, 382), Image.Resampling.LANCZOS), (0, -80))
t2.alpha_composite(ar.crop((1060, 680, 1210, 860)).resize((300, 360), Image.Resampling.LANCZOS), (650, -70))
canvas.paste(t2.convert('RGB'), (10, 490))
canvas.save('public/assets/characters/v2_candidates/04_zhouheng_expressions_raw/_fix_serious_aru_v3_qa.png')
