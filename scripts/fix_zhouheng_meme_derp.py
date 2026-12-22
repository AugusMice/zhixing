import os
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter

RAW_DIR = 'public/assets/characters/v2_candidates/04_zhouheng_expressions_raw'
FINAL_DIR = 'public/assets/characters/final_v2/04_zhouheng'
EXPR_OUT = os.path.join(FINAL_DIR, 'expressions')

base_4k = Image.open(os.path.join(FINAL_DIR, 'base.png')).convert('RGBA')
master_2k = Image.open(os.path.join(FINAL_DIR, 'upper_master_2048.png')).convert('RGBA')
m_arr = np.array(master_2k, dtype=np.float32)
X0, Y0, SIZE = 760, 0, 1200

# Fix meme_derp specifically: align using ONLY the bangs+hairpins+cheeks frame (y=260..980), NO is_master_bangs iris leak!
raw_im = Image.open(os.path.join(RAW_DIR, '04_zhouheng_expr_meme_derp_raw.png')).convert('RGBA')

# Test full face_poly (same as other 6 expressions) after exact head-only alignment
ref_lum = m_arr[:, :, :3].mean(axis=2) * (m_arr[:, :, 3] / 255.0)
w = np.zeros((2048, 2048), dtype=np.bool_)
w[250:1050, 420:1420] = True
w[540:980, 640:1220] = False  # exclude eyes/mouth

