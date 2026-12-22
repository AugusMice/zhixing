import os, sys, json, time
STUDIO = r'C:\Users\lenovo\Documents\deepseek-harness\default-workspace\anime-image-studio'
sys.path.insert(0, os.path.join(STUDIO, 'scripts'))
from comfy_client import generate
ROOT = r'C:\Users\lenovo\Documents\deepseek-harness\zhixing-v08-workspace'
OUT = os.path.join(ROOT, 'local_tests', 'zhouheng_wai_repro')
REF = os.path.join(OUT, 'zz_zhouheng_ref_full_832x1216.png')
PROMPT = ('masterpiece, best quality, amazing quality, absurdres, 1girl, solo, adult, full body, standing, '
          'looking at viewer, short chestnut brown bob hair, two-tone hair, red inner hair, ahoge, golden eyes, '
          'star-shaped pupils, twin brass hairpins, white short capelet, red lining, white long-sleeve blouse, '
          'red ribbon, id card, dark grey pleated skirt, red pleat, black thigh strap, black knee-high socks, '
          'black buckled ankle boots, holding stylus, holding folio, white background, gentle smile')
NEG = ('worst quality, low quality, lowres, bad anatomy, bad hands, extra digits, fewer digits, jpeg artifacts, '
       'watermark, signature, username, text, error, multiple views, character sheet, multiple girls, cropped, '
       'out of frame, child, loli, teen, underage, deformed body, distorted anatomy, extra limbs, no ahoge')
SEED = 20261241
configs = [('d025', 0.25), ('d035', 0.35), ('d045', 0.45), ('d060', 0.60), ('d075', 0.75)]
results = []
for name, d in configs:
    out = os.path.join(OUT, f'zhouheng_wai_{name}.png')
    t0 = time.time()
    try:
        r = generate(PROMPT, negative=NEG, seed=SEED, width=832, height=1216, steps=28, cfg=5.5,
                     sampler='euler_ancestral', scheduler='karras', clip_skip=2, model='wai', hires=False,
                     ref=REF, denoise=d, output=out, timeout=300, verbose=True)
        r['name'] = name; r['denoise'] = d
        results.append(r)
        print('DONE', name, 'denoise', d, 'sec', r.get('seconds'), os.path.getsize(out), flush=True)
    except Exception as e:
        print('FAIL', name, d, type(e).__name__, str(e)[:1000], flush=True)
        results.append({'name': name, 'denoise': d, 'error': str(e)[:1000]})
with open(os.path.join(OUT, 'results_img2img.json'), 'w', encoding='utf-8') as f:
    json.dump({'prompt': PROMPT, 'negative': NEG, 'seed': SEED, 'results': results}, f, ensure_ascii=False, indent=2)
print('ALL DONE', flush=True)