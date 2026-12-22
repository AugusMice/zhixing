import fs from 'node:fs';
import path from 'node:path';
import { readEnv } from './_env.mjs';

const { API_KEY, BASE_URL: ENV_BASE_URL } = readEnv();
const BASE_URL = process.env.OPENAI_BASE_URL || 'https://newapi.wr.wstudio.work/v1' || ENV_BASE_URL;
const MODEL = 'gpt-image-2.6-sunburst';

const OUT_DIR = path.resolve('public/assets/characters/v2_candidates/04_zhouheng_f1_refine');
fs.mkdirSync(OUT_DIR, { recursive: true });

const F1_IMG = path.resolve('public/assets/characters/v2_candidates/04_zhouheng_fusion/04_zhouheng_F1_edit_surgical_fusion.png');
const E4_IMG = path.resolve('public/assets/characters/v2_candidates/04_zhouheng_modules/eyes/E4_pentagram_gold_refined.png');
const F3_IMG = path.resolve('public/assets/characters/v2_candidates/04_zhouheng_fusion/04_zhouheng_F3_native_ba_cel2_extra_cute.png');

const BASE_KEEP =
  'Use Image 1 (F1_base.png) as the STRICT structural base: preserve Image 1 exact outfit, tailoring, symmetric cloud-white shoulder capelet with terracotta inner lining, twin brass collar chain clasps, white long-sleeve tucked blouse with red vertical stripe, high-waisted dark graphite pleated skirt with single front-right terracotta insert and brass hem ticks, hip card pouch, dark-titanium & gold-star strategic folio tucked under her left arm, modest black-gold right thigh strap, vertical brass scale tick knee-high socks, two-tone charcoal-and-white front-tongue buckled boots with terracotta heel stripe, AND her poised, composed, modestly graceful standing posture. ' +
  'Keep 100% PURE FLAT 2D BLUE ARCHIVE CEL SHADING (crisp thin uniform dark-brown ink lineart, completely flat solid color fills, razor-sharp 2-tone hard-edge cel shadows, zero painterly texture, zero oil-painting brushstrokes, 100% transparent background, zero ground shadow). ';

