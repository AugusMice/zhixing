import fs from 'node:fs';
import path from 'node:path';
import { readEnv } from './_env.mjs';

const { API_KEY, BASE_URL: ENV_BASE_URL } = readEnv();
const BASE_URL = process.env.OPENAI_BASE_URL || 'https://newapi.wr.wstudio.work/v1' || ENV_BASE_URL;
const MODEL = 'gpt-image-2.6-sunburst';

const OUT_DIR = path.resolve('public/assets/characters/v2_candidates/04_zhouheng_fusion');
fs.mkdirSync(OUT_DIR, { recursive: true });

const BASE_IMG = path.resolve('public/assets/characters/v2_candidates/04_zhouheng_ba_cel/04_zhouheng_ba_cel_2_anime_keycel.png');
const E4_IMG = path.resolve('public/assets/characters/v2_candidates/04_zhouheng_modules/eyes/E4_pentagram_gold_refined.png');
const L1_IMG = path.resolve('public/assets/characters/v2_candidates/04_zhouheng_modules/legs/L1_thighring_scaleticks_twotone.png');

// Exact winning style DNA from ba_cel_2_anime_keycel
const BA_CEL_2_STYLE =
  'Official Japanese TV anime character key visual & Blue Archive Live2D standing sprite, 100% pure flat 2D cel animation art, 1girl, solo. ' +
  'STRICT ANIME CEL PRODUCTION SHEET TECHNIQUE: crisp clean uniform thin vector-like ink lineart; completely flat solid cel color fills like a modern Kyoto Animation / Blue Archive anime cel frame; ' +
  'hair simplified into clean large graphic locks with flat cocoa-brown base, 1 razor-sharp hard-edged flat shadow shape, and a crisp flat geometric anime highlight band (no fine painted hair strands, no soft gradient shading); ' +
  'high-key bright cheerful transparent daylight lighting, crisp 2-tone hard-edge cel shadows everywhere on uniform and skirt, pure flat 2D graphic clarity.';

