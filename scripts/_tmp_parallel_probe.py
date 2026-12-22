import requests, time, concurrent.futures as cf
px = {'http':'http://127.0.0.1:7897','https':'http://127.0.0.1:7897'}
url = 'https://huggingface.co/ZhengPeng7/BiRefNet/resolve/main/model.safetensors'
def fetch_range(i):
    start = i * 8 * 1024 * 1024
    end = start + 4 * 1024 * 1024 - 1
    t0=time.time(); total=0; status=''
    try:
        r = requests.get(url, headers={'Range': f'bytes={start}-{end}'}, stream=True, timeout=(10,10), proxies=px)
        status = r.status_code
        for chunk in r.iter_content(131072):
            total += len(chunk)
            if time.time()-t0 > 8: break
        r.close()
    except Exception as e:
        return (i, status, total, time.time()-t0, repr(e)[:80])
    return (i, status, total, time.time()-t0, '')
t_all=time.time()
with cf.ThreadPoolExecutor(max_workers=8) as ex:
    res = list(ex.map(fetch_range, range(8)))
dt_all=time.time()-t_all
tot = sum(x[2] for x in res)
for x in res: print(x[0], x[1], f'{x[2]/1e6:.2f}MB', f'{x[3]:.1f}s', x[4])
print(f'AGGREGATE: {tot/1e6:.2f}MB in {dt_all:.1f}s -> {tot/dt_all/1e6:.2f} MB/s')
