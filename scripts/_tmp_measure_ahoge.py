import numpy as np
from PIL import Image
FINAL = 'public/assets/characters/final_v2/04_zhouheng'
RAW = 'public/assets/characters/v2_candidates/04_zhouheng_expressions_raw'
def bbox_above_dome(path):
    im = np.array(Image.open(path).convert('RGBA'))
    a = im[:,:,3] > 20
    # crown region y < 420
    sub = a[:420, :]
    ys, xs = np.where(sub)
    return xs.min(), ys.min(), xs.max(), ys.max(), len(xs)
m = Image.open(FINAL + '/upper_master_2048.png').convert('RGBA')
s = Image.open(RAW + '/04_zhouheng_expr_serious_raw.png').convert('RGBA')
tiles = {'default': np.array(m), 'serious_raw': np.array(s)}
for name, arr in tiles.items():
    a = arr[:,:,3] > 20
    # Find ahoge-only pixels: above hair dome. Dome top around y=270 at center? Let's scan row-wise for topmost opaque per column in x=500..1500
    top = []
    for x in range(500, 1500):
        col = np.where(a[:500, x])[0]
        top.append(col[0] if len(col) else 999)
    top = np.array(top)
    print(name, 'bbox_y<420:', bbox_above_dome(FINAL + '/upper_master_2048.png' if name=='default' else RAW + '/04_zhouheng_expr_serious_raw.png'))
    print('  topmost per-col y min/max:', top.min(), 'x at min:', 500+np.argmin(top))
    # print top profile every 40px
    print('  profile (x:top_y):', ', '.join(f'{500+i}:{top[i]}' for i in range(0,1000,40)))
    # find where hair dome begins (roughly top_y > 260 for col) and ahoge root: find columns where top_y<260 (ahoge extends above dome)
    ah_x = np.where(top < 250)[0] + 500
    print('  ahoge_x_range(top<250):', ah_x.min() if len(ah_x) else None, ah_x.max() if len(ah_x) else None)
    # root region: look at y=200..420 pixels of ahoge vs dome - detect base width narrowing
    # save alpha mask crop
np.save('/tmp/x.npy', np.array([0]))
