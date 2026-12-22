import os, shutil, json
import numpy as np, cv2
from PIL import Image
ROOT = r'C:\Users\lenovo\Documents\deepseek-harness\zhixing-v08-workspace'
OUT = os.path.join(ROOT, 'public', 'assets', 'characters', 'v2_candidates', '04_zhouheng_actions_v1')
BAK = os.path.join(OUT, 'raw', 'pre_badgefix')
os.makedirs(BAK, exist_ok=True)
BASE_PATH = os.path.join(ROOT, 'public', 'assets', 'characters', 'final_v2', '04_zhouheng', 'base.png')
SRC_Q = np.float32([(1336,940),(1461,940),(1461,1137),(1336,1137)])
TARGETS = {
'happy': np.float32([(1400,1386),(1538,1396),(1523,1589),(1385,1580)]),
'shy': np.float32([(1353,1059),(1476,1039),(1512,1221),(1381,1240)]),
}
def sample_color(img, quad, vfrac, u0=0.18, u1=0.82):
    tl,tr,br,bl = quad
    pts=[]
    for v in np.linspace(vfrac-0.025, vfrac+0.025, 6):
        for u in np.linspace(u0, u1, 30):
            p = (1-v)*((1-u)*tl + u*tr) + v*((1-u)*bl + u*br)
            x,y = int(round(p[0])), int(round(p[1]))
            if 0<=x<img.shape[1] and 0<=y<img.shape[0]: pts.append(img[y,x,:3].astype(float))
    return np.median(np.array(pts), axis=0)
def fit_color_map(src_samples, dst_samples):
    A=[]; B=[]
    for ch in range(3):
        xs=np.array([src_samples[i][ch] for i in range(3)],float); ys=np.array([dst_samples[i][ch] for i in range(3)],float)
        if xs.max()-xs.min() < 20:
            a=1.0; b=float(ys.mean()-xs.mean())
        else:
            a,b = np.polyfit(xs, ys, 1)
        A.append(a); B.append(b)
    return A,B
def expand_quad(q, fx=1.008, fy=1.010):
    c = q.mean(axis=0, keepdims=True); out = q.copy(); cx, cy = c[0,0], c[0,1]
    out[:,0] = cx + (out[:,0]-cx)*fx; out[:,1] = cy + (out[:,1]-cy)*fy
    return out
base = cv2.imread(BASE_PATH, cv2.IMREAD_UNCHANGED)
src_samp = [sample_color(base, SRC_Q, v) for v in (0.10, 0.54, 0.95)]
results={}
for label, dst_q_raw in TARGETS.items():
    fname = f'04_zhouheng_action_{label}_v1.png'
    path = os.path.join(OUT, fname)
    rawbak = os.path.join(BAK, fname.replace('.png', '_alpha_clean.png'))
    if not os.path.exists(rawbak):
        shutil.copy2(path, rawbak)
    raw = Image.open(rawbak).convert('RGBA')
    raw.save(path)
    dst = cv2.imread(path, cv2.IMREAD_UNCHANGED)
    dst_samp = [sample_color(dst, dst_q_raw, v) for v in (0.10, 0.54, 0.95)]
    A,B = fit_color_map(src_samp, dst_samp)
    print(label, 'dst samples BGR', [tuple(int(v) for v in s) for s in dst_samp], 'mapA', [round(x,3) for x in A], 'mapB', [round(x,2) for x in B])
    src_adj = base.astype(np.float32).copy()
    for ch in range(3):
        src_adj[:,:,ch] = np.clip(A[ch]*src_adj[:,:,ch] + B[ch], 0, 255)
    src_adj = src_adj.astype(np.uint8)
    H,W = dst.shape[:2]
    Hmat = cv2.getPerspectiveTransform(SRC_Q, expand_quad(dst_q_raw))
    warped = cv2.warpPerspective(src_adj, Hmat, (W,H), flags=cv2.INTER_LANCZOS4, borderMode=cv2.BORDER_REPLICATE)
    mask = np.zeros((base.shape[0], base.shape[1]), dtype=np.float32)
    cv2.fillPoly(mask, [np.round(SRC_Q).astype(np.int32)], 1.0)
    mask = cv2.GaussianBlur(mask, (0,0), 0.8)
    wmask = cv2.warpPerspective(mask, Hmat, (W,H), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT)
    wmask = np.clip(wmask, 0, 1)
    out_rgb = dst[:,:,:3].astype(np.float32)*(1.0-wmask[:,:,None]) + warped[:,:,:3].astype(np.float32)*wmask[:,:,None]
    out = dst.copy()
    out[:,:,:3] = np.clip(out_rgb, 0, 255).astype(np.uint8)
    # keep original cleaned alpha unchanged (badge is strictly inside opaque chest)
    out[:,:,3] = dst[:,:,3]
    cv2.imwrite(path, out)
    results[label] = {'file': path, 'quad': dst_q_raw.tolist(), 'samples_bgr': [s.tolist() for s in dst_samp], 'color_a': A, 'color_b': B}
with open(os.path.join(OUT, 'badge_fix_report.json'), 'w', encoding='utf-8') as f:
    json.dump(results, f, ensure_ascii=False, indent=2)
print('ACTION BADGE FIX DONE')