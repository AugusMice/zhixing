import fs from 'node:fs';
import path from 'node:path';
import { readEnv } from './_env.mjs';

const { API_KEY, BASE_URL: ENV_BASE_URL } = readEnv();
const BASE_URL = process.env.OPENAI_BASE_URL || 'https://newapi.wr.wstudio.work/v1' || ENV_BASE_URL;
const MODEL = 'gpt-image-2.6-sunburst';

const OUT_DIR = path.resolve('public/assets/characters/v2_candidates/04_zhouheng_hd_patch');
const UPPER_CROP = path.join(OUT_DIR, 'P2_upper_1200.png');
const E4_REF = path.resolve('public/assets/characters/v2_candidates/04_zhouheng_modules/eyes/E4_pentagram_gold_refined.png');

async function fetchRetry(url, maxRetries = 5) {
  for (let i = 1; i <= maxRetries; i++) {
    try {
      const r = await fetch(url);
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return Buffer.from(await r.arrayBuffer());
    } catch (e) {
      if (i === maxRetries) throw e;
      await new Promise(res => setTimeout(res, 1500 * i));
    }
  }
}

const CORE_REPAINT =
  'ULTRA-CRISP 2048x2048 PRINT-GRADE REGIONAL MASTER REPAINT of Image 1 (P2_upper_1200.png). ' +
  'STRICT ALIGNMENT LOCK: Keep the EXACT same framing, scale, head tilt, shoulder/capelet geometry, collar position, left-side book corner, and bottom cut boundary as Image 1 so this repainted square stitches back seamlessly into the original full-body sprite with ZERO shift. ' +
  'STYLE (Blue Archive Official Print-Grade Flat 2D Cel): Razor-sharp, clean, uniform, single-stroke vector-grade dark-brown anime ink outlines everywhere (zero blur, zero fuzzy edges, zero sketchy double lines, zero painterly brushwork), 100% flat clean solid cel fills with sharp hard-edge 2-tone cel shadows, isolated on 100% transparent background. ' +
  'CRITICAL PRECISION FIX 1 — GEOMETRICALLY SHARP E4 5-POINTED STAR PUPILS (from Image 2): Look at Image 2. Redraw BOTH eyes at crystal-clear print resolution with crisp bold black upper eyelashes, flat deep tea-brown upper iris, luminous golden-amber lower iris, and RIGHT AT THE EXACT CENTER OF EACH PUPIL draw a RAZOR-SHARP, PERFECTLY GEOMETRIC, SYMMETRICAL UPRIGHT WARM-GOLD (#F5CE6C) FIVE-POINTED STAR (every single one of the 5 points crisp, clean, unmistakable — ZERO random blotches or messy shapes), paired with crisp pure-white tiny round catchlights. ' +
  'CRITICAL PRECISION FIX 2 — RAZOR-SHARP RIGHT HAND & STYLUS: Redraw her raised right hand with ultra-clean, crisp, anatomically flawless thin ink outlines on all FIVE fingers and knuckles (zero blurry edges, zero merged fingers), cleanly holding a sharp sleek slender warm-brass stylus whose tip extends cleanly past her thumb/index finger clearly separated from the collar and hair. ' +
  'CRITICAL PRECISION FIX 3 — E4 HAIRPINS: Replace the old diamond hairpin on her right temple with Image 2 sleek, ultra-crisp twin parallel warm-brass bar hairpins (=). ' +
  'CRITICAL PRECISION FIX 4 — ULTRA-CRISP CHEST ID BADGE: Redraw the vertical 3-section ID card cleanly (dark indigo top with crisp warm-gold 4-point star; clean white middle with razor-sharp, perfectly spelled, bold dark sans-serif lettering reading "ZHISTAR" on line 1 and "ZS-06" on line 2; crisp terracotta-red bottom bar). ';

