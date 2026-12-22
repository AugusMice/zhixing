import os, json, shutil
import numpy as np, cv2
from PIL import Image
ROOT = r'C:\Users\lenovo\Documents\deepseek-harness\zhixing-v08-workspace'
OUT = os.path.join(ROOT, 'public', 'assets', 'characters', 'v2_candidates', '04_zhouheng_actions_v1')
RAWBAK = os.path.join(OUT, 'raw', 'rest5_raw_backup'); os.makedirs(RAWBAK, exist_ok=True)
BASE_PATH = os.path.join(ROOT, 'public', 'assets', 'characters', 'final_v2', '04_zhouheng', 'base.png')
SRC_Q = np.float32([(1336,940),(1461,940),(1461,1137),(1336,1137)])
IDS = ['serious','thinking','meme_aru','meme_derp','meme_dizzy']
QUADS = json.load(open(os.path.join(OUT, 'rest5_badge_quads.json')))
CANVAS_W, CANVAS_H = 2730, 4096
TGT_X0, TGT_Y0, TGT_W, TGT_H = 48, 32, 2634, 4038
CAP_REPAIR = {}
FONT = cv2.FONT_HERSHEY_SIMPLEX

def sample_color_rgb(img, quad, vfrac, u0=0.18, u1=0.82):
    tl,tr,br,bl = np.float32(quad); pts=[]
    H,W = img.shape[:2]
    for v in np.linspace(vfrac-0.025, vfrac+0.025, 6):
        for u in np.linspace(u0, u1, 30):
            p = (1-v)*((1-u)*tl + u*tr) + v*((1-u)*bl + u*br)
            x,y = int(round(p[0])), int(round(p[1]))
            if 0<=x<W and 0<=y<H:
                if img.shape[2] == 4 and img[y,x,3] < 200: continue
                pts.append(img[y,x,:3].astype(float))
    return np.median(np.array(pts), axis=0)
def fit_color_map(src_samples, dst_samples):
    A=[]; B=[]
    for ch in range(3):
        xs=np.array([src_samples[i][ch] for i in range(3)],float); ys=np.array([dst_samples[i][ch] for i in range(3)],float)
        if xs.max()-xs.min() < 20: a=1.0; b=float(ys.mean()-xs.mean())
        else: a,b = np.polyfit(xs, ys, 1)
        A.append(float(a)); B.append(float(b))
    return A,B
def expand_quad(q, fx=1.02, fy=1.02):
    c = q.mean(axis=0, keepdims=True); out = q.copy(); cx, cy = c[0,0], c[0,1]
    out[:,0] = cx + (out[:,0]-cx)*fx; out[:,1] = cy + (out[:,1]-cy)*fy
    return out

base = cv2.imread(BASE_PATH, cv2.IMREAD_UNCHANGED)
base_rgb = (cv2.cvtColor(base, cv2.COLOR_BGRA2RGBA)[:,:,:3] if base.shape[2]==4 else cv2.cvtColor(base, cv2.COLOR_BGR2RGB)[:,:,:3])
src_samp = [sample_color_rgb(base_rgb, SRC_Q, v) for v in (0.10, 0.54, 0.95)]
print('base badge samples RGB:', [tuple(round(float(v)) for v in s) for s in src_samp])

def fix_badge(path_in, path_out, quad, label):
    im = Image.open(path_in).convert('RGBA'); arr = np.array(im)
    dst_samp = [sample_color_rgb(arr, quad, v) for v in (0.10, 0.54, 0.95)]
    A,B = fit_color_map(src_samp, dst_samp)
    print(label, 'dst samples RGB', [tuple(int(v) for v in s) for s in dst_samp], 'mapA', [round(x,3) for x in A], 'mapB', [round(x,2) for x in B])
    src_adj = base_rgb.astype(np.float32).copy()
    for ch in range(3): src_adj[:,:,ch] = np.clip(A[ch]*src_adj[:,:,ch] + B[ch], 0, 255)
    src_adj = src_adj.astype(np.uint8); H,W = arr.shape[:2]
    Hmat = cv2.getPerspectiveTransform(SRC_Q, expand_quad(np.float32(quad)))
    warped = cv2.warpPerspective(src_adj, Hmat, (W,H), flags=cv2.INTER_LANCZOS4, borderMode=cv2.BORDER_REPLICATE)
    mask = np.zeros((base_rgb.shape[0], base_rgb.shape[1]), dtype=np.float32); cv2.fillPoly(mask, [np.round(SRC_Q).astype(np.int32)], 1.0)
    mask = cv2.GaussianBlur(mask, (0,0), 0.8)
    wmask = cv2.warpPerspective(mask, Hmat, (W,H), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT); wmask = np.clip(wmask, 0, 1)
    out = arr.copy()
    out_rgb = arr[:,:,:3].astype(np.float32)*(1.0-wmask[:,:,None]) + warped.astype(np.float32)*wmask[:,:,None]
    out[:,:,:3] = np.clip(out_rgb, 0, 255).astype(np.uint8)
    Image.fromarray(out, 'RGBA').save(path_out)
    return {'quad': quad, 'samples_rgb': [[float(v) for v in s] for s in dst_samp], 'mapA': A, 'mapB': B}

