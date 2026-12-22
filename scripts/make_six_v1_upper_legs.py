import os
import numpy as np, cv2
from PIL import Image, ImageDraw, ImageFont
ROOT = r'C:\Users\lenovo\Documents\deepseek-harness\zhixing-v08-workspace'
OUT = os.path.join(ROOT, 'public', 'assets', 'characters', 'v2_candidates')
IDS = ['01_shenyan', '02_luwei', '03_jianglan', '05_qinxian', '06_suli', '07_linyu']
NAMES = ['01 沈砚', '02 陆微', '03 江岚', '05 秦弦', '06 苏璃', '07 林语']
LIGHT = (246, 244, 238)
def font(sz):
    for fp in [r'C:\Windows\Fonts\msyhbd.ttc', r'C:\Windows\Fonts\msyh.ttc']:
        if os.path.exists(fp): return ImageFont.truetype(fp, sz)
    return ImageFont.load_default()
def comp(im, cw, ch):
    h, w = im.shape[:2]
    sc = min(cw / w, ch / h)
    nw, nh = int(w * sc), int(h * sc)
    rs = cv2.resize(im, (nw, nh), interpolation=cv2.INTER_AREA if sc < 1 else cv2.INTER_LANCZOS4)
    bg = np.zeros((ch, cw, 3), np.uint8); bg[:] = LIGHT
    ox, oy = (cw - nw) // 2, (ch - nh) // 2
    rgb = rs[:, :, :3].astype(np.float32); al = rs[:, :, 3:4].astype(np.float32) / 255.0
    bg[oy:oy + nh, ox:ox + nw] = (rgb * al + np.array(LIGHT, np.float32).reshape(1, 1, 3) * (1 - al)).astype(np.uint8)
    return bg
f2 = font(18)
legs_sheet = Image.new('RGB', (420 * 6, 34 + 560), (24, 28, 38))
ld = ImageDraw.Draw(legs_sheet)
for i, id_ in enumerate(IDS):
    p = os.path.join(OUT, id_, id_ + '_base_v1.png')
    im = cv2.imread(p, cv2.IMREAD_UNCHANGED)
    h, w = im.shape[:2]; a = im[:, :, 3]
    ys, xs = np.where(a > 8)
    y0, y1, x0, x1 = int(ys.min()), int(ys.max()) + 1, int(xs.min()), int(xs.max()) + 1
    H = y1 - y0; W = x1 - x0
    # upper body crop (upper torso, arms, props)
    uw = int(0.66 * W); uh = int(uw * 1.05)
    cxu = (x0 + x1) // 2
    ux0 = max(0, min(w - uw, cxu - uw // 2)); uy0 = min(h - uh, y0 + int(0.10 * H))
    up = comp(im[uy0:uy0 + uh, ux0:ux0 + uw], 880, 1000)
    Image.fromarray(cv2.cvtColor(up, cv2.COLOR_RGB2BGR)).save(os.path.join(OUT, '_six_v1_upper_' + id_ + '.png'))
    print('upper', id_, 'crop', [ux0, uy0, uw, uh])
    # legs/boots crop: bottom 26% height, width 0.5W centered
    lw = int(0.55 * W); lh = int(0.27 * H)
    lx0 = max(0, min(w - lw, cxu - lw // 2)); ly0 = max(0, y1 - lh)
    leg = comp(im[ly0:ly0 + lh, lx0:lx0 + lw], 420, 560)
    legs_sheet.paste(Image.fromarray(cv2.cvtColor(leg, cv2.COLOR_RGB2BGR)), (i * 420, 34))
    ld.text((i * 420 + 10, 6), NAMES[i] + ' legs / boots', font=f2, fill=(255, 255, 255))
legs_sheet.save(os.path.join(OUT, '_six_v1_legs_sheet.png'))
print('legs saved')