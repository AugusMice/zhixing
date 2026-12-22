// V6.1 generator — 06 Su Li (chemistry, ZS-05) — MODERN little-devil x Mutsuki style, official Badge D
//
// The gateway for gpt-image-2.6-sunburst accepts AT MOST 1 reference image
// ("supports at most 1 reference image(s)"), so the two mandated references are
// embedded unmodified in ONE two-panel reference sheet built by
// work/v6_1_pilot/make_ref_composite.py:
//   LEFT  panel (x 0..1023):  work/v6_pilot/06_suli_head_ref.png (identity only)
//   RIGHT panel (x 1027..2047): public/assets/badges/badge_D_dual_system.png, left vertical badge only
// Uploaded as the SINGLE image[] part: work/v6_1_pilot/06_suli_v6_1_refs_composite.png
// Never sends Zhou Heng, never sends V6 medieval-outfit images.
//
// Usage: $env:OPENAI_API_KEY="..."; node scripts/gen_v6_1_suli.mjs
// Outputs: work/v6_1_pilot/06_suli_v6_1_optA.png, work/v6_1_pilot/06_suli_v6_1_optB.png

import fs from 'node:fs';
import path from 'node:path';

const API_KEY = process.env.OPENAI_API_KEY;
if (!API_KEY) { console.error('OPENAI_API_KEY missing in env'); process.exit(2); }
const BASE_URL = process.env.OPENAI_BASE_URL || 'https://newapi.wr.wstudio.work/v1';
const MODEL = 'gpt-image-2.6-sunburst';
const SIZE = '2730x4096';
const QUALITY = 'high';
const BACKGROUND = 'transparent';

const ROOT = process.cwd();
const WORK = path.resolve('work/v6_1_pilot');
fs.mkdirSync(WORK, { recursive: true });
const HEAD_REF = path.join(ROOT, 'work/v6_pilot/06_suli_head_ref.png');
const BADGE_REF = path.join(ROOT, 'public/assets/badges/badge_D_dual_system.png');
const COMPOSITE_REF = path.join(WORK, '06_suli_v6_1_refs_composite.png');

// ===== STYLE DNA =====
const STYLE_DNA = [
  'Official Blue Archive SSR gacha character standing sprite illustration, 100% PURE FLAT 2D ANIME CEL SHADING matching high-budget Japanese mobile game art quality.',
  'Crisp, confident, uniform warm dark-brown ink outlines (#3B2A24) across every silhouette, hair strand, cloth fold, finger and prop.',
  'Bright luminous high-saturation flat cel color fills with razor-clean hard-edge 2-tone cel shadows (cool pale lavender-blue shadow on white fabric, clean warm peach shadow + delicate translucent pink cheek blush on porcelain skin), sparkling gem-like anime eyes with crisp white catchlights, bright cheerful high-key daylight lighting.',
  'ZERO painterly brushwork, ZERO soft airbrush muddiness, ZERO grey fog or haze, ZERO gothic gloom, ZERO medieval / fantasy / Victorian vibes, ZERO halo, ZERO SCHALE text or emblems, ZERO floating magic effects / orbs / glowing holograms / sparkles, ZERO ground shadow, 100% transparent background, full body head-to-toe completely inside the canvas with generous empty transparent margins above the ahoge and below the shoes.'
].join(' ');

