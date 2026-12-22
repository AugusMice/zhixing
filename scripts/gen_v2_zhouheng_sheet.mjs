import fs from 'node:fs';
import path from 'node:path';
import { readEnv } from './_env.mjs';

const { API_KEY, BASE_URL: ENV_BASE_URL } = readEnv();
const BASE_URL = process.env.OPENAI_BASE_URL || 'https://newapi.wr.wstudio.work/v1' || ENV_BASE_URL;
const MODEL = 'gpt-image-2.6-sunburst';

const BASE_IMG = path.resolve('public/assets/characters/final_v2/04_zhouheng/base.png');
const OUT_PATH = path.resolve('public/assets/characters/final_v2/04_zhouheng/sheet.png');

async function main() {
  const t0 = Date.now();
  const baseBuf = fs.readFileSync(BASE_IMG);
  const form = new FormData();
  form.append('model', MODEL);
  form.append('image[]', new Blob([baseBuf], { type: 'image/png' }), 'base.png');
  form.append('size', '1536x1024');
  form.append(
    'prompt',
    'Official 2D anime character design turnaround reference sheet (3 full-body neutral A-pose views side-by-side: FRONT view on left, SIDE profile view in center, BACK view on right) of the EXACT character and EXACT outfit from image 1 (Zhou Heng, ZS-06), on a clean flat warm off-white reference background (#F6F4EE). ' +
    'CRITICAL STRUCTURAL FIX FOR CAPELET: Her cloud-white short shoulder capelet with terracotta-red (#D86A5B) inner lining MUST be 100% FULL AND SYMMETRIC covering BOTH left and right shoulders evenly in FRONT, SIDE, and BACK views (on the BACK view, the white capelet drapes symmetrically across BOTH shoulders and the entire upper back with terracotta-red inner lining peeking symmetrically along the bottom hem — NEVER missing half a shoulder!). ' +
    'Strictly preserve EVERY exact outfit detail from image 1 with zero redesign: dark tea-brown inward-curled bob hair with tiny top ahoge and warm-brass + red square enamel hairpin on her right temple; white stand-collar inner shirt with terracotta-red diamond ribbon clasp and vertical red center placket stripe; fitted cloud-white blouse/short-jacket with sharp symmetrical swallowtail pointed front hem tucked under a dark titanium waist belt with warm-brass square buckle; warm-brass double-rail collar chain clasps fastening the symmetric capelet; vertical 3-section ZHISTAR ZS-06 chest ID card (deep indigo top with brass 4-point star emblem, frosted white middle reading ZHISTAR ZS-06, terracotta-red bottom bar); compact dark-gray hip card pouch with brass stylus holster hanging on her right hip; high-waisted deep graphite-gray pleated knee-length skirt with ONE clean central front terracotta-red pleated insert panel and fine warm-brass scale tick marks along the right pleat edge; dark graphite knee socks with thin terracotta-red and white top stripes; matte black-titanium low-heeled tactical oxford ankle boots with brass buckles. ' +
    'On the far right margin, include a clean small prop callout showing her solid-framed folding dual-screen strategic slate (open and closed views, dark titanium bezel, brass hinges, terracotta-gold UI lines). Pure flat 2D Blue Archive clean anime cel shading, crisp thin lineart, NO halo, NO text labels.'
  );

  console.log('[Start] Regenerating symmetric-capelet sheet.png...');
  const res = await fetch(`${BASE_URL}/images/edits`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${API_KEY}` },
    body: form,
  });

  if (!res.ok) {
    const txt = await res.text();
    throw new Error(`HTTP ${res.status}: ${txt.slice(0, 300)}`);
  }

  const data = await res.json();
  const item = data.data?.[0];
  let buf;
  if (item?.b64_json) {
    buf = Buffer.from(item.b64_json, 'base64');
  } else if (item?.url) {
    const r = await fetch(item.url);
    buf = Buffer.from(await r.arrayBuffer());
  } else {
    throw new Error(JSON.stringify(data).slice(0, 300));
  }

  fs.writeFileSync(OUT_PATH, buf);
  console.log(`[Done] sheet.png in ${((Date.now() - t0) / 1000).toFixed(1)}s -> ${OUT_PATH}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
