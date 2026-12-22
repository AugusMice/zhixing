import fs from 'node:fs';
import path from 'node:path';
import { readEnv } from './_env.mjs';

const { API_KEY, BASE_URL: ENV_BASE_URL } = readEnv();
const BASE_URL = process.env.OPENAI_BASE_URL || 'https://newapi.wr.wstudio.work/v1' || ENV_BASE_URL;
const MODEL = 'gpt-image-2.6-sunburst';

const OUT_DIR = path.resolve('public/assets/characters/v2_candidates/04_zhouheng_playbook_v1');
fs.mkdirSync(OUT_DIR, { recursive: true });

async function fetchImageWithRetry(url, maxRetries = 5) {
  for (let i = 1; i <= maxRetries; i++) {
    try {
      const r = await fetch(url);
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return Buffer.from(await r.arrayBuffer());
    } catch (e) {
      console.warn(`[Retry ${i}/${maxRetries}] download ${url}: ${e.message}`);
      if (i === maxRetries) throw e;
      await new Promise(res => setTimeout(res, 1500 * i));
    }
  }
}

async function resolveItemBuffer(item) {
  if (item?.b64_json) return Buffer.from(item.b64_json, 'base64');
  return await fetchImageWithRetry(item.url);
}

const F1_IMG = path.resolve('public/assets/characters/v2_candidates/04_zhouheng_fusion/04_zhouheng_F1_edit_surgical_fusion.png');
const E4_IMG = path.resolve('public/assets/characters/v2_candidates/04_zhouheng_modules/eyes/E4_pentagram_gold_refined.png');

// === Playbook v1.0 Module A: Style DNA ===
const STYLE_DNA_V1 =
  'Official Blue Archive game Live2D master character standing sprite & modern Japanese TV anime key visual, 100% PURE FLAT 2D CEL SHADING, 1girl, solo. ' +
  'ULTRA-CRISP 4K VECTOR-GRADE INK LINEART: razor-sharp, clean, uniform, closed single-stroke dark-brown anime ink outlines everywhere (crystal-clear hair tips, sharp eyelashes, crisp collar seams, razor-sharp badge typography, anatomically flawless crisp five-finger hands, zero sketchy double lines, zero fuzzy edges, zero blur, zero compression artifacts). ' +
  'PURE FLAT CEL COLORING: completely flat solid color fills with razor-sharp hard-edge 2-tone cel shadows (cool pale lavender-blue shadow on white fabrics, clean 1-tone peach shadow + delicate pink cheek blush on bright porcelain skin), high-key bright cheerful transparent daylight lighting. ' +
  'BLUE ARCHIVE HAIR & EYE RENDERING: hair drawn in large clean graphic anime chunks with flat base color, 1 razor-sharp hard-edge shadow shape, and crisp geometric anime highlight band (no painterly brushwork, no soft airbrush gradients, no fine oil-painted strands); crisp flat graphic anime eyes with bold clean upper eyelash, hard-edged layered iris colors, and sharp pure-white catchlights. ' +
  'NO halo above head, NO SCHALE text, NO crosshair reticle, NO ground shadow, isolated on 100% transparent empty background.';

// === Playbook v1.0 Module B2: Arona / GSC President Two-Sided Shell Hair ===
const ARONA_TWO_SIDED_HAIR =
  'TWO-SIDED INNER-LINING ANIME HAIR COLORING (strictly Blue Archive Arona / GSC President style hard-edge two-surface color separation — NOT ombre, NOT dip-dye, NOT red-dyed hair ends): ' +
  'Think of her inward-curled bob hair as a clean two-sided shell like her capelet (chestnut exterior, bright red interior). ' +
  '(A) OUTER HAIR SURFACE (100% PURE CHESTNUT): The crown, forehead bangs, temples, and ALL front-facing/outward-facing hair locks — INCLUDING the very bottom tips and outer edges of every single front and side hair lock — are strictly 100% pure vibrant warm honey-chestnut brown with crisp flat anime cel highlight bands and ZERO red tint, ZERO red dye, ZERO red gradient on the outer hair surface. ' +
  '(B) INNER UNDERSIDE SURFACE (HARD-EDGE LUMINOUS CRIMSON LINING): ONLY the recessed back/interior underside layer of her bob hair (the inner hair back-surface tucked behind her ears, framing her neck, and facing inward behind the outer chestnut hair locks) is colored as a completely separate, clean, luminous bright crimson-red (#F04842) flat cel surface, separated from the outer chestnut locks by crisp clean anime ink lines — cleanly glowing like a vibrant red inner lining without EVER bleeding onto the outer chestnut hair surface or outer tips. ' +
  'Keep one cute crisp curved chestnut ahoge on top of her head, and sleek twin parallel warm-brass bar hairpins (=) pinned neatly on her right temple.';

