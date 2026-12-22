import os, numpy as np, cv2
from PIL import Image
ROOT = r'C:\Users\lenovo\Documents\deepseek-harness\zhixing-v08-workspace'
OUT = os.path.join(ROOT, 'public', 'assets', 'characters', 'v2_candidates', '04_zhouheng_actions_v1')
for label in ['happy_v2a', 'happy_v2b']:
    im = Image.open(os.path.join(OUT, f'04_zhouheng_action_{label}.png')).convert('RGBA')
    arr = np.array(im); r,g,b = arr[:,:,0].astype(int), arr[:,:,1].astype(int), arr[:,:,2].astype(int)
    reg = np.zeros(arr.shape[:2], bool); reg[1150:1700, 1250:1550] = True
    navy = reg & (b > r + 15) & (b > 35) & (b < 160) & (r < 90) & (g < 110)
    ys,xs = np.where(navy)
    print(label, 'navy bbox', xs.min(), ys.min(), xs.max(), ys.max())
    for y in range(ys.min(), ys.min()+8):
        xx = np.where(navy[y])[0]
        if len(xx): print('  top row', y, xx.min(), xx.max())
    for y in range(ys.max()-5, ys.max()+1):
        xx = np.where(navy[y])[0]
        if len(xx): print('  bot row', y, xx.min(), xx.max())
    red = reg & (r > 140) & (r > g + 50) & (r > b + 55) & (g > 50) & (g < 140)
    # restrict red to badge x/y area below navy
    red2 = red & (np.indices(red.shape)[0] > ys.max()-15) & (np.indices(red.shape)[0] < ys.max()+90) & (np.indices(red.shape)[1] > xs.min()-30) & (np.indices(red.shape)[1] < xs.max()+30)
    ry,rx = np.where(red2)
    if len(rx):
        print('red bbox', rx.min(), ry.min(), rx.max(), ry.max())
        for y in range(ry.min(), ry.max()+1, max(1,(ry.max()-ry.min())//6)):
            xx = np.where(red2[y])[0]
            if len(xx): print('  red row', y, xx.min(), xx.max())
    # also save enlarged pure crop for manual verification
    box = (int(xs.min()-25), int(ys.min()-25), int(xs.max()+30), int(ry.max()+25 if len(ry) else ys.max()+90))
    cr = im.crop(box); bg = Image.new('RGBA', cr.size, (10,13,20,255)); bg.alpha_composite(cr)
    bg.convert('RGB').resize((cr.width*4, cr.height*4), Image.Resampling.LANCZOS).save(os.path.join(OUT, f'_badge_crop_{label}.png'))