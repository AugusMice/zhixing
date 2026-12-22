import os, sys, time, hashlib, json, requests
from concurrent.futures import ThreadPoolExecutor, as_completed

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
STAGE = os.path.join(ROOT, 'staging_local_addons')
os.makedirs(STAGE, exist_ok=True)
PROXY = {'http': 'http://127.0.0.1:7897', 'https': 'http://127.0.0.1:7897'}

def ms_remote_info(repo):
    info = {}
    try:
        r = requests.get(f'https://modelscope.cn/api/v1/models/{repo}/repo/files?Revision=master&Recursive=true', timeout=30)
        files = r.json().get('Data', {}).get('Files', [])
        for f in files:
            p = f.get('Path') or f.get('Name')
            info[p] = (f.get('Size'), f.get('Sha256'))
    except Exception as e:
        print('WARN ms_remote_info', repo, repr(e)[:120], flush=True)
    return info

ms_cn = ms_remote_info('AI-ModelScope/controlnet-union-sdxl-1.0')
ms_bg = ms_remote_info('AI-ModelScope/BiRefNet')
cn_meta = ms_cn.get('diffusion_pytorch_model.safetensors', (2512030408, None))
bg_meta = ms_bg.get('BiRefNet-ep480.pth', (848968257, None))

TASKS = [
    dict(id='controlnet_union', url='https://www.modelscope.cn/models/AI-ModelScope/controlnet-union-sdxl-1.0/resolve/master/diffusion_pytorch_model.safetensors', dest='controlnet_union_sdxl.safetensors', expected=cn_meta[0], sha=cn_meta[1], proxy=None),
    dict(id='birefnet', url='https://www.modelscope.cn/models/AI-ModelScope/BiRefNet/resolve/master/BiRefNet-ep480.pth', dest='BiRefNet-general-ep480.pth', expected=bg_meta[0], sha=bg_meta[1], proxy=None),
    dict(id='esrgan', url='https://github.com/xinntao/Real-ESRGAN/releases/download/v0.2.2.4/RealESRGAN_x4plus_anime_6B.pth', dest='RealESRGAN_x4plus_anime_6B.pth', expected=None, sha=None, proxy=PROXY),
    dict(id='cn_aux_zip', url='https://github.com/Fannovel16/comfyui_controlnet_aux/archive/refs/heads/main.zip', dest='comfyui_controlnet_aux.zip', expected=None, sha=None, proxy=PROXY),
]

def download(t):
    dest = os.path.join(STAGE, t['dest'])
    marker = dest + '.done'
    if os.path.exists(marker):
        try:
            meta = json.load(open(marker))
            if os.path.exists(dest) and (t['expected'] is None or os.path.getsize(dest) == t['expected']):
                print(f"[{t['id']}] already complete ({os.path.getsize(dest)} bytes)", flush=True)
                return True
        except Exception: pass
    last_err = None
    for attempt in range(1, 6):
        try:
            pos = os.path.getsize(dest) if os.path.exists(dest) else 0
            if t['expected'] and pos == t['expected'] and pos > 0:
                break
            if t['expected'] and pos > t['expected']:
                os.remove(dest); pos = 0
            headers = {'Range': f'bytes={pos}-'} if pos > 0 else {}
            r = requests.get(t['url'], stream=True, timeout=(20, 90), headers=headers, proxies=t['proxy'], allow_redirects=True)
            if pos > 0 and r.status_code != 206:
                if r.status_code == 200:
                    pos = 0
                else:
                    raise RuntimeError(f'HTTP {r.status_code} on range resume')
            if r.status_code not in (200, 206):
                raise RuntimeError(f'HTTP {r.status_code}')
            cl = r.headers.get('Content-Length')
            total_expected = t['expected'] or (pos + int(cl) if cl else None)
            print(f"[{t['id']}] attempt {attempt} start pos={pos/1e6:.1f}MB expected={(total_expected/1e6 if total_expected else 0):.1f}MB", flush=True)
            mode = 'ab' if pos > 0 else 'wb'
            with open(dest, mode) as f:
                t0 = time.time(); last = t0; got = 0
                for chunk in r.iter_content(1024*1024):
                    if not chunk: continue
                    f.write(chunk); got += len(chunk)
                    now = time.time()
                    if now - last >= 8:
                        size = os.path.getsize(dest)
                        print(f"[{t['id']}] {size/1e6:.1f}MB / {(total_expected/1e6 if total_expected else 0):.1f}MB  {(size-pos)/1e6/(now-t0):.2f} MB/s", flush=True)
                        last = now
            r.close()
            size = os.path.getsize(dest)
            if total_expected and size != total_expected:
                raise RuntimeError(f'size mismatch: got {size}, expected {total_expected}')
            t['expected'] = total_expected
            if t['sha']:
                h = hashlib.sha256()
                with open(dest, 'rb') as f:
                    for b in iter(lambda: f.read(8*1024*1024), b''): h.update(b)
                got_sha = h.hexdigest()
                if got_sha.lower() != t['sha'].lower():
                    raise RuntimeError(f'sha mismatch: got {got_sha}, expected {t["sha"]}')
                print(f"[{t['id']}] sha256 OK {got_sha[:16]}...", flush=True)
            json.dump({'size': size, 'sha256': t['sha']}, open(marker, 'w'))
            print(f"[{t['id']}] DONE {size} bytes in {time.time()-t0:.1f}s (last attempt)", flush=True)
            return True
        except Exception as e:
            last_err = repr(e)[:200]
            print(f"[{t['id']}] attempt {attempt} FAILED: {last_err}", flush=True)
            time.sleep(2 * attempt)
    print(f"[{t['id']}] GIVING UP: {last_err}", flush=True)
    return False

if __name__ == '__main__':
    print('STAGE:', STAGE, flush=True)
    print('TASKS:', [(t['id'], t['expected']) for t in TASKS], flush=True)
    results = {}
    with ThreadPoolExecutor(max_workers=4) as ex:
        futs = {ex.submit(download, t): t['id'] for t in TASKS}
        for f in as_completed(futs):
            tid = futs[f]
            try: results[tid] = f.result()
            except Exception as e:
                print('THREAD EXC', tid, repr(e)[:200], flush=True); results[tid] = False
    print('SUMMARY:', json.dumps(results), flush=True)
    sys.exit(0 if all(results.values()) else 1)
