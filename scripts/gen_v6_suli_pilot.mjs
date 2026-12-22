// V6 pilot generator — 06 Su Li (chemistry) Mutsuki-style little-devil SSR redesign
// Key idea: the ONLY image[] input is a HEAD-ONLY reference crop (work/v6_pilot/06_suli_head_ref.png),
// so face / hair / goggles identity is locked while the whole V5 outfit and pose are thrown away.
// Zhou Heng's image is NEVER sent to the API.
//
// Usage: $env:OPENAI_API_KEY="..."; node scripts/gen_v6_suli_pilot.mjs
// Output: work/v6_pilot/06_suli_v6_optA.png, work/v6_pilot/06_suli_v6_optB.png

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
const HEAD_REF = path.join(WORK, '06_suli_head_ref.png');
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
  'Image 1 is a HEAD-ONLY reference crop of THIS EXACT SAME GIRL (her face, her silver-white bob, her viewer-left high side ponytail, her purple-lens brass goggles). Use Image 1 ONLY for face identity, hairstyle and hair colours, eye colour and goggles. Image 1 contains NO usable outfit — ignore and do NOT copy any clothing, collar, hand or pose from it; design the ENTIRE new V6 outfit from scratch exactly as described below.',
  'ABANDON the old V5 design completely: NO white sports jacket, NO black turtleneck, NO dark pleated school skirt, NO sneakers, NO floating purple molecular orb / floating ball / hologram / magic circle. None of those exist in this V6 design.',
  'A completely flat, clean, bright, high-key official game sprite: crisp closed ink lines everywhere, hard-edged cel shadows only, zero grain, zero soft blur, zero fog.',
  'Hands anatomically correct: five clean, well-formed, clearly separated fingers on each hand, natural wrist joints, no fused or extra fingers. No extra limbs. No second character. No text anywhere except the chest badge lettering specified below. No watermark, no signature, no frame, no border.',
  'Every prop is a REAL, solid, physical cel-shaded object (glass flask, glass test tubes, brass, leather) — absolutely NO glowing effects, NO translucent energy, NO sparkle aura, NO floating objects.',
  'Framing: full-body figure from the top of the ahoge to the soles of the boots, completely inside the canvas, figure height about 72-80% of the canvas; the ENTIRE ahoge must sit fully inside the frame with at least 5% of the canvas height of empty transparent margin above it, and at least 4% empty transparent margin below the boots. Never crop the ahoge, the hair or the boots.'
].join(' ');

const BADGE = 'a crisp vertical three-section ZHISTAR chest badge on her left chest (viewer-right): a dark indigo top bar with a warm-gold four-point star emblem, a pure-white middle section with razor-sharp perfectly legible dark sans-serif lettering "ZHISTAR" on line 1 and "ZS-05" on line 2, and an amethyst-violet (#A87CE8) bottom bar; all badge letters are clear, upright, correctly spelled and in sharp focus.';

const CORE = [
  'V6 SSR RE-DESIGN of Su Li (ZS-05), the 151-153 cm petite slender youthful chemistry little-devil — about 5.6 heads tall, cute lively small face, petite and nimble, clearly taller and more teenager than the tiny primary-school Lin Yu but smaller than the older girls.',
  'THE SOUL — a Mutsuki-style (浅黄睦月 / Asagi Mutsuki) sweet-but-insufferably-cheeky top-class little devil: NOT a gloomy villain, but a giggling, adorable, super annoying, full-of-pranks bratty mesugaki whom you both want to smack and to spoil. She radiates pure playful mischief and self-satisfied "tehee~" confidence.',
  'FACE & EXPRESSION — the ultimate cheeky Mutsuki smirk: strongly LOPSIDED mischievous eyebrows (one arched high, the other pressed low); big bright clear purple eyes, slightly half-lidded, outer corners pulled sharply upward in a cat-eye tilt, glancing up at the viewer with teasing glee; RIGHT IN THE CENTRE OF EACH PUPIL a clear, crisp, sharp, perfectly regular upright HEXAGON amethyst crystal pupil with bright facet glints and crisp white catchlights; a wide, happy, upturned cheeky open grin showing ONE prominent sharp pointed little white FANG; a warm proud rosy blush on both cheeks. Instantly bratty, teasing, lovable.',
  'HAIR & GOGGLES — exactly as in the head reference: pearl silver-white chin-length bob with soft blunt bangs; a high short SIDE PONYTAIL on HER RIGHT side (viewer-left) tied with a warm-brass ring; ONLY the recessed inner underside of the side tail and the inner hair behind her ears shows a saturated flat amethyst-violet (#A87CE8) double-layer inner colour (two-sided inner layer, NOT ombre); a perky little curled devil-tail AH OGE springs from her crown — draw the WHOLE ahoge fully inside the canvas with a generous transparent top margin, never touching the top edge; on her forehead: her signature chemistry goggles with thick sculpted warm-brass mechanical frame, small brass rivets and pressure-valve knob, frosted amethyst-violet lenses and a dark strap with brass buckle.',
  'UPPER OUTFIT — BA Mutsuki-style rebellious little-devil academy wear, completely de-uniformed: a deep charcoal-black × amethyst-purple colour-block TAILORED CROPPED SHORT TAILCOAT / sailor-style academy mini jacket, fitted and short, sleeves slightly rolled up to show amethyst-violet crystal lining, two playful short swallowtail tails hanging from the back, lapels and edges dotted with tiny warm-brass star studs and a very fine silver chain. Underneath: a PURE WHITE collared academy shirt with an open clean neckline showing fresh neck skin — absolutely NO black turtleneck. Around her collar: a loosely, sloppily knotted deep-purple × gold diagonal-striped necktie slanted across, hanging loosely. On her left chest (viewer-right): ' + BADGE,
  'LOWER OUTFIT — a high-waisted deep purple-black ASYMMETRIC PLEATED / RUFFLE-LAYERED mini skirt with a double-row black leather belt and metal buckles, amethyst crystal trim along the hem.',
  'SIGNATURE LEG ACCESSORY — on her right thigh (the eye-catching side): an alchemy REAGENT THIGH RING — a black leather thigh strap neatly holding THREE mini transparent glass test tubes, each filled with saturated flat purple / magenta reagent, sealed with a cork stopper or warm-brass cap, solid physical glass with crisp white reflections; jewel-like, precise chemistry equipment, NO glow.',
  'SOCKS & SHOES — mirror-asymmetric like her twin sister Qin Xian: ONE leg (her right, viewer-left) wears a dark charcoal-black over-the-knee sock with a thin amethyst-violet stripe / small bow at the top cuff; the other leg (her left, viewer-right) wears a pure white crew sock. On her feet: chunky platform double-buckle black-purple MARY JANE boots / little-devil lace-up ankle boots with brass buckles and thick soles — NO sneakers.',
  'HAND PROP — a REAL solid round-bottom glass chemistry flask with a cork stopper, filled with bright saturated flat purple-pink bubbly liquid (a few simple flat cel bubbles), crisp ink outline and clean glass highlights; a solid physical 2D cel object, no glow, no magic, no floating.'
].join(' ');