// ===== HOW TO USE THE SINGLE TWO-PANEL REFERENCE SHEET =====
const REFS = [
  'THE SINGLE ATTACHED IMAGE IS A REFERENCE SHEET WITH TWO SEPARATE PANELS, NOT A SCENE. LEFT PANEL (pale grey background) = HEAD-ONLY identity reference of THIS EXACT SAME GIRL. RIGHT PANEL (white background) = official ZHISTAR Badge D design reference. Never draw the grey/white panel backgrounds, the vertical divider line, the reference sheet itself, or any "Image 1 / Image 2" labels in the output. The output is ONE full-body girl on a 100% transparent background.',
  'HOW TO USE THE LEFT PANEL: use it ONLY for her identity features — face shape, big bright violet eyes, silver-white bob, viewer-left high side ponytail with violet crystal inner colour, and her purple-lens brass mechanical goggles. The left panel is NOT an outfit, NOT a pose, and NOT an expression reference: ignore the fingertip, hand, collar, old clothing or any other thing visible at its bottom edge. The little open smile / tiny tooth in the left panel is the OLD V5 expression and is WRONG for this artwork — do NOT copy that smile, those eyebrows, or those pupil shapes. Do NOT copy any clothing from the left panel. Her face must be redrawn with the brand-new exaggerated Mutsuki cheeky mesugaki devil grin described below (lopsided brows, half-lidded cat-eye upward glance, sharp hexagonal amethyst pupils, one prominent little fang).',
  'HOW TO USE THE RIGHT PANEL: reproduce ONLY the tall vertical ID BADGE shown there as the real badge she wears clipped upright on her left chest (viewer-right). Faithfully reproduce its official design and layout: a silver-grey magnetic clip at the top and a small silver rectangular hanging loop; dark midnight-blue/navy header panel with fine thin gold corner lines and a warm-gold emblem of a sharp four-pointed star crossed by a tilted elliptical orbit ring with a small dot satellite; frosted milky-white middle panel with clean dark-navy wide-spaced sans-serif capitals "ZHISTAR", then a thin horizontal divider line with a tiny four-pointed star in its centre, then the number below in clean dark-navy sans-serif; and a bottom accent tab that is a folded-corner trapezoid with a tiny crisp white highlight bar. The right panel sample happens to read ZS-02 with a cobalt-blue bottom tab: you MUST CHANGE the bottom tab to AMETHYST PURPLE (#A87CE8) and CHANGE the number to "ZHISTAR" / "ZS-05". The badge should be upright (not crooked), elegant, small and natural on her chest, crisp and legible. Do NOT invent any other badge text or numbers, and do NOT draw the separate free-floating emblem or lapel pin.'
].join(' ');

// ===== RED LINES: KILL ALL MEDIEVAL / GOTHIC / FANTASY =====
const REDLINES = [
  'ABSOLUTE RED LINES — 0% MEDIEVAL, 0% GOTHIC, 0% PIRATE, 0% FANTASY COSTUME: ZERO puffed or balloon or gathered sleeves, ZERO leg-of-mutton shoulders, ZERO ruffled cuffs, ZERO frills, ZERO flounces, ZERO lace, ZERO ribbons hanging from cuffs, ZERO apron, ZERO corset, ZERO waist cincher, ZERO bustle, ZERO petticoat, ZERO gothic lolita dress, ZERO medieval tavern wench blouse, ZERO swallow-tail tuxedo / tailcoat, ZERO vest with pocket watch chain, ZERO witch hat, ZERO cloak, ZERO cape, ZERO robe.',
  'ZERO fantasy potion glassware: NO round-bottom flask, NO bulbous boiling flask, NO spherical potion bottle, NO cork stopper, NO wooden stopper, NO crystalline orb. Instead she holds a strictly MODERN laboratory Erlenmeyer flask as specified below.',
  'ZERO antique brass buckles, ZERO vintage filigree or bronze trinkets, ZERO magic circles, ZERO glowing auras, ZERO levitating props, ZERO floating purple molecules. This is 100% contemporary Tokyo academy street fashion + modern chemistry lab equipment. Her "little devil magic" is chemistry done with a mischievous grin, NOT a magical or medieval aesthetic.'
].join(' ');