// Route 1: Image-to-Image surgical fusion using ba_cel_2 + E4 + L1 references
async function runRoute1Edit() {
  const t0 = Date.now();
  const tag = 'F1_edit_surgical_fusion';
  console.log(`[Start] ${tag}`);
  const form = new FormData();
  form.append('model', MODEL);
  form.append('size', '1024x1536');
  form.append('background', 'transparent');
  form.append('image[]', new Blob([fs.readFileSync(BASE_IMG)], { type: 'image/png' }), 'base_ba_cel_2.png');
  form.append('image[]', new Blob([fs.readFileSync(E4_IMG)], { type: 'image/png' }), 'ref_e4_eyes_hair.png');
  form.append('image[]', new Blob([fs.readFileSync(L1_IMG)], { type: 'image/png' }), 'ref_l1_legs.png');
  form.append(
    'prompt',
    'Use Image 1 (base_ba_cel_2.png) as the EXACT character base: strictly preserve her adorable Blue Archive face shape, bright open-mouth happy smile, playful slight head tilt, dynamic graceful leaning standing pose with gently lifted left foot, tucked-in crisp white shirt & high-waisted pleated skirt silhouette, symmetric cloud-white short shoulder capelet with terracotta inner lining, dark strategic folio under her left arm, and 100% pure flat 2D anime cel shading style. ' +
    'Perform ONLY these 4 seamless upgrades using Image 2 and Image 3 as design references: ' +
    '(1) EYES (from Image 2): Keep Image 1 big lively anime eyes, and place a crisp refined upright warm-gold FIVE-POINTED STAR cleanly in the center of each amber-brown iris with sharp white catchlights. ' +
    '(2) HAIR (blending Image 1 + Image 2): Keep Image 1 cute fluffy rounded cocoa-brown bob silhouette and top ahoge, refine the bangs and tips with Image 2 clean soft center-parted layered anime hair chunks, and replace the square hairpin with Image 2 sleek twin parallel warm-brass bar hairpins on her right temple. ' +
    '(3) HANDS & BADGE FIX: Fix her raised right hand cleanly so all five fingers are crisp and natural (neatly holding a slender warm-brass stylus instead of grabbing the collar chain), and make her chest ID badge text crisp and legible reading ZHISTAR ZS-06. ' +
    '(4) LOWER BODY (from Image 3): Add a sleek modest dark titanium-gray thigh strap with thin terracotta-red piping & tiny brass clasp on her thigh on the terracotta-pleat side; add a thin vertical warm-brass scale tick line down the outer side of her dark graphite knee-high socks; upgrade her boots to Image 3 two-tone matte charcoal & crisp cloud-white front tongue ankle boots with twin warm-brass buckles and a thin terracotta-red heel stripe. ' +
    'Output full body head-to-toe on a 100% transparent background, zero ground shadow, zero painterly texture, pure crisp flat 2D cel animation finish.'
  );
  const res = await fetch(`${BASE_URL}/images/edits`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${API_KEY}` },
    body: form,
  });
  if (!res.ok) throw new Error(`${tag} HTTP ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const data = await res.json();
  const item = data.data?.[0];
  const buf = item?.b64_json ? Buffer.from(item.b64_json, 'base64') : Buffer.from(await (await fetch(item.url)).arrayBuffer());
  const outFile = path.join(OUT_DIR, `04_zhouheng_${tag}.png`);
  fs.writeFileSync(outFile, buf);
  console.log(`[Done] ${tag} in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
  return { tag, ok: true, outFile };
}

// Route 2: Pure Text-to-Image inheriting exact ba_cel_2 DNA + E4 + L1
const GEN_JOBS = [
  {
    tag: 'F2_native_ba_cel2_dna',
    prompt:
      BA_CEL_2_STYLE + ' ' +
      'Character: Zhou Heng (ZS-06), adorable lively graceful 161cm Chinese senior high school girl with a bright, cheerful open-mouth smile and gentle playful head tilt (classic Blue Archive heroine charm, slightly rounded youthful anime face, big bright expressive eyes). ' +
      'EYES (E4): Iconic clean 2D Blue Archive flat cel anime eyes with bold curved upper lash, deep cocoa-brown upper iris and bright golden-amber lower iris in crisp flat layers, with a crisp upright warm-gold (#D8B884) FIVE-POINTED STAR right at the center of each pupil and sharp pure-white dot catchlights. ' +
      'HAIR (E4 x BA_cel_2): Soft fluffy cocoa-brown chin-to-neck layered bob hair drawn in large clean flat cel chunks with slightly parted wispy bangs, clean layered inward-curving tips, one perky curved ahoge on top, and TWO sleek minimalist parallel warm-brass bar hairpins on her right temple. ' +
      'OUTFIT (exact ba_cel_2 clean high-waist silhouette): Full symmetric cloud-white short shoulder capelet evenly covering both shoulders with vivid terracotta-red (#D86A5B) inner lining and twin warm-brass double-rail collar chain clasps; fitted LONG-SLEEVE cloud-white stand-collar blouse cleanly TUCKED INTO the high waistband (no hanging swallowtail over skirt, showing clean slim waistline) with a neat terracotta-red bow/diamond collar tie, thin vertical terracotta center stripe, and crisp vertical 3-section ZHISTAR ZS-06 chest ID card (dark indigo top with gold 4-point star, white middle clearly reading ZHISTAR ZS-06, terracotta-red bottom bar); dark titanium waist belt with warm-brass square buckle and compact dark-gray hip card pouch on her right hip; high-waisted dark graphite-gray pleated above-knee skirt with ONE crisp terracotta-red pleated insert panel on the front-right and fine warm-brass vertical scale tick marks along the hem. ' +
      'LOWER BODY (L1): Modest sleek dark titanium-gray thigh strap with thin terracotta-red piping and tiny brass clasp on her right thigh just below the skirt hem (same side as terracotta skirt pleat); dark graphite knee-high socks with terracotta-white top cuff stripes and a thin vertical warm-brass scale tick line down the outer calf; two-tone matte charcoal-and-cloud-white front-tongue tactical oxford ankle boots with twin warm-brass buckles and a crisp thin terracotta-red heel stripe. ' +
      'POSE (exact ba_cel_2 lively dynamic stand): Lively graceful three-quarter standing pose with gentle S-curve lean, weight on her right leg and left foot lightly stepping/lifting off the ground for fresh Blue Archive Live2D energy; closed dark-titanium & warm-brass rectangular strategic folio with gold 4-point star tucked naturally under her left arm supported cleanly by her left hand; right hand raised lightly near chest cleanly holding a slender warm-brass stylus with five crisp anatomically flawless fingers. ' +
      'Full body standing head to toe with generous margin, isolated on 100% transparent empty background, zero ground shadow, NO halo above head, NO SCHALE text, NO crosshair reticle.',
  },
  {
    tag: 'F3_native_ba_cel2_extra_cute',
    prompt:
      BA_CEL_2_STYLE + ' ' +
      'Character: Zhou Heng (ZS-06), super cute, warm, bright-spirited 161cm Chinese senior high school heroine (Blue Archive signature moe-meets-honor-student appeal, bright joyful open-mouth smile, slight playful head tilt, sparkling eyes looking straight at the viewer). ' +
      'EYES (E4): Big luminous pure flat cel Blue Archive anime eyes with dark warm-brown upper iris, glowing golden-amber lower iris, a crisp refined upright warm-gold FIVE-POINTED STAR centered in each pupil, and crisp white catchlights. ' +
      'HAIR (E4): Clean warm cocoa-brown layered bob hair in large flat cel chunks with airy center-parted bangs, gentle layered hair tips framing her cheeks, a lively top ahoge, and two sleek minimalist parallel warm-brass bar hairpins on her right temple. ' +
      'OUTFIT: Full symmetric cloud-white short shoulder capelet with vivid terracotta-red (#D86A5B) inner lining and warm-brass double-rail collar chain clasps; fitted long-sleeve cloud-white stand-collar shirt neatly TUCKED INTO the high-waisted skirt (clean crisp waist proportion) with terracotta-red collar ribbon tie, thin vertical terracotta center placket stripe, and legible ZHISTAR ZS-06 chest ID badge; dark titanium waist belt with warm-brass square buckle and compact dark-gray card pouch on right hip; high-waisted dark graphite pleated A-line skirt with one vivid terracotta-red front-right pleated insert panel and fine warm-brass hem tick marks. ' +
      'LOWER BODY (L1): Sleek dark-gray thigh strap with thin terracotta edge and tiny brass clasp on her right thigh; dark graphite knee socks with terracotta-white top bands and a thin vertical warm-brass scale tick line down the outer side; sleek two-tone matte charcoal & crisp cloud-white front-tongue oxford ankle boots with twin warm-brass buckles and thin terracotta-red heel stripe. ' +
      'POSE: Fresh candid Blue Archive Live2D standing pose — subtle playful body lean, left heel lightly lifted in a buoyant step, closed dark-titanium & gold-star strategic folio hugged/tucked naturally under her left arm, right hand poised gracefully near shoulder/collar holding a slender warm-brass stylus cleanly between clear fingers (flawless hand anatomy). ' +
      'Full body standing head to toe with generous margin, isolated on 100% transparent empty background, zero ground shadow, NO halo above head, NO SCHALE text.',
  },
];

async function runGen(job) {
  const t0 = Date.now();
  console.log(`[Start] ${job.tag}`);
  const res = await fetch(`${BASE_URL}/images/generations`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${API_KEY}` },
    body: JSON.stringify({ model: MODEL, prompt: job.prompt, n: 1, size: '1024x1536', background: 'transparent', output_format: 'png' }),
  });
  if (!res.ok) throw new Error(`${job.tag} HTTP ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const data = await res.json();
  const item = data.data?.[0];
  const buf = item?.b64_json ? Buffer.from(item.b64_json, 'base64') : Buffer.from(await (await fetch(item.url)).arrayBuffer());
  const outFile = path.join(OUT_DIR, `04_zhouheng_${job.tag}.png`);
  fs.writeFileSync(outFile, buf);
  console.log(`[Done] ${job.tag} in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
  return { tag: job.tag, ok: true, outFile };
}

Promise.all([runRoute1Edit(), ...GEN_JOBS.map(runGen)])
  .then((r) => console.log('ALL DONE:', JSON.stringify(r, null, 2)))
  .catch((e) => { console.error(e); process.exit(1); });
