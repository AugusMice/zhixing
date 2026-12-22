import fs from 'node:fs';
import path from 'node:path';
import { readEnv } from './_env.mjs';

const { API_KEY, BASE_URL: ENV_BASE_URL } = readEnv();
const BASE_URL = process.env.OPENAI_BASE_URL || 'https://newapi.wr.wstudio.work/v1' || ENV_BASE_URL;
const MODEL = 'gpt-image-2.6-sunburst';

const OUT_DIR = path.resolve('public/assets/characters/v2_candidates/04_zhouheng_hd_r3');
fs.mkdirSync(OUT_DIR, { recursive: true });

const R3_IMG = path.resolve('public/assets/characters/v2_candidates/04_zhouheng_f1_refine/04_zhouheng_R3_extra_vibrant_ba_sparkle.png');
const E4_IMG = path.resolve('public/assets/characters/v2_candidates/04_zhouheng_modules/eyes/E4_pentagram_gold_refined.png');

const SHARED_HD_LOCK =
  'ULTRA-HIGH-RESOLUTION 2048x3072 OFFICIAL BLUE ARCHIVE LIVE2D MASTER CHARACTER SPRITE. ' +
  'Use Image 1 (R3_base.png) as the exact structural, outfit, and pose reference: strictly preserve her composed modest Blue Archive standing posture, bright open-mouth smile, symmetric cloud-white short shoulder capelet with terracotta-red inner lining, twin brass double-rail collar chain clasps, fitted long-sleeve tucked white blouse with vertical red stripe, legible ZHISTAR ZS-06 chest ID badge, dark titanium waist belt with brass buckle & right hip card pouch, dark graphite pleated skirt with single front-right terracotta-red pleated insert & brass hem ticks, dark-titanium strategic folio with gold star tucked under her left arm, modest black-gold right thigh strap, vertical brass scale tick knee-high socks, and two-tone matte charcoal & cloud-white front-tongue buckled boots with terracotta-red heel stripe. ' +
  'RENDER QUALITY (4x PIXEL CLARITY): 100% PURE FLAT 2D JAPANESE ANIME CEL SHADING — razor-sharp crisp uniform thin dark-brown vector-like ink lineart everywhere (especially crystal-clear hair tips, crisp eyelids, sharp badge text, and anatomically flawless crisp five-finger anime hands), completely flat solid color fills with razor-sharp 2-tone hard-edge cel shadows, zero blur, zero mushy edges, zero oil-painting brushwork, 100% transparent background, zero ground shadow. ' +
  'CRITICAL UPGRADE 1 — UNMISTAKABLE E4 GOLD 5-POINTED STAR PUPILS (from Image 2): Look closely at Image 2 eyes. Inside EACH of her big luminous amber-brown eyes, draw a CRISP, SHARP, UNMISTAKABLE, WELL-DEFINED UPRIGHT WARM-GOLD (#F0C869) FIVE-POINTED STAR emblem right at the center of the pupil (all 5 star points clearly drawn and razor-sharp, clearly visible at full-body view), framed by deep dark-cocoa upper iris, glowing golden-amber lower iris, and crisp pure-white catchlight dots. ' +
  'CRITICAL UPGRADE 2 — RAZOR-SHARP RIGHT HAND & STYLUS: Keep her right arm composed near her chest like Image 1, redraw her right hand with five ultra-crisp, anatomically flawless fingers cleanly holding a slender warm-brass stylus angled slightly outward away from the collar chain so the hand and pen are 100% clean, separate, and unblurred. ' +
  'CRITICAL UPGRADE 3 — CRISP E4 HAIRPINS: Replace the old hairpin on her right temple with Image 2 sleek twin parallel warm-brass bar hairpins (=) and keep her perky top ahoge with razor-sharp hair tips. ';

const JOBS = [
  {
    id: 'R3_HD_1_vibrant_chestnut',
    prompt:
      SHARED_HD_LOCK +
      'HAIR COLOR VARIANT 1 (Brighter, More Vibrant Warm Chestnut): Make her bob hair noticeably brighter, richer, and more vibrant warm honey-chestnut brown (lively sunlit chestnut-cocoa tone, never dull or muddy brown) with crisp bright flat geometric anime highlight bands and razor-sharp feathered bob tips.',
  },
  {
    id: 'R3_HD_2_crimson_inner_glow',
    prompt:
      SHARED_HD_LOCK +
      'HAIR COLOR VARIANT 2 (Vibrant Chestnut + Luminous Bright-Red Inner Hair Glow / 亮红内侧挂耳微光): Make her outer bob hair a vibrant, lively warm honey-chestnut brown with crisp flat anime highlight bands; AND color the INNER UNDER-LAYER of her bob hair (the inner hair tucked behind her ears, framing her neck, and peeking along the inner curved tips) a striking, vivid LUMINOUS BRIGHT CRIMSON-RED (#E84A42) that emits a clean, refined subtle crimson-red anime rim glow along the inner hair edges — harmonizing brilliantly with her terracotta-red capelet lining and skirt insert while keeping clean flat 2D cel-shaded anime elegance.',
  },
];

async function runOne(job) {
  const t0 = Date.now();
  console.log(`[Start] ${job.id} (2048x3072)`);
  const form = new FormData();
  form.append('model', MODEL);
  form.append('size', '2048x3072');
  form.append('quality', 'high');
  form.append('background', 'transparent');
  form.append('image[]', new Blob([fs.readFileSync(R3_IMG)], { type: 'image/png' }), 'R3_base.png');
  form.append('image[]', new Blob([fs.readFileSync(E4_IMG)], { type: 'image/png' }), 'E4_ref.png');
  form.append('prompt', job.prompt);
  const res = await fetch(`${BASE_URL}/images/edits`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${API_KEY}` },
    body: form,
  });
  if (!res.ok) throw new Error(`${job.id} HTTP ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const data = await res.json();
  const item = data.data?.[0];
  const buf = item?.b64_json ? Buffer.from(item.b64_json, 'base64') : Buffer.from(await (await fetch(item.url)).arrayBuffer());
  const w = buf.readUInt32BE(16), h = buf.readUInt32BE(20);
  const outFile = path.join(OUT_DIR, `04_zhouheng_${job.id}.png`);
  fs.writeFileSync(outFile, buf);
  console.log(`[Done] ${job.id} -> ${w}x${h} in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
  return { id: job.id, ok: true, width: w, height: h, outFile };
}

Promise.all(JOBS.map(runOne))
  .then((r) => console.log('ALL DONE:', JSON.stringify(r, null, 2)))
  .catch((e) => { console.error(e); process.exit(1); });
