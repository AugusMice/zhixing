import os, sys, json, time
STUDIO = r'C:\Users\lenovo\Documents\deepseek-harness\default-workspace\anime-image-studio'
sys.path.insert(0, os.path.join(STUDIO, 'scripts'))
from comfy_client import generate
ROOT = r'C:\Users\lenovo\Documents\deepseek-harness\zhixing-v08-workspace'
OUT = os.path.join(ROOT, 'local_tests', 'zhouheng_wai_repro')
REF_FULL = os.path.join(OUT, 'zz_zhouheng_ref_full_832x1216.png')
REF_HEAD = os.path.join(OUT, 'zz_zhouheng_ref_head_1024.png')
PROMPT = ('masterpiece, best quality, amazing quality, absurdres, 1girl, solo, adult, full body, standing, '
          'looking at viewer, short chestnut brown bob hair, two-tone hair, red inner hair, ahoge, golden eyes, '
          'star-shaped pupils, twin brass hairpins, white short capelet, red lining, white long-sleeve blouse, '
          'red ribbon, id card, dark grey pleated skirt, red pleat, black thigh strap, black knee-high socks, '
          'black buckled ankle boots, holding stylus, holding folio, white background, gentle smile')
NEG = ('worst quality, low quality, lowres, bad anatomy, bad hands, extra digits, fewer digits, jpeg artifacts, '
       'watermark, signature, username, text, error, multiple views, character sheet, multiple girls, cropped, '
       'out of frame, child, loli, teen, underage, deformed body, distorted anatomy, extra limbs, no ahoge')
SEED = 20261241
res = {}
# 1) IP-Adapter style reference from head crop (text2img + ipadapter)
try:
    out = os.path.join(OUT, 'zhouheng_wai_ipadapter_head_080.png')
    r = generate(PROMPT, negative=NEG, seed=SEED, width=832, height=1216, steps=28, cfg=5.5,
                 sampler='euler_ancestral', scheduler='karras', clip_skip=2, model='wai', hires=False,
                 ipadapter_ref=REF_HEAD, ipadapter_weight=0.8, ipadapter_weight_type='style transfer',
                 output=out, timeout=300, verbose=True)
    res['ipadapter'] = r; print('DONE ipadapter', r.get('seconds'), os.path.getsize(out), flush=True)
except Exception as e:
    print('FAIL ipadapter', type(e).__name__, str(e)[:1200], flush=True); res['ipadapter'] = {'error': str(e)}
# 2) img2img d0.35 with hires 1.5x
try:
    out = os.path.join(OUT, 'zhouheng_wai_d035_hires.png')
    r = generate(PROMPT, negative=NEG, seed=SEED, width=832, height=1216, steps=28, cfg=5.5,
                 sampler='euler_ancestral', scheduler='karras', clip_skip=2, model='wai', hires=True,
                 hires_scale=1.5, hires_steps=14, hires_denoise=0.42, ref=REF_FULL, denoise=0.35,
                 output=out, timeout=400, verbose=True)
    res['d035_hires'] = r; print('DONE d035_hires', r.get('seconds'), os.path.getsize(out), flush=True)
except Exception as e:
    print('FAIL d035_hires', type(e).__name__, str(e)[:1200], flush=True); res['d035_hires'] = {'error': str(e)}
with open(os.path.join(OUT, 'results_extra.json'), 'w', encoding='utf-8') as f:
    json.dump(res, f, ensure_ascii=False, indent=2)
print('ALL DONE', flush=True)