import os, numpy as np
from PIL import Image, ImageDraw, ImageFont
ROOT = r'C:\Users\lenovo\Documents\deepseek-harness\zhixing-v08-workspace'
OUT = os.path.join(ROOT, 'public', 'assets', 'characters', 'v2_candidates', '04_zhouheng_actions_v1')
FONT='C:/Windows/Fonts/msyh.ttc'
fb=ImageFont.truetype(FONT,30); fh=ImageFont.truetype(FONT,38); fs=ImageFont.truetype(FONT,26)
def premult_resize(im, size):
    arr=np.array(im.convert('RGBA'),dtype=np.float32); a=arr[:,:,3:4]/255.0
    pm=np.concatenate([arr[:,:,:3]*a,arr[:,:,3:4]],axis=2)
    pim=Image.fromarray(np.clip(pm,0,255).astype(np.uint8),'RGBA').resize(size,Image.Resampling.LANCZOS)
    p=np.array(pim,dtype=np.float32); pa=p[:,:,3:4]/255.0
    rgb=np.where(pa>1e-4,p[:,:,:3]/np.maximum(pa,1e-4),0.0)
    return Image.fromarray(np.concatenate([np.clip(rgb,0,255),p[:,:,3:4]],axis=2).astype(np.uint8),'RGBA')
items=[('v1 · 原版（单眼出错）', os.path.join(OUT,'04_zhouheng_action_happy_v1.png')), ('v2a · 双眼笑弧（推荐）', os.path.join(OUT,'04_zhouheng_action_happy_v2a.png')), ('v2b · 眨眼+清晰开眼', os.path.join(OUT,'04_zhouheng_action_happy_v2b.png'))]
loaded=[(lab,Image.open(p).convert('RGBA')) for lab,p in items]
W,H=660,990; M,G,HEAD,CAP=20,16,84,52; cols,rows=3,2
sheet=Image.new('RGB',(M*2+cols*W+(cols-1)*G, HEAD+M+rows*(H+CAP)+(rows-1)*G),'#15161a'); d=ImageDraw.Draw(sheet)
d.text((M,24),'ZHOU HENG V2 — HAPPY ACTION EYE FIX QA · 上深底 #0A0D14 / 下浅底 #F6F4EE',fill='white',font=ImageFont.truetype(FONT,36))
for row,(bg,tag) in enumerate([((10,13,20),'DARK'),((246,244,238),'LIGHT')]):
    for col,(lab,im) in enumerate(loaded):
        x=M+col*(W+G); y=HEAD+M+row*(H+CAP+G); tile=Image.new('RGBA',(W,H),bg+(255,))
        r=min(W/im.width,H/im.height); nw,nh=max(1,int(im.width*r)),max(1,int(im.height*r))
        tile.alpha_composite(premult_resize(im,(nw,nh)),((W-nw)//2,(H-nh)//2)); sheet.paste(tile.convert('RGB'),(x,y))
        d.text((x+4,y+H+8),f'{lab} [{tag}]',fill='white' if row==0 else '#20242e',font=fb)
o=os.path.join(OUT,'_actions_happy_v2_qa_dark_light.png'); sheet.save(o); print('saved',o)
# face zoom sheet: v1, v2a, v2b
face_boxes={'v1':(1050,480,1750,1050),'v2a':(1050,500,1750,1100),'v2b':(1050,500,1750,1100)}
keys=['v1','v2a','v2b']; fw,fh2=700,640
fz=Image.new('RGB',(M*2+3*fw+2*G, 90+fh2+CAP),'#15161a'); fd=ImageDraw.Draw(fz)
fd.text((M,22),'HAPPY 面部 1:1 放大 — v1 原版 / v2a 双眼笑弧（推荐）/ v2b 眨眼+清晰开眼',fill='white',font=ImageFont.truetype(FONT,34))
for i,(k,(lab,im)) in enumerate(zip(keys,loaded)):
    cr=im.crop(face_boxes[k]); bg=Image.new('RGBA',cr.size,(246,244,238,255)); bg.alpha_composite(cr)
    c=bg.convert('RGB').resize((fw,fh2),Image.Resampling.LANCZOS); x=M+i*(fw+G); fz.paste(c,(x,90))
    fd.text((x+4,90+fh2+8),lab,fill='white',font=fs)
o=os.path.join(OUT,'_actions_happy_v2_face_zoom.png'); fz.save(o); print('saved',o)
# badge zoom sheet post-shift (shifted +32)
bquads={'v1':[(1400,1386),(1538,1396),(1523,1589),(1385,1580)],'v2a':[(1328,1393+32),(1452,1406+32),(1434,1581+32),(1307,1564+32)],'v2b':[(1353,1246+32),(1483,1261+32),(1464,1440+32),(1334,1422+32)]}
bw,bh=340,460; bz=Image.new('RGB',(M*2+3*bw+2*G, 90+bh+CAP),'#15161a'); bd=ImageDraw.Draw(bz)
bd.text((M,24),'胸牌透视替换复检 — v1 / v2a / v2b（ZHISTAR / ZS-06）',fill='white',font=ImageFont.truetype(FONT,34))
for i,(k,(lab,im)) in enumerate(zip(keys,loaded)):
    q=bquads[k]; xs=[p[0] for p in q]; ys=[p[1] for p in q]; box=(min(xs)-25,min(ys)-25,max(xs)+25,max(ys)+25)
    cr=im.crop(box); bg=Image.new('RGBA',cr.size,(10,13,20,255)); bg.alpha_composite(cr)
    c=bg.convert('RGB').resize((bw,bh),Image.Resampling.LANCZOS); x=M+i*(bw+G); bz.paste(c,(x,90)); bd.text((x+4,90+bh+8),lab,fill='white',font=ImageFont.truetype(FONT,26))
o=os.path.join(OUT,'_actions_happy_v2_badge_zoom.png'); bz.save(o); print('saved',o)
# clean light previews for both
for key,im in [('v2a',loaded[1][1]),('v2b',loaded[2][1])]:
    tile=Image.new('RGBA',(1000,1500),(246,244,238,255)); r=min(1000/im.width,1500/im.height); nw,nh=max(1,int(im.width*r)),max(1,int(im.height*r))
    tile.alpha_composite(premult_resize(im,(nw,nh)),((1000-nw)//2,(1500-nh)//2)); p=os.path.join(OUT,f'_preview_happy_{key}_light.png'); tile.convert('RGB').save(p); print('saved',p)