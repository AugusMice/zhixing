import fs from 'node:fs';
import path from 'node:path';
import { readEnv } from './_env.mjs';

const { API_KEY, BASE_URL: ENV_BASE_URL } = readEnv();
const BASE_URL = process.env.OPENAI_BASE_URL || 'https://newapi.wr.wstudio.work/v1' || ENV_BASE_URL;
const MODEL = 'gpt-image-2.6-sunburst';
const BASE_IMG = path.resolve('public/assets/characters/final_v2/04_zhouheng/base.png');
const OUT_DIR = path.resolve('public/assets/characters/v2_candidates/04_zhouheng_actions_v1');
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

const PROP_FOLIO_CLOSED =
  'PROP: The CLOSED "dual-balance" strategic folio is a sleek solid dark-titanium rectangular bifold case held closed as a shield — matte dark-titanium outer cover with precise warm-brass corner caps, a crisp centered warm-brass four-point star emblem, a neat brass center hinge seam and a solid dark-titanium rim — NOT transparent glass, NOT paper/wood, no mist, no holographic fog, zero text or lettering on the cover.';

const ACTION_TAIL =
  'FULL BODY captured head to toe as one complete figure, the entire action pose (including raised props, hands and both feet) completely inside the canvas with generous even margin, exact same 161cm proportions and same visual scale as Image 1, isolated on 100% transparent empty background, zero ground shadow and not touching any floor. Preserve perfect crisp dark-brown anime ink contours around the whole silhouette so the transparent cutout has zero white fringe and zero fuzzy edge.';

const ACTION_PREFIX =
  'COMPLETE 4K VECTOR-SHARP BRAND-NEW DYNAMIC EMOTION-ACTION MASTER REDRAW of Zhou Heng. ' +
  'Image 1 (base.png) is the finalized full-body character design reference — use it ONLY for character identity, face design, hair construction, outfit design, exact colors, prop design, proportions and razor-sharp Blue Archive cel lineart style. DO NOT copy or keep Image 1\'s existing standing pose, crossed-leg stance, right-hand-near-face position, left-arm folio position, or layout. DRAW THE BRAND-NEW, BIG, LIVELY, EXPRESSIVE ACTION POSE DESCRIBED BELOW with a strong readable silhouette, a sweeping line of action, and natural anatomical foreshortening, while keeping the expression 100% consistent with the named emotion. REDRAW EVERY LINE, HAIR TIP, FINGER, EYE, BADGE LETTER AND PROP EDGE AT NATIVE 4K RAZOR SHARPNESS. ';