const VARIANTS = {
  optA: 'POSE optA — signature forward-leaning prankster: her upper body leans clearly forward toward the viewer, her head tilted cutely to one side with the chin lowered, eyes peering up at you with the cheeky smirk. One foot is playfully on tiptoe with the heel kicked up behind for a bouncy lively feel. ONE HAND playfully tugs / hooks her own loose purple necktie at her chest (index finger curled around the tie). Her OTHER HAND is hidden behind her back at her waist, half visible at her side, secretly holding the solid round-bottom glass chemistry flask with cork stopper and purple-pink bubbly liquid.',
  optB: 'POSE optB — Mutsuki-style taunting face: knees slightly bent, body leaning forward, head tilted. ONE HAND lifts one finger to pull down her own lower eyelid (or lightly taps her cheek) in a playful "teehee~" teasing gesture; her OTHER HAND casually holds up a delicate solid glass chemistry flask full of bright purple-pink bubbly liquid. Her skirt hem and side ponytail swing upward with the light bouncy motion; one heel lightly lifted.'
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

// Hard guard rails: the ONLY image[] is the 06_suli head-only crop, never Zhou Heng.
if (!fs.existsSync(HEAD_REF)) throw new Error('head ref missing: ' + HEAD_REF);
if (!/06_suli/i.test(path.basename(HEAD_REF))) throw new Error('head ref name mismatch: ' + HEAD_REF);
if (/zhouheng/i.test(HEAD_REF)) throw new Error('FORBIDDEN reference: ' + HEAD_REF);
const refBytes = fs.readFileSync(HEAD_REF);
const refInfo = pngInfo(refBytes);
if (!refInfo.png) throw new Error('head ref not a PNG');
if (refInfo.w > 2000) throw new Error('head ref must be a head crop, got width ' + refInfo.w);

async function runVariant(variant) {
  const prompt = buildPrompt(variant);
  const outAbs = path.join(WORK, '06_suli_v6_' + variant + '.png');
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
  fs.writeFileSync(path.join(WORK, '06_suli_v6_' + variant + '.prompt.txt'), prompt);
  const secs = ((Date.now() - t0) / 1000).toFixed(1);
  console.log('[Done] ' + variant + ' -> ' + info.w + 'x' + info.h + ' bitDepth=' + info.bitDepth + ' colorType=' + info.colorType + ' rgba=' + info.rgba + ' bytes=' + buf.length + ' in ' + secs + 's -> ' + outAbs);
  return { variant, ok: true, w: info.w, h: info.h, bitDepth: info.bitDepth, colorType: info.colorType, rgba: info.rgba, bytes: buf.length, secs: Number(secs), path: outAbs, ref: HEAD_REF, refBytes: refBytes.length, imageSlots: 1 };
}

const results = await Promise.all(Object.keys(VARIANTS).map(v => runVariant(v).catch(e => ({ variant: v, ok: false, error: String(e && e.message || e) }))));
fs.writeFileSync(path.join(WORK, 'results_v6_pilot.json'), JSON.stringify({ at: new Date().toISOString(), model: MODEL, size: SIZE, quality: QUALITY, background: BACKGROUND, results }, null, 2));
console.log('ALL DONE ' + JSON.stringify(results, null, 2));
if (results.some(r => !r.ok)) process.exitCode = 1;
