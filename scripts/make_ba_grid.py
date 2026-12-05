from PIL import Image, ImageDraw
import os

images_info = [
    ('ba_pure_cel_01.png', 'BA-1: 纯正 2D 赛璐珞 (Pure 2D Cel)'),
    ('ba_visual_novel_02.png', 'BA-2: 视觉小说立像 (VN Sprite)'),
    ('ba_key_visual_03.png', 'BA-3: 极简纯平面线稿 (Flat Keyframe)'),
    ('ba_chibi_cute_04.png', 'BA-4: 灵动二次元 (Expressive Anime)'),
]

dir_path = 'public/assets/art_test_ba'
loaded_imgs = []
for fname, title in images_info:
    fpath = os.path.join(dir_path, fname)
    if os.path.exists(fpath):
        img = Image.open(fpath).convert('RGB')
        img_thumb = img.resize((512, 512), Image.Resampling.LANCZOS)
        draw = ImageDraw.Draw(img_thumb)
        draw.rectangle([(0, 0), (512, 36)], fill=(12, 16, 26))
        draw.text((10, 8), title, fill=(240, 240, 240))
        loaded_imgs.append(img_thumb)

# 拼成 2x2 网格
grid_w = 512 * 2
grid_h = 512 * 2
grid_img = Image.new('RGB', (grid_w, grid_h), color=(15, 20, 30))

for idx, img in enumerate(loaded_imgs):
    r = idx // 2
    c = idx % 2
    grid_img.paste(img, (c * 512, r * 512))

out_path = os.path.join(dir_path, 'ba_comparison_grid.png')
grid_img.save(out_path, quality=92)
print("BA Grid saved to:", out_path)
