import os, numpy as np
from PIL import Image
from scipy import ndimage
ROOT = r'C:\Users\lenovo\Documents\deepseek-harness\zhixing-v08-workspace'
OUT = os.path.join(ROOT, 'public', 'assets', 'characters', 'v2_candidates', '04_zhouheng_actions_v1')
for eid in ['serious','thinking','meme_aru','meme_derp','meme_dizzy']:
    im = Image.open(os.path.join(OUT, f'04_zhouheng_action_{eid}_v1.png')).convert('RGBA')
    a = np.array(im)[:,:,3]; lab,n = ndimage.label(a>8)
    objs = ndimage.find_objects(lab)
    sizes = np.bincount(lab.ravel())
    rows=[]
    for k in range(1,n+1):
        if sizes[k] >= 120:
            sl=objs[k-1]; rows.append((int(sizes[k]), int(sl[1].start), int(sl[0].start), int(sl[1].stop-1), int(sl[0].stop-1)))
    rows.sort(reverse=True)
    print(eid, 'comps>=120:', rows)