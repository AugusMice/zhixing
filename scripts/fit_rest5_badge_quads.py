import os, json
import numpy as np, cv2
from PIL import Image, ImageDraw, ImageFont
ROOT = r'C:\Users\lenovo\Documents\deepseek-harness\zhixing-v08-workspace'
OUT = os.path.join(ROOT, 'public', 'assets', 'characters', 'v2_candidates', '04_zhouheng_actions_v1')
ids = ['serious','thinking','meme_aru','meme_derp','meme_dizzy']
def fx_of_y(y,x): return np.polyfit(np.array(y,float), np.array(x,float), 1)
def fy_of_x(x,y): return np.polyfit(np.array(x,float), np.array(y,float), 1)
def inter(lx, ly):
    a,b=lx; c,d=ly; y=(c*b+d)/(1-c*a); return (float(a*y+b), float(y))
allq={}
font = ImageFont.truetype('C:/Windows/Fonts/msyh.ttc', 30)
checks=[]
for eid in ids:
    im = Image.open(os.path.join(OUT, f'04_zhouheng_action_{eid}_v1.png')).convert('RGBA')
    arr = np.array(im); r,g,b = arr[:,:,0].astype(int), arr[:,:,1].astype(int), arr[:,:,2].astype(int)
    yy,xx = np.indices(arr.shape[:2])
    reg = (yy>850)&(yy<1150)&(xx>1100)&(xx<1900)&(arr[:,:,3]>200)
    navy = reg & (b>r+15)&(b>35)&(b<170)&(r<95)&(g<115)
    n,lab,stats,cent = cv2.connectedComponentsWithStats(navy.astype(np.uint8),8)
    ni=max(range(1,n), key=lambda k: stats[k,4]); nm = lab==ni
    ys,xs = np.where(nm); x0,x1,y0,y1 = xs.min(),xs.max(),ys.min(),ys.max()
    print(eid, 'navy bbox', [int(x0),int(y0),int(x1),int(y1)])
    # bottom bar: warm colored (terracotta or dusty rose) below navy
    sub = (yy>y1-12)&(yy<y1+140)&(xx>x0-45)&(xx<x1+45)&(arr[:,:,3]>200)
    red = sub & (r>g+12)&(r>b+8)&(r>95)&(g<r-8)
    n2,lab2,stats2,cent2 = cv2.connectedComponentsWithStats(red.astype(np.uint8),8)
    if n2<=1:
        print('  no red bar found; relaxed'); red = sub & (r>b+5)&(r>80); n2,lab2,stats2,cent2 = cv2.connectedComponentsWithStats(red.astype(np.uint8),8)
    nw = float(x1 - x0 + 1); best=None; bestscore=-1; cand_info=[]
    for k in range(1, n2):
        rx,ry,rw,rh,rarea = [int(v) for v in stats2[k]]
        ox = max(0, min(x1, rx+rw-1) - max(x0, rx) + 1)
        overlap = ox / max(1.0, min(nw, float(rw)))
        cx_ok = (rx + rw/2) > (x0 + 0.15*nw) and (rx + rw/2) < (x1 - 0.15*nw)
        cand_info.append((rarea, rx,ry,rw,rh, round(overlap,2)))
        if overlap < 0.55 or not cx_ok: continue
        if rw < 0.55*nw or rw > 1.55*nw or rh < 14 or rh > 130: continue
        score = rarea * overlap * overlap
        if score > bestscore: bestscore=score; best=k
    print('  red cands', sorted(cand_info, reverse=True)[:6], '-> chosen', best, 'stats', stats2[best].tolist() if best is not None else None)
    if best is None:
        raise SystemExit(f'{eid}: no valid red bar candidate')
    ri=best; rm=lab2==ri
    rys,rxs=np.where(rm); print('  red bbox', [int(rxs.min()),int(rys.min()),int(rxs.max()),int(rys.max())], 'area', len(rxs))
    # outer corners from convex hull of navy top + colored bottom bar (bridging the white band)
    pts = np.column_stack(np.where(nm | rm))[:, ::-1].astype(np.float32)  # (x,y)
    hull = cv2.convexHull(pts).reshape(-1,2)
    peri = cv2.arcLength(hull, True)
    approx = cv2.approxPolyDP(hull, 0.025*peri, True).reshape(-1,2)
    print('  hull approx points', len(approx), [(round(float(p[0]),1), round(float(p[1]),1)) for p in approx])
    if len(approx) == 4:
        qpts = approx.tolist()
    else:
        (cxr,cyr),(wr,hr),ang = cv2.minAreaRect(pts)
        qpts = cv2.boxPoints(((cxr,cyr),(wr,hr),ang)).tolist()
        print('  fallback minAreaRect', [(round(x,1),round(y,1)) for x,y in qpts])
    spts = sorted(qpts, key=lambda p: p[1])
    top2 = sorted(spts[:2], key=lambda p: p[0]); bot2 = sorted(spts[2:], key=lambda p: p[0])
    TL, TR = top2[0], top2[1]; BL, BR = bot2[0], bot2[1]
    TL,TR,BR,BL = (np.float32(p) for p in (TL,TR,BR,BL))
    quad=[(round(float(p[0]),1), round(float(p[1]),1)) for p in [TL,TR,BR,BL]]
    print('  quad', quad)
    allq[eid]=quad
    box=(int(min(TL[0],BL[0])-25), int(min(TL[1],TR[1])-25), int(max(TR[0],BR[0])+25), int(max(BL[1],BR[1])+25))
    cr=im.crop(box); bg=Image.new('RGBA', cr.size, (10,13,20,255)); bg.alpha_composite(cr); c=bg.convert('RGB'); sc=4; c=c.resize((c.width*sc,c.height*sc), Image.Resampling.LANCZOS); d=ImageDraw.Draw(c)
    pts=[((p[0]-box[0])*sc,(p[1]-box[1])*sc) for p in [TL,TR,BR,BL]]; d.polygon(pts, outline=(0,255,0), width=3)
    for px,py in pts: d.ellipse([px-6,py-6,px+6,py+6], fill=(255,0,255))
    o=os.path.join(OUT, f'_badge_quad_check_{eid}.png'); c.save(o); checks.append((eid,c))
json.dump(allq, open(os.path.join(OUT,'rest5_badge_quads.json'),'w'), indent=2)
H=max(c.height for _,c in checks); W=sum(c.width for _,c in checks)+10*(len(checks)+1)
sheet=Image.new('RGB',(W,H+50),'#15161a'); d=ImageDraw.Draw(sheet); x=10
for eid,c in checks:
    sheet.paste(c,(x,10)); d.text((x+6,H+12),eid,fill='white',font=font); x+=c.width+10
o=os.path.join(OUT,'_rest5_badge_quads_check_sheet.png'); sheet.save(o); print('saved',o,sheet.size)