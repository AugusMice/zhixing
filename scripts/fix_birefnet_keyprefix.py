import os, shutil, torch
p = r'D:\AI\ComfyUI\models\background_removal\BiRefNet-general-ep480.pth'
orig = p + '.orig_compiled'
sd = torch.load(p, map_location='cpu', weights_only=False)
new = {}
for k, v in sd.items():
    nk = k[len('_orig_mod.'):] if k.startswith('_orig_mod.') else k
    new[nk] = v
print('keys', len(sd), '->', len(new), 'sample', list(new.keys())[:3])
print('check1', 'bb.layers.1.blocks.0.attn.relative_position_index' in new)
if not os.path.exists(orig):
    os.replace(p, orig)
torch.save(new, p)
print('saved', p, os.path.getsize(p))