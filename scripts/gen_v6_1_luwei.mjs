// V6.1 local refinement generator — 02 Lu Wei approved V6 base: modern footwear + official Badge D.
// The gateway rejects this model call with >1 reference ("supports at most 1 reference image(s)").
// So the edit API receives ONLY image[0] = the approved 02_luwei_base_v6.png.
// The official badge is fused locally from public/assets/badges/badge_D_dual_system.png (pixel-faithful),
// exactly as the task's fallback requires. Local fuse script: work/v6_1_pilot/fuse_v6_1.py.
// Usage: $env:OPENAI_API_KEY="..."; node scripts/gen_v6_1_luwei.mjs optA|optB|all

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const KEY = process.env.OPENAI_API_KEY;
if (!KEY) { console.error('OPENAI_API_KEY missing'); process.exit(2); }
const BASE_URL = process.env.OPENAI_BASE_URL || 'https://newapi.wr.wstudio.work/v1';
const MODEL = 'gpt-image-2.6-sunburst';
const SIZE = '2730x4096';
const QUALITY = 'high';
const BACKGROUND = 'transparent';

const WORK = path.resolve('work/v6_1_pilot');
fs.mkdirSync(WORK, { recursive: true });
const BASE = path.resolve('public/assets/characters/v2_candidates/02_luwei/02_luwei_base_v6.png');
const BADGE = path.resolve('public/assets/badges/badge_D_dual_system.png');

// Hard contract guards: exactly two references, in this order. Never another character.
if (!fs.existsSync(BASE)) throw new Error('base missing: ' + BASE);
if (!fs.existsSync(BADGE)) throw new Error('badge missing: ' + BADGE);
if (!/02_luwei/ === null) {}
if (!/02_luwei_base_v6\.png$/.test(BASE)) throw new Error('wrong base: ' + BASE);
if (!/badge_D_dual_system\.png$/.test(BADGE)) throw new Error('wrong badge: ' + BADGE);
if (/zhouheng/i.test(BASE + BADGE)) throw new Error('forbidden ref zhouheng');
const baseBytes = fs.readFileSync(BASE);
const badgeBytes = fs.readFileSync(BADGE);
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');

const STYLE = [
  'Official Blue Archive SSR gacha character standing sprite illustration, 100% PURE FLAT 2D ANIME CEL SHADING matching high-budget Japanese mobile game art quality.',
  'Crisp, confident, uniform warm dark-brown ink outlines (#3B2A24) across every silhouette, hair strand, fabric fold, finger, and prop.',
  'Luminous high-saturation flat cel color blocks with razor-clean hard-edge 2-tone cel shadows, sparkling gem-like anime eyes with crisp white catchlights, bright cheerful daylight key lighting,',
  'ZERO painterly brushwork, ZERO soft airbrush muddiness, ZERO grey fog/haze, ZERO halo, ZERO SCHALE text, ZERO floating sci-fi holograms/orbs/glowing magic effects, ZERO ground shadow, 100% transparent background, full body head-to-toe completely inside canvas with generous empty transparent margins at top and bottom.'
].join(' ');

const LOCK = [
  'THIS IS A SURGICAL LOCAL IMAGE EDIT OF image[0], NOT A REDESIGN AND NOT A RE-ROLL. image[0] is the golden user-approved final V6 character illustration of Lu Wei (ZS-02). The user loves image[0] and demands that her face, expression, glasses, hair, pose, blazer, shirt, tie, body and skirt remain completely unchanged.',
  'PRESERVE image[0] EXACTLY: same face shape, cool sidelong glance, small restrained smirk, gold ultra-thin semi-rimless glasses, ultramarine iris orbit rings, deep indigo chin-length bob with vivid ultramarine inner colour, brass triangular hairpin, ahoge; same raised hand pushing the glasses rim, same other hand clutching the navy math leather notebook with brass folding ruler; same midnight-navy blazer half-draped on both shoulders with ultramarine lining and gold star-trail piping; same open-collar snowy blouse, ultramarine striped necktie, high-waist deep charcoal slit skirt, sheer black tights, ultramarine left thigh garter, exact tall graceful body proportions, exact pose, exact silhouette, exact placement and scale in the canvas. Do not move, re-pose, resize, crop, mirror, re-light, recolor, restyle, beautify or re-illustrate ANY of those things. Treat the entire drawing above the ankles and outside the tiny chest-badge area as immutable pixels.',
  'ONLY TWO LOCAL ZONES MAY DIFFER from image[0]: (A) the two shoes below the ankles, and (B) the small chest badge rectangle on her left chest (viewer-right). Everything else must look like the very same artwork copied verbatim. No new accessories, no new clothing layers, no different tie, no different sleeves, no extra hair strands, no different glasses shape, no extra character, no extra text, no decorative frame.',
  'Canvas/framing: 2730x4096 PNG, 100% transparent background, the exact same full-body figure at the same full-body head-to-toe framing. Top of ahoge, hair, both shoes and all new shoe soles fully inside the canvas with clear transparent margin; zero ground shadow; do not crop anything.'
].join(' ');

