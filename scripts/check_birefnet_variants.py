import torch, requests, json, struct
p = r'D:\AI\ComfyUI\models\background_removal\BiRefNet-general-ep480.pth'
sd = torch.load(p, map_location='cpu', weights_only=False)
def sh(k):
    return tuple(sd[k].shape) if k in sd else None
print('OURS bb.patch_embed.proj.weight', sh('bb.patch_embed.proj.weight'))
print('OURS squeeze conv_in', sh('squeeze_module.0.conv_in.weight'))
print('OURS squeeze aspp count', len([k for k in sd if k.startswith('squeeze_module.0.dec_att.aspp_deforms.') and k.endswith('.atrous_conv.offset_conv.weight')]))
print('OURS aspp_deforms.0 offset', sh('squeeze_module.0.dec_att.aspp_deforms.0.atrous_conv.offset_conv.weight'))
print('OURS aspp_deforms.0 regular', sh('squeeze_module.0.dec_att.aspp_deforms.0.atrous_conv.regular_conv.weight'))
print('OURS conv1', sh('squeeze_module.0.dec_att.conv1.weight'))
print('OURS keys with aspp', sorted(set(k.split('.')[4] for k in sd if 'aspp_deforms' in k))[:5])
print('OURS bb layers', sorted(set(k.split('.')[3] for k in sd if k.startswith('bb.layers.'))))
for pref in ['bb.layers.0.blocks.0.attn.qkv.weight','bb.layers.1.blocks.0.attn.qkv.weight','decoder.conv0.weight','decoder.blocks.0.weight']:
    print(pref, sh(pref))
print('decoder sample keys', [k for k in sd if k.startswith('decoder.')][:20])

def hf_header(repo, fname):
    url = f'https://hf-mirror.com/{repo}/resolve/main/{fname}'
    r = requests.get(url, headers={'Range':'bytes=0-7'}, timeout=30)
    print('HF', repo, fname, r.status_code, r.headers.get('Content-Range'), len(r.content), r.content[:8])
    if r.status_code not in (206, 200) or len(r.content) < 8: return None
    n = struct.unpack('<Q', r.content[:8])[0]
    print('header len', n)
    r2 = requests.get(url, headers={'Range': f'bytes=8-{8+n-1}'}, timeout=60)
    print('hdr status', r2.status_code, len(r2.content))
    hdr = json.loads(r2.content.decode('utf-8'))
    return hdr
for repo in ['ZhengPeng7/BiRefNet', 'briaai/RMBG-2.0', 'briaai/RMBG-1.4']:
    for fn in ['model.safetensors']:
        try:
            h = hf_header(repo, fn)
            if h:
                ks = [k for k in h if k != '__metadata__']
                print(repo, 'nkeys', len(ks), 'first', ks[:5])
                for k in ['bb.patch_embed.proj.weight','squeeze_module.0.dec_att.conv1.weight','squeeze_module.0.dec_att.aspp_deforms.0.atrous_conv.offset_conv.weight','decoder.pyramid_necks.0.weight','decoder.conv0.weight']:
                    print('  ', k, h.get(k,{}).get('shape'))
                print('  aspp cnt', len([k for k in ks if 'aspp_deforms' in k and k.endswith('atrous_conv.offset_conv.weight')]))
        except Exception as e:
            print('ERR', repo, fn, type(e).__name__, str(e)[:200])