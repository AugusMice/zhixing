import fs from 'node:fs';
import path from 'node:path';
import { readEnv } from './_env.mjs';

const { API_KEY, BASE_URL: ENV_BASE_URL } = readEnv();
const BASE_URL = process.env.OPENAI_BASE_URL || 'https://newapi.wr.wstudio.work/v1' || ENV_BASE_URL;
const MODEL = 'gpt-image-2.6-sunburst';
const BASE_IMG = path.resolve('public/assets/characters/final_v2/04_zhouheng/base.png');
const UPPER_IMG = path.resolve('public/assets/characters/final_v2/04_zhouheng/upper_master_2048.png');
const OUT_DIR = path.resolve('public/assets/characters/v2_candidates/04_zhouheng_poses_v1');
fs.mkdirSync(OUT_DIR, { recursive: true });

async function resolveBuffer(item, maxRetries = 5) {
  if (item?.b64_json) return Buffer.from(item.b64_json, 'base64');
  for (let i = 1; i <= maxRetries; i++) {
    try {
      const r = await fetch(item.url);
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return Buffer.from(await r.arrayBuffer());
    } catch (e) {
      console.warn(`[Retry ${i}/${maxRetries}] ${e.message}`);
      if (i === maxRetries) throw e;
      await new Promise(res => setTimeout(res, 1500 * i));
    }
  }
}

const STYLE_DNA_V1 =
  'Official Blue Archive game Live2D master character standing sprite & modern Japanese TV anime key visual, 100% PURE FLAT 2D CEL SHADING, 1girl, solo. ' +
  'ULTRA-CRISP 4K VECTOR-GRADE INK LINEART: razor-sharp, clean, uniform, closed single-stroke dark-brown anime ink outlines everywhere (crystal-clear hair tips, sharp eyelashes, crisp collar seams, razor-sharp badge typography, anatomically flawless crisp five-finger hands, zero sketchy double lines, zero fuzzy edges, zero blur, zero compression artifacts). ' +
  'PURE FLAT CEL COLORING: completely flat solid color fills with razor-sharp hard-edge 2-tone cel shadows (cool pale lavender-blue shadow on white fabrics, clean 1-tone peach shadow + delicate pink cheek blush on bright porcelain skin), high-key bright cheerful transparent daylight lighting. ' +
  'BLUE ARCHIVE HAIR & EYE RENDERING: hair drawn in large clean graphic anime chunks with flat base color, 1 razor-sharp hard-edge shadow shape, and crisp geometric anime highlight band (no painterly brushwork, no soft airbrush gradients, no fine oil-painted strands); crisp flat graphic anime eyes with bold clean upper eyelash, hard-edged layered iris colors, and sharp pure-white catchlights. ' +
  'NO halo above head, NO SCHALE text, NO crosshair reticle, NO ground shadow, isolated on 100% transparent empty background.';

const ARONA_TWO_SIDED_HAIR =
  'TWO-SIDED INNER-LINING ANIME HAIR COLORING (strictly Blue Archive Arona / GSC President style hard-edge two-surface color separation — NOT ombre, NOT dip-dye, NOT red-dyed hair ends): ' +
  'Think of her inward-curled bob hair as a clean two-sided shell like her capelet (chestnut exterior, bright red interior). ' +
  '(A) OUTER HAIR SURFACE (100% PURE CHESTNUT): The crown, forehead bangs, temples, and ALL front-facing/outward-facing hair locks — INCLUDING the very bottom tips and outer edges of every single front and side hair lock — are strictly 100% pure vibrant warm honey-chestnut brown with crisp flat anime cel highlight bands and ZERO red tint, ZERO red dye, ZERO red gradient on the outer hair surface. ' +
  '(B) INNER UNDERSIDE SURFACE (HARD-EDGE LUMINOUS CRIMSON LINING): ONLY the recessed back/interior underside layer of her bob hair (the inner hair back-surface tucked behind her ears, framing her neck, and facing inward behind the outer chestnut hair locks) is colored as a completely separate, clean, luminous bright crimson-red (#F04842) flat cel surface, separated from the outer chestnut locks by crisp clean anime ink lines — cleanly glowing like a vibrant red inner lining without EVER bleeding onto the outer chestnut hair surface or outer tips. ' +
  'Keep one cute crisp curved chestnut ahoge on top of her head, and sleek twin parallel warm-brass bar hairpins (=) pinned neatly on her right temple.';

