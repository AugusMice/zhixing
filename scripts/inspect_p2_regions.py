from PIL import Image, ImageDraw, ImageFont

src = 'public/assets/characters/v2_candidates/04_zhouheng_playbook_v1/04_zhouheng_P2_1hop_4K_arona_sharp_lining.png'
im = Image.open(src).convert('RGBA')
W, H = im.size
print('P2 size:', W, H, 'alpha bbox:', im.getchannel('A').getbbox())

crop = im.crop((600, 0, 2100, 1800))
bg = Image.new('RGBA', crop.size, (18, 22, 32, 255))
bg.alpha_composite(crop)
draw = ImageDraw.Draw(bg)
try:
    font = ImageFont.truetype('C:/Windows/Fonts/consolab.ttf', 22)
except Exception:
    font = ImageFont.load_default()

for x in range(0, 1500, 100):
    gx = 600 + x
    draw.line([(x, 0), (x, 1800)], fill=(80, 180, 255, 110), width=1)
    draw.text((x + 4, 8), str(gx), fill=(255, 230, 120), font=font)
for y in range(0, 1800, 100):
    draw.line([(0, y), (1500, y)], fill=(80, 180, 255, 110), width=1)
    draw.text((8, y + 4), str(y), fill=(255, 230, 120), font=font)

out = 'public/assets/characters/v2_candidates/04_zhouheng_playbook_v1/P2_upper_grid.png'
bg.convert('RGB').resize((1000, 1200), Image.Resampling.LANCZOS).save(out)
print('Saved:', out)

# Also save tight 1:1 crop of badge & left hand to inspect exact pixels
badge_crop = im.crop((1250, 950, 1650, 1450))
bg2 = Image.new('RGBA', badge_crop.size, (18, 22, 32, 255))
bg2.alpha_composite(badge_crop)
d2 = ImageDraw.Draw(bg2)
for x in range(0, 400, 50):
    d2.line([(x, 0), (x, 500)], fill=(80, 180, 255, 100), width=1)
    d2.text((x + 2, 4), str(1250 + x), fill=(255, 230, 120))
for y in range(0, 500, 50):
    d2.line([(0, y), (400, y)], fill=(80, 180, 255, 100), width=1)
    d2.text((4, y + 2), str(950 + y), fill=(255, 230, 120))
bg2.convert('RGB').save('public/assets/characters/v2_candidates/04_zhouheng_playbook_v1/P2_badge_grid.png')
