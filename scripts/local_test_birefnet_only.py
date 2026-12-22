import os, sys, time, json, requests
BASE='http://127.0.0.1:8188'
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RES=os.path.join(ROOT,'local_addon_test','results')
def run(name, graph, timeout=300):
    t0=time.time()
    r=requests.post(BASE+'/prompt', json={'prompt': graph}, timeout=60)
    if r.status_code!=200:
        print('PROMPT ERROR', r.status_code, r.text[:1200]); return
    pid=r.json()['prompt_id']; print('queued', pid, flush=True)
    while time.time()-t0 < timeout:
        time.sleep(1)
        h=requests.get(BASE+'/history/'+pid, timeout=30).json()
        if pid in h:
            e=h[pid]; st=e.get('status',{})
            errs=[m for m in st.get('messages',[]) if m and m[0]=='execution_error']
            if errs: print('EXEC ERROR', json.dumps(errs[-1][1])[:1500]); return
            if st.get('completed'):
                for nid,o in e.get('outputs',{}).items():
                    for im in o.get('images',[]):
                        rr=requests.get(BASE+'/view', params={'filename':im['filename'],'subfolder':im.get('subfolder',''),'type':im.get('type','output')}, timeout=60)
                        dst=os.path.join(RES, name+'_'+im['filename'])
                        open(dst,'wb').write(rr.content); print('saved', dst, len(rr.content))
                print('DONE', round(time.time()-t0,2)); return
    print('TIMEOUT')
g1 = {
  '1': {'class_type': 'LoadImage', 'inputs': {'image': 'zztest_zhouheng_rgb.png'}},
  '2': {'class_type': 'LoadBackgroundRemovalModel', 'inputs': {'bg_removal_name': 'BiRefNet-general.safetensors'}},
  '3': {'class_type': 'RemoveBackground', 'inputs': {'bg_removal_model': ['2', 0], 'image': ['1', 0], 'resolution': 1024}},
  '4': {'class_type': 'InvertMask', 'inputs': {'mask': ['3', 0]}},
  '5': {'class_type': 'JoinImageWithAlpha', 'inputs': {'image': ['1', 0], 'alpha': ['4', 0]}},
  '6': {'class_type': 'SaveImage', 'inputs': {'images': ['5', 0], 'filename_prefix': 'zztest_birefnet_cutout'}},
}
run('birefnet2', g1)
# preview composite
from PIL import Image
import numpy as np
p = os.path.join(RES, 'birefnet2_zztest_birefnet_cutout_00001_.png')
im = Image.open(p); arr = np.array(im)
print('cutout', im.mode, im.size, 'corner', arr[0,0], 'center', arr[arr.shape[0]//2, arr.shape[1]//2])
bg = Image.new('RGB', im.size, (40, 180, 120))
comp = Image.new('RGB', im.size, (40, 180, 120)); comp.paste(im, mask=im.split()[3])
comp.save(os.path.join(RES, '_birefnet_cutout_on_green.png'))
# zoom hair/head and feet edges on magenta bg + white bg
w,h = im.size
crops = [(int(w*0.25),0,int(w*0.75),int(h*0.35)), (int(w*0.15),int(h*0.75),int(w*0.85),h)]
rows=[]
for c in crops:
    for bgc in [(255,0,255),(20,20,20),(255,255,255)]:
        b = Image.new('RGB', im.size, bgc); b.paste(im, mask=im.split()[3]); rows.append(b.crop(c))
W = max(x.size[0] for x in rows); H = sum(x.size[1] for x in rows)
sheet = Image.new('RGB', (W, H)); y=0
for x in rows: sheet.paste(x,(0,y)); y+=x.size[1]
sheet.save(os.path.join(RES, '_birefnet_edge_zoom_qa.png'))
print('preview saved')