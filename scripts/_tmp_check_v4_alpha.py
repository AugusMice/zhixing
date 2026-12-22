from PIL import Image
import os
B='public/assets/characters/v2_candidates'
files=[('01','01_shenyan','01_shenyan_base_v4.png'),('02','02_luwei','02_luwei_base_v4.png'),('03','03_jianglan','03_jianglan_base_v3.png'),('05','05_qinxian','05_qinxian_base_v4.png'),('06','06_suli','06_suli_base_v4.png'),('07','07_linyu','07_linyu_base_v3.png')]
for k,d,f in files:
    im=Image.open(os.path.join(B,d,f)); a=im.getchannel('A'); bb=a.getbbox(); w,h=im.size
    hist=a.histogram(); semi=sum(hist[1:250]); zero=hist[0]
    print(k, im.mode, f'{w}x{h}', 'bbox', bb, 'margins', (bb[0], bb[1], w-bb[2], h-bb[3]) if bb else None, 'alpha0%', round(100*zero/(w*h),1), 'semi%', round(100*semi/(w*h),2))