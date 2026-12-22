import importlib.metadata as md, zipfile, os
names = ['torch','torchvision','numpy','opencv-python','scipy','Pillow','einops','scikit-image','mediapipe','albumentations','scikit-learn','matplotlib','omegaconf','addict','yacs','trimesh','rtree','pyyaml','python-dateutil','filelock','huggingface_hub','transformers','pydantic','onnxruntime','requests','controlnet-aux']
installed = {d.metadata['Name'].lower(): d.version for d in md.distributions()}
for n in names:
    print(n, ':', installed.get(n.lower(), 'MISSING'))
target = 'staging_local_addons/comfyui_controlnet_aux_unzipped'
if not os.path.exists(target):
    os.makedirs(target, exist_ok=True)
    z = zipfile.ZipFile('staging_local_addons/comfyui_controlnet_aux.zip')
    z.extractall(target)
    print('extracted to', target)
else: print('already extracted')
print('top entries:', os.listdir(target))
