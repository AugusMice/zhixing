import fs from 'node:fs';
import path from 'node:path';
import { readEnv } from './_env.mjs';

const { API_KEY, BASE_URL: ENV_BASE_URL } = readEnv();
const BASE_URL = process.env.OPENAI_BASE_URL || 'https://newapi.wr.wstudio.work/v1' || ENV_BASE_URL;
const MODEL = 'gpt-image-2.6-sunburst';
const SRC_UPPER = path.resolve('public/assets/characters/final_v2/04_zhouheng/upper_master_2048.png');
const OUT_DIR = path.resolve('public/assets/characters/v2_candidates/04_zhouheng_expressions_raw');

async function fetchRetry(url, maxRetries = 5) {
  for (let i = 1; i <= maxRetries; i++) {
    try { const r = await fetch(url); if (!r.ok) throw new Error(`HTTP ${r.status}`); return Buffer.from(await r.arrayBuffer()); }
    catch (e) { if (i === maxRetries) throw e; await new Promise(res => setTimeout(res, 1500 * i)); }
  }
}

const LOCK_PREFIX =
  'STRICT PIXEL-LOCKED EXPRESSION SWAP EDIT of Image 1 (2048x2048 transparent PNG of Zhou Heng ZHISTAR ZS-06, authentic hand-drawn 2D Blue Archive anime cel-shaded style). ' +
  'CRITICAL LOCK RULE: Keep 100% IDENTICAL framing, scale, head angle, face contour, bangs, outer bright honey-chestnut bob hair, glowing luminous crimson-red inner underside hair cavity, twin parallel warm-brass hairpins (=), neck, white stand collar, twin brass clasps, terracotta bow, white capelet, right hand holding the warm-brass stylus, ZHISTAR ZS-06 chest ID badge, and dark folio corner in the EXACT SAME PIXEL POSITIONS as Image 1! Transparent background only. ' +
  'AHOGE ROOT LOCK: Her top chestnut ahoge MUST sprout from the EXACT SAME crown hair-parting root location as Image 1 (upper-left-center of the crown) and stay cleanly inside the canvas with margin above it. ' +
  'CHANGE ONLY HER FACIAL EXPRESSION AND AHOGE SHAPE AS SPECIFIED BELOW: ';

const VARIANTS = [
  {
    tag: 'v3a',
    desc: 'EXPRESSION: Authentic hand-drawn Japanese anime comedic dizzy swirl-eye face (classic Blue Archive / manga loose hand-sketched "@_@" dizzy eyes). CRITICAL EYE DRAWING RULE: Keep her clean white eye sclera and her delicate natural dark-brown anime upper eyelashes, and INSIDE each eye draw ONE LOOSE, THIN, FREEHAND CONTINUOUS SPIRAL LINE (an open Archimedean swirl coil starting from the center and spiraling outward in 2.5 loose sketchy hand-drawn loops, like a manga artist quickly swirling a fine-tip brown ink pen by hand — slightly wobbly, organic uneven spacing, delicate thin tapering warm dark-brown ink stroke matching her eyebrow line weight, with generous white sclera space between the thin spiral coils!). STRICTLY FORBIDDEN: NO closed concentric circles, NO bullseye target rings, NO thick bold dark rings, NO geometric stamped circles! Pair with tilted confused eyebrows, soft rosy pink cheek blush, and a cute wobbly wavy dizzy mouth (~). AHOGE: Sprouts strictly from Image 1\'s exact crown root as a slender chestnut hair strand curling into a light delicate small spiral at the tip.',
  },
  {
    tag: 'v3b',
    desc: 'EXPRESSION: Authentic hand-drawn Blue Archive cute dizzy / overwhelmed swirl-eye expression! CRITICAL EYE DRAWING RULE: Instead of closed rings or geometric shapes, each eye is drawn as a soft, expressive, slightly sleepy-dizzy anime eye whose warm tea-brown/honey-gold iris itself swirls into a loose, thin, hand-inked continuous spiral coil (like a delicate fine-pen hand-sketched snail-shell swirl in thin warm dark-brown anime ink over soft pale-white/light-cream eye sclera, with an unmistakable open spiral tail, organic hand-drawn pressure taper, slightly off-center playful asymmetry, and soft blush underneath — completely loose manga brushwork, ZERO closed concentric bullseye rings, ZERO thick mechanical circles!). Pair with drooping helpless eyebrows, warm rosy cheek blush ticks (///), and a cute tiny wobbly wavy mouth. AHOGE: Sprouts strictly from Image 1\'s exact crown root, slender and curling into a cute delicate spiral at the upper tip.',
  },
];

async function runOne(v) {
  const t0 = Date.now();
  const form = new FormData();
  form.append('model', MODEL);
  form.append('size', '2048x2048');
  form.append('quality', 'high');
  form.append('background', 'transparent');
  form.append('image[]', new Blob([fs.readFileSync(SRC_UPPER)], { type: 'image/png' }), 'zhouheng_upper_2048.png');
  form.append('prompt', LOCK_PREFIX + v.desc);
  const res = await fetch(`${BASE_URL}/images/edits`, { method: 'POST', headers: { Authorization: `Bearer ${API_KEY}` }, body: form });
  if (!res.ok) throw new Error(`${v.tag} HTTP ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const data = await res.json();
  const item = data.data?.[0];
  const buf = item?.b64_json ? Buffer.from(item.b64_json, 'base64') : await fetchRetry(item.url);
  const out = path.join(OUT_DIR, `04_zhouheng_expr_meme_dizzy_${v.tag}.png`);
  fs.writeFileSync(out, buf);
  console.log(`[Done] ${v.tag} in ${((Date.now()-t0)/1000).toFixed(1)}s -> ${out}`);
}

Promise.all(VARIANTS.map(runOne)).catch(e => { console.error(e); process.exit(1); });
