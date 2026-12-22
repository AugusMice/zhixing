import requests, struct, json, time
def test(name, url):
    try:
        t0=time.time()
        r = requests.get(url, headers={'Range':'bytes=0-1048575'}, timeout=25, stream=True)
        data = r.content
        dt = time.time()-t0
        print(name, 'status', r.status_code, 'bytes', len(data), 'time %.1fs'%dt, 'speed %.1f MB/s'%(len(data)/dt/1e6))
        return data
    except Exception as e:
        print(name, 'ERR', repr(e))
        return None
u1 = 'https://huggingface.co/ZhengPeng7/BiRefNet/resolve/main/model.safetensors'
u2 = 'https://hf-mirror.com/ZhengPeng7/BiRefNet/resolve/main/model.safetensors'
d1 = test('HF BiRefNet first1MB', u1)
d2 = test('Mirror BiRefNet first1MB', u2)
if d1 and len(d1) > 100:
    n = struct.unpack('<Q', d1[:8])[0]
    print('header_len', n)
    r = requests.get(u1, headers={'Range': 'bytes=0-%d' % (8+n-1)}, timeout=25)
    try:
        hdr = json.loads(r.content[8:])
        keys = [k for k in hdr.keys() if k != '__metadata__']
        print('num_keys', len(keys), 'sample', keys[:8], '...', keys[-4:])
    except Exception as e: print('hdr parse err', e, r.status_code)
