import numpy as np
from PIL import Image
p = r'public/assets/characters/v2_candidates/04_zhouheng_actions_v1/04_zhouheng_action_shy_v1.png'
arr = np.array(Image.open(p).convert('RGBA'))
a = arr[:,:,3]
ys, xs = np.where(a > 0)
print('min y nonzero', int(ys.min()), 'count rows<=40:', int((ys<=40).sum()))
for y in range(0, 50):
    row = np.where(a[y] > 0)[0]
    if len(row):
        print(y, 'n', len(row), 'xmin', int(row.min()), 'xmax', int(row.max()), 'amax', int(a[y,row].max()))