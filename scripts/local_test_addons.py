import os, sys, time, json, shutil, requests
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TEST_DIR = os.path.join(ROOT, 'local_addon_test')
RES_DIR = os.path.join(TEST_DIR, 'results')
os.makedirs(RES_DIR, exist_ok=True)
BASE = 'http://127.0.0.1:8188'

def upload(path, name):
    with open(path, 'rb') as f:
        r = requests.post(BASE + '/upload/image', files={'image': (name, f, 'image/png')}, data={'overwrite': 'true', 'type': 'input'}, timeout=60)
    r.raise_for_status()
    j = r.json()
    print('UPLOAD', j.get('name'), flush=True)
    return j.get('name')

def run_workflow(name, graph, timeout=420):
    t0 = time.time()
    r = requests.post(BASE + '/prompt', json={'prompt': graph}, timeout=60)
    if r.status_code != 200:
        print(f'[{name}] PROMPT ERROR {r.status_code}: {r.text[:2000]}', flush=True)
        return None
    pid = r.json().get('prompt_id')
    print(f'[{name}] queued {pid}', flush=True)
    deadline = time.time() + timeout
    while time.time() < deadline:
        time.sleep(1.0)
        h = requests.get(BASE + '/history/' + pid, timeout=30).json()
        if pid in h:
            entry = h[pid]
            status = entry.get('status', {})
            if status.get('status_str') == 'error' or status.get('completed') is False and status.get('messages'):
                msgs = status.get('messages', [])
                errs = [m for m in msgs if m and m[0] == 'execution_error']
                if errs:
                    print(f'[{name}] EXEC ERROR after {time.time()-t0:.1f}s: ' + json.dumps(errs[-1][1])[:3000], flush=True)
                    return None
            if status.get('completed'):
                outs = entry.get('outputs', {})
                saved = []
                for node_id, out in outs.items():
                    for im in out.get('images', []):
                        params = {'filename': im['filename'], 'subfolder': im.get('subfolder', ''), 'type': im.get('type', 'output')}
                        rr = requests.get(BASE + '/view', params=params, timeout=60)
                        dst = os.path.join(RES_DIR, f'{name}_{im["filename"]}')
                        with open(dst, 'wb') as f: f.write(rr.content)
                        saved.append(dst)
                        print(f'[{name}] saved {dst} ({len(rr.content)} bytes)', flush=True)
                print(f'[{name}] DONE in {time.time()-t0:.1f}s', flush=True)
                return saved
        # queue check for crash
        if time.time() - t0 > 20 and int(time.time() - t0) % 20 == 0:
            try:
                q = requests.get(BASE + '/queue', timeout=10).json()
                if not q.get('queue_running') and not q.get('queue_pending'):
                    print(f'[{name}] queue empty but no history; maybe error? checking history direct', flush=True)
                    h2 = requests.get(BASE + '/history/' + pid, timeout=30).json()
                    if pid not in h2:
                        print(f'[{name}] not in history after {time.time()-t0:.1f}s, giving up? continue wait', flush=True)
            except Exception: pass
    print(f'[{name}] TIMEOUT after {timeout}s', flush=True)
    return None

