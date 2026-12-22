import socket, requests, time
s = socket.socket(); s.settimeout(3)
try:
    s.connect(('127.0.0.1', 7897)); print('port 7897 OPEN')
except Exception as e: print('port 7897 closed:', e)
finally: s.close()
px = {'http':'http://127.0.0.1:7897','https':'http://127.0.0.1:7897'}
for name, url in [('HF BiRefNet via proxy','https://huggingface.co/ZhengPeng7/BiRefNet/resolve/main/model.safetensors'), ('GitHub ESRGAN via proxy','https://github.com/xinntao/Real-ESRGAN/releases/download/v0.2.2.4/RealESRGAN_x4plus_anime_6B.pth')]:
    t0=time.time(); total=0; status=''; err=''
    try:
        r=requests.get(url, stream=True, timeout=(10,10), proxies=px)
        status=r.status_code
        for chunk in r.iter_content(262144):
            total+=len(chunk)
            if time.time()-t0>8: break
        r.close()
    except Exception as e: err=repr(e)[:150]
    dt=time.time()-t0
    print(f'{name}: status={status} got={total/1e6:.2f}MB in {dt:.1f}s -> {total/dt/1e6:.2f} MB/s {err}', flush=True)
