import os, json
import numpy as np, cv2
from PIL import Image, ImageDraw, ImageFont
ROOT = r'C:\Users\lenovo\Documents\deepseek-harness\zhixing-v08-workspace'
OUT = os.path.join(ROOT, 'public', 'assets', 'characters', 'v2_candidates', '04_zhouheng_actions_v1')
IDS = ['serious','thinking','meme_aru','meme_derp','meme_dizzy']
rep = json.load(open(os.path.join(OUT, 'rest5_finalize_report.json')))
font = ImageFont.truetype('C:/Windows/Fonts/msyh.ttc', 32)
small = ImageFont.truetype('C:/Windows/Fonts/msyh.ttc', 26)
FACE_CENTERS = {'serious': (1245,462), 'thinking': (1047,411), 'meme_aru': (1434,465), 'meme_derp': (1310,475), 'meme_dizzy': (1152,471)}
imgs = {eid: Image.open(os.path.join(OUT, f'04_zhouheng_action_{eid}_v1.png')).convert('RGBA') for eid in IDS}
# --- metrics ---
for eid in IDS:
    arr = np.array(imgs[eid]); a = arr[:,:,3]
    ys,xs = np.where(a>8); bbox=[int(xs.min()),int(ys.min()),int(xs.max()),int(ys.max())]
    n,lab,stats,cent = cv2.connectedComponentsWithStats((a>8).astype(np.uint8),8)
    sizes = sorted([int(stats[k,4]) for k in range(1,n)], reverse=True)
    nz = arr[a==0][:,:3].max() if (a==0).any() else 0
    print(eid, 'size', imgs[eid].size, 'bbox', bbox, 'margins LTRB', [bbox[0],bbox[1],2730-1-bbox[2],4096-1-bbox[3]], 'comps', len(sizes), sizes[:6], 'maxRGB_where_alpha0', int(nz), 'min_alpha_nonzero', int(a[a>0].min()))
# --- contact sheet dark/light ---
tile_w, tile_h = 500, 750
sheet = Image.new('RGB', (5*tile_w + 6*12, 2*(tile_h+34) + 12), '#111318'); d = ImageDraw.Draw(sheet)
for row_i, (bgc, tag) in enumerate([((246,244,238,255),'light'), ((10,13,20,255),'dark')]):
    for i,eid in enumerate(IDS):
        bg = Image.new('RGBA', imgs[eid].size, bgc); bg.alpha_composite(imgs[eid]); t = bg.convert('RGB').resize((tile_w, tile_h), Image.Resampling.LANCZOS)
        x = 12 + i*(tile_w+12); y = 12 + row_i*(tile_h+34)
        sheet.paste(t,(x,y)); d.text((x+6,y+tile_h+2), f'{eid} ({tag})', fill='white', font=small)
o = os.path.join(OUT,'_rest5_final_contact_dark_light.png'); sheet.save(o); print('saved', o, sheet.size)
# --- individual previews ---
for eid in IDS:
    for bgc, tag in [((246,244,238,255),'light'), ((10,13,20,255),'dark')]:
        bg = Image.new('RGBA', imgs[eid].size, bgc); bg.alpha_composite(imgs[eid]); t = bg.convert('RGB').resize((800,1200), Image.Resampling.LANCZOS)
        o = os.path.join(OUT, f'_final_{eid}_{tag}.png'); t.save(o); print('saved', o)
# --- face sheet ---
ft=[]
for eid in IDS:
    cx,cy = FACE_CENTERS[eid]; r=330; box=(cx-r,cy-r,cx+r,cy+r)
    bg = Image.new('RGBA', imgs[eid].size, (246,244,238,255)); bg.alpha_composite(imgs[eid]); cr = bg.convert('RGB').crop(box).resize((660,660), Image.Resampling.LANCZOS)
    ft.append((eid,cr))
sheet = Image.new('RGB', (5*660+6*10, 660+34+20), '#111318'); d = ImageDraw.Draw(sheet)
for i,(eid,c) in enumerate(ft):
    x=10+i*670; sheet.paste(c,(x,10)); d.text((x+6,660+24), eid, fill='white', font=font)
o = os.path.join(OUT,'_rest5_final_face_sheet.png'); sheet.save(o); print('saved', o, sheet.size)
# --- badge sheet from transformed quads ---
Q = json.load(open(os.path.join(OUT,'rest5_badge_quads.json')))
bt=[]
for eid in IDS:
    rawq = np.float32(Q[eid]); rinfo = rep[eid]; sc = rinfo['scale']; px,py = rinfo['paste_xy']; pb = rinfo['pre_bbox']
    offy = 16 if eid in ('serious','meme_aru') else 0
    # pre-ext bbox is in ext coords; raw quad -> ext coords: add offy to y; then subtract pre_bbox min; scale; add paste
    q2 = rawq.copy(); q2[:,1] += offy
    q2[:,0] = (q2[:,0] - pb[0])*sc + px; q2[:,1] = (q2[:,1] - pb[1])*sc + py
    x0,y0 = q2[:,0].min()-25, q2[:,1].min()-25; x1,y1 = q2[:,0].max()+25, q2[:,1].max()+25
    box=(int(x0),int(y0),int(x1),int(y1)); bg = Image.new('RGBA', imgs[eid].size, (10,13,20,255)); bg.alpha_composite(imgs[eid]); cr = bg.convert('RGB').crop(box)
    z = 4; cr = cr.resize((cr.width*z, cr.height*z), Image.Resampling.LANCZOS); bt.append((eid,cr))
H=max(c.height for _,c in bt); W=sum(c.width for _,c in bt)+10*(len(bt)+1)
sheet=Image.new('RGB',(W,H+34+10),'#111318'); d=ImageDraw.Draw(sheet); x=10
for eid,c in bt:
    sheet.paste(c,(x,10)); d.text((x+6,H+18),eid,fill='white',font=font); x+=c.width+10
o = os.path.join(OUT,'_rest5_final_badge_sheet.png'); sheet.save(o); print('saved', o, sheet.size)
# --- cap repair zoom ---
ct=[]
for eid in ['serious','meme_aru']:
    a = np.array(imgs[eid]); ys,xs = np.where(a[:,:,3]>8); xm=(xs.min()+xs.max())//2
    # find ahoge top: pixels y<120
    selx = xs[ys<140]; cx = int((selx.min()+selx.max())/2)
    box=(cx-170, 0, cx+170, 260); bg = Image.new('RGBA', imgs[eid].size, (20,22,30,255)); bg.alpha_composite(imgs[eid]); cr = bg.convert('RGB').crop(box); z=3; cr=cr.resize((cr.width*z, cr.height*z), Image.Resampling.LANCZOS); ct.append((eid,cr))
W=sum(c.width for _,c in ct)+10*3; H=max(c.height for _,c in ct)+34+10
sheet=Image.new('RGB',(W,H),'#111318'); d=ImageDraw.Draw(sheet); x=10
for eid,c in ct:
    sheet.paste(c,(x,10)); d.text((x+6,H-36), eid+' top cap', fill='white', font=font); x+=c.width+10
o = os.path.join(OUT,'_rest5_capfix_zoom.png'); sheet.save(o); print('saved', o, sheet.size)