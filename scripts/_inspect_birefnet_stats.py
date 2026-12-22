import os
from PIL import Image
import numpy as np
RES = r'C:\Users\lenovo\Documents\deepseek-harness\zhixing-v08-workspace\local_addon_test\results'
for fn in ['birefnet_zztest_birefnet_mask_00001_.png','birefnet_zztest_birefnet_rgba_00001_.png']:
    im = Image.open(os.path.join(RES, fn))
    arr = np.array(im)
    print(fn, im.mode, im.size, arr.shape, arr.dtype)
    for c in range(arr.shape[-1] if arr.ndim==3 else 1):
        ch = arr[..., c] if arr.ndim==3 else arr
        print(' ch', c, 'min', ch.min(), 'max', ch.max(), 'mean', round(float(ch.mean()),2), 'unique count', len(np.unique(ch)), 'sample uniq', np.unique(ch)[:10], np.unique(ch)[-5:])
rgba = np.array(Image.open(os.path.join(RES, 'birefnet_zztest_birefnet_rgba_00001_.png')))
print('center pixel rgba', rgba[rgba.shape[0]//2, rgba.shape[1]//2])
print('corner pixel rgba', rgba[0,0])