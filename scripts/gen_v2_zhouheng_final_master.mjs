import fs from 'node:fs';
import path from 'node:path';
import { readEnv } from './_env.mjs';

const { API_KEY, BASE_URL: ENV_BASE_URL } = readEnv();
const BASE_URL = process.env.OPENAI_BASE_URL || 'https://newapi.wr.wstudio.work/v1' || ENV_BASE_URL;
const MODEL = 'gpt-image-2.6-sunburst';

const OUT_DIR = path.resolve('public/assets/characters/v2_candidates/04_zhouheng_master');
fs.mkdirSync(OUT_DIR, { recursive: true });

const STYLE_CORE =
  'Official Japanese TV anime character key visual & Blue Archive Live2D standing sprite, 100% PURE FLAT 2D CEL SHADING (zero oil painting, zero painterly brushwork, zero soft airbrush shading, zero 3D rendering). ' +
  'Crisp uniform thin dark-brown vector-like anime ink lineart, completely flat solid color fills, razor-sharp hard-edge 2-tone cel shadows (cool pale lavender-blue shadow on white clothes), bright high-key daylight, porcelain skin with minimal crisp 1-tone peach shadow and delicate pink cheek blush, NO halo above head, NO SCHALE text, NO crosshair reticle.';

const DESIGN_LOCK =
  'Character: Zhou Heng (ZS-06), graceful slender 161cm Chinese senior high school girl (serene honor-student heroine with subtle approachable charm). ' +
  'LOCKED EYES (E4 Gold 5-Pointed Star): Pure flat graphic Blue Archive anime eyes with clean bold black upper eyelash; flat dark warm cocoa-brown upper iris cleanly separated from a bright luminous golden-amber lower iris; RIGHT AT THE CENTER OF EACH PUPIL sits a crisp, refined, upright warm-gold (#D8B884) FIVE-POINTED STAR emblem, paired with sharp pure-white tiny catchlight dots. ' +
  'LOCKED HAIR (E4 Clean Layered Bob): Clean flat cel-shaded warm cocoa-brown chin-to-neck-length layered bob hair drawn in large simplified graphic anime chunks with natural lightly feathered inward-curving tips, soft wispy bangs slightly parted at the center forehead, one small cute expressive ahoge on top, and on her right temple TWO sleek minimalist parallel warm-brass bar hairpins (like a clean equals/balance bar, zero extra tassels). ' +
  'LOCKED UPPER OUTFIT: Full SYMMETRIC cloud-white short shoulder capelet evenly covering both shoulders with vivid terracotta-red (#D86A5B) inner lining and twin warm-brass double-rail collar chain clasps; fitted LONG-SLEEVE cloud-white stand-collar blouse (full tailored long sleeves down to both wrists) with terracotta-red diamond ribbon tie clasp, thin vertical terracotta center stripe, and sharp symmetrical pointed swallowtail front hem; crisp vertical 3-section ZHISTAR ZS-06 chest ID card (dark indigo top with gold 4-point star, white middle cleanly reading ZHISTAR ZS-06, terracotta-red bottom bar). ' +
  'LOCKED MID & SKIRT: Dark titanium waist belt with warm-brass square buckle and compact dark-gray card pouch on her right hip; high-waisted dark graphite-gray pleated knee-length skirt featuring ONE striking terracotta-red (#D86A5B) pleated insert panel on the front-right side and fine warm-brass vertical scale tick marks spaced neatly along the bottom hem. ' +
  'LOCKED LOWER BODY (L1): On her right thigh (same side as the terracotta skirt insert, just below the skirt hem), one sleek modest dark titanium-gray elastic thigh strap with thin terracotta-red piping and a tiny warm-brass square clasp; dark graphite knee-high socks with thin terracotta-red & white top cuff stripes and a crisp thin vertical warm-brass measurement scale tick line running down the outer side of each calf; upgraded tactical oxford ankle boots in matte black-titanium with a crisp CLOUD-WHITE tongue/front collar panel, twin warm-brass ankle buckles, and a sharp thin TERRACOTTA-RED heel trim stripe.';

const JOBS = [
  {
    id: '04_zhouheng_master_A_stylus',
    prompt:
      STYLE_CORE + ' ' + DESIGN_LOCK + ' ' +
      'POSE A (Classic Blue Archive Lobby Standing — Crisp Hands): Natural relaxed three-quarter standing pose with gentle weight shift onto one leg and slight friendly head tilt looking directly at the viewer with a bright, serene gentle smile; her LEFT ARM naturally tucks a sleek closed dark-titanium & warm-brass rectangular strategic folio against her side with cleanly drawn left fingers supporting its spine; her RIGHT HAND is lightly raised near chest height cleanly and clearly holding a slender warm-brass stylus between thumb and index finger (anatomically flawless crisp anime hands, five distinct fingers, zero blur or merged fingers). ' +
      'Full body standing head to toe with generous margin, isolated on completely transparent empty background, zero ground shadow.',
  },
  {
    id: '04_zhouheng_master_B_relaxed',
    prompt:
      STYLE_CORE + ' ' + DESIGN_LOCK + ' ' +
      'POSE B (Serene Candid Standing — Crisp Hands): Natural relaxed three-quarter standing pose with gentle weight shift and slight friendly head tilt looking directly at the viewer with a warm gentle smile; her LEFT ARM naturally holds a sleek closed dark-titanium & warm-brass rectangular strategic folio tucked under her arm with cleanly drawn left hand resting on its cover; her RIGHT ARM hangs naturally relaxed at her side with her right hand open and softly posed near her skirt hem (anatomically flawless crisp anime hands, five distinct fingers, zero blur). ' +
      'Full body standing head to toe with generous margin, isolated on completely transparent empty background, zero ground shadow.',
  },
];

async function runJob(job) {
  const t0 = Date.now();
  console.log(`[Start] ${job.id}`);
  const res = await fetch(`${BASE_URL}/images/generations`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${API_KEY}` },
    body: JSON.stringify({ model: MODEL, prompt: job.prompt, n: 1, size: '1024x1536', background: 'transparent' }),
  });
  if (!res.ok) throw new Error(`${job.id} HTTP ${res.status}: ${(await res.text()).slice(0, 240)}`);
  const data = await res.json();
  const item = data.data?.[0];
  const buf = item?.b64_json ? Buffer.from(item.b64_json, 'base64') : Buffer.from(await (await fetch(item.url)).arrayBuffer());
  const outFile = path.join(OUT_DIR, `${job.id}.png`);
  fs.writeFileSync(outFile, buf);
  console.log(`[Done] ${job.id} in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
  return outFile;
}

Promise.all(JOBS.map(runJob)).then((r) => console.log('ALL DONE:', r)).catch((e) => { console.error(e); process.exit(1); });