const ZHOUHENG_DESIGN =
  'Character: Zhou Heng (ZS-06), adorable composed yet lively 161cm Chinese senior high school honor-student heroine. ' +
  '1. EYES (E4 Gold 5-Pointed Star): Big crisp flat graphic Blue Archive anime eyes; dark warm cocoa-brown upper iris sharply separated from a bright luminous golden-amber lower iris; RIGHT AT THE CENTER OF EACH PUPIL is a razor-sharp, crisp, unmistakable upright warm-gold (#F0C869) FIVE-POINTED STAR emblem (all 5 points razor-sharp and distinct), paired with sharp pure-white catchlight dots. ' +
  '2. HAIR: ' + ARONA_TWO_SIDED_HAIR + ' ' +
  '3. UPPER OUTFIT & BADGE: Full SYMMETRIC cloud-white short shoulder capelet evenly covering both shoulders with vivid terracotta-red (#D86A5B) inner lining and twin warm-brass double-rail collar chain clasps; fitted LONG-SLEEVE cloud-white stand-collar blouse (full long sleeves to wrists) neatly TUCKED INTO the high waistband with neat terracotta-red ribbon bow clasp and thin vertical terracotta center stripe; crisp vertical 3-section chest ID card on her left chest (dark indigo top with warm-gold 4-point star, crisp pure-white middle with razor-sharp perfectly legible clean dark lettering reading "ZHISTAR" on line 1 and "ZS-06" on line 2, terracotta-red bottom bar). ' +
  '4. MID & OUTFIT: Dark titanium waist belt with warm-brass square buckle and compact dark-gray card pouch on her right hip; high-waisted dark graphite-gray pleated above-knee skirt with ONE crisp terracotta-red (#D86A5B) front-right pleated insert panel and fine warm-brass vertical scale tick marks spaced neatly along the hem. ' +
  '5. LOWER BODY (L1 Closed Color Loop): Modest sleek dark titanium-gray elastic thigh strap with thin terracotta-red piping and tiny warm-brass square clasp on her right thigh just below the skirt hem (same side as terracotta skirt insert); dark graphite knee-high socks with thin terracotta-red & white top cuff stripes and a razor-sharp thin vertical warm-brass measurement scale tick line running down the outer side of each calf; two-tone matte charcoal-and-crisp-cloud-white front-tongue buckled oxford ankle boots with twin warm-brass buckles and a crisp thin terracotta-red heel trim stripe.';

const PROP_FOLIO_OPEN =
  'PROP: The OPEN "dual-balance" strategic folio is a sleek bifold solid dark-titanium rectangular case with precise warm-brass corner caps, brass center hinge and a solid dark-titanium inner bezel around each page — NOT transparent glass, NOT paper/wood, no mist, no holographic fog. Its inner pages are clean flat off-white with thin warm-brass ruled lines. Every on-screen graphic is crisp flat geometric vector-style UI fully contained INSIDE the solid bezel, zero light spill outside the frame, zero text or lettering on the screen.';

const COMMON_TAIL =
  'FULL BODY standing head to toe, entire figure centered with generous even margin, exact same 161cm proportions and same visual scale as Image 1, isolated on 100% transparent empty background, zero ground shadow. Preserve perfect crisp dark-brown anime ink contours around the whole silhouette so the transparent cutout has zero white fringe and zero fuzzy edge.';