def alpha_clean(arr, min_component=120, halo_cut=7):
    a = arr[:,:,3].copy()
    n, lab, stats, cent = cv2.connectedComponentsWithStats((a > halo_cut).astype(np.uint8), connectivity=8)
    keep = np.zeros_like(n > 0, dtype=bool) if False else None
    keep_mask = np.zeros(a.shape, dtype=bool)
    kept=[]; removed=0
    for k in range(1, n):
        area = int(stats[k, cv2.CC_STAT_AREA])
        if area >= min_component:
            keep_mask |= (lab == k)
            kept.append((area, int(stats[k,0]), int(stats[k,1]), int(stats[k,0]+stats[k,2]-1), int(stats[k,1]+stats[k,3]-1)))
        else:
            removed += area
    new_a = np.where(keep_mask, a, 0).astype(np.uint8)
    new_a[new_a >= 252] = 255
    new_a[new_a <= halo_cut] = 0
    out = arr.copy(); out[:,:,3] = new_a
    out[new_a == 0, :3] = 0
    kept.sort(reverse=True)
    return out, kept, removed

def cap_repair_rgba(arr, capH):
    # arr already alpha-cleaned; top row is y=0 clipping the ahoge loop
    ys, xs = np.where(arr[:,:,3] > 8)
    top_y = int(ys.min())
    row = arr[top_y].astype(np.float32)
    xs_top = np.where(row[:,3] > 8)[0]
    if len(xs_top) == 0: return arr, None
    segs = np.split(xs_top, np.where(np.diff(xs_top) > 1)[0]+1)
    seg = max(segs, key=len)
    x0, x1 = int(seg.min()), int(seg.max())
    c = (x0 + x1) / 2.0; hw = (x1 - x0) / 2.0 + 0.5
    H, W = arr.shape[:2]
    ext = np.zeros((H + capH, W, 4), np.float32)
    ext[capH:] = arr.astype(np.float32)
    # if top_y > 0, preserve original gap rows above top (rare here)
    if top_y > 0: ext[capH-capH+0:] = ext[capH:]  # no-op guard
    for dy in range(1, capH+1):
        y_dest = capH - dy
        t = dy / (capH + 0.5)
        w = hw * np.sqrt(max(0.0, 1.0 - t*t))
        if w <= 0.2: continue
        x_lo = int(np.floor(c - w - 1)); x_hi = int(np.ceil(c + w + 1))
        for x in range(max(0,x_lo), min(W-1,x_hi)+1):
            dx = abs(x - c)
            cov = float(np.clip(w + 0.5 - dx, 0.0, 1.0))
            if cov <= 0: continue
            u = (x - c) / max(w, 1e-6); xs_f = float(np.clip(c + u * hw, x0, x1))
            x0i = int(np.floor(xs_f)); x1i = min(x0i+1, x1); frac = xs_f - x0i
            col = row[x0i]*(1-frac) + row[x1i]*frac
            ext[y_dest, x, :3] = col[:3]
            ext[y_dest, x, 3] = col[3] * cov
    ext = np.clip(ext, 0, 255).astype(np.uint8)
    ext[ext[:,:,3] == 0, :3] = 0
    return ext, (x0,x1,capH)

def post_speck_clean(arr, alpha_floor=4, min_comp=30, thr=8):
    out = arr.copy(); a = out[:,:,3]
    n, lab, stats, _ = cv2.connectedComponentsWithStats((a > thr).astype(np.uint8), 8)
    keep = np.zeros(a.shape, dtype=bool)
    for k in range(1, n):
        if int(stats[k, cv2.CC_STAT_AREA]) >= min_comp:
            keep |= (lab == k)
    keep = cv2.dilate(keep.astype(np.uint8), np.ones((5,5), np.uint8), iterations=1) > 0
    a2 = np.where(keep & (a > alpha_floor), a, 0).astype(np.uint8)
    out[:,:,3] = a2; out[a2 == 0, :3] = 0
    return out

