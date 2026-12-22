import requests, json
for repo in ['AI-ModelScope/BiRefNet', 'AI-ModelScope/controlnet-union-sdxl-1.0']:
    for endpoint in [f'https://modelscope.cn/api/v1/models/{repo}/repo/files?Revision=master&Root=', f'https://modelscope.cn/api/v1/models/{repo}/repo/files?Revision=master&Recursive=true']:
        try:
            r = requests.get(endpoint, timeout=15)
            print('===', repo, r.status_code, len(r.text))
            if r.status_code == 200:
                d = r.json()
                # print compact file list
                data = d.get('Data', {})
                files = data.get('Files') or data.get('files') or []
                def walk(xs, prefix=''):
                    for f in xs:
                        p = f.get('Path') or f.get('path') or f.get('Name') or ''
                        if f.get('Type') == 'tree' or f.get('type') == 'tree' or 'children' in str(f.get('Type','')).lower():
                            sub = f.get('Files') or f.get('Children') or []
                            walk(sub, prefix + p + '/')
                        else:
                            print('  ', prefix+p, f.get('Size'), f.get('Sha256','')[:8])
                walk(files)
                if not files: print(r.text[:400])
                break
        except Exception as e: print('ERR', repo, repr(e)[:120])
