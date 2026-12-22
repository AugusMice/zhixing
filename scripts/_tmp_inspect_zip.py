import zipfile
z = zipfile.ZipFile('staging_local_addons/comfyui_controlnet_aux.zip')
names = z.namelist()
top = sorted(set(n.split('/')[0] for n in names))
print('top:', top, 'files:', len(names))
reqs = [n for n in names if n.endswith('requirements.txt') and n.count('/') <= 2]
for r in reqs:
    print('===', r)
    print(z.read(r).decode('utf-8', errors='replace'))
init = [n for n in names if n.endswith('__init__.py') and n.count('/') <= 2]
print('init files:', init[:10])
