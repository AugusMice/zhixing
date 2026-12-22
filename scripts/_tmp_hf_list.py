import urllib.request, json
repos = ['ZhengPeng7/BiRefNet','ZhengPeng7/BiRefNet_lite','ZhengPeng7/BiRefNet_HR','ZhengPeng7/BiRefNet_HR-matting','briaai/RMBG-2.0','xinsir/controlnet-union-sdxl-1.0']
for repo in repos:
    try:
        req = urllib.request.Request('https://huggingface.co/api/models/' + repo + '?blobs=true')
        d = json.load(urllib.request.urlopen(req, timeout=20))
        print('===', repo)
        for s in d.get('siblings', []):
            name = s.get('rfilename','')
            if any(name.endswith(ext) for ext in ('.safetensors','.pth','.pt','.bin','.json')) and '/images/' not in name:
                print('  ', name, s.get('size'))
    except Exception as e:
        print('ERR', repo, e)
