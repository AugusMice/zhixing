from PIL import Image, ImageDraw, ImageFont
B='public/assets/characters'
items=[
 ('Zhou Heng REF', B+'/final_v2/04_zhouheng/base.png'),
 ('01 Shen Yan', B+'/v2_candidates/01_shenyan/01_shenyan_base_v4.png'),
 ('02 Lu Wei', B+'/v2_candidates/02_luwei/02_luwei_base_v4.png'),
 ('03 Jiang Lan', B+'/v2_candidates/03_jianglan/03_jianglan_base_v3.png'),
 ('05 Qin Xian', B+'/v2_candidates/05_qinxian/05_qinxian_base_v4.png'),
 ('06 Su Li', B+'/v2_candidates/06_suli/06_suli_base_v4.png'),
 ('07 Lin Yu', B+'/v2_candidates/07_linyu/07_linyu_base_v3.png'),
]
font=ImageFont.truetype('C:/Windows/Fonts/arialbd.ttf', 30); GAP=24; TOP=80; FH=560
cells=[]
for name,p in items:
    im=Image.open(p).convert('RGBA'); bb=im.getchannel('A').getbbox(); im=im.crop(bb)
    w,h=im.size
    crop=im.crop((int(w*0.22), int(h*0.0), int(w*0.78), int(h*0.30)))
    cw,ch=crop.size; fw=int(round(cw*FH/ch)); crop=crop.resize((fw,FH), Image.LANCZOS)
    cells.append((name,crop))
W=GAP+sum(c.width+GAP for _,c in cells)
sheet=Image.new('RGB',(W,FH+TOP+GAP),(232,235,242)); d=ImageDraw.Draw(sheet); x=GAP
for name,c in cells:
    bg=Image.new('RGBA',(c.width,FH),(232,235,242,255)); bg.alpha_composite(c); sheet.paste(bg.convert('RGB'),(x,TOP))
    tw=d.textlength(name,font=font); d.text((x+max(0,(c.width-tw)//2), 24), name, fill=(24,28,40), font=font)
    x+=c.width+GAP
out=B+'/v2_candidates/_v4_faces_closeup.png'; sheet.save(out); print(out, sheet.size)