// === Playbook v1.0 Module B: 04 Zhou Heng 5-Dim Locked Spec ===
const ZHOUHENG_5DIM =
  'Character: Zhou Heng (ZS-06), adorable composed yet lively 161cm Chinese senior high school honor-student heroine with a bright cheerful open-mouth smile and slight friendly head tilt looking straight at the viewer. ' +
  '1. EYES (E4 Gold 5-Pointed Star): Big crisp flat graphic Blue Archive anime eyes; dark warm cocoa-brown upper iris sharply separated from a bright luminous golden-amber lower iris; RIGHT AT THE CENTER OF EACH PUPIL is a razor-sharp, crisp, unmistakable upright warm-gold (#F0C869) FIVE-POINTED STAR emblem (all 5 points razor-sharp and distinct), paired with sharp pure-white catchlight dots. ' +
  '2. HAIR: ' + ARONA_TWO_SIDED_HAIR + ' ' +
  '3. UPPER OUTFIT & BADGE: Full SYMMETRIC cloud-white short shoulder capelet evenly covering both shoulders with vivid terracotta-red (#D86A5B) inner lining and twin warm-brass double-rail collar chain clasps; fitted LONG-SLEEVE cloud-white stand-collar blouse (full long sleeves to wrists) neatly TUCKED INTO the high waistband with neat terracotta-red ribbon bow clasp and thin vertical terracotta center stripe; crisp vertical 3-section chest ID card on her left chest (dark indigo top with warm-gold 4-point star, crisp pure-white middle with razor-sharp perfectly legible clean dark lettering reading "ZHISTAR" on line 1 and "ZS-06" on line 2, terracotta-red bottom bar). ' +
  '4. MID & PROP: Dark titanium waist belt with warm-brass square buckle and compact dark-gray card pouch on her right hip; high-waisted dark graphite-gray pleated above-knee skirt with ONE crisp terracotta-red (#D86A5B) front-right pleated insert panel and fine warm-brass vertical scale tick marks spaced neatly along the hem; sleek closed dark-titanium & warm-brass rectangular strategic folio with a gold 4-point star emblem tucked naturally under her left arm supported cleanly by her left hand. ' +
  '5. LOWER BODY (L1 Closed Color Loop): Modest sleek dark titanium-gray elastic thigh strap with thin terracotta-red piping and tiny warm-brass square clasp on her right thigh just below the skirt hem (same side as terracotta skirt insert); dark graphite knee-high socks with thin terracotta-red & white top cuff stripes and a razor-sharp thin vertical warm-brass measurement scale tick line running down the outer side of each calf; two-tone matte charcoal-and-crisp-cloud-white front-tongue buckled oxford ankle boots with twin warm-brass buckles and a crisp thin terracotta-red heel trim stripe.';

