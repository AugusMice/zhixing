import os, numpy as np
from PIL import Image, ImageDraw
ROOT = r'C:\Users\lenovo\Documents\deepseek-harness\zhixing-v08-workspace'
OUT = os.path.join(ROOT, 'public', 'assets', 'characters', 'v2_candidates', '04_zhouheng_poses_v1')
QUADS = {
 'base': ([(1336,940),(1461,940),(1461,1137),(1336,1137)], (1240,880,1560,1200)),
 'praise': ([(1394.5,959.0),(1529.5,960.5),(1533.5,1155.0),(1398.5,1155.0)], (1330,910,1620,1210)),
 'guide': ([(1363.5,948.5),(1492.5,950.8),(1492.5,1139.5),(1363.5,1138.0)], (1300,900,1600,1200)),
 'focus': ([(1389.0,936.5),(1517.5,931.5),(1523.5,1113.5),(1395.0,1119.0)], (1320,890,1600,1180)),
}
PATHS = {'base': os.path.join(ROOT,'public/assets/characters/final_v2/04_zhouheng/base.png'),
 'praise': os.path.join(OUT,'04_zhouheng_pose_praise_v1.png'),
 'guide': os.path.join(OUT,'04_zhouheng_pose_guide_v1.png'),
 'focus': os.path.join(OUT,'04_zhouheng_pose_focus_v1.png')}
for label,(quad,box) in QUADS.items():
    im=Image.open(PATHS[label]).convert('RGBA').crop(box)
    bg=Image.new('RGBA', im.size, (10,13,20,255)); bg.alpha_composite(im); c=bg.convert('RGB').resize((im.width*2, im.height*2), Image.Resampling.LANCZOS)
    d=ImageDraw.Draw(c)
    pts=[((x-box[0])*2,(y-box[1])*2) for x,y in quad]
    d.polygon(pts, outline=(0,255,0), width=2)
    out=os.path.join(OUT, f'_badge_quad_check_{label}.png'); c.save(out); print(out)