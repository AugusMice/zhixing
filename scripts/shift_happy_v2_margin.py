import os, json, numpy as np
from PIL import Image
ROOT = r'C:\Users\lenovo\Documents\deepseek-harness\zhixing-v08-workspace'
OUT = os.path.join(ROOT, 'public', 'assets', 'characters', 'v2_candidates', '04_zhouheng_actions_v1')
SHIFT = 32
rep = {}
for label in ['happy_v2a', 'happy_v2b']:
    p = os.path.join(OUT, f'04_zhouheng_action_{label}.png')
    im = Image.open(p).convert('RGBA'); a = np.array(im)[:,:,3]
    ys, xs = np.where(a > 8); top0 = int(ys.min())
    if top0 < SHIFT:
        canvas = Image.new('RGBA', im.size, (0,0,0,0))
        canvas.paste(im, (0, SHIFT))
        # clear bottom strip that fell off (should be transparent anyway)
        arr = np.array(canvas); arr[-SHIFT:, :, :] = 0
        Image.fromarray(arr, 'RGBA').save(p, optimize=True)
    im2 = Image.open(p).convert('RGBA'); a2 = np.array(im2)[:,:,3]; ys2,xs2 = np.where(a2>8)
    rep[label] = {'shift_down_px': SHIFT if top0 < SHIFT else 0, 'top0': top0, 'alpha_bbox': [int(xs2.min()), int(ys2.min()), int(xs2.max())+1, int(ys2.max())+1], 'bottom_max_y': int(ys2.max()), 'corners_alpha': [int(a2[0,0]), int(a2[0,-1]), int(a2[-1,0]), int(a2[-1,-1])]}
    print(label, rep[label])
with open(os.path.join(OUT, 'shift_margin_report_v2.json'), 'w') as f: json.dump(rep, f, indent=2)