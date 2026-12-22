import os, numpy as np
from PIL import Image
ROOT = r'C:\Users\lenovo\Documents\deepseek-harness\zhixing-v08-workspace'
OUT = os.path.join(ROOT, 'public', 'assets', 'characters', 'v2_candidates', '04_zhouheng_poses_v1')
BBOX = {
 'base': ('public/assets/characters/final_v2/04_zhouheng/base.png', (1330, 932, 1468, 1146)),
 'praise': ('public/assets/characters/v2_candidates/04_zhouheng_poses_v1/04_zhouheng_pose_praise_v1.png', (1388, 950, 1538, 1164)),
 'guide': ('public/assets/characters/v2_candidates/04_zhouheng_poses_v1/04_zhouheng_pose_guide_v1.png', (1356, 940, 1500, 1148)),
 'focus': ('public/assets/characters/v2_candidates/04_zhouheng_poses_v1/04_zhouheng_pose_focus_v1.png', (1378, 922, 1525, 1130)),
}
def fit_line(vals, coords):
    # coords = a*vals + b
    A = np.vstack([vals, np.ones_like(vals)]).T
    a, b = np.linalg.lstsq(A, coords, rcond=None)[0]
    return a, b
def intersect_hv(y_a, y_b, x_a, x_b):
    # y = y_a*x + y_b ; x = x_a*y + x_b
    # substitute: y = y_a*(x_a*y + x_b)+y_b -> y*(1-y_a*x_a)=y_a*x_b+y_b
    y = (y_a*x_b + y_b) / (1 - y_a*x_a)
    x = x_a*y + x_b
    return (float(x), float(y))
for label,(rel, (bx0,by0,bx1,by1)) in BBOX.items():
    p = os.path.join(ROOT, rel)
    arr = np.array(Image.open(p).convert('RGBA')); r,g,b = [arr[:,:,i].astype(int) for i in range(3)]
    sub = arr[by0:by1, bx0:bx1]; sr, sg, sb = r[by0:by1,bx0:bx1], g[by0:by1,bx0:bx1], b[by0:by1,bx0:bx1]; sa = sub[:,:,3]
    H, W = sa.shape
    header = (sa>200)&(sr<85)&(sg<95)&(sb>40)&(sb<140)&(sb>sr+8)
    bar = (sa>200)&(sr>150)&(sg>50)&(sg<160)&(sb>40)&(sb<140)&(sr>sg+40)
    # restrict bar to lower 30% of bbox and header to top 55%
    header[int(H*0.55):, :] = False
    bar[:int(H*0.62), :] = False
    # top edge: for each x col where header present near top, find min y
    xs_top=[]; ys_top=[]
    for x in range(int(W*0.15), int(W*0.85)):
        col = np.where(header[:,x])[0]
        if len(col)>5: xs_top.append(x); ys_top.append(col.min())
    y_a, y_b = fit_line(np.array(xs_top,float), np.array(ys_top,float))
    xs_bot=[]; ys_bot=[]
    for x in range(int(W*0.15), int(W*0.85)):
        col = np.where(bar[:,x])[0]
        if len(col)>3: xs_bot.append(x); ys_bot.append(col.max())
    y2_a, y2_b = fit_line(np.array(xs_bot,float), np.array(ys_bot,float))
    ys_l=[]; xs_l=[]; ys_r=[]; xs_r=[]
    for y in range(H):
        if header[y,:].any() or bar[y,:].any():
            row = np.where(header[y,:] | bar[y,:])[0]
            if len(row)>10:
                ys_l.append(y); xs_l.append(row.min()); ys_r.append(y); xs_r.append(row.max())
    x_a, x_b = fit_line(np.array(ys_l,float), np.array(xs_l,float))
    x2_a, x2_b = fit_line(np.array(ys_r,float), np.array(xs_r,float))
    tl = intersect_hv(y_a, y_b, x_a, x_b); tr = intersect_hv(y_a, y_b, x2_a, x2_b)
    bl = intersect_hv(y2_a, y2_b, x_a, x_b); br = intersect_hv(y2_a, y2_b, x2_a, x2_b)
    corners = [(round(bx0+tl[0],2), round(by0+tl[1],2)), (round(bx0+tr[0],2), round(by0+tr[1],2)), (round(bx0+br[0],2), round(by0+br[1],2)), (round(bx0+bl[0],2), round(by0+bl[1],2))]
    print(label, 'tl_tr_br_bl', corners)
    print('  slopes top', round(y_a,4), 'bottom', round(y2_a,4), 'left x(y)', round(x_a,4), 'right x(y)', round(x2_a,4))