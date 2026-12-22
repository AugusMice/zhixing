import os, numpy as np
from PIL import Image, ImageDraw, ImageFont
FINAL = 'public/assets/characters/final_v2/04_zhouheng'
EXPR = os.path.join(FINAL, 'expressions')
RAW = 'public/assets/characters/v2_candidates/04_zhouheng_expressions_raw'
font = ImageFont.truetype('C:/Windows/Fonts/consolab.ttf', 20)
# 1. Compare default vs serious ahoge region (x=350..1400, y=0..500) with pixel coordinate grid
m = Image.open(os.path.join(FINAL, 'upper_master_2048.png')).convert('RGBA')
s = Image.open(os.path.join(RAW, '04_zhouheng_expr_serious_raw.png')).convert('RGBA')
s_lock = Image.open(os.path.join(EXPR, 'base_serious_upper_2048.png')).convert('RGBA')
ar = Image.open(os.path.join(RAW, '04_zhouheng_expr_meme_aru_raw.png')).convert('RGBA')
ar_lock = Image.open(os.path.join(EXPR, 'base_meme_aru_upper_2048.png')).convert('RGBA')
W, H = 1800, 1000
canvas = Image.new('RGB', (W, H), (242, 239, 232))
d = ImageDraw.Draw(canvas)
crops = [
    ('default_crown', m, (350, 0, 1400, 450), (10, 30, 870, 370)),
    ('serious_RAW_crown', s, (350, 0, 1400, 450), (910, 30, 1770, 370)),
    ('serious_LOCK_crown', s_lock, (350, 0, 1400, 450), (10, 420, 870, 760)),
    ('serious_RAW_face', s, (480, 480, 1380, 1060), (910, 420, 1770, 760)),
    ('meme_aru_RAW_face', ar, (480, 480, 1380, 1060), (10, 810, 870, 990)),
    ('meme_aru_LOCK_face', ar_lock, (480, 480, 1380, 1060), (910, 810, 1770, 990)),
]
for lbl, im, box, dst in crops[:4]:
    x0,y0,x1,y1 = box
    dx0,dy0,dx1,dy1 = dst
    w,h = dx1-dx0, dy1-dy0
    c = Image.new('RGBA', (w,h), (246,244,238,255))
    c.alpha_composite(im.crop(box).resize((w,h), Image.Resampling.LANCZOS), (0,0))
    canvas.paste(c.convert('RGB'), (dx0, dy0))
    d.text((dx0+4, dy0-24), lbl, fill=(30,35,45), font=font)
# full face zoom for aru raw and lock
for lbl, im, box, dst in crops[4:]:
    dx0,dy0,dx1,dy1 = dst
    w,h = dx1-dx0, dy1-dy0
    # make taller area 820..1030 -> 210 high; just place 860x360? too tall; adjust canvas instead
canvas.save(os.path.join(RAW, '_serious_aru_diag.png'))
# separate aru face compare full zoom
c2 = Image.new('RGB', (1400, 700), (242,239,232))
d2 = ImageDraw.Draw(c2)
for i,(lbl,im) in enumerate([('meme_aru RAW', ar), ('meme_aru LOCK', ar_lock)]):
    cx = 10 + i*690
    t = Image.new('RGBA', (670, 520), (246,244,238,255))
    t.alpha_composite(im.crop((540,480,1260,1040)).resize((670,520), Image.Resampling.LANCZOS), (0,0))
    c2.paste(t.convert('RGB'), (cx, 40))
    d2.text((cx+6, 10), lbl, fill=(30,35,45), font=font)
c2.save(os.path.join(RAW, '_aru_face_zoom.png'))
print('saved')
