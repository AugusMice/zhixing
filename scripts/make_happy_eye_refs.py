import os
from PIL import Image
ROOT = r'C:\Users\lenovo\Documents\deepseek-harness\zhixing-v08-workspace'
p = os.path.join(ROOT, 'public', 'assets', 'characters', 'final_v2', '04_zhouheng', 'expressions', 'base_happy.png')
im = Image.open(p).convert('RGBA')
print(im.size)
W,H = im.size
bg = Image.new('RGBA', im.size, (246,244,238,255)); bg.alpha_composite(im)
# crop upper area; use bbox
a = im.split()[3]; bbox = a.getbbox(); print('bbox', bbox)
# head approx upper center: crop from bbox [center x +- 25% height, top..45% height]
x0,y0,x1,y1 = bbox
w = x1-x0; h=y1-y0
box = (int(x0 + w*0.30), int(y0 - h*0.01), int(x0 + w*0.78), int(y0 + h*0.26))
c = bg.crop(box).convert('RGB')
s = min(3.0, 1400 / max(c.size))
c = c.resize((int(c.width*s), int(c.height*s)), Image.Resampling.LANCZOS)
out = os.path.join(ROOT, 'public/assets/characters/v2_candidates/04_zhouheng_actions_v1', '_ref_lobby_happy_face.png')
c.save(out); print(out, c.size)
# happy action face crop at full res
p2 = os.path.join(ROOT, 'public', 'assets', 'characters', 'v2_candidates', '04_zhouheng_actions_v1', '04_zhouheng_action_happy_v1.png')
im2 = Image.open(p2).convert('RGBA'); bg2 = Image.new('RGBA', im2.size, (246,244,238,255)); bg2.alpha_composite(im2)
c2 = bg2.crop((1050, 480, 1750, 1050)).convert('RGB')
c2 = c2.resize((1400, 1140), Image.Resampling.LANCZOS)
out2 = os.path.join(ROOT, 'public/assets/characters/v2_candidates/04_zhouheng_actions_v1', '_zoom_happy_eye_problem.png')
c2.save(out2); print(out2, c2.size)