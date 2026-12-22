import os, numpy as np, cv2
from PIL import Image
ROOT = r'C:\Users\lenovo\Documents\deepseek-harness\zhixing-v08-workspace'
from pathlib import Path
P_DATA = {
 'base': (Path(ROOT)/'public/assets/characters/final_v2/04_zhouheng/base.png', (1330, 932, 1468, 1160)),
 'praise': (Path(ROOT)/'public/assets/characters/v2_candidates/04_zhouheng_poses_v1/04_zhouheng_pose_praise_v1.png', (1388, 950, 1540, 1170)),
 'guide': (Path(ROOT)/'public/assets/characters/v2_candidates/04_zhouheng_poses_v1/04_zhouheng_pose_guide_v1.png', (1356, 940, 1500, 1150)),
 'focus': (Path(ROOT)/'public/assets/characters/v2_candidates/04_zhouheng_poses_v1/04_zhouheng_pose_focus_v1.png', (1378, 922, 1532, 1135)),
}
for label, (p, (bx0,by0,bx1,by1)) in P_DATA.items():
    arr=np.array(Image.open(p).convert('RGBA'))
    r,g,b=[arr[:,:,i].astype(int) for i in range(3)]
    print('===', label)
    # Find header comp and bar comp within bbox
    subr=r[by0:by1,bx0:bx1]; subg=g[by0:by1,bx0:bx1]; subb=b[by0:by1,bx0:bx1]; suba=arr[by0:by1,bx0:bx1,3]
    ind=((suba>200)&(subr<85)&(subg<95)&(subb>40)&(subb<140)&(subb>subr+8)).astype(np.uint8)
    n, lab, stats, cent = cv2.connectedComponentsWithStats(ind,8)
    hdr=None
    for i in range(1,n):
        x,y,w,h,area=stats[i]
        if area>3000 and w>80 and h>40:
            hdr=(i,x,y,w,h); break
    if not hdr: print(' no hdr'); continue
    i,x,y,w,h = hdr; hmask=(lab==i)
    ys,xs=np.where(hmask)
    print(' header bbox real', (bx0+x,by0+y,bx0+x+w-1,by0+y+h-1), 'area', int(hmask.sum()))
    # left/right edges per row in header
    lx=[];rx=[];yy=[]
    for ry in range(h):
        row=np.where(hmask[ry,:])[0]
        if len(row)>w*0.5:
            yy.append(ry+y); lx.append(row.min()); rx.append(row.max())
    print(' header edges rows', len(yy))
    # top edge per col
    tx=[];ty=[]
    for cx_ in range(w):
        col=np.where(hmask[:,cx_])[0]
        if len(col)>h*0.5: tx.append(cx_); ty.append(col.min())
    # fit top edge y(x)
    a,b0=np.polyfit(np.array(tx,float), np.array(ty,float),1)
    # left and right fits using central 80% rows
    def rob_line(vals, coords):
        vals=np.array(vals,float); coords=np.array(coords,float)
        a,b0=np.polyfit(vals, coords, 1)
        res=np.abs(coords-(a*vals+b0)); keep=res<max(1.0, np.percentile(res,80))
        a,b0=np.polyfit(vals[keep], coords[keep], 1); return a,b0
    al,bl0=rob_line(yy,lx); ar,br0=rob_line(yy,rx)
    # bar: terracotta below header bottom, within x range header mean +/- 15
    ybar0 = y+h+40; ybar1 = min(by1-by0, y+h+120)
    ter=((suba>200)&(subr>140)&(subg>40)&(subg<170)&(subb>35)&(subb<150)&(subr>subg+35)).astype(np.uint8)
    ter[:ybar0,:]=0; ter[ybar1:,:]=0; ter[:,:max(0,x-10)]=0; ter[:,min(subr.shape[1],x+w+10):]=0
    nn, ll, ss, cc = cv2.connectedComponentsWithStats(ter,8)
    best=None
    for j in range(1,nn):
        sx,sy,sw,sh,ar=ss[j]
        if ar>500 and sw>60:
            if best is None or ar>best[4]: best=(j,sx,sy,sw,sh,ar)
    if best:
        j,sx,sy,sw,sh,ar=best; bmask=(ll==j); bys,bxs=np.where(bmask)
        print(' bar bbox real', (bx0+sx,by0+sy,bx0+sx+sw-1,by0+sy+sh-1), 'area', int(bmask.sum()))
        # bottom edge per col
        bx=[];bty=[]
        for cx_ in range(sx,sx+sw):
            col=np.where(bmask[:,cx_])[0]
            if len(col)>max(3,sh*0.4): bx.append(cx_); bty.append(col.max())
        ba,bb=np.polyfit(np.array(bx,float), np.array(bty,float),1) if len(bx)>5 else (0, sy+sh-1)
        # left/right of bar
        byl=[];bxl=[];byr=[];bxr=[]
        for ry in range(sy,sy+sh):
            row=np.where(bmask[ry,:])[0]
            if len(row)>sw*0.5: byl.append(ry); bxl.append(row.min()); byr.append(ry); bxr.append(row.max())
        bal,bbl=rob_line(byl,bxl); bar,abr=rob_line(byr,bxr)
        print('  bar bottom y(x) slope', round(ba,4), 'intercept', round(bb,2), '| bar left x(y)', round(bal,4), round(bbl,2), 'right', round(bar,4), round(abr,2))
    print('  header top y(x) slope', round(a,4), 'intercept', round(b0,2), '| left x(y)', round(al,4), round(bl0,2), 'right', round(ar,4), round(br0,2))