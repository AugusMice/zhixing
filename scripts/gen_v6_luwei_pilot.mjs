// V6 pilot generator — 02 Lu Wei (mathematics, ZS-02) glasses intellectual senior SSR redesign
// The ONLY image[] input is the HEAD-ONLY crop work/v6_pilot/02_luwei_head_ref.png.
// Old V5 outfit / pose / floating icosahedron are completely discarded; the new V6 outfit is drawn from scratch.
// Zhou Heng's image is NEVER sent to the API.
//
// Usage: $env:OPENAI_API_KEY="..."; node scripts/gen_v6_luwei_pilot.mjs
// Output: work/v6_pilot/02_luwei_v6_optA.png, work/v6_pilot/02_luwei_v6_optB.png

import fs from 'node:fs';
import path from 'node:path';

const API_KEY = process.env.OPENAI_API_KEY;
if (!API_KEY) { console.error('OPENAI_API_KEY missing in env'); process.exit(2); }
const BASE_URL = process.env.OPENAI_BASE_URL || 'https://newapi.wr.wstudio.work/v1';
const MODEL = 'gpt-image-2.6-sunburst';
const SIZE = '2730x4096';
const QUALITY = 'high';
const BACKGROUND = 'transparent';

const WORK = path.resolve('work/v6_pilot');
const HEAD_REF = path.join(WORK, '02_luwei_head_ref.png');
fs.mkdirSync(WORK, { recursive: true });

// ===== STYLE DNA (verbatim from the V6 brief) =====
const STYLE_DNA = [
  'Official Blue Archive SSR gacha character standing sprite illustration, 100% PURE FLAT 2D ANIME CEL SHADING matching high-budget Japanese mobile game art quality.',
  'Crisp, confident, uniform warm dark-brown ink outlines (#3B2A24) across every silhouette, hair strand, fabric fold, finger, and prop.',
  'Luminous high-saturation flat cel color blocks with razor-clean hard-edge 2-tone cel shadows (cool pale lavender-blue shadow on white fabrics, clean warm peach shadow + delicate translucent cheek blush on porcelain skin), sparkling gem-like anime eyes with crisp white catchlights, bright cheerful daylight key lighting,',
  'ZERO painterly brushwork, ZERO soft airbrush muddiness, ZERO grey fog/haze, ZERO halo, ZERO SCHALE text, ZERO floating sci-fi holograms/orbs/glowing magic effects, ZERO ground shadow, 100% transparent background, full body head-to-toe completely inside canvas with generous empty transparent margins at top (above ahoge/hair) and bottom (below shoes).'
].join(' ');

// ===== COMMON CONTRACT =====
const COMMON = [
  '1girl, solo, exactly ONE single full-body character standing head to toe, centered, with generous empty transparent margins on every side.',
  'Image 1 is a HEAD-ONLY reference crop of THIS EXACT SAME GIRL: her face, her deep indigo chin-length bob, her ultramarine inner hair colour, her brass triangle hairpin and her little ahoge. Use Image 1 ONLY for face identity, hairstyle, hair colours, eye colour and hairpin. Image 1 contains NO usable outfit — ignore any clipped collar / neck / shoulder fragments at its bottom edge; do NOT copy any clothing, hand or pose from it. Design the ENTIRE new V6 outfit and pose from scratch exactly as described below.',
  'ABANDON the old V5 design completely: NO white cropped engineering jacket, NO black turtleneck, NO pleated school skirt, NO tights with thigh strap, NO sneakers, NO floating blue icosahedron wireframe, NO floating orb / hologram / glowing geometry / magic circle. None of those exist in this V6 design.',
  'A completely flat, clean, bright, high-key official game sprite: crisp closed ink lines everywhere, hard-edged cel shadows only, zero grain, zero soft blur, zero fog.',
  'Hands anatomically correct: five clean, well-formed, clearly separated fingers on each hand, natural wrist joints, no fused or extra fingers. No extra limbs. No second character. No text anywhere except the chest badge lettering specified below. No watermark, no signature, no frame, no border.',
  'Every prop is a REAL, solid, physical 2D cel-shaded object (brass, leather, paper, glass lens) — absolutely NO glowing effects, NO translucent energy, NO sparkle aura, NO floating objects.',
  'Framing: full-body figure from the top of the ahoge to the soles of the shoes, completely inside the canvas, figure height about 74-80% of the canvas; the ENTIRE ahoge must sit fully inside the frame with at least 5% of the canvas height of empty transparent margin above it, and at least 4% empty transparent margin below the shoes. Never crop the ahoge, the hair or the shoes.'
].join(' ');

const BADGE = 'a crisp vertical three-section ZHISTAR chest badge pinned on her left chest (viewer-right): a dark indigo top bar with a warm-gold star emblem, a pure-white middle section with razor-sharp perfectly legible dark sans-serif lettering "ZHISTAR" on line 1 and "ZS-02" on line 2, and a saturated ultramarine bottom bar; all badge letters are clear, upright, correctly spelled and in sharp focus.';

