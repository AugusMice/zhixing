import os, numpy as np, cv2
from PIL import Image, ImageDraw
ROOT = r'C:\Users\lenovo\Documents\deepseek-harness\zhixing-v08-workspace'
OUT = os.path.join(ROOT, 'public', 'assets', 'characters', 'v2_candidates', '04_zhouheng_actions_v1')
def fx_of_y(y,x): return np.polyfit(np.array(y,float), np.array(x,float), 1)
def fy_of_x(x,y): return np.polyfit(np.array(x,float), np.array(y,float), 1)
def inter(lx, ly):
    a,b=lx; c,d=ly; y=(c*b+d)/(1-c*a); return (float(a*y+b), float(y))
for label in ['happy_v2a', 'happy_v2b']:
    im = Image.open(os.path.join(OUT, f'04_zhouheng_action_{label}.png')).convert('RGBA')
    arr = np.array(im); r,g,b = arr[:,:,0].astype(int), arr[:,:,1].astype(int), arr[:,:,2].astype(int)
    yy,xx = np.indices(arr.shape[:2]); reg = (yy>1150)&(yy<1700)&(xx>1250)&(xx<1550)
    navy = reg & (b>r+15)&(b>35)&(b<160)&(r<90)&(g<110)&(arr[:,:,3]>200)
    n,lab,stats,cent=cv2.connectedComponentsWithStats(navy.astype(np.uint8),8)
    ni=max(range(1,n),key=lambda k:stats[k,4]); nm=lab==ni; ys,xs=np.where(nm)
    red = reg & (r>120)&(r>g+35)&(r>b+40)&(arr[:,:,3]>200)&(yy>ys.max()-12)&(yy<ys.max()+95)&(xx>xs.min()-25)&(xx<xs.max()+25)
    n2,lab2,stats2,cent2=cv2.connectedComponentsWithStats(red.astype(np.uint8),8)
    ri=max(range(1,n2),key=lambda k:stats2[k,4]); rm=lab2==ri; rys,rxs=np.where(rm)
    print(label, 'red relaxed bbox', [int(rxs.min()),int(rys.min()),int(rxs.max()),int(rys.max())])
    # top edge
    tx=[];tyy=[]
    for x in range(int(np.percentile(xs,10)), int(np.percentile(xs,90))):
        col=np.where(nm[:,x])[0]; tx.append(x); tyy.append(col.min())
    top=fy_of_x(tx,tyy)
    # left/right using navy and red central rows
    ly=[];lx=[]; ry_=[];rx_=[]
    for y in range(ys.min()+10, ys.max()-8):
        row=np.where(nm[y])[0]; ly.append(y); lx.append(row.min()); ry_.append(y); rx_.append(row.max())
    for y in range(rys.min()+6, rys.max()-6):
        row=np.where(rm[y])[0]
        if len(row)>5: ly.append(y); lx.append(row.min()); ry_.append(y); rx_.append(row.max())
    left=fx_of_y(ly,lx); right=fx_of_y(ry_,rx_)
    # bottom edge: for each column in central 70%, max y of red relaxed
    bx=[];by=[]
    for x in range(int(np.percentile(rxs,10)), int(np.percentile(rxs,90))):
        col=np.where(rm[:,x])[0]
        if len(col)>3: bx.append(x); by.append(col.max())
    bottom=fy_of_x(bx,by)
    TL=inter(left,top); TR=inter(right,top); BR=inter(right,bottom); BL=inter(left,bottom)
    print('  quad', [(round(p[0],1), round(p[1],1)) for p in [TL,TR,BR,BL]])
    box=(int(min(TL[0],BL[0])-25), int(min(TL[1],TR[1])-25), int(max(TR[0],BR[0])+25), int(max(BL[1],BR[1])+25))
    cr=im.crop(box); bg=Image.new('RGBA', cr.size, (10,13,20,255)); bg.alpha_composite(cr); c=bg.convert('RGB'); sc=4; c=c.resize((c.width*sc,c.height*sc), Image.Resampling.LANCZOS); d=ImageDraw.Draw(c)
    pts=[((p[0]-box[0])*sc,(p[1]-box[1])*sc) for p in [TL,TR,BR,BL]]; d.polygon(pts, outline=(0,255,0), width=3)
    for px,py in pts: d.ellipse([px-6,py-6,px+6,py+6], fill=(255,0,255))
    o=os.path.join(OUT, f'_badge_quad_check2_{label}.png'); c.save(o); print(' saved', o)