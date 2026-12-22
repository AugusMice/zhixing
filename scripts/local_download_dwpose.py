import os, sys, time, hashlib, threading, requests
from concurrent.futures import ThreadPoolExecutor, as_completed

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'staging_local_addons', 'dwpose_models')
os.makedirs(OUT, exist_ok=True)

FILES = [
    dict(name='yolox_l.onnx', size=216746733, sha='7860ae79de6c89a3c1eb72ae9a2756c0ccfbe04b7791bb5880afabd97855a411'),
    dict(name='dw-ll_ucoco_384.onnx', size=134399116, sha='724f4ff2439ed61afb86fb8a1951ec39c6220682803b4a8bd4f598cd913b1843'),
]
BASES = [
    ('https://hf-mirror.com/yzd-v/DWPose/resolve/main', None),
    ('https://huggingface.co/yzd-v/DWPose/resolve/main', {'http': 'http://127.0.0.1:7897', 'https': 'http://127.0.0.1:7897'}),
]
NCHUNKS = 6

def sha256_file(path):
    h = hashlib.sha256()
    with open(path, 'rb') as f:
        for b in iter(lambda: f.read(4 * 1024 * 1024), b''):
            h.update(b)
    return h.hexdigest()

def check_existing(meta):
    dest = os.path.join(OUT, meta['name'])
    if os.path.exists(dest) and os.path.getsize(dest) == meta['size']:
        if sha256_file(dest) == meta['sha']:
            print(f"[{meta['name']}] already complete + sha OK", flush=True)
            return True
    return False

def fetch_chunk(url, proxies, start, end, part_path, stop_evt, stats, idx, errs):
    for attempt in range(1, 5):
        try:
            headers = {'Range': f'bytes={start}-{end}', 'User-Agent': 'Mozilla/5.0'}
            r = requests.get(url, headers=headers, stream=True, proxies=proxies, timeout=(20, 90), allow_redirects=True)
            if r.status_code != 206:
                raise RuntimeError(f'HTTP {r.status_code}')
            with open(part_path, 'wb') as f:
                for chunk in r.iter_content(512 * 1024):
                    if stop_evt.is_set():
                        r.close(); return False
                    if not chunk: continue
                    f.write(chunk)
                    stats[idx] += len(chunk)
            r.close()
            if os.path.getsize(part_path) != end - start + 1:
                raise RuntimeError(f"part size {os.path.getsize(part_path)} != {end - start + 1}")
            return True
        except Exception as e:
            errs.append(f'chunk{idx} try{attempt}: {repr(e)[:120]}')
            time.sleep(1 + attempt)
    return False

def download_file(meta):
    if check_existing(meta):
        return True
    dest = os.path.join(OUT, meta['name'])
    name, size, want_sha = meta['name'], meta['size'], meta['sha']
    for base, proxies in BASES:
        url = f'{base}/{name}'
        print(f'[{name}] trying {base} with {NCHUNKS} chunks', flush=True)
        # probe
        try:
            probe = requests.get(url, headers={'Range': 'bytes=0-0', 'User-Agent': 'Mozilla/5.0'}, stream=True, proxies=proxies, timeout=(15, 30), allow_redirects=True)
            ok = probe.status_code == 206
            probe.close()
        except Exception as e:
            print(f'[{name}] probe fail {repr(e)[:100]}', flush=True); ok = False
        if not ok:
            print(f'[{name}] no range support on {base}', flush=True); continue
        chunk_size = size // NCHUNKS
        ranges = []
        for i in range(NCHUNKS):
            s = i * chunk_size
            e = (size - 1) if i == NCHUNKS - 1 else (s + chunk_size - 1)
            ranges.append((i, s, e, os.path.join(OUT, f'{name}.part{i}')))
        stats = [0] * NCHUNKS
        stop_evt = threading.Event()
        errs = []
        t0 = time.time()
        with ThreadPoolExecutor(max_workers=NCHUNKS) as ex:
            futs = [ex.submit(fetch_chunk, url, proxies, s, e, p, stop_evt, stats, i, errs) for (i, s, e, p) in ranges]
            while not all(f.done() for f in futs):
                time.sleep(6)
                tot = sum(stats)
                print(f'[{name}] {tot/1e6:.1f}MB / {size/1e6:.1f}MB  {(tot/1e6)/max(0.1, time.time()-t0):.2f} MB/s', flush=True)
            results = [f.result() for f in futs]
        if all(results):
            with open(dest, 'wb') as out:
                for (_, _, _, p) in ranges:
                    with open(p, 'rb') as inp:
                        while True:
                            b = inp.read(4 * 1024 * 1024)
                            if not b: break
                            out.write(b)
                    os.remove(p)
            got = os.path.getsize(dest)
            if got != size:
                print(f'[{name}] merged size mismatch {got} != {size}', flush=True); continue
            actual = sha256_file(dest)
            if actual != want_sha:
                print(f'[{name}] sha mismatch {actual} != {want_sha}', flush=True); continue
            print(f'[{name}] DONE {got} bytes in {time.time()-t0:.1f}s sha OK', flush=True)
            return True
        print(f'[{name}] chunk failures: {errs[:6]}', flush=True)
        for (_, _, _, p) in ranges:
            try: os.remove(p)
            except Exception: pass
    return False

if __name__ == '__main__':
    print('OUT:', OUT, flush=True)
    ok = True
    for meta in FILES:
        r = download_file(meta)
        print(f"RESULT {meta['name']}: {r}", flush=True)
        ok = ok and r
    sys.exit(0 if ok else 1)
