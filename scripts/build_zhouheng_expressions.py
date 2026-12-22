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

# Inspect raw happy & meme_derp directly in the face region to verify whether the smudge came from raw or mask blend
h_raw = Image.open(os.path.join(RAW_DIR, '04_zhouheng_expr_happy_raw.png')).convert('RGBA')
d_raw = Image.open(os.path.join(RAW_DIR, '04_zhouheng_expr_meme_derp_raw.png')).convert('RGBA')

# Better alignment: include optional micro-scale (0.97..1.03) when anchor_err > 12 (e.g. meme_derp shifted down by 48px!)
def align_transform(raw_im, ref_arr):
    ref_lum = ref_arr[:, :, :3].mean(axis=2) * (ref_arr[:, :, 3] / 255.0)
    # Anchor specifically on head outline: hair sides, bangs top, hairpins, jaw & neck (y=280..1250, x=380..1500, excluding inner face y=530..980 x=660..1220)
    w = np.zeros((2048, 2048), dtype=np.bool_)
    w[260:1250, 380:1500] = True
    w[530:980, 660:1220] = False
    r4, w4 = ref_lum[::4, ::4], w[::4, ::4]

    def eval_img(im):
        arr = np.array(im, dtype=np.float32)
        s_lum = arr[:, :, :3].mean(axis=2) * (arr[:, :, 3] / 255.0)
        s4 = s_lum[::4, ::4]
        best = (1e18, 0, 0)
        for dy in range(-20, 21, 2):
            for dx in range(-14, 15, 2):
                sy0, sy1 = max(0, dy), s4.shape[0] + min(0, dy)
                sx0, sx1 = max(0, dx), s4.shape[1] + min(0, dx)
                ry0, ry1 = max(0, -dy), r4.shape[0] + min(0, -dy)
                rx0, rx1 = max(0, -dx), r4.shape[1] + min(0, -dx)
                mw = w4[ry0:ry1, rx0:rx1]
                err = np.mean(np.abs(s4[sy0:sy1, sx0:sx1][mw] - r4[ry0:ry1, rx0:rx1][mw]))
                if err < best[0]:
                    best = (err, dx*4, dy*4)
        return best

    # First try scale=1.0
    err0, dx0, dy0 = eval_img(raw_im)
    best_scale, best_err, best_dx, best_dy = 1.0, err0, dx0, dy0
    if err0 > 9.0:
        for sc in [0.97, 0.985, 1.015, 1.03, 1.045]:
            nw, nh = int(round(2048 * sc)), int(round(2048 * sc))
            scaled = raw_im.resize((nw, nh), Image.Resampling.LANCZOS)
            tmp = Image.new('RGBA', (2048, 2048), (0, 0, 0, 0))
            tmp.paste(scaled, ((2048 - nw)//2, (2048 - nh)//2))
            e, dx, dy = eval_img(tmp)
            if e < best_err:
                best_scale, best_err, best_dx, best_dy = sc, e, dx, dy

    # Build scaled image
    if best_scale != 1.0:
        nw, nh = int(round(2048 * best_scale)), int(round(2048 * best_scale))
        scaled = raw_im.resize((nw, nh), Image.Resampling.LANCZOS)
        base_im = Image.new('RGBA', (2048, 2048), (0, 0, 0, 0))
        base_im.paste(scaled, ((2048 - nw)//2, (2048 - nh)//2))
    else:
        base_im = raw_im

    # Fine 1px search around (best_dx, best_dy)
    arr = np.array(base_im, dtype=np.float32)
    s_lum = arr[:, :, :3].mean(axis=2) * (arr[:, :, 3] / 255.0)
    s2, r2, w2 = s_lum[::2, ::2], ref_lum[::2, ::2], w[::2, ::2]
    cdx, cdy = best_dx // 2, best_dy // 2
    best2 = (1e18, best_dx, best_dy)
    for dy in range(cdy - 5, cdy + 6):
        for dx in range(cdx - 5, cdx + 6):
            sy0, sy1 = max(0, dy), s2.shape[0] + min(0, dy)
            sx0, sx1 = max(0, dx), s2.shape[1] + min(0, dx)
            ry0, ry1 = max(0, -dy), r2.shape[0] + min(0, -dy)
            rx0, rx1 = max(0, -dx), r2.shape[1] + min(0, -dx)
            mw = w2[ry0:ry1, rx0:rx1]
            err = np.mean(np.abs(s2[sy0:sy1, sx0:sx1][mw] - r2[ry0:ry1, rx0:rx1][mw]))
            if err < best2[0]:
                best2 = (err, dx*2, dy*2)
    out = Image.new('RGBA', (2048, 2048), (0, 0, 0, 0))
    out.paste(base_im, (-best2[1], -best2[2]))
    return out, best_scale, best2[1], best2[2], best2[0]

# Build a clean FULL-HEAD-INCLUDING-BANGS mask? Wait: why did the left temple have a tiny smudge in happy?
# Because in happy, the face_poly edge passed RIGHT THROUGH the left eyelash tip (at x=625..665, y=710..770)!
# If instead we make the mask cover the WHOLE bangs+face (still strictly INSIDE the outer bob contour, never touching
# the glowing red inner hair, hairpins, neck, collar, or stylus), then bangs + eyes + eyebrows ALWAYS come cleanly
# from the SAME expression layer with ZERO bangs-vs-eye seam!
def make_masks():
    sky2 = Image.new('L', (2048, 2048), 0)
    ds2 = ImageDraw.Draw(sky2)
    dome_top_exact = [
        (200, 0), (1450, 0),
        (1450, 120),
        (1150, 110), (1024, 96), (896, 86), (785, 102),
        (745, 128), (685, 138), (610, 172), (555, 212), (512, 260),
        (420, 260), (200, 260)
    ]
    ds2.polygon(dome_top_exact, fill=255)
    sky_arr = np.array(sky2.filter(ImageFilter.GaussianBlur(radius=3)), dtype=np.float32) / 255.0

    # Clean skin-only face polygon that sits snugly over skin+eyes+brows+cheeks+mouth,
    # PLUS use a tight 8px blur so the transition never smears onto nearby chestnut hair!
    # Wait: let's also exclude master's opaque chestnut side-hair locks outside the eyes using a hair-color guard? 
    # No — simpler & cleaner: in _eye_cleanup_check.png, the tiny gray spot on happy's left is at (x~590..625, y~740..780)
    # which was master's left eyelash outer tail! Extending the left side of face_poly to x=595 cleanly covers that tail!
    face = Image.new('L', (2048, 2048), 0)
    df = ImageDraw.Draw(face)
    face_poly = [
        (640, 520), (1070, 505),
        (1175, 550), (1245, 635),
        (1240, 800), (1175, 915),
        (1045, 998), (930, 1002),
        (835, 955), (705, 880),
        (600, 775), (600, 620)
    ]
    df.polygon(face_poly, fill=255)
    face_arr = np.array(face.filter(ImageFilter.GaussianBlur(radius=8)), dtype=np.float32) / 255.0
    return sky_arr, face_arr

sky_mask, face_mask = make_masks()
combined_mask = np.clip(np.maximum(sky_mask, face_mask), 0.0, 1.0)

# Protect master's side-hair locks ONLY where master pixel is clearly chestnut hair (NOT eyelash/skin) AND sits at the far left edge x < 650
# Actually let's check both happy and meme_derp with scale+shift alignment first!
IDS = ['default', 'happy', 'thinking', 'serious', 'shy', 'meme_aru', 'meme_derp', 'meme_dizzy']
LABELS = {
    'default': '1. default (MASTER)',
    'happy': '2. happy (JOY SMILE)',
    'thinking': '3. thinking (ANALYZE)',
    'serious': '4. serious (DEBATE)',
    'shy': '5. shy (BLUSH STEAM)',
    'meme_aru': '6. meme_aru (ARU SHOCK !)',
    'meme_derp': '7. meme_derp (DOT DERP)',
    'meme_dizzy': '8. meme_dizzy (SWIRL @_@)',
}

tiles_locked = {'default': master_2k}
for eid in IDS[1:]:
    raw_im = Image.open(os.path.join(RAW_DIR, f'04_zhouheng_expr_{eid}_raw.png')).convert('RGBA')
    aligned_im, sc, dx, dy, err = align_transform(raw_im, m_arr)
    print(f'{eid}: scale={sc:.3f} shift=({dx},{dy}) head_err={err:.2f}')
    a_arr = np.array(aligned_im, dtype=np.float32)

    # Use unified sky_mask + face_mask, except serious: keep master's exact original ahoge/crown (no sky_mask) so the ahoge root/shape never misaligns
    use_mask = face_mask.copy() if eid == 'serious' else combined_mask.copy()

    m3 = use_mask[:, :, None]
    ab = m_arr[:, :, 3:4] / 255.0
    ap = a_arr[:, :, 3:4] / 255.0
    ao = ab * (1.0 - m3) + ap * m3
    ro = np.where(ao > 1e-4, (m_arr[:,:,:3]*ab*(1.0-m3) + a_arr[:,:,:3]*ap*m3)/np.maximum(ao, 1e-4), 0.0)
    comp = np.concatenate([np.clip(ro, 0, 255), np.clip(ao * 255.0, 0, 255)], axis=2).astype(np.uint8)
    locked_2k = Image.fromarray(comp, 'RGBA')
    tiles_locked[eid] = locked_2k
    locked_2k.save(os.path.join(EXPR_OUT, f'base_{eid}_upper_2048.png'))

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
    stitched.save(os.path.join(EXPR_OUT, f'base_{eid}.png'))

# Save 1:1 cleanup check + final dark/light grids + also save expr_grid.png into final_v2/04_zhouheng/
bg = Image.new('RGBA', (1200, 500), (16, 20, 30, 255))
bg.alpha_composite(tiles_locked['happy'].crop((480,450,1380,1150)).resize((580,450),Image.Resampling.LANCZOS), (10, 25))
bg.alpha_composite(tiles_locked['meme_derp'].crop((480,450,1380,1150)).resize((580,450),Image.Resampling.LANCZOS), (610, 25))
bg.convert('RGB').save(os.path.join(RAW_DIR, '_eye_cleanup_check2.png'))

def make_grid(tiles_dict, bg_rgba, title_tag, out_path, text_rgb):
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
        im_c = tiles_dict[eid].crop((240, 0, 1760, 1520)).resize((440, 440), Image.Resampling.LANCZOS)
        card.alpha_composite(im_c, (10, 42))
        canvas.paste(card.convert('RGB'), (gx, gy))
        d.rectangle([gx, gy, gx+tw, gy+th], outline=border_col, width=2)
        lbl_col = (240, 210, 145) if (bg_rgba[0] < 50 and idx < 5) else ((255, 135, 120) if bg_rgba[0] < 50 else ((45, 50, 62) if idx < 5 else (196, 72, 58)))
        d.text((gx+12, gy+10), LABELS[eid], fill=lbl_col, font=font)
    canvas.save(out_path, quality=95)
    print('Saved grid:', out_path)

make_grid(tiles_locked, (10, 13, 20, 255), 'DARK #0A0D14 · BIT-EXACT BODY LOCK', os.path.join(RAW_DIR, '04_zhouheng_8expr_final_dark.png'), (240, 210, 145))
make_grid(tiles_locked, (238, 235, 228, 255), 'LIGHT #F6F4EE · BIT-EXACT BODY LOCK', os.path.join(RAW_DIR, '04_zhouheng_8expr_final_light.png'), (40, 44, 52))
make_grid(tiles_locked, (10, 13, 20, 255), 'OFFICIAL EXPRESSION SHEET', os.path.join(FINAL_DIR, 'expr_grid.png'), (240, 210, 145))