def premult_resize_crop(arr, bbox, new_w, new_h):
    x0,y0,x1,y1 = bbox
    crop = arr[y0:y1+1, x0:x1+1].astype(np.float32)
    a = crop[:,:,3:4] / 255.0
    pm = np.dstack([crop[:,:,:3]*a, crop[:,:,3:4]])
    pm2 = cv2.resize(pm, (int(new_w), int(new_h)), interpolation=cv2.INTER_LANCZOS4)
    a2 = np.clip(pm2[:,:,3], 0, 255)
    rgb2 = pm2[:,:,:3] / np.maximum(a2[:,:,None]/255.0, 1e-4)
    out = np.dstack([np.clip(rgb2,0,255), a2]).astype(np.uint8)
    out[a2 <= 4, :3] = 0; out[a2 <= 4, 3] = 0
    out[out[:,:,3] >= 252, 3] = 255
    out[out[:,:,3] == 0, :3] = 0
    return out

report = {}
for eid in IDS:
    raw_src = os.path.join(OUT, f'04_zhouheng_action_{eid}_v1.png')
    raw_bak = os.path.join(RAWBAK, f'04_zhouheng_action_{eid}_v1_raw.png')
    if not os.path.exists(raw_bak): shutil.copy2(raw_src, raw_bak)
    step_dir = os.path.join(OUT, 'raw', f'pre_final_rest5'); os.makedirs(step_dir, exist_ok=True)
    badge_path = os.path.join(step_dir, f'{eid}_badgefix.png')
    info = fix_badge(raw_bak, badge_path, QUADS[eid], eid)
    im = Image.open(badge_path).convert('RGBA'); arr = np.array(im)
    arr, kept, removed = alpha_clean(arr, 120, 7)
    Image.fromarray(arr, 'RGBA').save(os.path.join(step_dir, f'{eid}_alphaclean.png'))
    capinfo = None; ext = arr
    if eid in CAP_REPAIR:
        ext, capinfo = cap_repair_rgba(arr, CAP_REPAIR[eid])
        Image.fromarray(ext, 'RGBA').save(os.path.join(step_dir, f'{eid}_caprepair.png'))
    ys, xs = np.where(ext[:,:,3] > 8)
    bx0, by0, bx1, by1 = int(xs.min()), int(ys.min()), int(xs.max()), int(ys.max())
    bw = bx1-bx0+1; bh = by1-by0+1
    scale = min(1.0, TGT_W / bw, TGT_H / bh)
    nw = max(1, int(round(bw*scale))); nh = max(1, int(round(bh*scale)))
    resized = premult_resize_crop(ext, (bx0,by0,bx1,by1), nw, nh)
    canvas = np.zeros((CANVAS_H, CANVAS_W, 4), dtype=np.uint8)
    px = int(round(TGT_X0 + (TGT_W - nw) / 2.0)); py = int(round(TGT_Y0 + (TGT_H - nh) / 2.0))
    canvas[py:py+nh, px:px+nw] = resized
    canvas = post_speck_clean(canvas, 4, 30); kept_post=[]; removed_post=0
    out_path = os.path.join(OUT, f'04_zhouheng_action_{eid}_v1.png')
    Image.fromarray(canvas, 'RGBA').save(out_path)
    fa = canvas[:,:,3]
    fy, fx = np.where(fa > 8)
    final_bbox = [int(fx.min()), int(fy.min()), int(fx.max()), int(fy.max())]
    ncomp, labf, statsf, _ = cv2.connectedComponentsWithStats((fa > 8).astype(np.uint8), connectivity=8)
    comp_sizes = sorted([int(statsf[k, cv2.CC_STAT_AREA]) for k in range(1, ncomp)], reverse=True)
    report[eid] = {'pre_bbox': [bx0,by0,bx1,by1], 'pre_w': bw, 'pre_h': bh, 'scale': round(scale,5), 'new_w': nw, 'new_h': nh, 'paste_xy': [px,py], 'final_bbox': final_bbox, 'final_margins': [final_bbox[0], final_bbox[1], CANVAS_W-1-final_bbox[2], CANVAS_H-1-final_bbox[3]], 'alpha_components_kept': kept, 'removed_small_px': removed, 'cap_repair': capinfo, 'badge': info, 'comp_sizes_final': comp_sizes[:8], 'removed_post_px': removed_post}
    print(eid, 'pre_bbox', [bx0,by0,bx1,by1], 'scale', round(scale,5), '->', [nw,nh], 'at', [px,py], 'final_bbox', final_bbox, 'margins LTRB', report[eid]['final_margins'], 'comps', comp_sizes[:6])
json.dump(report, open(os.path.join(OUT, 'rest5_finalize_report.json'), 'w'), indent=2)
print('REST5 FINALIZE DONE')