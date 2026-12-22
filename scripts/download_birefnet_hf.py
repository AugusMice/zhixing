import os, sys, time, hashlib, requests, json
from concurrent.futures import ThreadPoolExecutor

REPO = 'ZhengPeng7/BiRefNet'
FN = 'model.safetensors'
URL = f'https://hf-mirror.com/{REPO}/resolve/main/{FN}'
OUT_DIR = r'D:\AI\ComfyUI\models\background_removal'
OUT = os.path.join(OUT_DIR, 'BiRefNet-general.safetensors')
TMP = OUT + '.part'

meta = requests.get(f'https://hf-mirror.com/api/models/{REPO}/tree/main', timeout=30).json()
entry = [x for x in meta if x.get('path') == FN][0]
size = entry['size']; lfs = entry.get('lfs', {}).get('oid')
print('size', size, 'lfs oid', lfs, flush=True)

head = requests.get(URL, headers={'Range': 'bytes=0-0'}, timeout=30)
print('probe', head.status_code, head.headers.get('Content-Range'), flush=True)

CHUNKS = 6
ranges = []
for i in range(CHUNKS):
    s = size * i // CHUNKS; e = size * (i + 1) // CHUNKS - 1
    ranges.append((i, s, e))

def part_path(i): return OUT + f'.part{i}'
def dl_chunk(args):
    i, s, e = args
    p = part_path(i)
    expect = e - s + 1
    if os.path.exists(p) and os.path.getsize(p) == expect:
        print(f'chunk {i} cached', flush=True); return p
    t0 = time.time(); done = 0
    with requests.get(URL, headers={'Range': f'bytes={s}-{e}'}, stream=True, timeout=(30, 120)) as r:
        r.raise_for_status()
        with open(p, 'wb') as f:
            for blk in r.iter_content(1024 * 1024):
                if blk: f.write(blk); done += len(blk)
    print(f'chunk {i} {done/1e6:.1f}MB in {time.time()-t0:.1f}s ({done/1e6/max(time.time()-t0,0.1):.2f}MB/s)', flush=True)
    if done != expect: raise RuntimeError(f'chunk {i} size {done} != {expect}')
    return p

t0 = time.time()
with ThreadPoolExecutor(max_workers=CHUNKS) as ex:
    parts = list(ex.map(dl_chunk, ranges))
print(f'all chunks done in {time.time()-t0:.1f}s', flush=True)

h = hashlib.sha256()
with open(TMP, 'wb') as out:
    for p in parts:
        with open(p, 'rb') as f:
            while True:
                b = f.read(4 * 1024 * 1024)
                if not b: break
                h.update(b); out.write(b)
sha = h.hexdigest()
print('sha256', sha, 'match_lfs', (sha == lfs) if lfs else 'n/a', flush=True)
if lfs and sha != lfs:
    print('SHA MISMATCH'); sys.exit(1)
os.replace(TMP, OUT)
for p in parts: os.remove(p)
print('saved', OUT, os.path.getsize(OUT), flush=True)

# verify safetensors header
import struct
with open(OUT, 'rb') as f:
    n = struct.unpack('<Q', f.read(8))[0]
    hdr = json.loads(f.read(n).decode('utf-8'))
print('keys', len(hdr) - ('__metadata__' in hdr), 'v1 key present', 'bb.layers.1.blocks.0.attn.relative_position_index' in hdr, flush=True)