best = (1e18, 1.0, 0, 0)
r4, w4 = ref_lum[::4, ::4], w[::4, ::4]
for sc in [0.97, 0.985, 1.0, 1.015, 1.03]:
    nw, nh = int(round(2048 * sc)), int(round(2048 * sc))
    scaled = raw_im.resize((nw, nh), Image.Resampling.LANCZOS)
    tmp = Image.new('RGBA', (2048, 2048), (0, 0, 0, 0))
    tmp.paste(scaled, ((2048 - nw)//2, (2048 - nh)//2))
    arr = np.array(tmp, dtype=np.float32)
    s4 = (arr[:,:,:3].mean(axis=2) * (arr[:,:,3]/255.0))[::4, ::4]
    for dy in range(4, 24, 1):
        for dx in range(-4, 12, 1):
            sy0, sy1 = max(0, dy), s4.shape[0] + min(0, dy)
            sx0, sx1 = max(0, dx), s4.shape[1] + min(0, dx)
            ry0, ry1 = max(0, -dy), r4.shape[0] + min(0, -dy)
            rx0, rx1 = max(0, -dx), r4.shape[1] + min(0, -dx)
            mw = w4[ry0:ry1, rx0:rx1]
            err = np.mean(np.abs(s4[sy0:sy1, sx0:sx1][mw] - r4[ry0:ry1, rx0:rx1][mw]))
            if err < best[0]:
                best = (err, sc, dx*4, dy*4)

print('meme_derp head-only best:', best)
_, sc, dx, dy = best
nw, nh = int(round(2048 * sc)), int(round(2048 * sc))
scaled = raw_im.resize((nw, nh), Image.Resampling.LANCZOS)
tmp = Image.new('RGBA', (2048, 2048), (0, 0, 0, 0))
tmp.paste(scaled, ((2048 - nw)//2 - dx, (2048 - nh)//2 - dy))
a_arr = np.array(tmp, dtype=np.float32)

# Clean sky + standard face mask (NO iris color leak!)
sky2 = Image.new('L', (2048, 2048), 0)
ImageDraw.Draw(sky2).polygon([
    (200, 0), (1450, 0), (1450, 120),
    (1150, 110), (1024, 96), (896, 86), (785, 102),
    (745, 128), (685, 138), (610, 172), (555, 212), (512, 260),
    (420, 260), (200, 260)
], fill=255)
sky_mask = np.array(sky2.filter(ImageFilter.GaussianBlur(radius=3)), dtype=np.float32) / 255.0

face = Image.new('L', (2048, 2048), 0)
ImageDraw.Draw(face).polygon([
    (640, 520), (1070, 505),
    (1175, 550), (1245, 635),
    (1240, 800), (1175, 915),
    (1045, 998), (930, 1002),
    (835, 955), (705, 880),
    (600, 775), (600, 620)
], fill=255)
face_mask = np.array(face.filter(ImageFilter.GaussianBlur(radius=8)), dtype=np.float32) / 255.0
use_mask = np.clip(np.maximum(sky_mask, face_mask), 0.0, 1.0)

m3 = use_mask[:, :, None]
ab = m_arr[:, :, 3:4] / 255.0
ap = a_arr[:, :, 3:4] / 255.0
ao = ab * (1.0 - m3) + ap * m3
ro = np.where(ao > 1e-4, (m_arr[:,:,:3]*ab*(1.0-m3) + a_arr[:,:,:3]*ap*m3)/np.maximum(ao, 1e-4), 0.0)
locked_2k = Image.fromarray(np.concatenate([np.clip(ro, 0, 255), np.clip(ao*255.0, 0, 255)], axis=2).astype(np.uint8), 'RGBA')
locked_2k.save(os.path.join(EXPR_OUT, 'base_meme_derp_upper_2048.png'))

# Stitch onto 4K base.png (bit-exact below y=640!)
p_1200 = locked_2k.resize((SIZE, SIZE), Image.Resampling.LANCZOS)
stitched = base_4k.copy()
m_1200 = np.array(Image.fromarray((use_mask * 255).astype(np.uint8)).resize((SIZE, SIZE), Image.Resampling.BILINEAR), dtype=np.float32) / 255.0
b_sub = np.array(base_4k.crop((X0, Y0, X0 + SIZE, Y0 + SIZE)), dtype=np.float32)
p_sub = np.array(p_1200, dtype=np.float32)
sm3 = m_1200[:, :, None]
a_b2 = b_sub[:, :, 3:4] / 255.0
a_p2 = p_sub[:, :, 3:4] / 255.0
a_o2 = a_b2 * (1.0 - sm3) + a_p2 * sm3
r_o2 = np.where(a_o2 > 1e-4, (b_sub[:,:,:3]*a_b2*(1.0-sm3) + p_sub[:,:,:3]*a_p2*sm3)/np.maximum(a_o2, 1e-4), 0.0)
out_sub = np.where(sm3 > 1e-4, np.concatenate([np.clip(r_o2, 0, 255), np.clip(a_o2*255.0, 0, 255)], axis=2), b_sub).astype(np.uint8)
stitched.paste(Image.fromarray(out_sub, 'RGBA'), (X0, Y0))
stitched.save(os.path.join(EXPR_OUT, 'base_meme_derp.png'))

# Rebuild official expr_grid.png (dark + light) from saved base_*_upper_2048.png!
IDS = ['default', 'happy', 'thinking', 'serious', 'shy', 'meme_aru', 'meme_derp', 'meme_dizzy']
LABELS = {
    'default': '1. default (MASTER)',
    'happy': '2. happy (JOY SMILE)',
    'thinking': '3. thinking (ANALYZE)',
    'serious': '4. serious (DEBATE)',
    'shy': '5. shy (BLUSH STEAM)',
    'meme_aru': '6. meme_aru (ARU SHOCK ?)',
    'meme_derp': '7. meme_derp (DOT DERP)',
    'meme_dizzy': '8. meme_dizzy (SWIRL @_@)',
}
tiles = {eid: Image.open(os.path.join(EXPR_OUT, f'base_{eid}_upper_2048.png')).convert('RGBA') for eid in IDS}

def make_grid(bg_rgba, title_tag, out_path, text_rgb):
    W, H = 1920, 1060
    tw, th = 460, 490
    canvas = Image.new('RGB', (W, H), bg_rgba[:3])
    d = ImageDraw.Draw(canvas)
    font = ImageFont.truetype('C:/Windows/Fonts/consolab.ttf', 20)
    title_font = ImageFont.truetype('C:/Windows/Fonts/consolab.ttf', 24)
    d.text((20, 12), f'ZHISTAR ZS-06 ZHOU HENG V2 — 8 LOCKED EXPRESSIONS ({title_tag})', fill=text_rgb, font=title_font)
    card_bg = (16, 20, 30, 255) if bg_rgba[0] < 50 else (246, 244, 238, 255)
    border_col = (68, 76, 96) if bg_rgba[0] < 50 else (200, 195, 185)
    for idx, eid in enumerate(IDS):
        row, col = idx // 4, idx % 4
        gx = 20 + col * (tw + 14)
        gy = 52 + row * (th + 14)
        card = Image.new('RGBA', (tw, th), card_bg)
        im_c = tiles[eid].crop((240, 0, 1760, 1520)).resize((440, 440), Image.Resampling.LANCZOS)
        card.alpha_composite(im_c, (10, 42))
        canvas.paste(card.convert('RGB'), (gx, gy))
        d.rectangle([gx, gy, gx+tw, gy+th], outline=border_col, width=2)
        lbl_col = (240, 210, 145) if (bg_rgba[0] < 50 and idx < 5) else ((255, 135, 120) if bg_rgba[0] < 50 else ((45, 50, 62) if idx < 5 else (196, 72, 58)))
        d.text((gx+12, gy+10), LABELS[eid], fill=lbl_col, font=font)
    canvas.save(out_path, quality=95)
    print('Saved:', out_path)

make_grid((10, 13, 20, 255), 'OFFICIAL EXPRESSION SHEET · DARK', os.path.join(FINAL_DIR, 'expr_grid.png'), (240, 210, 145))
make_grid((238, 235, 228, 255), 'OFFICIAL EXPRESSION SHEET · LIGHT', os.path.join(RAW_DIR, '04_zhouheng_8expr_final_light.png'), (40, 44, 52))

# Verify 0-drift on base_meme_derp.png
a0 = np.array(base_4k)[640:, :, :]
a1 = np.array(Image.open(os.path.join(EXPR_OUT, 'base_meme_derp.png')))[640:, :, :]
print('meme_derp ZERO-DRIFT CHECK (y=640..4096 max pixel diff):', int(np.max(np.abs(a0.astype(int) - a1.astype(int)))))
