from PIL import Image, ImageDraw, ImageFont
import os

images_info = [
    ('style_A_blue_archive.png', 'A: 清透赛璐珞 (蔚蓝档案/清新高明度)'),
    ('style_B_arknights_techwear.png', 'B: 机能轻科幻 (明日方舟/克制机能)'),
    ('style_C_light_novel_painterly.png', 'C: 柔和质感 (轻小说/温润光影)'),
    ('style_D_neo_minimalist.png', 'D: 极简流线 (清透向量/高科立绘)'),
    ('style_E_neo_oriental.png', 'E: 新中式轻科幻 (沈砚/流线长裙)'),
]

dir_path = 'public/assets/art_test'
loaded_imgs = []
for fname, title in images_info:
    fpath = os.path.join(dir_path, fname)
    if os.path.exists(fpath):
        img = Image.open(fpath).convert('RGB')
        # 缩小为 512x512 便于拼接展示
        img_thumb = img.resize((512, 512), Image.Resampling.LANCZOS)
        
        # 在图片顶部加半透明文字条
        draw = ImageDraw.Draw(img_thumb)
        draw.rectangle([(0, 0), (512, 40)], fill=(10, 14, 24))
        # 简单字样
        draw.text((12, 10), title, fill=(240, 240, 240))
        loaded_imgs.append(img_thumb)

# 拼成 3 列 x 2 行的网格 (每张 512x512)
grid_w = 512 * 3
grid_h = 512 * 2
grid_img = Image.new('RGB', (grid_w, grid_h), color=(15, 20, 30))

for idx, img in enumerate(loaded_imgs):
    r = idx // 3
    c = idx % 3
    grid_img.paste(img, (c * 512, r * 512))

out_path = os.path.join(dir_path, 'style_comparison_grid.png')
grid_img.save(out_path, quality=92)
print("Grid saved to:", out_path)
