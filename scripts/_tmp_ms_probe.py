import requests, json
cands = [
 'https://modelscope.cn/api/v1/models/xinsir/controlnet-union-sdxl-1.0',
 'https://modelscope.cn/api/v1/models/AI-ModelScope/controlnet-union-sdxl-1.0',
 'https://modelscope.cn/api/v1/models/ZhengPeng7/BiRefNet',
 'https://modelscope.cn/api/v1/models/AI-ModelScope/BiRefNet',
]
for u in cands:
    try:
        r = requests.get(u, timeout=12)
        print(u.split('/models/')[-1], '->', r.status_code, r.text[:200].replace('\n',' '))
    except Exception as e: print(u, 'ERR', repr(e)[:100])
for q in ['BiRefNet', 'controlnet-union-sdxl', 'RealESRGAN']:
    try:
        r = requests.get('https://modelscope.cn/api/v1/models', params={'Name': q, 'PageSize': 5, 'PageNumber': 1}, timeout=12)
        print('SEARCH', q, r.status_code, r.text[:400].replace('\n',' '))
    except Exception as e: print('SEARCH', q, 'ERR', repr(e)[:100])
