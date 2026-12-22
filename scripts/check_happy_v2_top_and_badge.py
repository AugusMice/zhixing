import os, numpy as np
from PIL import Image
ROOT = r'C:\Users\lenovo\Documents\deepseek-harness\zhixing-v08-workspace'
OUT = os.path.join(ROOT, 'public', 'assets', 'characters', 'v2_candidates', '04_zhouheng_actions_v1')
for label in ['happy_v2a', 'happy_v2b']:
    im = Image.open(os.path.join(OUT, f'04_zhouheng_action_{label}.png')).convert('RGBA'); a = np.array(im)[:,:,3]
    print(label)
    for y in [0,1,2,3,5,8,12,20,40]:
        xs = np.where(a[y] > 8)[0]
        if len(xs): print('  row', y, 'count', len(xs), 'min', xs.min(), 'max', xs.max())
    # crop top area where alpha exists at rows 0-60
    ys,xs = np.where(a[:80] > 8)
    if len(xs):
        box=(max(0,xs.min()-120), 0, min(im.width,xs.max()+120), 420)
        cr=im.crop(box); bg=Image.new('RGBA', cr.size, (246,244,238,255)); bg.alpha_composite(cr); bg.convert('RGB').save(os.path.join(OUT, f'_top_touch_{label}.png')); print('  top crop', box)
    # badge crop post fix
    quad_area = {'happy_v2a': (1300, 1360, 1480, 1600), 'happy_v2b': (1320, 1215, 1510, 1460)}[label]
    cr=im.crop(quad_area); bg=Image.new('RGBA', cr.size, (10,13,20,255)); bg.alpha_composite(cr)
    bg.convert('RGB').resize((cr.width*3, cr.height*3), Image.Resampling.LANCZOS).save(os.path.join(OUT, f'_badge_after_{label}.png'))