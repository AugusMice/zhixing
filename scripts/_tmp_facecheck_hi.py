from PIL import Image, ImageDraw, ImageFont
B='public/assets/characters/v2_candidates'
items=[('01 v4 mature', B+'/01_shenyan/01_shenyan_base_v4.png'),('02 v4 cool', B+'/02_luwei/02_luwei_base_v4.png'),('05 v4 deadpan', B+'/05_qinxian/05_qinxian_base_v4.png'),('06 v4 devil', B+'/06_suli/06_suli_base_v4.png')]
font=ImageFont.truetype('C:/Windows/Fonts/arialbd.ttf', 30); H=760; GAP=20; TOP=70
cells=[]
for name,p in items:
    im=Image.open(p).convert('RGBA'); bb=im.getchannel('A').getbbox(); im=im.crop(bb); w,h=im.size
    crop=im.crop((int(w*0.24),0,int(w*0.76),int(h*0.285)))
    cw,ch=crop.size; fw=int(cw*H/ch); cells.append((name,crop.resize((fw,H), Image.LANCZOS)))
W=GAP+sum(c.width+GAP for _,c in cells); sheet=Image.new('RGB',(W,H+TOP+GAP),(232,235,242)); d=ImageDraw.Draw(sheet); x=GAP
for name,c in cells:
    bg=Image.new('RGBA',(c.width,H),(232,235,242,255)); bg.alpha_composite(c); sheet.paste(bg.convert('RGB'),(x,TOP))
    tw=d.textlength(name,font=font); d.text((x+max(0,(c.width-tw)//2),22),name,fill=(20,24,36),font=font); x+=c.width+GAP
out=B+'/_v4_facecheck_hi.png'; sheet.save(out); print(out, sheet.size)