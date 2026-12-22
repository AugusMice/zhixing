import numpy as np, shutil, os
from PIL import Image
RAW = 'public/assets/characters/v2_candidates/04_zhouheng_expressions_raw/04_zhouheng_expr_meme_aru_raw.png'
bak = 'public/assets/characters/v2_candidates/04_zhouheng_expressions_raw/04_zhouheng_expr_meme_aru_raw_v2pre_dotfix.png'
if not os.path.exists(bak):
    shutil.copy2(RAW, bak)
im = Image.open(bak).convert('RGBA')
arr = np.array(im, dtype=np.float32)
# Inspect patches around both dark dots
for name, cx, cy in [('left', 809, 840), ('right', 1125, 738)]:
    patch = arr[cy-14:cy+15, cx-14:cx+15, :3]
    gray = patch.mean(axis=2)
    ring = []
    for y in range(patch.shape[0]):
        for x in range(patch.shape[1]):
            if (x-14)**2 + (y-14)**2 >= 10**2:
                ring.append(patch[y,x])
    ring = np.array(ring)
    print(name, 'ring mean RGB:', ring.mean(axis=0).round(1), 'min/max gray in patch:', gray.min().round(1), gray.max().round(1), 'dark_pixels(<120):', int((gray<120).sum()))

def harmonic_fill(arr, cx, cy, r=8.5, iters=400):
    # Region mask: pixels within radius r of (cx,cy) that are dark or adjacent (to remove antialias) — just inpaint full circle of radius r
    y0, y1 = cy - 18, cy + 19
    x0, x1 = cx - 18, cx + 19
    patch = arr[y0:y1, x0:x1, :3].copy()
    H, W = patch.shape[:2]
    yy, xx = np.mgrid[0:H, 0:W]
    mask = ((xx - (cx-x0))**2 + (yy - (cy-y0))**2) <= r*r
    # initialize masked area with mean of boundary ring
    ring_vals = patch[~mask]
    patch[mask] = ring_vals.mean(axis=0)
    for _ in range(iters):
        # 4-neighbor Laplace relaxation
        p = np.pad(patch, ((1,1),(1,1),(0,0)), mode='edge')
        smooth = (p[:-2,1:-1] + p[2:,1:-1] + p[1:-1,:-2] + p[1:-1,2:]) / 4.0
        patch[mask] = smooth[mask]
    arr[y0:y1, x0:x1, :3] = patch

# Remove both black pupil dots completely (left: 809,840 r=8.0; right: 1125,738 r=8.0)
harmonic_fill(arr, 809, 840, 8.5)
harmonic_fill(arr, 1125, 738, 8.5)
out = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8), 'RGBA')
out.save(RAW)
print('Patched', RAW)
