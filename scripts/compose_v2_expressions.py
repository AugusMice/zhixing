import numpy as np
from PIL import Image, ImageDraw
from pathlib import Path

base_path = Path('public/assets/characters/final_v2/04_zhouheng/base.png')
raw_dir = Path('public/assets/characters/v2_candidates/04_zhouheng/pack1_raw')
out_dir = Path('public/assets/characters/final_v2/04_zhouheng/expressions')
out_dir.mkdir(parents=True, exist_ok=True)

base_im = Image.open(base_path).convert('RGBA')
base = np.array(base_im)
H, W = base.shape[:2]

# 在颈部/发夹/脸颊外轮廓区域搜索最佳平移 (dx, dy)，让五官与头型严丝合缝对齐 base
def find_best_shift(ref_arr, mov_arr):
    # 取头部非五官外框 + 领口作为对齐参考区 y:[80..360], x:[340..630]
    ref_g = ref_arr[80:360, 340:630, :3].mean(axis=2).astype(np.float32)
    ref_a = (ref_arr[80:360, 340:630, 3] > 128).astype(np.float32)
    mov_g = mov_arr[:, :, :3].mean(axis=2).astype(np.float32)
    mov_a = (mov_arr[:, :, 3] > 128).astype(np.float32)
    # 屏蔽掉面部五官变化区 (y:160..280, x:420..560 -> 相对 [80..200, 80..220])
    w_mask = np.ones_like(ref_g)
    w_mask[80:200, 80:220] = 0.05
    best_score = 1e18
    best_d = (0, 0)
    for dy in range(-18, 19, 2):
        for dx in range(-18, 19, 2):
            mg = mov_g[80+dy:360+dy, 340+dx:630+dx]
            ma = mov_a[80+dy:360+dy, 340+dx:630+dx]
            diff = (np.abs(ref_g - mg) + 80.0 * np.abs(ref_a - ma)) * w_mask
            s = float(diff.mean())
            if s < best_score:
                best_score = s
                best_d = (dx, dy)
    # 精细 1px 搜索
    bdx, bdy = best_d
    for dy in range(bdy - 2, bdy + 3):
        for dx in range(bdx - 2, bdx + 3):
            mg = mov_g[80+dy:360+dy, 340+dx:630+dx]
            ma = mov_a[80+dy:360+dy, 340+dx:630+dx]
            diff = (np.abs(ref_g - mg) + 80.0 * np.abs(ref_a - ma)) * w_mask
            s = float(diff.mean())
            if s < best_score:
                best_score = s
                best_d = (dx, dy)
    return best_d, best_score

def shift_rgba(arr, dx, dy):
    out = np.zeros_like(arr)
    h, w = arr.shape[:2]
    # mov[y+dy, x+dx] -> out[y, x]
    src_y0 = max(0, dy)
    src_y1 = min(h, h + dy)
    src_x0 = max(0, dx)
    src_x1 = min(w, w + dx)
    dst_y0 = max(0, -dy)
    dst_y1 = dst_y0 + (src_y1 - src_y0)
    dst_x0 = max(0, -dx)
    dst_x1 = dst_x0 + (src_x1 - src_x0)
    out[dst_y0:dst_y1, dst_x0:dst_x1] = arr[src_y0:src_y1, src_x0:src_x1]
    return out

yy, xx = np.mgrid[0:H, 0:W]
# 精确头部遮罩：覆盖头顶呆毛、右侧情绪特效与整颗头，在下巴与脖颈之间 (y=275..302) 柔和过渡回 base，领口和双肩 100% 锁定 base
y_mask = np.clip((304.0 - yy) / (304.0 - 274.0), 0.0, 1.0)
x_mask = np.clip(1.0 - np.maximum(0.0, np.abs(xx - 495.0) - 205.0) / 35.0, 0.0, 1.0)
head_mask = (y_mask * x_mask)[:, :, None]

Image.fromarray(base, 'RGBA').save(out_dir / 'lobby_idle_default.png', optimize=True)
expr_names = ['happy', 'thinking', 'shy_gap', 'tease_or_stern', 'meme']
cards = [('default', base)]

for name in expr_names:
    raw_p = raw_dir / f'expr_{name}.png'
    raw = np.array(Image.open(raw_p).convert('RGBA'))
    raw[:, :, 3] = np.where(raw[:, :, 3] < 10, 0, raw[:, :, 3])
    (dx, dy), score = find_best_shift(base, raw)
    aligned = shift_rgba(raw, dx, dy)
    # 仅头部区域替换，颈下（领口/肩披/手臂/推演簿/裙靴）100% 像素锁定 base.png
    comp = aligned.astype(np.float32) * head_mask + base.astype(np.float32) * (1.0 - head_mask)
    comp = np.clip(comp, 0, 255).astype(np.uint8)
    out_p = out_dir / f'lobby_idle_{name}.png'
    Image.fromarray(comp, 'RGBA').save(out_p, optimize=True)
    cards.append((name, comp))
    print(f'{name}: shift=({dx:+d},{dy:+d}), align_score={score:.2f}')

cell_w, cell_h = 340, 380
pad = 12
grid_w = cell_w * 3 + pad * 4
grid_h = cell_h * 2 + pad * 3
grid = Image.new('RGB', (grid_w, grid_h), (10, 13, 20))
draw = ImageDraw.Draw(grid)

for idx, (label, arr) in enumerate(cards):
    r, c = divmod(idx, 3)
    im = Image.fromarray(arr, 'RGBA')
    crop = im.crop((270, 20, 710, 520)).resize((cell_w, cell_h), Image.Resampling.LANCZOS)
    bg = Image.new('RGBA', (cell_w, cell_h), (10, 13, 20, 255))
    comp_cell = Image.alpha_composite(bg, crop).convert('RGB')
    x0 = pad + c * (cell_w + pad)
    y0 = pad + r * (cell_h + pad)
    grid.paste(comp_cell, (x0, y0))
    draw.rectangle([x0, y0, x0 + 185, y0 + 26], fill=(18, 23, 35))
    draw.text((x0 + 8, y0 + 6), f'{idx+1}. {label}', fill=(216, 184, 132))

qa_path = Path('public/assets/characters/v2_candidates/04_zhouheng/pack1_expr6_qa.png')
grid.save(qa_path, optimize=True)
print('Aligned QA grid saved:', qa_path)