const CORE = [
  'V6 SSR RE-DESIGN of Lu Wei (ZS-02), the mathematics-prodigy intellectual senior: about 167 cm, tall first-tier slender elegant mature senior body, about 6.7 heads tall with graceful long legs, a refined narrow oval face and cool intelligent aura — absolutely NOT childlike, NOT a round baby face.',
  'THE SOUL — a Blue Archive elite academy ojou-sama "high flower of the ivory tower": cool, composed, brilliant, quietly doting and a little teasing. She looks like she just caught you making a silly mistake on a math problem and is gently, affectionately mocking you — an aloof, confident, subtly sardonic senior beauty with a soft spot for you.',
  'FACE & EXPRESSION — behind her glasses, a cool sidelong glance at the viewer, one eyebrow very slightly raised, the corners of her lips curved into a tiny, restrained, knowing smirk (a faint "this problem could actually still be wrong… I really cannot help you" teasing senior smile); very faint translucent rosy blush on both cheeks. Never blank, never stiff, never wooden.',
  'HAIR — exactly as in the head reference: deep indigo chin-length asymmetrical bob with gentle inward-curling tips; the inner layer behind her ears and the underside at the hair tips is a clear, high-saturation flat ultramarine blue (#2E44F0) double-layer "Arona shell" inner colour (dark indigo outside, vivid ultramarine inside); on her right temple (viewer-left) a delicate warm-brass triangular geometry hairpin; a small elegant curled ahoge springing from the crown of her head.',
  'GLASSES (MANDATORY) — she MUST wear an ultra-thin warm-brass / gold semi-rimless intellectual pair of glasses: only a thin top rim and extremely slender temples, crystal-clear transparent lenses with one sleek diagonal white highlight; the lenses must NEVER be opaque and must NOT cover her eyes. Behind the clear lenses: narrow sharp luminous deep-blue / ultramarine eyes, with a crisp ultramarine elliptical orbit ring plus a tiny white star point at the centre of each pupil.',
  'UPPER OUTFIT — completely de-uniformed elite academy private clothes (BA Noa / Rio / Yuuka "high flower" private wardrobe; absolutely NO sports jacket, NO black turtleneck, NO sneakers): a sharply tailored deep midnight-navy fitted mid-length academy blazer, worn HALF-DRAPED over both shoulders like a cape — both sleeves hang naturally down at her sides and lift slightly with her pose — with a high-saturation ultramarine lining and ultra-fine brass star-trail geometric piping along the lapels and edges, brass star buttons on the shoulder epaulettes and cuffs. Underneath: a snow-white fitted long-sleeve collared academy shirt with the TOP BUTTON UNBUTTONED, revealing an elegant neck and refined collarbone; a crisp thin ultramarine diagonal-striped necktie with a tiny warm-brass mini-compass / geometry tie clip. On her left chest (viewer-right): ' + BADGE,
  'LOWER OUTFIT — a high-waisted deep charcoal fitted short skirt with a subtle side slit, a slim black leather belt with a warm-brass geometric buckle; a sliver of saturated ultramarine inner-lining pleat peeks out at the slit; long slender legs in ultra-thin sheer translucent black pantyhose; around her left upper thigh a very thin ultramarine ribbon garter with a tiny brass geometric charm.',
  'SHOES — elegant black patent-leather low-heel pointed-toe loafers / refined academy ankle boots with delicate warm-brass buckles; polished, sleek, and NOT sneakers.',
  'REAL PHYSICAL HAND PROPS — a deep navy hardcover leather-bound mathematical formula notebook with fine brass star-trail hot-stamping on the cover, a real brass folding ruler / compass tucked at its side and a couple of ultramarine bookmark ribbons; a slender real warm-brass mechanical compass / metal pen. Solid, cel-shaded, crisp, no glow, no hologram.'
].join(' ');

const VARIANTS = {
  optA: 'POSE optA — body turned slightly to one side, weight elegantly resting on one leg with a subtle hip tilt, head turned back over her shoulder to look at the viewer; her LEFT hand (viewer-right) raises a slender index finger to lightly push up the side rim of her gold semi-rimless glasses — the classic intellectual senior signature gesture; her RIGHT arm (viewer-left) hangs naturally at her side with a bent elbow cradling a deep navy hardcover leather math formula notebook with brass star-trail hot-stamping, a brass folding ruler and ultramarine bookmark ribbons peeking from its side. The blazer draped over her shoulders falls smoothly around her.',
  optB: 'POSE optB — a more open, graceful relaxed three-quarter-turn standing pose; one hand holds a slightly opened leather math notebook tilted toward the viewer, its cream pages showing simple neat hand-written geometric diagrams; the other hand holds a slender solid brass mechanical compass / metal pen, its tip lightly touching her lower lip as she tilts her head a little and scrutinises the viewer; the draped blazer half over her shoulder lifts slightly in a gentle breeze; her long legs in a poised elegant stance.'
};