async function runEdit4K(tag, extraFocus) {
  const t0 = Date.now();
  console.log(`[Start] ${tag} (2730x4096 1-hop edit)`);
  const form = new FormData();
  form.append('model', MODEL);
  form.append('size', '2730x4096');
  form.append('quality', 'high');
  form.append('background', 'transparent');
  form.append('image[]', new Blob([fs.readFileSync(F1_IMG)], { type: 'image/png' }), 'F1_structure_guide.png');
  form.append('image[]', new Blob([fs.readFileSync(E4_IMG)], { type: 'image/png' }), 'E4_eyes_pins_ref.png');
  form.append(
    'prompt',
    STYLE_DNA_V1 + ' ' +
    'COMPLETE 4K VECTOR-SHARP REDRAW using Image 1 (F1_structure_guide.png) ONLY as composition, modest poised standing pose, and tailored outfit silhouette guide — DO NOT copy any low-res blur, sketchy lines, or garbled badge text from Image 1; REDRAW EVERY SINGLE LINE, HAIR TIP, FINGER, EYE, AND BADGE LETTER AT NATIVE 4K RAZOR SHARPNESS. ' +
    'Use Image 2 (E4_eyes_pins_ref.png) as exact reference for the crisp upright warm-gold FIVE-POINTED STAR pupil emblem and sleek twin parallel warm-brass bar hairpins (=). ' +
    ZHOUHENG_5DIM + ' ' +
    'POSE & CRISP RIGHT HAND: Keep Image 1 composed, modest, graceful standing posture with gentle S-curve and lightly lifted left heel; keep her right arm poised near her upper chest, cleanly holding a slender warm-brass stylus angled slightly outward away from the collar chains so all five fingers and the stylus are 100% razor-sharp and completely separated from the collar. ' +
    extraFocus + ' Full body standing head to toe with generous margin, 100% transparent background.'
  );
  const res = await fetch(`${BASE_URL}/images/edits`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${API_KEY}` },
    body: form,
  });
  if (!res.ok) throw new Error(`${tag} HTTP ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const data = await res.json();
  const item = data.data?.[0];
  if (item?.url) console.log(`[URL] ${tag} -> ${item.url}`);
  const buf = await resolveItemBuffer(item);
  const w = buf.readUInt32BE(16), h = buf.readUInt32BE(20);
  const outFile = path.join(OUT_DIR, `04_zhouheng_${tag}.png`);
  fs.writeFileSync(outFile, buf);
  console.log(`[Done] ${tag} -> ${w}x${h} in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
  return { tag, ok: true, width: w, height: h, outFile };
}

async function runNative4K(tag) {
  const t0 = Date.now();
  console.log(`[Start] ${tag} (2730x4096 0-hop native)`);
  const prompt =
    STYLE_DNA_V1 + ' ' + ZHOUHENG_5DIM + ' ' +
    'POSE (Poised Composed Blue Archive Standing): Natural composed yet lively three-quarter standing pose with gentle graceful weight shift onto her right leg and left heel lightly lifted in a modest buoyant stance; closed dark-titanium & gold-star strategic folio tucked naturally under her left arm supported cleanly by her left hand; right arm composed near her chest holding a slender warm-brass stylus angled gently outward away from the collar chains with five anatomically flawless razor-sharp fingers. ' +
    'Full body standing head to toe with generous margin, isolated on 100% transparent empty background, zero ground shadow.';
  const res = await fetch(`${BASE_URL}/images/generations`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${API_KEY}` },
    body: JSON.stringify({ model: MODEL, prompt, n: 1, size: '2730x4096', quality: 'high', background: 'transparent', output_format: 'png' }),
  });
  if (!res.ok) throw new Error(`${tag} HTTP ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const data = await res.json();
  const item = data.data?.[0];
  if (item?.url) console.log(`[URL] ${tag} -> ${item.url}`);
  const buf = await resolveItemBuffer(item);
  const w = buf.readUInt32BE(16), h = buf.readUInt32BE(20);
  const outFile = path.join(OUT_DIR, `04_zhouheng_${tag}.png`);
  fs.writeFileSync(outFile, buf);
  console.log(`[Done] ${tag} -> ${w}x${h} in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
  return { tag, ok: true, width: w, height: h, outFile };
}

Promise.all([
  runEdit4K(
    'P1_1hop_4K_arona_shell',
    'STRICT HAIR CHECK: Verify that the outer front-facing chestnut bob locks stay 100% pure warm chestnut brown all the way down to their outer curved tips with ZERO red bleeding onto the outer surface, while ONLY the deep recessed inner back-hair layer visible behind her ears and around her neck is clean luminous flat bright crimson-red.'
  ),
  runEdit4K(
    'P2_1hop_4K_arona_sharp_lining',
    'STRICT HAIR CHECK: Imagine her bob haircut has a clean two-color construction exactly like Arona from Blue Archive — outer shell 100% solid bright warm chestnut brown from roots to outer tips, inner recessed underside cavity behind her jaw and neck 100% solid luminous crimson-red separated by crisp dark anime ink lines, ZERO ombre gradient.'
  ),
  runNative4K('P3_0hop_4K_native_playbook'),
])
  .then((r) => console.log('ALL DONE:', JSON.stringify(r, null, 2)))
  .catch((e) => { console.error(e); process.exit(1); });