const BADGE_SPEC = [
  'BADGE REPLACEMENT (official ZHISTAR Badge D design, described precisely here — the local compositor will replace this chest zone with the pixel-faithful official badge source afterwards, so keep the rest of the blouse untouched).',
  'In image[0] there is an old improvised white sticker with black text and a blue strip on her left chest at about mid-blouse level. COMPLETELY ERASE that old white irregular block, its black lettering and its blue bar; restore clean white shirt fabric and the natural subtle cloth shading/seam underneath. Then attach the official ZHISTAR ID badge in that same small chest position.',
  'The new badge must be a neat, upright, VERTICAL, realistically small ID card hanging straight down from a silver-grey metal clip and rectangular metal loop at its top, clipped vertically onto the blouse placket/pocket just to the right of the necktie (viewer-right), at the same small scale as the old badge. Its width is narrow and its height is about 1.5x to 2x its width. Perfectly vertical orientation (no rolling, no skewed parallelogram), fully visible, not overlapped by the necktie, sleeve, blazer or hand, with a tiny soft contact shadow so it sits on the shirt.',
  'Exact official Badge D design: silver metal spring clip and rectangular hanger loop at the very top; a rounded-corner dark NAVY card body; deep-space midnight-blue top header panel decorated with the tiny gold four-point star crossed by a tilted elliptical golden orbit ring and one small golden orb, plus thin fine gold tech-line corner trims; a frosted milky-white central panel with subtle cool lavender-blue diagonal glassy sheen and a faint pale star sparkle at left; in the center the crisp dark-navy uppercase spaced sans-serif wording "ZHISTAR", below it a thin horizontal dark-navy rule with one tiny four-point star at its centre, then the crisp dark-navy identifier "ZS-02" in the same clean font; a cobalt-blue (#6C9FF2) chamfered trapezoid bottom footer with angled clipped lower corners, and one short centred white highlight dash inside the blue footer; thin dark ink outline around the whole card.',
  'All badge lettering must be razor-sharp, horizontal, upright and correctly spelled: exactly "ZHISTAR" and "ZS-02". The blue footer is cobalt blue #6C9FF2 (NOT ultramarine, NOT pale sky blue). The header is deep navy. Do not use handwriting. Do not simplify the badge into a blank white rectangle. Do not add the separate right-hand star emblem as a floating object. The silver clip and header star/orbit are part of the badge and must both be visible.',
  'No other text anywhere.'
].join(' ');

const SHOE_COMMON = [
  'FOOTWEAR REPLACEMENT (only the two shoes): Completely remove BOTH old glossy patent-leather pointed-toe vintage high-heeled loafers from image[0], including their old horsebit buckles and shiny reflections. Keep her exact legs, sheer black tights, ankles, stance and foot orientation unchanged. Draw exactly two new modern shoes in their place, matching the same left/right foot positions, ankles and perspective, with clean ink outlines and cel-shaded matte leather.',
  'General modern style: contemporary designer academy / Tokyo street-luxe preppy footwear as worn by the stylish students in Blue Archive (Noa / Rio / Yuuka contemporary wardrobe): MATTE black leather with a soft refined low-gloss finish (NOT mirror-gloss patent leather), rounded modern toe shape, substantially thicker sculpted black rubber lug outsole with clearly visible chunky tread notches, a low grounded platform / thick modern block heel, clean sporty preppy construction, small understated premium hardware. Fresh, youthful, expensive, clean; zero vintage fustiness, zero sharp pointed toe, zero tall slender high heel, zero patent shine.'
].join(' ');

const SHOE_A = [
  'SHOE DESIGN optA — ultra-modern minimalist matte-black chunky platform academy loafer / contemporary derby-loafer: soft matte black calfskin upper with a rounded-square roomy modern toe, thick sturdy sculpted black rubber lug sole with distinct rectangular teeth/notches along the whole welt and a low substantial block heel; a clean wide instep saddle strap with a minimal brushed-silver rectangular buckle (one tiny brass accent allowed); an ultra-crisp thin white leather welt line and a discreet slim ultramarine-blue enamel piping stripe inset along the side of the thick platform. Preppy sport-luxe luxury campus shoe. Clearly NOT the old glossy pointed high-heel loafer.'
].join(' ');

const SHOE_B = [
  'SHOE DESIGN optB — sleek modern urban-academy matte-black leather low-top lace-up platform ankle boot / contemporary derby boot: refined matte black leather upper with a rounded almond working toe, modern chunky sculpted rubber lug outsole with clear toothy tread and low thick heel; tidy front lacing with thin flat black waxed laces and minimal brushed-silver eyelets, a sleek side panel with a fine cobalt/ultramarine accent stripe and a tiny brass zip pull; faint white topstitch line along the welt. Young Japanese designer campus street style, crisp and current. Clearly NOT the old glossy pointed high-heel loafer.'
].join(' ');

