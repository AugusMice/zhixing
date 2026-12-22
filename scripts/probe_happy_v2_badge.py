import os, numpy as np, cv2
from PIL import Image, ImageDraw, ImageFont
ROOT = r'C:\Users\lenovo\Documents\deepseek-harness\zhixing-v08-workspace'
OUT = os.path.join(ROOT, 'public', 'assets', 'characters', 'v2_candidates', '04_zhouheng_actions_v1')
base = cv2.imread(os.path.join(ROOT, 'public/assets/characters/final_v2/04_zhouheng/base.png'), cv2.IMREAD_UNCHANGED)
bc = base[1000:1080, 1360:1440, :3].reshape(-1,3)
print('base badge median BGR', np.median(bc, axis=0))
font = ImageFont.truetype('C:/Windows/Fonts/arialbd.ttf', 13)
for label in ['happy_v2a', 'happy_v2b']:
    p = os.path.join(OUT, f'04_zhouheng_action_{label}.png')
    im = Image.open(p).convert('RGBA')
    arr = np.array(im)
    # navy: blue channel (RGB B) significantly > red, darkish
    r,g,b = arr[:,:,0].astype(int), arr[:,:,1].astype(int), arr[:,:,2].astype(int)
    region = np.zeros(arr.shape[:2], bool); region[1100:1900, 1100:1900] = True
    navy = region & (b > r + 15) & (b > 35) & (b < 160) & (r < 90) & (g < 110) & (arr[:,:,3] > 200)
    n, lab, stats, cent = cv2.connectedComponentsWithStats(navy.astype(np.uint8), 8)
    comps = sorted([(int(stats[i,4]), i) for i in range(1,n)], reverse=True)[:4]
    print(label, 'top navy comps', [(a, [int(v) for v in stats[i,:4]]) for a,i in comps])
    if comps:
        a,i = comps[0]; x,y,w,h,area = stats[i]
        box = (max(0,int(x-30)), max(0,int(y-30)), int(x+w+30), int(y+h+30))
        print(' box', box)
        crop = im.crop(box)
        bg = Image.new('RGBA', crop.size, (10,13,20,255)); bg.alpha_composite(crop); c = bg.convert('RGB')
        sc = 4; c = c.resize((c.width*sc, c.height*sc), Image.Resampling.LANCZOS)
        d = ImageDraw.Draw(c)
        for gx in range(((box[0]+24)//25)*25, box[2], 25):
            xx=(gx-box[0])*sc; d.line([(xx,0),(xx,c.height)], fill=(0,255,255), width=1); d.text((xx+2,2), str(gx), fill=(255,255,0), font=font)
        for gy in range(((box[1]+24)//25)*25, box[3], 25):
            yy=(gy-box[1])*sc; d.line([(0,yy),(c.width,yy)], fill=(0,255,255), width=1); d.text((2,yy+2), str(gy), fill=(255,255,0), font=font)
        o = os.path.join(OUT, f'_badge_probe_{label}.png'); c.save(o); print(o, c.size)