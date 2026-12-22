import os
from PIL import Image, ImageDraw, ImageFont
ROOT = r'C:\Users\lenovo\Documents\deepseek-harness\zhixing-v08-workspace'
OUT = os.path.join(ROOT, 'public', 'assets', 'characters', 'v2_candidates', '04_zhouheng_actions_v1')
ids = ['serious','thinking','meme_aru','meme_derp','meme_dizzy']
font = ImageFont.truetype('C:/Windows/Fonts/msyh.ttc', 28)
tiles=[Image.open(os.path.join(OUT, f'_badge_detect_{eid}.png')).convert('RGB') for eid in ids]
H=max(t.height for t in tiles); W=sum(t.width for t in tiles)+10*(len(tiles)+1)
sheet=Image.new('RGB',(W,H+40),'#15161a'); d=ImageDraw.Draw(sheet); x=10
for eid,t in zip(ids,tiles):
    sheet.paste(t,(x,10)); d.text((x+4,H+12),eid,fill='white',font=font); x+=t.width+10
o=os.path.join(OUT,'_badge_detect_sheet.png'); sheet.save(o); print(o, sheet.size)