// ===== CHARACTER =====
const CORE = [
  'V6.1 — modern-day chemistry little-devil x Asagi Mutsuki (浅黄睦月): a 151-153 cm petite slender lively teenage girl, about 5.6 heads tall, cute small lively face, clearly in the middle size tier of stylish schoolgirls. Exactly ONE girl, one single full-body standing figure, head to toe, fully visible.',
  'THE SOUL — a Mutsuki-style top-class mesugaki little devil, eyes smiling, super sweet yet super cheeky, someone you want to scold and spoil at the same time: pure playful clever mischief and self-satisfied "tehee~" confidence. NOT evil, NOT gloomy, NOT a grim dark witch.',
  'EXPRESSION — one eyebrow arched high, the other sitting low (lopsided cheeky brows); big bright luminous violet eyes slightly half-lidded, outer corners sharply lifted in a cat-eye tilt, giving you a teasing upward glance; at the centre of each pupil a crisp sharp clearly visible regular HEXAGON of deep amethyst crystal with bright tiny highlights; a wide happy upturned open cheeky laughing smirk, with ONE prominent sharp little white fang clearly visible, rosy proud blush on both cheeks.',
  'HAIR & GOGGLES — exactly like Image 1: soft slightly fluffy pearl silver-white chin-length bob with wispy bangs; on HER RIGHT side (viewer-left) a high short perky side ponytail tied with a modern dark strap and small brass ring; the underside/inner layer of the ponytail and inner bob is a bold saturated flat amethyst-violet (#A87CE8); a perky little curled-up devil-tail AH OGE springs from the crown — draw the ENTIRE ahoge completely inside the canvas with a generous empty transparent margin above it. On her forehead: her signature thick purple-tinted amethyst lenses in a warm-brass mechanical-frame chemistry goggles worn slightly tilted across the top of her head.',
  'OUTERWEAR — a sleek, sharply tailored, unmistakably MODERN cropped short zip-front academy track jacket. Deep charcoal-black matte technical fabric body with bold amethyst-purple (#A87CE8) color-block panels on the raglan shoulders, sleeve tops and side seams. Clean stand collar (no hood), modern full-length silver matte front zipper with a simple modern ring pull, small flat zip pockets. The sleeves are SLIM, NARROW, STRAIGHT-CUT and closely fitted along the whole arm like a sleek modern track jacket, with crisp simple clean cuffs ending at the wrist (or pushed up just a little to show a thin sliver of violet lining); ZERO excess sleeve fabric, ZERO ballooning, ZERO billowing, ZERO gathering, ZERO puff, ZERO leg-of-mutton volume, ZERO ruffled or ruffled ribbed cuff. The hem is cropped neat at the high waist and ends in a clean ribbed waistband; at the centre back there is only a very tiny subtle geometric inverted-V vent in the hem as a modern nod to a little devil tail — not long tails, not a tailcoat. A few small modern black webbing tabs and one minimal thin silver chain detail. Absolutely NO puff sleeves, NO gathered fabric, NO ruffles.',
  'INNER TOP & TIE — crisp pure-white modern academy cotton button-down shirt with a clean sharp pointed collar, top button undone revealing fresh clean neck skin (NO black turtleneck, no choker, no lace). The shirt is neatly tucked into the high skirt waist. A deep violet tie with golden-yellow diagonal academic stripes is loosely and sloppily knotted, hanging a little askew and long, held by a slim modern silver tie-clip bar. The whole white collar, shirt front and loose diagonal-striped tie must stay clearly visible in the open front of the jacket.',
  'CHEST BADGE — clipped upright on the jacket chest at her left chest (viewer-right): the official ZHISTAR Badge D vertical ID badge from the RIGHT PANEL of the single reference sheet, with silver clip and loop at top, midnight-blue header with gold four-pointed star in tilted orbit ring, frosted milky-white middle reading "ZHISTAR" over thin line/tiny star then "ZS-05", and an AMETHYST-PURPLE (#A87CE8) folded-corner bottom tab with a tiny white highlight bar. It sits neatly on the fabric like a real clipped academy ID, upright, clear and readable, not oversized, not floating, not tilted. TEXT MUST BE PERFECT: the clean dark-navy sans-serif letters spell exactly "ZHISTAR" (Z-H-I-S-T-A-R) on the first line and exactly "ZS-05" (Z-S-dash-zero-five) on the second line, crisp and fully legible, NOT gibberish, NOT mirrored, NOT blurry pseudo-letters; the badge is large enough (about palm-sized) that both lines can be read clearly.',
  'SKIRT — high-waisted modern charcoal-black straight knife-pleated academy mini skirt, crisp clean evenly pressed straight pleats that fall in a neat A-line, woven with a subtle fine deep-violet windowpane plaid/check. Flat wide waistband with a modern black nylon webbing belt with a matte-black quick-release side-click plastic buckle, a small silver D-ring and one tiny simple silver chain loop at the hip. Straight hem, clean modern silhouette, absolute ZERO ruffles, ZERO frills, ZERO lace, ZERO layered petticoat flare.',
  'MODERN ALCHEMY LEG RIG — around her right thigh (viewer-left, prominent in the composition): a sleek matte-black nylon tactical thigh strap with modern black side-release buckle and elastic keeper loops, holding THREE modern transparent cylindrical borosilicate glass laboratory test tubes in a neat row. Each tube is real clear cylindrical lab glass with rounded bottom, sealed at the top with a modern MATTE-BLACK RUBBER LABORATORY STOPPER, filled with a saturated flat purple / magenta chemical reagent. CRITICAL VISIBLE DETAIL: each tube has a vertical column of crisp, clearly visible WHITE GRADUATION TICK MARKS (at least 5 short white horizontal measurement lines alternating long and short, printed in white down the side of the glass like real laboratory glassware); these white ticks must be plainly visible against the purple liquid and clear glass. Clean, bright, modern science-lab look — not glowing, not corked, not medieval.',
  'SOCKS — modern asymmetric academy-cool socks: her right leg (viewer-left) wears a dark charcoal-black ribbed over-the-knee sock with two slim bright amethyst-violet horizontal stripes near the top cuff; her left leg (viewer-right) wears a pure white ribbed crew sock. Clean, sporty, contemporary; no lace, no ruffles.',
  'SHOES — modern chunky streetwear tech high-top sneaker-boots: thick sculpted chunky sneaker sole with white and light-grey EVA midsole and black rubber outsole tread, matte black high-top upper with clean amethyst-purple heel and side panels, modern black laces, a functional silver side-zipper and pull loop. Contemporary Tokyo street fashion, chunky, youthful and fashionable — NO antique buckles, NO Mary Janes, NO Victorian boots, NO heels.',
  'MODERN CHEMISTRY PROP IN HER HAND — she holds a modern clear borosilicate glass ERLENMEYER FLASK (conical flask): unmistakably flat wide triangular-conical base narrowing up to a slim straight cylindrical neck with a small rolled lip, crisp clean modern laboratory glassware silhouette. CRITICAL VISIBLE DETAIL: printed on the front of the glass in crisp white enamel is a prominent vertical measuring scale — at least SIX clearly visible crisp white graduation tick marks (alternating long and short horizontal lines) with tiny clean white ml numerals (50 / 100 / 150 / 200), so the flask instantly reads as a real graduated laboratory flask; these white graduation marks must be clearly visible, not omitted. The neck is sealed with a matte-black RUBBER LABORATORY STOPPER. Inside is bright high-saturation flat purple-magenta fizzy chemical solution with a few simple flat cel bubbles, glassy white highlight streak. 100% solid flat cel-shaded physical prop; ZERO glow, ZERO aura, ZERO sparkle, ZERO smoke; it is NOT round-bottomed, has NO cork, is NOT a fantasy potion bottle.',
  'BODY & QUALITY — petite youthful slender proportions about 5.6 heads tall, cute lively face, healthy porcelain skin, natural well-shaped hands with exactly five clean separated fingers on each hand, no extra digits, no extra limbs, no extra props; all props solid and firmly physically held. Only the badge reads "ZHISTAR"/"ZS-05" and the flask has small white ml graduations; no other lettering, no logos, no watermark, no border, no frame, no second character.'
].join(' ');