const POSE_PREFIX =
  'COMPLETE 4K VECTOR-SHARP NEW-POSE REDRAW of Zhou Heng. ' +
  'Image 1 (base.png) is the finalized full-body character design reference — use it ONLY for character identity, face design, hair construction, outfit design, exact colors, prop design, proportions and razor-sharp Blue Archive cel lineart style. DO NOT copy or keep Image 1\'s existing standing pose, crossed-leg stance, right-hand-near-face position, left-arm folio position, or layout. DRAW THE BRAND-NEW POSE DESCRIBED BELOW. ' +
  'REDRAW EVERY LINE, HAIR TIP, FINGER, EYE, BADGE LETTER AND PROP EDGE AT NATIVE 4K RAZOR SHARPNESS, with a brand-new lively expressive pose. ';

const POSES = [
  {
    id: 'praise',
    desc:
      'POSE — "INTERACT_UP" JOYFUL PRAISE & COMBO CELEBRATION (a brand-new lively Blue Archive pose, completely different from Image 1): ' +
      'Full-body buoyant three-quarter stance facing slightly toward the viewer\'s left, cheerful forward-leaning weight shift onto her left leg, right heel lightly lifted behind her in an energetic happy bounce, gentle lively S-curve, shoulders lifted with proud excitement. ' +
      'EXPRESSION: radiant beaming proud open-mouth smile, sparkling wide-open warm-gold FIVE-POINTED STAR pupils looking straight at the viewer, eyebrows cheerfully raised, faint healthy rosy cheek blush, ahoge perked high and curved happily upward. ' +
      'RIGHT HAND: raised beside her right shoulder in a bright crisp open five-finger "you did it!" presenting/waving gesture, palm facing the viewer, all five fingers anatomically flawless and cleanly separated from her face, hair and capelet; there is clear empty space between the hand and her cheek. ' +
      'LEFT HAND: cleanly holds the OPEN bifold strategic folio raised at her left waist-to-chest level, angled clearly toward the viewer; the solid dark-titanium & warm-brass frame is fully visible. On the inner left screen: a crisp flat warm-gold (#D8B884) ascending score-rail with three clean four-point star nodes and one bold crisp upright warm-gold star-check emblem, drawn as pure clean geometric vector graphics inside the solid bezel (zero text, zero mist, zero light spill). Right inner page is clean off-white with fine warm-brass ruled lines. Slender warm-brass stylus clipped neatly in the folio\'s small brass pen loop on the spine (not in her hands). ' +
      'OUTFIT VISIBILITY: keep the ZHISTAR ZS-06 chest badge, terracotta bow, twin brass collar clasps, waist belt and front terracotta skirt insert completely visible and unobstructed. ' +
      PROP_FOLIO_OPEN + ' ' + COMMON_TAIL,
  },
  {
    id: 'guide',
    desc:
      'POSE — "INTERACT_GUIDE" EARNEST TEACHING & GENTLE CORRECTION (a brand-new lively Blue Archive pose, completely different from Image 1): ' +
      'Full-body poised and earnest three-quarter stance facing slightly toward the viewer\'s right, weight gracefully on her right leg, left heel lightly lifted, subtle lively S-curve, upright confident posture. ' +
      'EXPRESSION: earnest, composed, intelligent "listen carefully — there are two sides to this dialectic" look; bright warm-gold FIVE-POINTED STAR pupils focused straight at the viewer, eyebrows gently knit in serious concentration, small confident slightly open explaining mouth, ahoge standing neatly upright like a crisp antenna. ' +
      'RIGHT HAND: raised outward at shoulder height to the right of her face with generous clear empty space between the hand and her face/hair/capelet, index finger cleanly pointing straight UP in a classic crisp lecture "point one!" gesture, remaining four fingers neatly curled, anatomically perfect crisp five-finger hand. Slender warm-brass stylus clipped neatly in the folio\'s brass pen loop (not in her hand). ' +
      'LEFT HAND: cleanly holds the OPEN bifold strategic folio at waist height, angled clearly toward the viewer, solid dark-titanium & warm-brass corner-capped frame fully visible. Inner screen shows a crisp flat terracotta-red (#D86A5B) rail and a warm-gold (#D8B884) rail running as two clean parallel stepped tracks with tiny brass measurement ticks and a small gold four-point star at the junction — pure clean geometric vector diagram inside the solid bezel (zero text, zero mist, zero light spill). Right inner page is clean off-white with fine warm-brass ruled lines. ' +
      'OUTFIT VISIBILITY: keep the ZHISTAR ZS-06 chest badge, terracotta bow, twin brass collar clasps, waist belt and front terracotta skirt insert completely visible and unobstructed. ' +
      PROP_FOLIO_OPEN + ' ' + COMMON_TAIL,
  },
  {
    id: 'focus',
    desc:
      'POSE — "STUDY_FOCUS" QUIET STUDY COMPANION, GLANCING UP AT YOU (a brand-new lively Blue Archive pose, completely different from Image 1): ' +
      'Full-body gentle three-quarter side stance with her body turned slightly toward the viewer\'s right, weight quietly settled on her right leg, left heel lightly lifted, calm cozy attentive posture with a subtle graceful S-curve. ' +
      'HEAD & EXPRESSION: chin dipped a little toward her open folio, bright warm-gold FIVE-POINTED STAR pupils glancing UP from the folio straight at the viewer with soft attentive focus, delicate brows relaxed, tiny gentle composed smile, ahoge relaxed in a soft forward curve. ' +
      'LEFT HAND: cleanly cradles the OPEN bifold strategic folio at waist height against her left side, angled so the inner pages are clearly visible to the viewer; solid dark-titanium & warm-brass corner-capped frame, clean off-white pages with thin warm-brass ruled lines and a crisp flat terracotta-red/gold dual-track geometric rail diagram with tiny brass ticks inside the bezel (zero text, zero mist, zero light spill). ' +
      'RIGHT HAND: holds the slender warm-brass stylus poised above the right inner page as if pausing mid-note to look up at the viewer; crisp anatomically perfect five-finger grip, hand clearly separated from her collar, badge, bow and face. ' +
      'OUTFIT VISIBILITY: keep the ZHISTAR ZS-06 chest badge, terracotta bow, twin brass collar clasps, waist belt and front terracotta skirt insert completely visible and unobstructed. ' +
      PROP_FOLIO_OPEN + ' ' + COMMON_TAIL,
  },
];