const VARIANTS = [
  {
    id: 'R1_f3_haircolor_e4_star_stylus',
    prompt:
      BASE_KEEP +
      'APPLY THESE EXACT REFINEMENTS from Image 2 (E4_ref.png) and Image 3 (F3_color_ref.png): ' +
      '(1) HAIR COLOR (from Image 3): Change her dull dark-brown hair into Image 3 brighter, warmer, lively sunlit chestnut-cocoa brown hair color with clean bright geometric anime cel highlight bands for fresh Blue Archive vitality. ' +
      '(2) E4 EYES (from Image 2): Make her big bright anime eyes clearly display Image 2 signature crisp, unmistakable upright warm-gold (#D8B884) FIVE-POINTED STAR centered in each luminous amber-brown iris, with sharp pure-white catchlights. ' +
      '(3) E4 HAIR & PINS (from Image 2): Refine her bangs and bob tips with Image 2 clean soft center-parted layered anime bob locks and replace the old diamond hairpin with Image 2 sleek twin parallel warm-brass bar hairpins (=) on her right temple, keeping her cute top ahoge. ' +
      '(4) CLEAN RIGHT HAND & BADGE: Keep her right hand composed near her upper chest (same modest silhouette as Image 1), redrawing all five fingers anatomically flawless and crisp, neatly holding a slender warm-brass stylus; make her chest ID badge crisp and legible reading ZHISTAR ZS-06.',
  },
  {
    id: 'R2_f3_haircolor_e4_star_graceful_hand',
    prompt:
      BASE_KEEP +
      'APPLY THESE EXACT REFINEMENTS from Image 2 (E4_ref.png) and Image 3 (F3_color_ref.png): ' +
      '(1) HAIR COLOR (from Image 3): Upgrade her hair color to Image 3 luminous, lively warm chestnut-caramel brown with crisp flat anime cel shading and clean bright highlight band. ' +
      '(2) E4 EYES (from Image 2): Clearly render Image 2 crisp upright warm-gold FIVE-POINTED STAR right at the center of each amber-brown iris, bright and unmistakable even at medium zoom, with crisp white dot catchlights and a cheerful radiant open-mouth smile. ' +
      '(3) E4 HAIR & PINS (from Image 2): Blend Image 1 cute rounded bob with Image 2 clean layered cheek-framing hair tips and airy slightly parted bangs; replace her hairpin with Image 2 sleek twin parallel warm-brass bar pins on her right temple; keep cute ahoge. ' +
      '(4) CLEAN RIGHT HAND (NO PEN, COMPOSED GESTURE) & BADGE: Fix her raised right hand near her collar so all five fingers are razor-sharp and graceful (lightly resting two fingertips near her collar/chest ribbon in a poised modest Blue Archive honor-student gesture, zero blur or tangled chain); make the chest ID badge cleanly read ZHISTAR ZS-06.',
  },
  {
    id: 'R3_extra_vibrant_ba_sparkle',
    prompt:
      BASE_KEEP +
      'APPLY THESE EXACT REFINEMENTS from Image 2 (E4_ref.png) and Image 3 (F3_color_ref.png): ' +
      '(1) VITALITY & HAIR COLOR (from Image 3): Bring Image 3 sparkling, vibrant Blue Archive energy into Image 1 composed pose — shift her hair color to Image 3 warm bright chestnut-brown with vivid clean geometric anime highlight ribbons, brighten her warm smile and subtle rosy cheek blush. ' +
      '(2) BOLD CLEAR E4 PENTAGRAM EYES (from Image 2): Draw large, super clear, luminous flat-cel amber-brown eyes with Image 2 crisp upright warm-gold FIVE-POINTED STAR prominently centered in each pupil and bright white star-dot catchlights. ' +
      '(3) E4 HAIR SILHOUETTE (from Image 2): Incorporate Image 2 neat airy center-parted bangs, layered feathered bob ends, cute ahoge, and sleek twin parallel warm-brass bar hairpins on her right temple. ' +
      '(4) CRISP HANDS & BADGE: Fix her raised right hand cleanly holding a slender warm-brass stylus near her chest with five perfectly defined fingers (keeping her arm tucked and composed like Image 1); sharpen the ZHISTAR ZS-06 chest ID badge text.',
  },
  {
    id: 'R4_soft_e4_layered_bob_polish',
    prompt:
      BASE_KEEP +
      'APPLY THESE EXACT REFINEMENTS from Image 2 (E4_ref.png) and Image 3 (F3_color_ref.png): ' +
      '(1) HAIR COLOR & E4 HAIRCUT (combining Image 2 & Image 3): Give her Image 3 warm lively chestnut-brown hair color and Image 2 exact charming layered bob haircut (airy center-parted bangs, sleek twin parallel warm-brass bar hairpins on her right temple, clean layered inward-curved tips, plus her cute perky top ahoge) seamlessly fitted onto Image 1 head and shoulders. ' +
      '(2) E4 GOLD 5-POINTED STAR EYES (from Image 2): Clearly embed Image 2 crisp upright warm-gold FIVE-POINTED STAR in the center of each warm tea-brown & golden-amber iris with sharp pure-white catchlights and an approachable bright gentle smile. ' +
      '(3) CRISP HANDS & BADGE: Keep Image 1 exact composed modest standing posture and full outfit including L1 thigh strap, scale socks and two-tone red-heel boots; redraw her right hand near her chest with flawless crisp anime fingers neatly holding a thin warm-brass stylus, and render ZHISTAR ZS-06 crisply on her chest ID badge.',
  },
];

async function runOne(v) {
  const t0 = Date.now();
  console.log(`[Start] ${v.id}`);
  const form = new FormData();
  form.append('model', MODEL);
  form.append('size', '1024x1536');
  form.append('background', 'transparent');
  form.append('image[]', new Blob([fs.readFileSync(F1_IMG)], { type: 'image/png' }), 'F1_base.png');
  form.append('image[]', new Blob([fs.readFileSync(E4_IMG)], { type: 'image/png' }), 'E4_ref.png');
  form.append('image[]', new Blob([fs.readFileSync(F3_IMG)], { type: 'image/png' }), 'F3_color_ref.png');
  form.append('prompt', v.prompt);
  const res = await fetch(`${BASE_URL}/images/edits`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${API_KEY}` },
    body: form,
  });
  if (!res.ok) throw new Error(`${v.id} HTTP ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const data = await res.json();
  const item = data.data?.[0];
  const buf = item?.b64_json ? Buffer.from(item.b64_json, 'base64') : Buffer.from(await (await fetch(item.url)).arrayBuffer());
  const outFile = path.join(OUT_DIR, `04_zhouheng_${v.id}.png`);
  fs.writeFileSync(outFile, buf);
  console.log(`[Done] ${v.id} in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
  return { id: v.id, ok: true, outFile };
}

Promise.all(VARIANTS.map(runOne))
  .then((r) => console.log('ALL DONE:', JSON.stringify(r, null, 2)))
  .catch((e) => { console.error(e); process.exit(1); });
