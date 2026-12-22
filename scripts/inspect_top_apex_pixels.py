import os, numpy as np
from PIL import Image
ROOT = r'C:\Users\lenovo\Documents\deepseek-harness\zhixing-v08-workspace'
OUT = os.path.join(ROOT, 'public', 'assets', 'characters', 'v2_candidates', '04_zhouheng_actions_v1')
for eid, xc in [('serious', 953), ('meme_aru', 1245)]:
    raw = Image.open(os.path.join(OUT, 'raw', 'rest5_raw_backup', f'04_zhouheng_action_{eid}_v1_raw.png')).convert('RGBA')
    arr = np.array(raw)
    print('===', eid)
    for y in range(0, 16):
        xs = np.where(arr[y,:,3] > 8)[0]
        if len(xs)==0: continue
        x0,x1 = xs.min(), xs.max()
        seg = [(int(x), tuple(int(v) for v in arr[y,x])) for x in range(x0, x1+1, 6)]
        print('row', y, 'x', int(x0), int(x1), 'n', len(xs), 'sample', seg)
    # print alpha profile at center x
    print('center column x', xc, 'top rows:', [(y, tuple(int(v) for v in arr[y,xc])) for y in range(0,8)])
    # zoom crop raw top 12x
    box=(xc-110, 0, xc+110, 150)
    bg = Image.new('RGBA', raw.size, (20,22,30,255)); bg.alpha_composite(raw); c = bg.convert('RGB').crop(box); c=c.resize((c.width*4, c.height*4), Image.Resampling.NEAREST)
    o=os.path.join(OUT, f'_raw_topzoom_{eid}.png'); c.save(o); print('saved', o)