const VARIANTS = {
  optA: 'POSE optA — cheeky lean-in prankster: her upper body leans slightly forward toward the viewer, head tilted to one side with the cheeky fang grin, eyes peering up at you. One foot is playfully on tiptoe with the heel kicked up behind; the short bob, side ponytail and the straight pleated skirt swing lightly with the bouncy motion. Her right hand is raised playfully with the index finger lightly tapping her own cheek in a teasing "teehee~" way. Her left hand casually holds up and presents the modern graduated Erlenmeyer flask with its black rubber stopper and bright purple fizzy liquid. The cropped modern zip jacket sits cleanly at her high waist, the white shirt, loose striped tie and official Badge D on her left chest are all unobstructed and clearly visible.',
  optB: 'POSE optB — lively slight side-turn over-the-shoulder prank: her upper body twists gracefully three-quarters to one side, chin tucked and head tilted, flashing a cheeky upward side-glance and a wide fang smirk from beneath her lashes. One hand makes a playful teasing "shh~ / come here" gesture with one fingertip raised beside her lips and cheek. Her other hand is tucked half-hidden behind her lower back at her hip, casually and secretly holding low the modern graduated Erlenmeyer conical flask with its black rubber stopper and purple-pink fizzing liquid, the flask clearly visible at her side/behind her hip. Her modern cropped zip jacket, white shirt, slanted loose violet-gold striped tie, Badge D on her left chest, straight pleated modern skirt and bare thighs with the three-tube tactical thigh rig are all clearly visible; hair and skirt hem lift lightly with the turn.'
};

const buildPrompt = (variant) => [STYLE_DNA, REFS, REDLINES, CORE, VARIANTS[variant]].join(' ').replace(/\s+/g, ' ').trim();

function pngInfo(buf) {
  const sig = buf.subarray(0, 8).toString('hex');
  if (sig !== '89504e470d0a1a0a') return { png: false, sig };
  return { png: true, w: buf.readUInt32BE(16), h: buf.readUInt32BE(20), bitDepth: buf[24], colorType: buf[25], rgba: buf[25] === 6 };
}

