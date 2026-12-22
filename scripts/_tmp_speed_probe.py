import requests, time
urls = [
 ('HF BiRefNet', 'https://huggingface.co/ZhengPeng7/BiRefNet/resolve/main/model.safetensors'),
 ('hf-mirror BiRefNet', 'https://hf-mirror.com/ZhengPeng7/BiRefNet/resolve/main/model.safetensors'),
 ('GitHub ESRGAN', 'https://github.com/xinntao/Real-ESRGAN/releases/download/v0.2.2.4/RealESRGAN_x4plus_anime_6B.pth'),
 ('ModelScope xinsir', 'https://www.modelscope.cn/models/xinsir/controlnet-union-sdxl-1.0/resolve/master/diffusion_pytorch_model.safetensors'),
 ('ModelScope BiRefNet', 'https://www.modelscope.cn/models/AI-ModelScope/BiRefNet/resolve/master/model.safetensors'),
]
for name, url in urls:
    t0 = time.time(); total = 0; err = ''; status = ''
    try:
        r = requests.get(url, stream=True, timeout=(8, 10))
        status = r.status_code
        for chunk in r.iter_content(262144):
            total += len(chunk)
            if time.time() - t0 > 8: break
        r.close()
    except Exception as e:
        err = repr(e)[:120]
    dt = time.time() - t0
    print(f'{name}: status={status} got={total/1e6:.2f}MB in {dt:.1f}s -> {total/dt/1e6:.2f} MB/s {err}', flush=True)
