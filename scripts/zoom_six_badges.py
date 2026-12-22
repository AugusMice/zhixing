import os
import numpy as np, cv2
from PIL import Image, ImageDraw, ImageFont
OUT = r'C:\Users\lenovo\Documents\deepseek-harness\zhixing-v08-workspace\public\assets\characters\v2_candidates'
LIGHT = (246, 244, 238)
jobs = [
    ('01_shenyan', 1520, 800, 230, 300),
    ('02_luwei', 1410, 800, 280, 340),
    ('03_jianglan', 1550, 1080, 260, 300),
    ('05_qinxian', 1320, 740, 240, 360),
]
PW, PH = 600, 700
sheet = Image.new('RGB', (PW * 4, PH + 34), (24, 28, 38))
d = ImageDraw.Draw(sheet)
def font(sz):
    for fp in [r'C:\Windows\Fonts\msyhbd.ttc', r'C:\Windows\Fonts\msyh.ttc']:
        if os.path.exists(fp): return ImageFont.truetype(fp, sz)
    return ImageFont.load_default()
f = font(18)
for i, (id_, x, y, w, h) in enumerate(jobs):
    raw = os.path.join(OUT, id_, 'raw_pre_alpha_v1', id_ + '_base_v1_raw.png')
    im = cv2.imread(raw, cv2.IMREAD_UNCHANGED)
    crop = im[y:y + h, x:x + w]
    sc = min((PW - 10) / w, (PH - 10) / h)
    rs = cv2.resize(crop, (int(w * sc), int(h * sc)), interpolation=cv2.INTER_LANCZOS4)
    bg = np.zeros((PH, PW, 3), np.uint8); bg[:] = LIGHT
    ox, oy = (PW - rs.shape[1]) // 2, (PH - rs.shape[0]) // 2
    rgb = rs[:, :, :3].astype(np.float32); al = rs[:, :, 3:4].astype(np.float32) / 255.0
    bg[oy:oy + rs.shape[0], ox:ox + rs.shape[1]] = (rgb * al + np.array(LIGHT, np.float32).reshape(1, 1, 3) * (1 - al)).astype(np.uint8)
    sheet.paste(Image.fromarray(cv2.cvtColor(bg, cv2.COLOR_RGB2BGR)), (i * PW, 34))
    d.text((i * PW + 10, 6), id_ + ' badge zoom', font=f, fill=(255, 255, 255))
sheet.save(os.path.join(OUT, '_six_v1_badge_zoom_check.png'))
print('saved')