// ===== HARD GUARD RAILS =====
for (const p of [HEAD_REF, BADGE_REF, COMPOSITE_REF]) { if (!fs.existsSync(p)) throw new Error('missing reference: ' + p); }
if (/zhouheng/i.test(HEAD_REF + BADGE_REF)) throw new Error('FORBIDDEN Zhou Heng reference');
if (!/06_suli_head_ref\.png$/i.test(path.basename(HEAD_REF))) throw new Error('wrong head ref: ' + HEAD_REF);
if (path.basename(BADGE_REF) !== 'badge_D_dual_system.png') throw new Error('wrong badge ref: ' + BADGE_REF);
if (!/06_suli_v6_1_refs_composite\.png$/i.test(path.basename(COMPOSITE_REF))) throw new Error('wrong composite ref: ' + COMPOSITE_REF);
const refs = [HEAD_REF, BADGE_REF].map(p => ({ p, buf: fs.readFileSync(p) }));
const headInfo = pngInfo(refs[0].buf), badgeInfo = pngInfo(refs[1].buf);
if (!headInfo.png || headInfo.w > 2000) throw new Error('bad head ref ' + JSON.stringify(headInfo));
if (!badgeInfo.png) throw new Error('bad badge ref ' + JSON.stringify(badgeInfo));
const compositeBuf = fs.readFileSync(COMPOSITE_REF);
const compositeInfo = pngInfo(compositeBuf);
if (!compositeInfo.png || compositeInfo.w !== 2048 || compositeInfo.h !== 1024) throw new Error('bad composite ref ' + JSON.stringify(compositeInfo));
if (compositeBuf.length < 100000) throw new Error('composite ref suspiciously small');

async function resolveBuffer(item, maxRetries = 5) {
  if (item && item.b64_json) return Buffer.from(item.b64_json, 'base64');
  if (!item || !item.url) throw new Error('response item has neither b64_json nor url');
  for (let i = 1; i <= maxRetries; i++) {
    try { const r = await fetch(item.url); if (!r.ok) throw new Error('HTTP ' + r.status); return Buffer.from(await r.arrayBuffer()); }
    catch (e) { console.warn('[Retry ' + i + '/' + maxRetries + '] ' + e.message); if (i === maxRetries) throw e; await new Promise(res => setTimeout(res, 1500 * i)); }
  }
}

async function runVariant(variant) {
  const prompt = buildPrompt(variant);
  const outAbs = path.join(WORK, '06_suli_v6_1_' + variant + '.png');
  const t0 = Date.now();
  const form = new FormData();
  form.append('model', MODEL);
  form.append('size', SIZE);
  form.append('quality', QUALITY);
  form.append('background', BACKGROUND);
  // gpt-image-2.6-sunburst accepts at most ONE reference image: send the single composite sheet
  // whose LEFT panel IS head_ref and RIGHT panel IS the official Badge D (no loss of either reference).
  form.append('image[]', new Blob([compositeBuf], { type: 'image/png' }), path.basename(COMPOSITE_REF));
  form.append('prompt', prompt);

  const res = await fetch(BASE_URL + '/images/edits', { method: 'POST', headers: { Authorization: 'Bearer ' + API_KEY }, body: form });
  if (!res.ok) throw new Error(variant + ' HTTP ' + res.status + ': ' + (await res.text()).slice(0, 800));
  const data = await res.json();
  if (!data || !Array.isArray(data.data) || !data.data.length) throw new Error(variant + ' unexpected response: ' + JSON.stringify(data).slice(0, 500));
  const buf = await resolveBuffer(data.data[0]);
  const info = pngInfo(buf);
  if (!info.png) throw new Error(variant + ' response is not PNG: ' + JSON.stringify(info));
  fs.writeFileSync(outAbs, buf);
  fs.writeFileSync(path.join(WORK, '06_suli_v6_1_' + variant + '.prompt.txt'), prompt);
  const secs = ((Date.now() - t0) / 1000).toFixed(1);
  console.log('[Done] ' + variant + ' -> ' + info.w + 'x' + info.h + ' bitDepth=' + info.bitDepth + ' colorType=' + info.colorType + ' rgba=' + info.rgba + ' bytes=' + buf.length + ' in ' + secs + 's -> ' + outAbs);
  return { variant, ok: true, w: info.w, h: info.h, bitDepth: info.bitDepth, colorType: info.colorType, rgba: info.rgba, bytes: buf.length, secs: Number(secs), path: outAbs, refs: ['06_suli_v6_1_refs_composite.png (left=06_suli_head_ref.png, right=badge_D_dual_system.png)'], imageSlots: 1 };
}

const results = await Promise.all(Object.keys(VARIANTS).map(v => runVariant(v).catch(e => ({ variant: v, ok: false, error: String(e && e.message || e) }))));
fs.writeFileSync(path.join(WORK, 'results_v6_1_pilot.json'), JSON.stringify({ at: new Date().toISOString(), model: MODEL, size: SIZE, quality: QUALITY, background: BACKGROUND, results }, null, 2));
console.log('ALL DONE ' + JSON.stringify(results, null, 2));
if (results.some(r => !r.ok)) process.exitCode = 1;
