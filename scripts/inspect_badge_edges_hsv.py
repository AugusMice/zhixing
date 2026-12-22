import os, numpy as np, cv2
from PIL import Image, ImageDraw
ROOT = r'C:\Users\lenovo\Documents\deepseek-harness\zhixing-v08-workspace'
OUT = os.path.join(ROOT, 'public', 'assets', 'characters', 'v2_candidates', '04_zhouheng_actions_v1')
for label, area in [('happy_v2a',(1280,1360,1480,1610)), ('happy_v2b',(1310,1210,1510,1460))]:
    im = Image.open(os.path.join(OUT, f'04_zhouheng_action_{label}.png')).convert('RGBA')
    arr = np.array(im); rgb = arr[:,:,:3]; hsv = cv2.cvtColor(rgb, cv2.COLOR_RGB2HSV)
    x0,y0,x1,y1 = area; sub = hsv[y0:y1, x0:x1]; sm = arr[y0:y1, x0:x1, 3]>200
    red = sm & ((sub[:,:,0] <= 12) | (sub[:,:,0] >= 170)) & (sub[:,:,1] > 80) & (sub[:,:,2] > 90)
    n,lab,stats,cent = cv2.connectedComponentsWithStats(red.astype(np.uint8), 8)
    ri = max(range(1,n), key=lambda k: stats[k,4]); rm = lab==ri
    ys,xs = np.where(rm); print(label, 'red hsv bbox', x0+xs.min(), y0+ys.min(), x0+xs.max(), y0+ys.max())
    for dy in range(ys.min(), ys.max()+1, 4):
        row = np.where(rm[dy])[0]
        if len(row): print('  y', y0+dy, 'x', x0+row.min(), x0+row.max())
    # navy block
    navy = sm & (sub[:,:,2] < 140) & (sub[:,:,0] > 95) & (sub[:,:,0] < 130) & (sub[:,:,1] > 40)
    n2,lab2,stats2,cent2 = cv2.connectedComponentsWithStats(navy.astype(np.uint8), 8)
    ni = max(range(1,n2), key=lambda k: stats2[k,4]); nm = lab2==ni; ny,nx=np.where(nm)
    print(' navy hsv bbox', x0+nx.min(), y0+ny.min(), x0+nx.max(), y0+ny.max())
    for dy in range(ny.min(), ny.min()+12, 3):
        row=np.where(nm[dy])[0]; print('  top y', y0+dy, 'x', x0+row.min(), x0+row.max())
    for dy in range(ny.max()-10, ny.max()+1, 5):
        row=np.where(nm[dy])[0]; print('  navy bottom y', y0+dy, 'x', x0+row.min(), x0+row.max())