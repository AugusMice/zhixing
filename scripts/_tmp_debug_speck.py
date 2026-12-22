import os, numpy as np, cv2
from PIL import Image
OUT = r'C:\Users\lenovo\Documents\deepseek-harness\zhixing-v08-workspace\public\assets\characters\v2_candidates\04_zhouheng_actions_v1'
p = os.path.join(OUT, '04_zhouheng_action_serious_v1.png')
im = Image.open(p).convert('RGBA'); arr = np.array(im); a = arr[:,:,3]
print('before alpha stats', a.min(), a.max(), 'nz', int((a>0).sum()))
n,lab,stats,_ = cv2.connectedComponentsWithStats((a>0).astype(np.uint8),8)
print('n comps', n, 'sizes', sorted(stats[1:,4].tolist(), reverse=True)[:10])
out = arr.copy(); a2 = np.where(a<=4,0,a).astype(np.uint8)
n2,lab2,stats2,_ = cv2.connectedComponentsWithStats((a2>0).astype(np.uint8),8)
print('after floor n comps', n2, 'sizes', sorted(stats2[1:,4].tolist(), reverse=True)[:10])
keep = np.zeros(a2.shape, bool)
for k in range(1,n2):
    if int(stats2[k,4]) >= 30: keep |= (lab2==k)
print('kept size', int(keep.sum()), 'removed', int((a2>0).sum()-keep.sum()))