async function runOne(pose) {
  const t0 = Date.now();
  console.log(`[Start] ${pose.id} (2730x4096 1-hop pose)`);
  const form = new FormData();
  form.append('model', MODEL);
  form.append('size', '2730x4096');
  form.append('quality', 'high');
  form.append('background', 'transparent');
  form.append('image[]', new Blob([fs.readFileSync(BASE_IMG)], { type: 'image/png' }), 'zhouheng_base_design_ref.png');
  form.append('prompt', POSE_PREFIX + STYLE_DNA_V1 + ' ' + ZHOUHENG_DESIGN + ' ' + pose.desc);
  const res = await fetch(`${BASE_URL}/images/edits`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${API_KEY}` },
    body: form,
  });
  if (!res.ok) throw new Error(`${pose.id} HTTP ${res.status}: ${(await res.text()).slice(0, 500)}`);
  const data = await res.json();
  const item = data.data?.[0];
  if (item?.url) console.log(`[URL] ${pose.id} -> ${item.url}`);
  const buf = await resolveBuffer(item);
  const w = buf.readUInt32BE(16), h = buf.readUInt32BE(20);
  const outFile = path.join(OUT_DIR, `04_zhouheng_pose_${pose.id}_v1.png`);
  fs.writeFileSync(outFile, buf);
  console.log(`[Done] ${pose.id} -> ${w}x${h} in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
  return { id: pose.id, ok: true, width: w, height: h, outFile, seconds: Number(((Date.now() - t0) / 1000).toFixed(1)) };
}

Promise.all(POSES.map(runOne))
  .then((r) => { fs.writeFileSync(path.join(OUT_DIR, 'results_poses_v1.json'), JSON.stringify(r, null, 2)); console.log('ALL DONE:', JSON.stringify(r, null, 2)); })
  .catch((e) => { console.error(e); process.exit(1); });