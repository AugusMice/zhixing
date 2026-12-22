import fs from 'node:fs';
import path from 'node:path';
import { readEnv } from './_env.mjs';

const { API_KEY, BASE_URL: ENV_BASE_URL } = readEnv();
const BASE_URL = process.env.OPENAI_BASE_URL || 'https://newapi.wr.wstudio.work/v1' || ENV_BASE_URL;
const MODEL = 'gpt-image-2.6-sunburst';

const OUT_DIR = path.resolve('public/assets/characters/v2_candidates/04_zhouheng_sheet_4k');
const SHEET_B = path.join(OUT_DIR, '04_zhouheng_sheet_v2_B_studio_blueprint.png');
const UPPER_2K = path.resolve('public/assets/characters/final_v2/04_zhouheng/upper_master_2048.png');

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

const PROMPT =
  'Precision 4K anatomical & detail polish of Image 1 (4096x2730 official model sheet for Zhou Heng ZHISTAR ZS-06), cross-checked against Image 2 (upper-body 2K master). ' +
  'KEEP 95% of Image 1 IDENTICAL — keep the exact studio blueprint layout, ivory background, alignment lines, top header "ZHISTAR // ZS-06 ZHOU HENG (周衡) V2 OFFICIAL MODEL SHEET", FRONT / SIDE / BACK labels, right-side EYE DETAIL / BADGE DETAIL / PROP DETAILS boxes, crisp Blue Archive flat 2D cel lineart, lively warm honey-chestnut outer hair with crisp glowing crimson-red inner underside cavity, and strict upright motionless standing A-pose with zero extra movements. ' +
  'MAKE ONLY THESE 5 EXACT ANATOMICAL & FIDELITY CORRECTIONS (fix nothing else): ' +
  '1. FRONT VIEW EXPRESSION & BADGE: Change her Front View mouth from an open mouth to the calm, gentle, closed-mouth smile from Image 2 (and make the tiny Front View chest badge text cleanly legible). Keep her twin parallel brass bar hairpins (=) on viewer-right (her left temple), hip pouch on viewer-left (her right hip), terracotta skirt insert on viewer-left (her front-right), and thigh strap on viewer-left (her right thigh). ' +
  '2. SIDE VIEW (3D ANATOMY FIX): Flip the Side View figure to face RIGHT (showing her RIGHT profile) so her right-hip dark card pouch, front-right terracotta skirt panel edge, right-thigh strap with brass buckle, sock side ticks, and boot profile are 100% anatomically consistent with the Front View (NO hairpins and NO chest badge on her right side). Keep her standing completely straight and upright with arm cleanly down. ' +
  '3. BACK VIEW (3D ANATOMY FIX): Move the dark thigh strap from viewer-left to viewer-RIGHT (her RIGHT thigh, matching the Front View!) and show the compact dark hip card pouch subtly visible on viewer-RIGHT (her right hip) at the waist belt. Keep her symmetric cloud-white capelet with terracotta inner lining, crisp glowing red inner underside hair cavity peeking cleanly underneath the pure chestnut bob, skirt hem brass ticks, sock stripes, and red boot heel trims 100% intact. ' +
  '4. BADGE DETAIL CALLOUT: Change the warm-gold star emblem in the dark-indigo top section of the ZHISTAR ZS-06 badge from a 5-point star to a sharp geometric 4-POINTED STAR (matching Image 2), keeping "ZHISTAR" and "ZS-06" razor-sharp. ' +
  '5. EYE DETAIL CALLOUT: Include the sleek twin parallel warm-brass bar hairpins (=) on the right side of the EYE DETAIL box (matching Image 2), keeping the geometric upright warm-gold 5-pointed star pupil razor-sharp.';

async function main() {
  const t0 = Date.now();
  console.log('[Start] sheet_v2_C_anatomy_locked (4096x2730)');
  const form = new FormData();
  form.append('model', MODEL);
  form.append('size', '4096x2730');
  form.append('quality', 'high');
  form.append('image[]', new Blob([fs.readFileSync(SHEET_B)], { type: 'image/png' }), 'sheet_b.png');
  form.append('image[]', new Blob([fs.readFileSync(UPPER_2K)], { type: 'image/png' }), 'upper_2k.png');
  form.append('prompt', PROMPT);
  const res = await fetch(`${BASE_URL}/images/edits`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${API_KEY}` },
    body: form,
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const data = await res.json();
  const item = data.data?.[0];
  if (item?.url) console.log('[URL]', item.url);
  const buf = item?.b64_json ? Buffer.from(item.b64_json, 'base64') : await fetchRetry(item.url);
  const w = buf.readUInt32BE(16), h = buf.readUInt32BE(20);
  const outFile = path.join(OUT_DIR, '04_zhouheng_sheet_v2_C_anatomy_locked.png');
  fs.writeFileSync(outFile, buf);
  console.log(`[Done] ${w}x${h} in ${((Date.now() - t0) / 1000).toFixed(1)}s -> ${outFile}`);
}

main().catch(e => { console.error(e); process.exit(1); });
