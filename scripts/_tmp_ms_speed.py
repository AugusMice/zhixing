import requests, time
urls = [
 ('ModelScope ControlNet', 'https://www.modelscope.cn/models/AI-ModelScope/controlnet-union-sdxl-1.0/resolve/master/diffusion_pytorch_model.safetensors'),
 ('ModelScope BiRefNet pth', 'https://www.modelscope.cn/models/AI-ModelScope/BiRefNet/resolve/master/BiRefNet-ep480.pth'),
]
for name, url in urls:
    t0=time.time(); total=0; status=''; err=''
    try:
        r = requests.get(url, stream=True, timeout=(10, 12), allow_redirects=True)
        status = r.status_code
        print(name, 'final url host:', requests.utils.urlparse(r.url).netloc, flush=True)
        for chunk in r.iter_content(1048576):
            total += len(chunk)
            if time.time()-t0 > 8: break
        r.close()
    except Exception as e: err = repr(e)[:150]
    dt=time.time()-t0
    print(f'{name}: status={status} got={total/1e6:.2f}MB in {dt:.1f}s -> {total/dt/1e6:.2f} MB/s {err}', flush=True)
