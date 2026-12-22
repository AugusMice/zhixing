import os, numpy as np
from PIL import Image
RAW_DIR = 'public/assets/characters/v2_candidates/04_zhouheng_expressions_raw'
for eid in ['shy', 'serious', 'meme_aru', 'meme_derp', 'meme_dizzy']:
    im = Image.open(os.path.join(RAW_DIR, f'04_zhouheng_expr_{eid}_raw.png')).convert('RGBA')
    a = np.array(im)[:,:,3]
    ys = np.where(a.max(axis=1) > 10)[0]
    print(f'{eid}: top_y={ys[0] if len(ys) else -1}, top_row_nonzero={(a[0]>10).sum()}, y5_nonzero={(a[5]>10).sum()}')
# Save raw meme_derp face zoom to verify both dot eyes in raw image
d = Image.open(os.path.join(RAW_DIR, '04_zhouheng_expr_meme_derp_raw.png')).convert('RGBA')
bg = Image.new('RGBA', (720, 540), (246, 244, 238, 255))
bg.alpha_composite(d.crop((540, 500, 1260, 1040)), (0, 0))
bg.convert('RGB').save(os.path.join(RAW_DIR, '_raw_derp_check.png'))