const JOBS = [
  {
    id: 'PatchA_luminous_red_inner_glow',
    prompt:
      CORE_REPAINT +
      'CRITICAL PRECISION FIX 5 — ARONA-STYLE TWO-SIDED SHELL HAIR WITH TRUE LUMINOUS RED GLOW (外纯栗棕 + 内表面发光亮红光): ' +
      '(A) OUTER SHELL (100% PURE VIBRANT CHESTNUT): Keep her outer hair surface (crown, bangs, side locks, ALL front-facing hair and ALL outer hair tips) 100% PURE bright vibrant warm chestnut-brown with clean crisp flat cel highlights and razor-sharp hair tips — ZERO red dye or red tint on any outer hair lock. ' +
      '(B) INNER UNDERSIDE SURFACE (ACTIVELY GLOWING LUMINOUS RED LIGHT): Color ONLY the recessed back/interior underside layer of her bob hair (the inner hair cavity behind her ears and framing both sides of her neck beneath the outer chestnut shell) as a RADIANT, ACTIVELY GLOWING LUMINOUS BRIGHT CRIMSON-RED LIGHT (#FF4242 glowing into bright luminous coral-pink-red #FF8E82 at its brightest inner highlights, with crisp subtle emissive red light bloom radiating cleanly inside the inner hair cavity and casting a delicate warm-red rim glow along the inner neck/jaw shadow — unmistakably EMITTING BRIGHT RED LIGHT like luminous glowing inner hair, separated sharply from the outer chestnut hair by clean anime ink lines).',
  },
  {
    id: 'PatchB_radiant_inner_glow_bright_chestnut',
    prompt:
      CORE_REPAINT +
      'CRITICAL PRECISION FIX 5 — ARONA-STYLE TWO-SIDED SHELL HAIR WITH BRIGHTER CHESTNUT OUTER + RADIANT GLOWING RED INNER LIGHT: ' +
      '(A) OUTER SHELL (BRIGHT LIVELY WARM HONEY-CHESTNUT): Brighten her outer hair surface half a step into a super lively, clean sunlit warm honey-chestnut brown with crisp flat anime cel highlight bands and razor-sharp hair tips; strictly ZERO red dye on any outer hair surface or outer hair tip. ' +
      '(B) INNER UNDERSIDE SURFACE (RADIANT EMISSIVE RED INNER LIGHT): ONLY the recessed inner back-hair surface tucked behind her ears and flanking her neck glows brightly with pure luminous crimson-scarlet light (vivid emissive red #FF3B3B with bright luminous glowing peach-red light core #FFA094 inside the inner hair cavity, gently illuminating the inner edge of her neck and white collar top with subtle crisp red bounce light, while the boundary between the glowing red inner hair and the pure chestnut outer shell stays razor-sharp like Blue Archive Arona / GSC President).',
  },
];

async function runOne(job) {
  const t0 = Date.now();
  console.log(`[Start] ${job.id} (2048x2048)`);
  const form = new FormData();
  form.append('model', MODEL);
  form.append('size', '2048x2048');
  form.append('quality', 'high');
  form.append('background', 'transparent');
  form.append('image[]', new Blob([fs.readFileSync(UPPER_CROP)], { type: 'image/png' }), 'P2_upper_1200.png');
  form.append('image[]', new Blob([fs.readFileSync(E4_REF)], { type: 'image/png' }), 'E4_eyes_pins_ref.png');
  form.append('prompt', job.prompt);
  const res = await fetch(`${BASE_URL}/images/edits`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${API_KEY}` },
    body: form,
  });
  if (!res.ok) throw new Error(`${job.id} HTTP ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const data = await res.json();
  const item = data.data?.[0];
  if (item?.url) console.log(`[URL] ${job.id} -> ${item.url}`);
  const buf = item?.b64_json ? Buffer.from(item.b64_json, 'base64') : await fetchRetry(item.url);
  const w = buf.readUInt32BE(16), h = buf.readUInt32BE(20);
  const outFile = path.join(OUT_DIR, `${job.id}.png`);
  fs.writeFileSync(outFile, buf);
  console.log(`[Done] ${job.id} -> ${w}x${h} in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
  return { id: job.id, ok: true, width: w, height: h, outFile };
}

Promise.all(JOBS.map(runOne))
  .then((r) => console.log('ALL DONE:', JSON.stringify(r, null, 2)))
  .catch((e) => { console.error(e); process.exit(1); });
