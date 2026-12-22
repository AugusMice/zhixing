import os
import numpy as np
from PIL import Image, ImageDraw, ImageFont

base_path = 'public/assets/characters/v2_candidates/04_zhouheng_playbook_v1/04_zhouheng_P2_1hop_4K_arona_sharp_lining.png'
patch_dir = 'public/assets/characters/v2_candidates/04_zhouheng_hd_patch'
patches = ['PatchA_luminous_red_inner_glow.png', 'PatchB_radiant_inner_glow_bright_chestnut.png']

base = Image.open(base_path).convert('RGBA')
BW, BH = base.size  # 2730x4096
X0, Y0, SIZE = 760, 0, 1200

def make_patch_inspect(pname):
    p_img = Image.open(os.path.join(patch_dir, pname)).convert('RGBA')
    # 1. Direct patch detail inspection sheet (1800x900): Full 2048 patch | Eyes 1:1 | Hand+Badge 1:1
    canvas = Image.new('RGB', (1800, 960), (12, 16, 24))
    draw = ImageDraw.Draw(canvas)
    try:
        font = ImageFont.truetype('C:/Windows/Fonts/consolab.ttf', 18)
    except Exception:
        font = ImageFont.load_default()

    # Left: full patch on dark
    full_fit = p_img.resize((880, 880), Image.Resampling.LANCZOS)
    bg_l = Image.new('RGBA', (900, 960), (10, 13, 20, 255))
    bg_l.alpha_composite(full_fit, (10, 50))
    canvas.paste(bg_l.convert('RGB'), (0, 0))
    draw.text((14, 14), f'{pname} ({p_img.size[0]}x{p_img.size[1]})', fill=(240, 210, 145), font=font)

    # Top-right: 1:1 native zoom on eyes + inner red glow (x=480..1580, y=380..1120)
    eye_crop = p_img.crop((480, 380, 1580, 1120)).resize((880, 440), Image.Resampling.LANCZOS)
    # Actually preserve aspect ratio: 1100x740 -> fit into 880x440 -> use 1100x550 crop
    eye_crop = p_img.crop((470, 460, 1570, 1010)).resize((880, 440), Image.Resampling.LANCZOS)
    bg_tr = Image.new('RGBA', (900, 480), (10, 13, 20, 255))
    bg_tr.alpha_composite(eye_crop, (10, 34))
    canvas.paste(bg_tr.convert('RGB'), (900, 0))
    draw.text((912, 8), '1:1 ZOOM: E4 5-STAR EYES + GLOWING RED INNER HAIR', fill=(240, 210, 145), font=font)

    # Bottom-right: 1:1 native zoom on right hand + stylus + badge (x=360..1460, y=1080..1980)
    hb_crop = p_img.crop((340, 1100, 1440, 1980))
    hb_crop.thumbnail((880, 440), Image.Resampling.LANCZOS)
    bg_br = Image.new('RGBA', (900, 480), (10, 13, 20, 255))
    bg_br.alpha_composite(hb_crop, (10 + (880 - hb_crop.width)//2, 34))
    canvas.paste(bg_br.convert('RGB'), (900, 480))
    draw.text((912, 488), '1:1 ZOOM: RIGHT HAND / STYLUS / ZHISTAR ZS-06 BADGE', fill=(240, 210, 145), font=font)

    out_det = os.path.join(patch_dir, pname.replace('.png', '_detail.png'))
    canvas.save(out_det)
    print('Saved detail:', out_det)

    # 2. Test-stitch back into P2 (2730x4096) with soft feathering on bottom/right/left edges of the 1200x1200 box
    p_1200 = p_img.resize((SIZE, SIZE), Image.Resampling.LANCZOS)
    stitched = base.copy()
    base_sub = np.array(base.crop((X0, Y0, X0 + SIZE, Y0 + SIZE)), dtype=np.float32)
    patch_sub = np.array(p_1200, dtype=np.float32)

    # Build smooth blending mask: 1.0 inside, feather 70px at bottom (y=1130..1200) and 50px at left/right edges where clothing continues
    mask = np.ones((SIZE, SIZE), dtype=np.float32)
    fb = 80
    for i in range(fb):
        mask[SIZE - 1 - i, :] = np.minimum(mask[SIZE - 1 - i, :], i / float(fb))
    fs = 40
    for i in range(fs):
        mask[:, i] = np.minimum(mask[:, i], i / float(fs))
        mask[:, SIZE - 1 - i] = np.minimum(mask[:, SIZE - 1 - i], i / float(fs))

    m3 = mask[:, :, None]
    # Premultiplied-alpha blend to avoid edge fringes
    a_b = base_sub[:, :, 3:4] / 255.0
    a_p = patch_sub[:, :, 3:4] / 255.0
    rgb_b = base_sub[:, :, :3] * a_b
    rgb_p = patch_sub[:, :, :3] * a_p
    a_out = a_b * (1.0 - m3) + a_p * m3
    rgb_pre = rgb_b * (1.0 - m3) + rgb_p * m3
    rgb_out = np.where(a_out > 1e-4, rgb_pre / np.maximum(a_out, 1e-4), 0.0)
    blended = np.concatenate([np.clip(rgb_out, 0, 255), np.clip(a_out * 255.0, 0, 255)], axis=2).astype(np.uint8)
    stitched.paste(Image.fromarray(blended, 'RGBA'), (X0, Y0))

    out_st = os.path.join(patch_dir, pname.replace('.png', '_stitched_4k.png'))
    stitched.save(out_st)

    # Make stitched check preview (full dark + full light + seam zoom)
    qa = Image.new('RGB', (1680, 960), (14, 18, 26))
    qd = ImageDraw.Draw(qa)
    fh = 900
    fw = int(BW * (fh / BH))
    sm = stitched.resize((fw, fh), Image.Resampling.LANCZOS)
    dk = Image.new('RGBA', (540, 960), (10, 13, 20, 255))
    dk.alpha_composite(sm, ((540 - fw)//2, 42))
    qa.paste(dk.convert('RGB'), (0, 0))
    qd.text((10, 10), f'STITCHED DARK: {pname}', fill=(240, 210, 145), font=font)

    lt = Image.new('RGBA', (540, 960), (246, 244, 238, 255))
    lt.alpha_composite(sm, ((540 - fw)//2, 42))
    qa.paste(lt.convert('RGB'), (550, 0))
    qd.text((560, 10), 'STITCHED LIGHT #F6F4EE', fill=(40, 44, 52), font=font)

    # Seam check crop around y=700..1500, x=700..2000
    seam = stitched.crop((700, 700, 2000, 1650))
    seam.thumbnail((560, 900), Image.Resampling.LANCZOS)
    smbg = Image.new('RGBA', (580, 960), (12, 16, 24, 255))
    smbg.alpha_composite(seam, ((580 - seam.width)//2, 42))
    qa.paste(smbg.convert('RGB'), (1100, 0))
    qd.text((1112, 10), 'SEAM CHECK (y=700..1650)', fill=(240, 210, 145), font=font)

    out_qa = os.path.join(patch_dir, pname.replace('.png', '_stitched_qa.png'))
    qa.save(out_qa)
    print('Saved stitched QA:', out_qa)

for p in patches:
    make_patch_inspect(p)
