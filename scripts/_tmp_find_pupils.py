import numpy as np
from PIL import Image
RAW = 'public/assets/characters/v2_candidates/04_zhouheng_expressions_raw/04_zhouheng_expr_meme_aru_raw.png'
im = Image.open(RAW).convert('RGBA')
im.crop((540, 480, 1260, 1040)).resize((1440, 1120), Image.Resampling.NEAREST).save('public/assets/characters/v2_candidates/04_zhouheng_expressions_raw/_aru_eyes_2x.png')
arr = np.array(im)
gray = arr[:,:,:3].mean(axis=2)
alpha = arr[:,:,3]
mask = (alpha>100) & (gray<95)
sub = mask[600:1050, 550:1250]
vis = np.zeros_like(sub, dtype=bool)
comps = []
H,W = sub.shape
for y in range(H):
    for x in range(W):
        if sub[y,x] and not vis[y,x]:
            stack=[(y,x)]; vis[y,x]=True; pts=[]
            while stack:
                cy,cx=stack.pop(); pts.append((cy,cx))
                for dy,dx in ((0,1),(0,-1),(1,0),(-1,0)):
                    ny,nx=cy+dy,cx+dx
                    if 0<=ny<H and 0<=nx<W and sub[ny,nx] and not vis[ny,nx]:
                        vis[ny,nx]=True; stack.append((ny,nx))
            ysn=[p[0]+600 for p in pts]; xsn=[p[1]+550 for p in pts]
            comps.append((len(pts), min(xsn), min(ysn), max(xsn), max(ysn)))
for c in sorted(comps, key=lambda t:-t[0])[:25]:
    print(c)