const VARIANTS = {
  optA: STYLE + ' ' + LOCK + ' ' + SHOE_COMMON + ' ' + SHOE_A + ' ' + BADGE_SPEC,
  optB: STYLE + ' ' + LOCK + ' ' + SHOE_COMMON + ' ' + SHOE_B + ' ' + BADGE_SPEC
};

function pngInfo(buf) {
  const sig = buf.subarray(0, 8).toString('hex');
  if (sig !== '89504e470d0a1a0a') return { png: false, sig };
  return { png: true, w: buf.readUInt32BE(16), h: buf.readUInt32BE(20), bitDepth: buf[24], colorType: buf[25], rgba: buf[25] === 6 };
}

async function resolveBuffer(item, maxRetries = 5) {
  if (item && item.b64_json) return Buffer.from(item.b64_json, 'base64');
  if (!item || !item.url) throw new Error('response item has neither b64_json nor url');
  for (let i = 1; i <= maxRetries; i++) {
    try { const r = await fetch(item.url); if (!r.ok) throw new Error('HTTP ' + r.status); return Buffer.from(await r.arrayBuffer()); }
    catch (e) { console.warn('[Retry ' + i + '/' + maxRetries + '] ' + e.message); if (i === maxRetries) throw e; await new Promise(res => setTimeout(res, 1500 * i)); }
  }
}

async function runVariant(variant) {
  const prompt = VARIANTS[variant];
  const outAbs = path.join(WORK, '02_luwei_v6_1_' + variant + '.png');
  const t0 = Date.now();
  const form = new FormData();
  form.append('model', MODEL);
  form.append('size', SIZE);
  form.append('quality', QUALITY);
  form.append('background', BACKGROUND);
  // Gateway limit for gpt-image-2.6-sunburst: at most ONE reference image. image[0] only.
  form.append('image[]', new Blob([baseBytes], { type: 'image/png' }), '02_luwei_base_v6.png');
  form.append('prompt', prompt);

  const res = await fetch(BASE_URL + '/images/edits', { method: 'POST', headers: { Authorization: 'Bearer ' + KEY }, body: form });
  if (!res.ok) throw new Error(variant + ' HTTP ' + res.status + ': ' + (await res.text()).slice(0, 800));
  const data = await res.json();
  if (!data || !Array.isArray(data.data) || !data.data.length) throw new Error(variant + ' unexpected response: ' + JSON.stringify(data).slice(0, 500));
  const buf = await resolveBuffer(data.data[0]);
  const info = pngInfo(buf);
  if (!info.png) throw new Error(variant + ' response is not PNG: ' + JSON.stringify(info));
  fs.writeFileSync(outAbs, buf);
  fs.writeFileSync(path.join(WORK, '02_luwei_v6_1_' + variant + '.prompt.txt'), prompt);
  const secs = ((Date.now() - t0) / 1000).toFixed(1);
  console.log('[Done] ' + variant + ' -> ' + info.w + 'x' + info.h + ' bitDepth=' + info.bitDepth + ' colorType=' + info.colorType + ' rgba=' + info.rgba + ' bytes=' + buf.length + ' in ' + secs + 's -> ' + outAbs);
  return { variant, ok: true, w: info.w, h: info.h, bitDepth: info.bitDepth, colorType: info.colorType, rgba: info.rgba, bytes: buf.length, secs: Number(secs), path: outAbs, sha256: sha(buf) };
}

const ONLY = process.argv.slice(2).filter(Boolean);
const names = ONLY.length ? ONLY : Object.keys(VARIANTS);
for (const n of names) if (!VARIANTS[n]) throw new Error('unknown variant ' + n);
const results = [];
for (const v of names) {
  try { results.push(await runVariant(v)); }
  catch (e) { console.error('[Fail] ' + v + ' ' + String(e && e.message || e)); results.push({ variant: v, ok: false, error: String(e && e.message || e) }); }
}
const meta = { at: new Date().toISOString(), model: MODEL, size: SIZE, quality: QUALITY, background: BACKGROUND, imageOrder: ['02_luwei_base_v6.png'], gatewayLimit: 'model supports at most 1 reference image; official badge fused locally from badge_D_dual_system.png', baseSha256: sha(baseBytes), badgeSha256: sha(badgeBytes), results };
fs.writeFileSync(path.join(WORK, 'results_v6_1_luwei_' + names.join('_') + '.json'), JSON.stringify(meta, null, 2));
console.log('ALL DONE ' + JSON.stringify(results, null, 2));
if (results.some(r => !r.ok)) process.exitCode = 1;
