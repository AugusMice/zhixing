import fs from 'node:fs';
import path from 'node:path';

const API_KEY = 'sk-u7lRYLYZLai1HJCBlcaDuCzA4vS99YyOX31URxl06On3xZSS';
const BASE_URL = 'http://newapi.wr.wstudio.work/v1';

async function testEdit() {
  const charBuf = fs.readFileSync('public/assets/characters/stage2_candidates/07_linyu_v1.png');
  const badgeBuf = fs.readFileSync('public/assets/badges/badge_D_dual_system.png');

  const form = new FormData();
  form.append('model', 'gpt-image-2.6-sunburst');
  form.append('image[]', new Blob([charBuf], { type: 'image/png' }), 'char.png');
  form.append('image[]', new Blob([badgeBuf], { type: 'image/png' }), 'badge.png');
  form.append(
    'prompt',
    'Keep everything in image 1 (the character face, hair, pose, outfit, colors, artstyle, pure white background) 100% identical. ONLY replace the ID badge hanging on her chest with the vertical 3-section ID card shown on the left of image 2 (deep indigo top header with warm brass 4-pointed star & orbit emblem, frosted white middle reading "ZHISTAR" and "ZS-03", and bright golden-yellow #E8B949 bottom accent tab instead of blue). Completely remove any SCHALE text or crosshair logo. Keep clean pure 2D anime cel shading.'
  );
  form.append('size', '1024x1536');

  console.log('Testing /v1/images/edits with image[]...');
  const res = await fetch(`${BASE_URL}/images/edits`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${API_KEY}` },
    body: form,
  });
  console.log('Status:', res.status);
  const txt = await res.text();
  console.log('Body snippet:', txt.slice(0, 400));

  if (!res.ok) {
    console.log('\nFallback test: single image field name "image"...');
    const form2 = new FormData();
    form2.append('model', 'gpt-image-2.6-sunburst');
    form2.append('image', new Blob([charBuf], { type: 'image/png' }), 'char.png');
    form2.append('image', new Blob([badgeBuf], { type: 'image/png' }), 'badge.png');
    form2.append('prompt', 'Replace only the chest ID badge on image 1 with the left ID card from image 2 in golden yellow accent. Keep everything else identical.');
    form2.append('size', '1024x1536');
    const res2 = await fetch(`${BASE_URL}/images/edits`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${API_KEY}` },
      body: form2,
    });
    console.log('Status2:', res2.status);
    console.log('Body2:', (await res2.text()).slice(0, 400));
  }
}

testEdit();