const ACTIONS = [
  {
    id: 'happy_v2a',
    desc:
      'ACTION — "STAR-LEAP CHEER" (happy / radiant celebration, big dynamic mid-air pose): CAUGHT MID-AIR in a buoyant joyful star-jump, full body completely airborne with BOTH FEET CLEARLY OFF THE GROUND — her right knee tucked high up in front of her skirt, her left leg kicked gracefully back and down with toes pointed; torso slightly arched and twisted in a lively diagonal line of action, hips turned a little toward the viewer\'s left, slight low-angle camera looking slightly up at her. ' +
      'EXPRESSION: bright beaming celebratory joy — BOTH EYES COMPLETELY CLOSED in two clean symmetric upward-curving happy crescent arcs (^^), exactly matching the approved happy expression: bold crisp dark-ink curved upper lash lines with a small outer flick, tiny soft lower-lid crease lines, NO open eyes, NO eyeballs, NO iris, NO pupils, NO star pupils, NO white sclera; a wide radiant open-mouth laugh showing a clean coral-pink tongue and a small row of upper teeth, rosy cheeks, eyebrows raised happily, ahoge sprung high in an energetic springy curl. ' +
      'LEFT HAND: raised high above her head gripping the spine edge of the OPEN bifold strategic folio like lifting a trophy, arm fully stretched upward, the folio tilted toward the viewer with BOTH inner pages clearly visible — solid dark-titanium rectangular case with precise warm-brass corner caps, hinge and solid inner bezel; left inner page shows a bold crisp flat warm-gold star-check emblem and a three-star ascending gold rail, right inner page is clean off-white with fine warm-brass ruled lines (pure flat geometric vector UI, zero text, zero mist, zero light spill); slender warm-brass stylus clipped in the folio\'s brass pen loop on the spine (not in her hands). ' +
      'RIGHT HAND: thrown wide outward and slightly upward to her right side in a big open five-finger "yay!" gesture, arm extended in a long dynamic diagonal, all five fingers crisp and clearly separated. ' +
      'CLOTH & HAIR IN MOTION: short cloud-white capelet with terracotta-red lining billowing and flaring wide outward in a big sweeping arc, pleated graphite skirt fanning and swirling in mid-air so the terracotta front-right pleated insert and warm-brass hem ticks are clearly shown, chestnut bob hair lifting with lively bounce, luminous red inner-hair lining visible behind her neck. ' +
      'OUTFIT VISIBILITY: ZHISTAR ZS-06 chest badge, terracotta bow, twin brass collar clasps, waist belt and pouch, right-thigh strap, knee-high socks and both buckled boots fully visible. Add only two or three tiny crisp flat warm-gold four-point star sparkles near the raised folio as clean vector shapes (no glow, no mist). Keep the entire figure INCLUDING the raised folio above her head AND both feet completely inside the canvas with clear margins; no cropping of the folio, ahoge, feet or boots. ' + PROP_FOLIO_OPEN + ' ' + ACTION_TAIL,
  },
  {
    id: 'happy_v2b',
    desc:
      'ACTION — "STAR-LEAP CHEER" (happy / radiant celebration, big dynamic mid-air pose): CAUGHT MID-AIR in a buoyant joyful star-jump, full body completely airborne with BOTH FEET CLEARLY OFF THE GROUND — her right knee tucked high up in front of her skirt, her left leg kicked gracefully back and down with toes pointed; torso slightly arched and twisted in a lively diagonal line of action, hips turned a little toward the viewer\'s left, slight low-angle camera looking slightly up at her. ' +
      'EXPRESSION: bright beaming celebratory joy — a wide radiant open-mouth laugh, viewer-right eye CLOSED in one clean happy upward-curving wink arc (single crisp dark lash curve, no open eyeball), viewer-left eye WIDE OPEN and perfectly formed: a big clean round Blue Archive anime eye with clear white sclera, dark-brown upper iris and glowing amber-gold lower iris, a crisp upright warm-gold FIVE-POINTED STAR pupil centered in the iris, one small clean white highlight at the upper-left, thick crisp dark upper lash line with a tiny outer wing and a thin clean lower lid; NO distortion, NO merged lashes, NO dark blob, NO smeared shape; eyebrows raised happily, rosy cheeks, ahoge sprung high in an energetic springy curl. ' +
      'LEFT HAND: raised high above her head gripping the spine edge of the OPEN bifold strategic folio like lifting a trophy, arm fully stretched upward, the folio tilted toward the viewer with BOTH inner pages clearly visible — solid dark-titanium rectangular case with precise warm-brass corner caps, hinge and solid inner bezel; left inner page shows a bold crisp flat warm-gold star-check emblem and a three-star ascending gold rail, right inner page is clean off-white with fine warm-brass ruled lines (pure flat geometric vector UI, zero text, zero mist, zero light spill); slender warm-brass stylus clipped in the folio\'s brass pen loop on the spine (not in her hands). ' +
      'RIGHT HAND: thrown wide outward and slightly upward to her right side in a big open five-finger "yay!" gesture, arm extended in a long dynamic diagonal, all five fingers crisp and clearly separated. ' +
      'CLOTH & HAIR IN MOTION: short cloud-white capelet with terracotta-red lining billowing and flaring wide outward in a big sweeping arc, pleated graphite skirt fanning and swirling in mid-air so the terracotta front-right pleated insert and warm-brass hem ticks are clearly shown, chestnut bob hair lifting with lively bounce, luminous red inner-hair lining visible behind her neck. ' +
      'OUTFIT VISIBILITY: ZHISTAR ZS-06 chest badge, terracotta bow, twin brass collar clasps, waist belt and pouch, right-thigh strap, knee-high socks and both buckled boots fully visible. Add only two or three tiny crisp flat warm-gold four-point star sparkles near the raised folio as clean vector shapes (no glow, no mist). Keep the entire figure INCLUDING the raised folio above her head AND both feet completely inside the canvas with clear margins; no cropping of the folio, ahoge, feet or boots. ' + PROP_FOLIO_OPEN + ' ' + ACTION_TAIL,
  },
];

async function runOne(action) {
  const t0 = Date.now();
  console.log(`[Start] ${action.id} (2730x4096 happy fix)`);
  const form = new FormData();
  form.append('model', MODEL);
  form.append('size', '2730x4096');
  form.append('quality', 'high');
  form.append('background', 'transparent');
  form.append('image[]', new Blob([fs.readFileSync(BASE_IMG)], { type: 'image/png' }), 'zhouheng_base_design_ref.png');
  form.append('prompt', ACTION_PREFIX + STYLE_DNA_V1 + ' ' + ZHOUHENG_DESIGN + ' ' + action.desc);
  const res = await fetch(`${BASE_URL}/images/edits`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${API_KEY}` },
    body: form,
  });
  if (!res.ok) throw new Error(`${action.id} HTTP ${res.status}: ${(await res.text()).slice(0, 500)}`);
  const data = await res.json();
  const item = data.data?.[0];
  const buf = await resolveBuffer(item);
  const w = buf.readUInt32BE(16), h = buf.readUInt32BE(20);
  const outFile = path.join(OUT_DIR, `04_zhouheng_action_${action.id}.png`);
  fs.writeFileSync(outFile, buf);
  console.log(`[Done] ${action.id} -> ${w}x${h} in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
  return { id: action.id, ok: true, width: w, height: h, outFile, seconds: Number(((Date.now() - t0) / 1000).toFixed(1)) };
}

Promise.all(ACTIONS.map(runOne))
  .then((r) => { fs.writeFileSync(path.join(OUT_DIR, 'results_actions_happy_v2.json'), JSON.stringify(r, null, 2)); console.log('ALL DONE:', JSON.stringify(r, null, 2)); })
  .catch((e) => { console.error(e); process.exit(1); });