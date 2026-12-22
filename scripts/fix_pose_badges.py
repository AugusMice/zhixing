import os, shutil, json
import numpy as np, cv2
from PIL import Image, ImageDraw, ImageFont

ROOT = r'C:\Users\lenovo\Documents\deepseek-harness\zhixing-v08-workspace'
OUT = os.path.join(ROOT, 'public', 'assets', 'characters', 'v2_candidates', '04_zhouheng_poses_v1')
RAW_DIR = os.path.join(OUT, 'raw')
os.makedirs(RAW_DIR, exist_ok=True)
BASE_PATH = os.path.join(ROOT, 'public', 'assets', 'characters', 'final_v2', '04_zhouheng', 'base.png')

# Outer card corners TL, TR, BR, BL (verified with green overlay)
SRC_Q = np.float32([(1336,940),(1461,940),(1461,1137),(1336,1137)])
TARGETS = {
 'praise': np.float32([(1394.5,959.0),(1529.5,960.5),(1533.5,1155.0),(1398.5,1155.0)]),
 'guide':  np.float32([(1363.5,948.5),(1492.5,950.8),(1492.5,1139.5),(1363.5,1138.0)]),
 'focus':  np.float32([(1389.0,936.5),(1517.5,931.5),(1523.5,1113.5),(1395.0,1119.0)]),
}

def sample_color(img, quad, vfrac, u0=0.18, u1=0.82):
    # bilinear sample band around v=vfrac in (u,v) card space
    tl,tr,br,bl = quad
    pts=[]
    for v in np.linspace(vfrac-0.025, vfrac+0.025, 6):
        for u in np.linspace(u0, u1, 30):
            p = (1-v)*((1-u)*tl + u*tr) + v*((1-u)*bl + u*br)
            x,y = int(round(p[0])), int(round(p[1]))
            if 0<=x<img.shape[1] and 0<=y<img.shape[0]: pts.append(img[y,x,:3].astype(float))
    return np.median(np.array(pts), axis=0)

def fit_color_map(src_samples, dst_samples):
    # per-channel linear map src->dst using 3 anchors (header/mid/bar)
    A=[]; B=[]
    for ch in range(3):
        xs=np.array([src_samples[i][ch] for i in range(3)],float); ys=np.array([dst_samples[i][ch] for i in range(3)],float)
        if xs.max()-xs.min() < 20:
            a=1.0; b=float(ys.mean()-xs.mean())
        else:
            a,b = np.polyfit(xs, ys, 1)
        A.append(a); B.append(b)
    return A,B

base = cv2.imread(BASE_PATH, cv2.IMREAD_UNCHANGED)  # BGRA
src_samp = [sample_color(base, SRC_Q, v) for v in (0.10, 0.54, 0.95)]
src_samp_lab = [tuple(int(v) for v in s) for s in src_samp]
print('base badge samples BGR', src_samp_lab)

# Slightly expand target quad around its center to cover the old border/antialias cleanly
def expand_quad(q, fx=1.010, fy=1.012):
    c = q.mean(axis=0, keepdims=True)
    out = q.copy()
    # expand x around center x, y around center y in bbox sense
    cx, cy = c[0,0], c[0,1]
    out[:,0] = cx + (out[:,0]-cx)*fx
    out[:,1] = cy + (out[:,1]-cy)*fy
    return out

results={}
for label, dst_q_raw in TARGETS.items():
    fname = f'04_zhouheng_pose_{label}_v1.png'
    path = os.path.join(OUT, fname)
    rawbak = os.path.join(RAW_DIR, fname.replace('.png', '_raw.png'))
    if not os.path.exists(rawbak):
        shutil.copy2(path, rawbak)
    # always start from raw backup so script is idempotent
    raw = Image.open(rawbak).convert('RGBA')
    raw.save(path)
    dst = cv2.imread(path, cv2.IMREAD_UNCHANGED)
    dst_samp = [sample_color(dst, dst_q_raw, v) for v in (0.10, 0.54, 0.95)]
    A,B = fit_color_map(src_samp, dst_samp)
    print(label, 'target samples BGR', [tuple(int(v) for v in s) for s in dst_samp], 'map', [round(x,3) for x in A], [round(x,2) for x in B])
    src_adj = base.astype(np.float32).copy()
    for ch in range(3):
        src_adj[:,:,ch] = np.clip((src_adj[:,:,ch]-B[ch])/max(A[ch],0.2), 0, 255)  # inverse? wait map is source->target: dst=a*src+b, so adj = a*src+b
    # Correct: apply source -> target directly
    src_adj = base.astype(np.float32).copy()
    for ch in range(3):
        src_adj[:,:,ch] = np.clip(A[ch]*src_adj[:,:,ch] + B[ch], 0, 255)
    src_adj = src_adj.astype(np.uint8)
    H,W = dst.shape[:2]
    Hmat = cv2.getPerspectiveTransform(SRC_Q, expand_quad(dst_q_raw))
    warped = cv2.warpPerspective(src_adj, Hmat, (W,H), flags=cv2.INTER_LANCZOS4, borderMode=cv2.BORDER_REPLICATE)
    # Source mask: polygon of SRC_Q expanded slightly inward/outward to antialias
    mask = np.zeros((base.shape[0], base.shape[1]), dtype=np.float32)
    cv2.fillPoly(mask, [np.round(SRC_Q).astype(np.int32)], 1.0)
    mask = cv2.GaussianBlur(mask, (0,0), 0.8)
    wmask = cv2.warpPerspective(mask, Hmat, (W,H), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT)
    wmask = np.clip(wmask, 0, 1)
    # RGBA premultiplied composite over dst (dst alpha untouched where mask inside figure)
    da = dst[:,:,3].astype(np.float32)/255.0
    sa = (warped[:,:,3].astype(np.float32)/255.0) * wmask
    ma = wmask
    # where we paste, output alpha should remain 1 (figure opaque); blend colors weighted by mask; keep dst alpha = max(dst_a, sa)
    out_rgb = dst[:,:,:3].astype(np.float32)*(1.0-wmask[:,:,None]) + warped[:,:,:3].astype(np.float32)*wmask[:,:,None]
    out = dst.copy()
    out[:,:,:3] = np.clip(out_rgb, 0, 255).astype(np.uint8)
    out[:,:,3] = np.maximum(dst[:,:,3], (sa*255).astype(np.uint8))
    cv2.imwrite(path, out)
    results[label] = {'file': path, 'raw_backup': rawbak, 'src_samples_bgr': [s.tolist() for s in src_samp], 'dst_samples_bgr': [s.tolist() for s in dst_samp], 'color_a': A, 'color_b': B}
with open(os.path.join(OUT, 'badge_fix_report.json'), 'w', encoding='utf-8') as f:
    json.dump(results, f, ensure_ascii=False, indent=2)
print('BADGE FIX DONE')