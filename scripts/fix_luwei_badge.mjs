import fs from 'node:fs';
import path from 'node:path';

const API_KEY = 'sk-u7lRYLYZLai1HJCBlcaDuCzA4vS99YyOX31URxl06On3xZSS';
const BASE_URL = 'http://newapi.wr.wstudio.work/v1';

const srcBuf = fs.readFileSync('public/assets/characters/stage2_candidates/02_luwei_v1.png');
const badgeBuf = fs.readFileSync('public/assets/badges/badge_D_dual_system.png');
const outFile = path.resolve('public/assets/characters/base_v1_zhistar/02_luwei_base.png');

async function fixLuwei() {
  const t0 = Date.now();
  const form = new FormData();
  form.append('model', 'gpt-image-2.6-sunburst');
  form.append('image[]', new Blob([srcBuf], { type: 'image/png' }), '02_luwei_v1.png');
  form.append('image[]', new Blob([badgeBuf], { type: 'image/png' }), 'badge_D.png');
  form.append(
    'prompt',
    'Keep everything in image 1 (Lu Wei face, hair, pose, white jacket, dark indigo turtleneck, pleated skirt, sheer black tights, white sneakers, glowing geometric tablet, pure white background) 100% identical. ONLY replace the small white chest ID card hanging on her dark indigo shirt with a VERY CLEAR, distinct vertical 3-section ZHISTAR ID card copied directly from the LEFT card in image 2: dark navy-indigo top header section with a golden warm-brass four-pointed star and orbit emblem, frosted white middle section with crisp text "ZHISTAR" and "ZS-02", and a bright cobalt-blue (#6C9FF2) bottom border tab. Make the dark navy top block and blue bottom tab clearly visible and unmistakable against her chest. Pure flat 2D anime cel shading.'
  );
  form.append('size', '1024x1536');

  const res = await fetch(`${BASE_URL}/images/edits`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${API_KEY}` },
    body: form,
  });
  if (!res.ok) {
    console.error('HTTP', res.status, await res.text());
    process.exit(1);
  }
  const data = await res.json();
  const url = data.data?.[0]?.url;
  const buf = Buffer.from(await (await fetch(url)).arrayBuffer());
  fs.writeFileSync(outFile, buf);

  // update manifest
  const manPath = path.resolve('public/assets/characters/base_v1_zhistar/manifest.json');
  const man = JSON.parse(fs.readFileSync(manPath, 'utf-8'));
  const entry = man.find(x => x.id === '02_luwei');
  if (entry) entry.url = url;
  fs.writeFileSync(manPath, JSON.stringify(man, null, 2), 'utf-8');
  console.log('Fixed Lu Wei in', ((Date.now() - t0) / 1000).toFixed(1), 's ->', url);
}

fixLuwei();
