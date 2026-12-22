from PIL import Image
import os
base='public/assets/characters'
items=[('ZhouHeng FINAL', base+'/final_v2/04_zhouheng/base.png'), ('01 v1', base+'/v2_candidates/01_shenyan/01_shenyan_base_v1.png'), ('01 v2', base+'/v2_candidates/01_shenyan/01_shenyan_base_v2.png'), ('02 v1', base+'/v2_candidates/02_luwei/02_luwei_base_v1.png'), ('02 v2', base+'/v2_candidates/02_luwei/02_luwei_base_v2.png')]
H=1300
cols=[]
for name,p in items:
    im=Image.open(p).convert('RGBA')
    bb=im.getchannel('A').getbbox(); im=im.crop(bb)
    w=int(im.width*H/im.height); im=im.resize((w,H), Image.LANCZOS)
    bg=Image.new('RGBA',(w,H),(238,240,244,255)); bg.alpha_composite(im); cols.append((name,bg))
W=sum(c.width for _,c in cols)+20*(len(cols)+1)
sheet=Image.new('RGB',(W,H+70),(225,228,235)); x=20
for name,c in cols:
    sheet.paste(c.convert('RGB'),(x,55)); x+=c.width+20
out='public/assets/characters/v2_candidates/_compare_zhouheng_vs_v2pilot.png'
sheet.save(out); print(out, sheet.size)