def main():
    src = os.path.join(ROOT, 'public', 'assets', 'characters', 'final_v2', '04_zhouheng', 'expressions', 'base_default.png')
    im = Image.open(src)
    print('SRC', im.size, im.mode, flush=True)
    if im.mode == 'RGBA':
        bg = Image.new('RGB', im.size, (255, 255, 255))
        bg.paste(im, mask=im.split()[3])
        rgb = bg
    else:
        rgb = im.convert('RGB')
    rgb = rgb.resize((1024, 1536), Image.LANCZOS)
    rgb_path = os.path.join(TEST_DIR, 'zztest_zhouheng_rgb.png')
    rgb.save(rgb_path)
    small = rgb.resize((256, 384), Image.LANCZOS)
    small_path = os.path.join(TEST_DIR, 'zztest_zhouheng_small.png')
    small.save(small_path)
    upload(rgb_path, 'zztest_zhouheng_rgb.png')
    upload(small_path, 'zztest_zhouheng_small.png')

    # 1 BiRefNet
    g1 = {
      '1': {'class_type': 'LoadImage', 'inputs': {'image': 'zztest_zhouheng_rgb.png'}},
      '2': {'class_type': 'LoadBackgroundRemovalModel', 'inputs': {'bg_removal_name': 'BiRefNet-general-ep480.pth'}},
      '3': {'class_type': 'RemoveBackground', 'inputs': {'bg_removal_model': ['2', 0], 'image': ['1', 0], 'resolution': 1024}},
      '4': {'class_type': 'MaskToImage', 'inputs': {'mask': ['3', 0]}},
      '5': {'class_type': 'SaveImage', 'inputs': {'images': ['4', 0], 'filename_prefix': 'zztest_birefnet_mask'}},
      '6': {'class_type': 'JoinImageWithAlpha', 'inputs': {'image': ['1', 0], 'alpha': ['3', 0]}},
      '7': {'class_type': 'SaveImage', 'inputs': {'images': ['6', 0], 'filename_prefix': 'zztest_birefnet_rgba'}},
    }
    run_workflow('birefnet', g1, 300)

    # 2 RealESRGAN
    g2 = {
      '1': {'class_type': 'LoadImage', 'inputs': {'image': 'zztest_zhouheng_small.png'}},
      '2': {'class_type': 'UpscaleModelLoader', 'inputs': {'model_name': 'RealESRGAN_x4plus_anime_6B.pth'}},
      '3': {'class_type': 'ImageUpscaleWithModel', 'inputs': {'upscale_model': ['2', 0], 'image': ['1', 0]}},
      '4': {'class_type': 'SaveImage', 'inputs': {'images': ['3', 0], 'filename_prefix': 'zztest_esrgan_x4'}},
    }
    run_workflow('esrgan', g2, 300)

    # 3 preprocessors: canny + dwpose separated
    g3a = {
      '1': {'class_type': 'LoadImage', 'inputs': {'image': 'zztest_zhouheng_rgb.png'}},
      '2': {'class_type': 'CannyEdgePreprocessor', 'inputs': {'image': ['1', 0], 'low_threshold': 100, 'high_threshold': 200, 'resolution': 768}},
      '3': {'class_type': 'SaveImage', 'inputs': {'images': ['2', 0], 'filename_prefix': 'zztest_canny'}},
    }
    run_workflow('canny', g3a, 120)
    g3b = {
      '1': {'class_type': 'LoadImage', 'inputs': {'image': 'zztest_zhouheng_rgb.png'}},
      '2': {'class_type': 'DWPreprocessor', 'inputs': {'image': ['1', 0], 'detect_hand': 'enable', 'detect_body': 'enable', 'detect_face': 'enable', 'resolution': 768, 'bbox_detector': 'yolox_l.onnx', 'pose_estimator': 'dw-ll_ucoco_384.onnx', 'scale_stick_for_xinsr_cn': 'disable'}},
      '3': {'class_type': 'SaveImage', 'inputs': {'images': ['2', 0], 'filename_prefix': 'zztest_dwpose'}},
    }
    dw_saved = run_workflow('dwpose', g3b, 420)

    # 4 ControlNet Union end-to-end with openpose hint
    if dw_saved:
        hint_name = upload(dw_saved[0], 'zztest_dwpose_hint.png')
        g4 = {
          '1': {'class_type': 'LoadImage', 'inputs': {'image': hint_name}},
          '2': {'class_type': 'CheckpointLoaderSimple', 'inputs': {'ckpt_name': 'waiNSFWIllustrious_v140.safetensors'}},
          '3': {'class_type': 'CLIPTextEncode', 'inputs': {'text': 'masterpiece, best quality, anime style, 1girl, solo, full body, standing, blue archive, cel shading, clean lineart, soft lighting, white background', 'clip': ['2', 1]}},
          '4': {'class_type': 'CLIPTextEncode', 'inputs': {'text': 'lowres, bad anatomy, extra digits, text, watermark', 'clip': ['2', 1]}},
          '5': {'class_type': 'ControlNetLoader', 'inputs': {'control_net_name': 'controlnet_union_sdxl.safetensors'}},
          '6': {'class_type': 'SetUnionControlNetType', 'inputs': {'control_net': ['5', 0], 'type': 'openpose'}},
          '7': {'class_type': 'ControlNetApplyAdvanced', 'inputs': {'positive': ['3', 0], 'negative': ['4', 0], 'control_net': ['6', 0], 'image': ['1', 0], 'strength': 0.9, 'start_percent': 0.0, 'end_percent': 1.0}},
          '8': {'class_type': 'EmptyLatentImage', 'inputs': {'width': 512, 'height': 768, 'batch_size': 1}},
          '9': {'class_type': 'KSampler', 'inputs': {'model': ['2', 0], 'seed': 12345, 'steps': 12, 'cfg': 5.5, 'sampler_name': 'euler_ancestral', 'scheduler': 'karras', 'positive': ['7', 0], 'negative': ['7', 1], 'latent_image': ['8', 0], 'denoise': 1.0}},
          '10': {'class_type': 'VAEDecode', 'inputs': {'samples': ['9', 0], 'vae': ['2', 2]}},
          '11': {'class_type': 'SaveImage', 'inputs': {'images': ['10', 0], 'filename_prefix': 'zztest_union_openpose'}},
        }
        run_workflow('union_openpose', g4, 480)

if __name__ == '__main__':
    main()