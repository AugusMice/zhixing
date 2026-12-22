import numpy as np
from PIL import Image, ImageDraw, ImageFont

root = 'public/assets/characters/v2_candidates/04_zhouheng_sheet_4k'
sA = Image.open(f'{root}/04_zhouheng_sheet_v2_A_clean_orthographic.png').convert('RGB')
sC = Image.open(f'{root}/04_zhouheng_sheet_v2_C_anatomy_locked.png').convert('RGB')

bA = (3113, 126, 4020, 995)
bC = (3078, 131, 4015, 932)

# Extract clean interior of A's EYE DETAIL (inside border) and paste into C's EYE DETAIL interior
pad = 4
a_in = sA.crop((bA[0]+pad, bA[1]+pad, bA[2]-pad, bA[3]-pad))
c_w = (bC[2]-pad) - (bC[0]+pad)
c_h = (bC[3]-pad) - (bC[1]+pad)
a_resized = a_in.resize((c_w, c_h), Image.Resampling.LANCZOS)

# In C, locate the EXACT 'EYE DETAIL' angled gray pill polygon by checking gray-neutral pixels (R~G~B and value around 90..140) OR white letters inside it
arrC = np.array(sC)
pill = arrC[bC[1]+2:bC[1]+90, bC[0]+2:bC[0]+420]
# Sample the gray pill color at (y=20, x=20)
bg_col = pill[20, 20].astype(np.float32)
print('Pill gray color:', bg_col)
# Mask pixels close to pill gray OR white text surrounded by pill gray
dist_gray = np.linalg.norm(pill.astype(np.float32) - bg_col, axis=2)
is_pill = dist_gray < 28
# Find rightmost pixel of pill on each row y=4..75
rows = []
for y in range(pill.shape[0]):
    xs = np.where(is_pill[y])[0]
    if len(xs) > 50:
        rows.append((y, int(xs.min()), int(xs.max())))
print('Pill top/bot rows:', rows[0], rows[-1], 'count:', len(rows))

# Build exact polygon mask for the pill (from top-left corner down to bottom row, slanted right edge)
y_top, _, x_right_top = rows[0]
y_bot, _, x_right_bot = rows[-1]
out = sC.copy()
out.paste(a_resized, (bC[0]+pad, bC[1]+pad))

# Copy ONLY the exact pill polygon from sC using row-by-row exact rightmost pill boundary!
out_arr = np.array(out)
for y, xmin, xmax in rows:
    gy = bC[1] + 2 + y
    gx0 = bC[0] + 2
    gx1 = bC[0] + 2 + xmax + 1
    out_arr[gy, gx0:gx1] = arrC[gy, gx0:gx1]
# Also fill top 2px border if needed
out = Image.fromarray(out_arr)

final_path = f'{root}/04_zhouheng_sheet_v2_FINAL_4k.png'
out.save(final_path, optimize=True)

# Copy finalized 4K sheet into final_v2/04_zhouheng/sheet.png as well (keep preview clean)
canvas = Image.new('RGB', (1800, 1620), (14, 18, 26))
canvas.paste(out.resize((1800, 1200), Image.Resampling.LANCZOS), (0, 0))
d = ImageDraw.Draw(canvas)
f = ImageFont.truetype('C:/Windows/Fonts/consolab.ttf', 18)
c1 = out.crop((150, 180, 1150, 1250)); c1.thumbnail((580, 380), Image.Resampling.LANCZOS)
canvas.paste(c1, (10+(580-c1.width)//2, 1230))
d.text((14, 1205), 'ZOOM 1: FRONT HEAD / SMILE / BADGE', fill=(240, 210, 145), font=f)
c2 = out.crop((1850, 180, 3050, 1950)); c2.thumbnail((580, 380), Image.Resampling.LANCZOS)
canvas.paste(c2, (610+(580-c2.width)//2, 1230))
d.text((614, 1205), 'ZOOM 2: BACK VIEW (RIGHT STRAP+POUCH)', fill=(240, 210, 145), font=f)
c3 = out.crop((bC[0]-10, bC[1]-10, bC[2]+10, bC[3]+10)); c3.thumbnail((580, 380), Image.Resampling.LANCZOS)
canvas.paste(c3, (1210+(580-c3.width)//2, 1230))
d.text((1214, 1205), 'ZOOM 3: CLEAN EYE DETAIL (5-PT STAR + ==)', fill=(240, 210, 145), font=f)
qa_path = f'{root}/04_zhouheng_sheet_v2_FINAL_4k_qa.png'
canvas.save(qa_path, quality=95)
print('Updated cleanly:', final_path)
