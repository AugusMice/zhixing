import os, numpy as np, cv2
from PIL import Image, ImageDraw
ROOT = r'C:\Users\lenovo\Documents\deepseek-harness\zhixing-v08-workspace'
OUT = os.path.join(ROOT, 'public', 'assets', 'characters', 'v2_candidates', '04_zhouheng_actions_v1')
def line_fit_x_of_y(ys, xs):
    A = np.polyfit(np.array(ys,float), np.array(xs,float), 1); return A
def line_fit_y_of_x(xs, ys):
    A = np.polyfit(np.array(xs,float), np.array(ys,float), 1); return A
def inter_xy(lx, ly):  # x = a*y+b ; y = c*x+d
    a,b = lx; c,d = ly
    y = (c*b + d) / (1 - c*a); x = a*y + b; return (float(x), float(y))
QUADS = {}
for label in ['happy_v2a', 'happy_v2b']:
    im = Image.open(os.path.join(OUT, f'04_zhouheng_action_{label}.png')).convert('RGBA')
    arr = np.array(im); r,g,b = arr[:,:,0].astype(int), arr[:,:,1].astype(int), arr[:,:,2].astype(int)
    reg = np.zeros(arr.shape[:2], bool); reg[1150:1700, 1250:1550] = True
    yy,xx = np.indices(arr.shape[:2])
    navy = reg & (b > r + 15) & (b > 35) & (b < 160) & (r < 90) & (g < 110) & (arr[:,:,3] > 200)
    n, lab, stats, cent = cv2.connectedComponentsWithStats(navy.astype(np.uint8), 8)
    i = max(range(1,n), key=lambda k: stats[k,4])
    navy_main = lab == i; ys,xs = np.where(navy_main)
    nl_y=[]; nl_x=[]; nr_y=[]; nr_x=[]
    for y in range(ys.min()+8, ys.max()-6):
        row = np.where(navy_main[y])[0]; nl_y.append(y); nl_x.append(row.min()); nr_y.append(y); nr_x.append(row.max())
    lx = line_fit_x_of_y(nl_y, nl_x); rx = line_fit_x_of_y(nr_y, nr_x)
    top_x=[]; top_y=[]
    for x in range(int(np.percentile(xs,10)), int(np.percentile(xs,90))):
        col = np.where(navy_main[:,x])[0]; top_x.append(x); top_y.append(col.min())
    ty = line_fit_y_of_x(top_x, top_y)
    # red bar
    red = reg & (r > 140) & (r > g + 50) & (r > b + 55) & (g > 50) & (g < 140) & (arr[:,:,3] > 200)
    red &= (yy > ys.max()-10) & (yy < ys.max()+80) & (xx > xs.min()-20) & (xx < xs.max()+20)
    n2, lab2, stats2, cent2 = cv2.connectedComponentsWithStats(red.astype(np.uint8), 8)
    j = max(range(1,n2), key=lambda k: stats2[k,4]); red_main = lab2 == j
    rys, rxs = np.where(red_main)
    rl_y=[]; rl_x=[]; rr_y=[]; rr_x=[]
    for y in range(rys.min()+3, rys.max()-2):
        row = np.where(red_main[y])[0]
        if len(row)>3: rl_y.append(y); rl_x.append(row.min()); rr_y.append(y); rr_x.append(row.max())
    rlx = line_fit_x_of_y(rl_y, rl_x); rrx = line_fit_x_of_y(rr_y, rr_x)
    bx=[]; by=[]
    for x in range(int(np.percentile(rxs,10)), int(np.percentile(rxs,90))):
        col = np.where(red_main[:,x])[0]
        if len(col)>2: bx.append(x); by.append(col.max())
    byy = line_fit_y_of_x(bx, by)
    # use navy left/right line or red left/right line? Outer left edge continuous; average fits middle? use red line for lower, navy for upper; likely slightly differ due border thickness; compute corners with combined: left = navy left (roughly same)
    left = line_fit_x_of_y(nl_y + rl_y, nl_x + rl_x) if abs(np.polyfit(rl_y, rl_x, 1)[0] - np.polyfit(nl_y, nl_x, 1)[0])<0.05 else lx
    right = line_fit_x_of_y(nr_y + rr_y, nr_x + rr_x) if abs(np.polyfit(rr_y, rr_x, 1)[0] - np.polyfit(nr_y, nr_x, 1)[0])<0.05 else rx
    TL = inter_xy(left, ty); TR = inter_xy(right, ty); BR = inter_xy(right, byy); BL = inter_xy(left, byy)
    QUADS[label] = [TL,TR,BR,BL]
    print(label, 'navy bbox', [int(xs.min()),int(ys.min()),int(xs.max()),int(ys.max())], 'red bbox', [int(rxs.min()),int(rys.min()),int(rxs.max()),int(rys.max())])
    print('  quad', [(round(p[0],1), round(p[1],1)) for p in [TL,TR,BR,BL]])
    # overlay check crop
    box = (int(min(TL[0],BL[0])-25), int(min(TL[1],TR[1])-25), int(max(TR[0],BR[0])+25), int(max(BL[1],BR[1])+25))
    cr = im.crop(box); bg = Image.new('RGBA', cr.size, (10,13,20,255)); bg.alpha_composite(cr); c = bg.convert('RGB')
    sc=4; c = c.resize((c.width*sc, c.height*sc), Image.Resampling.LANCZOS); d = ImageDraw.Draw(c)
    pts = [((p[0]-box[0])*sc, (p[1]-box[1])*sc) for p in [TL,TR,BR,BL]]
    d.polygon(pts, outline=(0,255,0), width=3)
    for px,py in pts: d.ellipse([px-6,py-6,px+6,py+6], fill=(255,0,255))
    o = os.path.join(OUT, f'_badge_quad_check_{label}.png'); c.save(o); print(' saved', o, c.size)
# base badge crop with SRC_Q overlay
base = Image.open(os.path.join(ROOT, 'public/assets/characters/final_v2/04_zhouheng/base.png')).convert('RGBA')
srcq = [(1336,940),(1461,940),(1461,1137),(1336,1137)]
box=(1290,900,1500,1180); cr=base.crop(box); bg=Image.new('RGBA', cr.size, (10,13,20,255)); bg.alpha_composite(cr); c=bg.convert('RGB'); sc=4; c=c.resize((c.width*sc,c.height*sc), Image.Resampling.LANCZOS); d=ImageDraw.Draw(c)
pts=[((x-box[0])*sc,(y-box[1])*sc) for x,y in srcq]; d.polygon(pts, outline=(0,255,0), width=3)
o=os.path.join(OUT, '_badge_quad_check_base_src.png'); c.save(o); print('base saved', o)