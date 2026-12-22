import os
from PIL import Image

os.makedirs('public/assets/characters/v2_candidates/04_zhouheng_hd_patch', exist_ok=True)
src = 'public/assets/characters/v2_candidates/04_zhouheng_playbook_v1/04_zhouheng_P2_1hop_4K_arona_sharp_lining.png'
im = Image.open(src).convert('RGBA')
# Square crop covering head, ahoge, glowing inner hair, right hand + stylus, collar, upper capelet, and badge
box = (760, 0, 1960, 1200)  # 1200x1200
crop = im.crop(box)
out = 'public/assets/characters/v2_candidates/04_zhouheng_hd_patch/P2_upper_1200.png'
crop.save(out)
print('Saved crop:', out, crop.size, 'alpha bbox:', crop.getchannel('A').getbbox())