const buildPrompt = (variant) => (STYLE_DNA + ' ' + COMMON + ' ' + CORE + ' ' + VARIANTS[variant]).replace(/\s+/g, ' ').trim();

async function resolveBuffer(item, maxRetries = 5) {
  if (item && item.b64_json) return Buffer.from(item.b64_json, 'base64');
  if (!item || !item.url) throw new Error('response item has neither b64_json nor url');
  for (let i = 1; i <= maxRetries; i++) {
    try { const r = await fetch(item.url); if (!r.ok) throw new Error('HTTP ' + r.status); return Buffer.from(await r.arrayBuffer()); }
    catch (e) { console.warn('[Retry ' + i + '/' + maxRetries + '] ' + e.message); if (i === maxRetries) throw e; await new Promise(res => setTimeout(res, 1500 * i)); }
  }
}

function pngInfo(buf) {
  const sig = buf.subarray(0, 8).toString('hex');
  if (sig !== '89504e470d0a1a0a') return { png: false, sig };
  return { png: true, w: buf.readUInt32BE(16), h: buf.readUInt32BE(20), bitDepth: buf[24], colorType: buf[25], rgba: buf[25] === 6 };
}

// Hard guard rails: the ONLY image[] is the 02_luwei head-only crop, never Zhou Heng, never the full V5 body.
if (!fs.existsSync(HEAD_REF)) throw new Error('head ref missing: ' + HEAD_REF);
if (!/02_luwei/i.test(path.basename(HEAD_REF))) throw new Error('head ref name mismatch: ' + HEAD_REF);
if (/zhouheng/i.test(HEAD_REF)) throw new Error('FORBIDDEN reference: ' + HEAD_REF);
const refBytes = fs.readFileSync(HEAD_REF);
const refInfo = pngInfo(refBytes);
if (!refInfo.png) throw new Error('head ref not a PNG');
if (refInfo.w > 2000) throw new Error('head ref must be a head crop, got width ' + refInfo.w);

async function runVariant(variant) {
  const prompt = buildPrompt(variant);
  const outAbs = path.join(WORK, '02_luwei_v6_' + variant + '.png');
  const t0 = Date.now();
  const form = new FormData();
  form.append('model', MODEL);
  form.append('size', SIZE);
  form.append('quality', QUALITY);
  form.append('background', BACKGROUND);
  form.append('image[]', new Blob([refBytes], { type: 'image/png' }), path.basename(HEAD_REF));
  form.append('prompt', prompt);

  const res = await fetch(BASE_URL + '/images/edits', { method: 'POST', headers: { Authorization: 'Bearer ' + API_KEY }, body: form });
  if (!res.ok) throw new Error(variant + ' HTTP ' + res.status + ': ' + (await res.text()).slice(0, 800));
  const data = await res.json();
  if (!data || !Array.isArray(data.data) || !data.data.length) throw new Error(variant + ' unexpected response: ' + JSON.stringify(data).slice(0, 500));
  const buf = await resolveBuffer(data.data[0]);
  const info = pngInfo(buf);
  if (!info.png) throw new Error(variant + ' response is not PNG: ' + JSON.stringify(info));
  fs.writeFileSync(outAbs, buf);
  fs.writeFileSync(path.join(WORK, '02_luwei_v6_' + variant + '.prompt.txt'), prompt);
  const secs = ((Date.now() - t0) / 1000).toFixed(1);
  console.log('[Done] ' + variant + ' -> ' + info.w + 'x' + info.h + ' bitDepth=' + info.bitDepth + ' colorType=' + info.colorType + ' rgba=' + info.rgba + ' bytes=' + buf.length + ' in ' + secs + 's -> ' + outAbs);
  return { variant, ok: true, w: info.w, h: info.h, bitDepth: info.bitDepth, colorType: info.colorType, rgba: info.rgba, bytes: buf.length, secs: Number(secs), path: outAbs, ref: HEAD_REF, refBytes: refBytes.length, imageSlots: 1 };
}

const ONLY = process.argv.slice(2).filter(Boolean);
const VARIANTS_TO_RUN = ONLY.length ? Object.fromEntries(Object.entries(VARIANTS).filter(([k]) => ONLY.includes(k))) : VARIANTS;
if (!Object.keys(VARIANTS_TO_RUN).length) throw new Error('no such variant: ' + ONLY.join(','));

const results = await Promise.all(Object.keys(VARIANTS_TO_RUN).map(v => runVariant(v).catch(e => ({ variant: v, ok: false, error: String(e && e.message || e) }))));
fs.writeFileSync(path.join(WORK, 'results_v6_luwei_pilot_' + (ONLY.length ? ONLY.join('_') : 'all') + '.json'), JSON.stringify({ at: new Date().toISOString(), model: MODEL, size: SIZE, quality: QUALITY, background: BACKGROUND, results }, null, 2));
console.log('ALL DONE ' + JSON.stringify(results, null, 2));
if (results.some(r => !r.ok)) process.exitCode = 1;
