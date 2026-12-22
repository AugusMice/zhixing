// V5 4K transparent master generator — artist-gamma (06 Su Li / 07 Lin Yu)
// HARD RULE: every request carries EXACTLY ONE image[] slot = that character's own V1 master.
// Zhou Heng's image is NEVER sent to the API. Style is steered by prompt text only.
//
// Usage:
//   $env:OPENAI_API_KEY="..."; node scripts/gen_v5_gamma_masters.mjs 06 07
//   (no args = both; optional env V5_EXTRA="extra prompt tail" appended for a targeted re-roll)
// Output:
//   public/assets/characters/v2_candidates/06_suli/06_suli_base_v5.png
//   public/assets/characters/v2_candidates/07_linyu/07_linyu_base_v5.png
// Attempt archive + result log: work/v5_gamma/

import fs from 'node:fs';
import path from 'node:path';

const API_KEY = process.env.OPENAI_API_KEY;
if (!API_KEY) { console.error('OPENAI_API_KEY missing in env'); process.exit(2); }
const BASE_URL = process.env.OPENAI_BASE_URL || 'https://newapi.wr.wstudio.work/v1';
const MODEL = 'gpt-image-2.6-sunburst';
const SIZE = '2730x4096';
const QUALITY = 'high';
const BACKGROUND = 'transparent';
const EXTRA = process.env.V5_EXTRA ? (' ' + process.env.V5_EXTRA) : '';

const OUT_ROOT = path.resolve('public/assets/characters/v2_candidates');
const WORK_DIR = path.resolve('work/v5_gamma');
fs.mkdirSync(WORK_DIR, { recursive: true });

// ===== STYLE DNA (verbatim from the V5 brief) =====
const STYLE_DNA = [
  'Official Blue Archive Live2D master character standing sprite, 100% PURE FLAT 2D CEL SHADING.',
  'Bold, confident, uniform, crisp warm dark-brown ink outlines (#3B2A24) on every outer silhouette, hair lock, cloth seam, finger and prop (upgrade away from V1 thin/soft/greyish lines).',
  'Luminous pure flat high-saturation cel fills with crisp hard-edge 2-tone cel shadows (cool pale lavender-blue shadow on white fabrics, clean 1-tone peach shadow + delicate pink cheek blush on porcelain skin), bright cheerful high-key daylight contrast,',
  'ZERO painterly brushwork, ZERO soft airbrush gradients, ZERO muted dusty grey haze, ZERO mist/fog, NO halo, NO SCHALE text, NO ground shadow, 100% transparent background, generous margins head to toe.'
].join(' ');

// ===== COMMON CONTRACT =====
const COMMON = [
  '1girl, solo, exactly ONE single full-body character standing head to toe, centered, with generous even empty margins above the ahoge/twin-tails and below the shoes.',
  'Image 1 is the ONLY reference image and it is the V1 master illustration of THIS EXACT SAME GIRL.',
  'KEEP FROM IMAGE 1 (identity lock): her exact face shape, her head-to-body ratio and petite height, her hairstyle and hair color, her eye color, her outfit framework, her pose, her props and her palette.',
  'CHANGE FROM IMAGE 1 (style + expression upgrade): do NOT copy the soft, thin, greyish, slightly blurry lineart, the muted/dusty shading or the timid facial expression of Image 1. Completely REDRAW every silhouette, hair lock, eyelash, cloth seam, fold, finger, shoe and prop line at native 4K razor sharpness with BOLD warm dark-brown ink outlines and luminous, clean, saturated flat cel color exactly as specified in the STYLE DNA above. Where the character notes below describe a NEW expression, that new expression is MANDATORY and must completely replace the expression seen in Image 1.',
  'A completely flat, clean, bright, high-key official game sprite: crisp closed ink lines everywhere, hard-edged cel shadows only, zero grain, zero soft blur, zero fog.',
  'Hands anatomically correct: five clean, well-formed, clearly separated fingers on each hand, natural wrist joints, no fused or extra fingers. No extra limbs. No second character. No text anywhere except the chest badge lettering specified below. No watermark, no signature, no frame, no border.'
].join(' ');

const BADGE = (code, bottom) =>
  'a crisp vertical three-section ZHISTAR chest badge: a dark indigo top bar with a warm-gold four-point star emblem, a pure-white middle section with razor-sharp, perfectly legible dark sans-serif lettering "ZHISTAR" on line 1 and "' + code + '" on line 2, and a ' + bottom + ' bottom bar. All badge letters are clear, upright, correctly spelled and in sharp focus.';

const HEROES = {
  '06': {
    id: '06_suli', tag: 'suli',
    ref: 'public/assets/characters/v2_candidates/06_suli/06_suli_base_v1.png',
    out: 'public/assets/characters/v2_candidates/06_suli/06_suli_base_v5.png',
    prompt: [
      'COMPLETE 4K VECTOR-SHARP V5 UPGRADE of Su Li (ZS-05), the petite 151cm junior-high twin younger sister and chemistry substance & equilibrium specialist — a cheeky, smug little-devil teaser who mocks with an affectionate bratty grin.',
      'She is the exact mirror-image twin of her sister Qin Xian: same petite build and same pearl silver-white bob, but HER side ponytail sits on HER RIGHT side (viewer-left) and her accent palette is amethyst violet instead of cyan. Keep that V1 mirror architecture 100% intact.',
      '1. FACE, GAZE & EXPRESSION — THE SMUG BRATTY LITTLE-DEVIL LOOK (highest priority, make it unmistakable at thumbnail size). MANDATORY EXPRESSION CHANGE: Image 1 only has a mild, friendly little smile — that is WRONG for V5 and must NOT be reproduced. Keep her soft round childlike face shape, small chin and head-to-body ratio, but draw a completely NEW, exaggerated, hilariously smug "mesugaki" taunting expression: she LOWERS her head and tucks her chin down, then peers UP diagonally at the viewer from under half-lowered upper eyelids — a condescending, mocking, teasing upward side-glare with the outer eye corners pulled sharply upward like a cat\'s, eyes narrowed to about 80% height, sparkling with smug violet light. Her eyebrows are strongly LOPSIDED: the eyebrow on the viewer-left is arched high and curved in a triumphant taunt, while the eyebrow on the viewer-right is pressed low and flat. Her mouth is stretched WIDE into a big, bold, shameless, lopsided upturned grin with the corners pulled high toward her cheeks and the mouth clearly open in a mocking laugh, and ONE PROMINENT, sharply pointed, bright white little FANG (a single cute vampire-like canine tooth) clearly juts down from the upper lip at the viewer-left corner of the smile — the fang must be big enough to be seen instantly at thumbnail size. Warm rosy peach-pink blush with a confident, pleased glow on both cheeks. The whole face must scream cheeky, mischievous, bratty, teasing "little devil" energy — NOT a plain gentle smile, NOT a polite friendly smile like Image 1, NOT a neutral calm face.',
      '2. EYES — AMETHYST HEXAGON CRYSTAL PUPILS (MANDATORY CHANGE FROM IMAGE 1): Big crisp flat-graphic Blue Archive anime eyes, bold thick clean warm dark-brown upper eyelashes, long outer lashes; a deep ink-plum upper iris sharply separated from a luminous saturated amethyst-violet (#A87CE8) lower iris. RIGHT AT THE CENTER OF EACH PUPIL sits a large, razor-sharp, crisp, perfectly regular upright HEXAGON amethyst crystal — six straight edges, six sharp corners, flat-topped gem cut, bright inner facet highlights — replacing the small round pupil of Image 1. NO round pupil dot, NO oval pupil, NO gold dot: the pupil itself IS the vivid amethyst hexagon gemstone, large and unmistakable. Crisp pure-white catchlight dots. Both eyes are bright, lively and clearly visible, glancing up at the viewer.',
      '3. HAIR & GOGGLES: Keep the V1 hair exactly: pearl silver-white chin-length bob with soft blunt bangs, plus a small high short SIDE PONYTAIL on HER RIGHT side (viewer-left) secured with a warm-brass hair ring and a small violet ornament. All outer hair — crown, bangs and every outer lock and tip — is pure pearl silver-white with ZERO violet dye on any outer surface. ONLY the recessed inner underside of the side tail and the inner hair tucked behind her ears and neck shows a flat luminous violet (#A87CE8) underlayer, cleanly hard-edge separated by dark ink lines (a two-sided inner layer, NOT ombre, NOT a gradient). A perky little curled devil-tail ahoge springs from her crown and curls to the side like a tiny devil tail. Hair drawn in big chunky glossy flat anime shapes with a crisp bright lavender-white highlight band, hard-edged cel shadow and solid ink outline. Pushed up on her forehead exactly as in V1: her signature chemistry SAFETY GOGGLES, now more solid and dimensional — thick sculpted warm-brass mechanical round rims with tiny rivets and a small warm-brass pressure-valve knob on the side, frosted translucent amethyst-violet lenses with clean white facet reflections, a dark-titanium elastic strap with brass buckle.',
      '4. UPPER OUTFIT (V1 mirrored black-and-white jacket, enriched and crisp): Asymmetric short cropped stand-collar tech jacket in cloud-white with charcoal-black shoulder and sleeve panels. HER RIGHT sleeve (viewer-left) is long all the way to the wrist with a warm-brass cuff buckle, a dark strap with brass buckle across the upper sleeve and thin violet piping. HER LEFT sleeve (viewer-right) is rolled up above the elbow, showing a vivid amethyst-violet inner cuff and lining. The stand collar is jauntily turned outward / flipped open at the tips in a playful rebellious way, revealing warm-brass collar studs and amethyst-violet inner facing. Underneath: a fitted charcoal-black high-neck stretch inner top with a thin violet collar accent. On her left chest (viewer-right) she wears ' + BADGE('ZS-05', 'amethyst-violet (#A87CE8)'),
      '5. WAIST, SAMPLE-VIAL POUCH & SKIRT: A slim dark-titanium waist belt with a warm-brass square buckle. On her right hip (viewer-left), prominently upgraded and eye-catching: a compact dark-titanium and charcoal-leather SAMPLE-VIAL POUCH holding three glossy transparent amethyst-crystal test tubes, each sealed with a ribbed warm-brass screw cap and held by warm-brass clamp rings, filled with luminous faceted violet crystal samples, plus tiny brass tags — jewel-like, precise, clearly readable chemistry equipment. High-waisted dark charcoal-graphite pleated mini skirt with an asymmetric hem, a vivid amethyst-violet pleated inner panel peeking out on her left side, and small warm-brass tick marks near the hem.',
      '6. LEGS & SHOES: HER RIGHT leg (viewer-left) wears a dark graphite knee-high sock with twin violet stripes near the cuff and fine warm-brass vertical scale ticks on the outer calf. HER LEFT leg (viewer-right) wears a cloud-white ankle sock. Chunky low-top sneakers in amethyst-violet x cloud-white x dark-titanium with warm-brass lace loops, brass buckles and violet soles — the exact V1 shoe design, redrawn clean and sharp.',
      '7. POSE (keep the V1 pose): Full-body standing pose, petite and full of bratty confidence, weight resting on one leg with a slight hip pop and the other knee gently bent. HER RIGHT hand is raised in front of her chest with the index finger lightly tapping her lower lip / chin in a teasing gesture, the other fingers loosely curled, elbow relaxed. HER LEFT hand is raised out to the side at shoulder height with a graceful upturned palm, cradling and presenting the floating hexagonal prism molecular simulator just above her palm. Torso turned slightly three-quarter, head slightly lowered and tilted, eyes looking up at the viewer.',
      '8. PROP — PRISM MOLECULAR BOND SIMULATOR, sharper and cleaner than V1: a solid dark-titanium regular HEXAGONAL PRISM frame with warm-brass corner rivets and brackets, enclosing clean translucent faceted amethyst-violet crystal faces with razor-sharp refraction edges and crisp white facet highlights. Hovering just above it: a delicate molecular-bond motif made of thin solid violet and warm-gold bond lines with small bright node dots (a hexagonal benzene-ring lattice with a few dangling atom nodes). Crisp solid frame, clean geometric lines, restrained bright sparkle, zero mist, zero smoke, zero blur.',
      'The whole figure is rendered in the same bold-ink, juicy saturated flat-cel official Blue Archive master style as a 4K key visual; wholesome, age-appropriate, modest school-uniform outfit.'
    ].join(' ')
  },
  '07': {
    id: '07_linyu', tag: 'linyu',
    ref: 'public/assets/characters/v2_candidates/07_linyu/07_linyu_base_v1.png',
    out: 'public/assets/characters/v2_candidates/07_linyu/07_linyu_base_v5.png',
    prompt: [
      'COMPLETE 4K VECTOR-SHARP V5 UPGRADE of Lin Yu / Claire (ZS-03), 142cm the tiniest grade-skipping genius little sister and English cross-star translation officer — the happiest, sunniest, most irrepressible mood-maker of the whole team: lively, proud, playful and always beaming.',
      '1. FACE, GAZE & EXPRESSION — UNSTOPPABLE BEAMING LAUGH (highest priority, make it unmistakable at thumbnail size): Keep her V1 small round baby-cute face, tiny nose, huge round eyes and her 142cm big-head small-body head-to-toe ratio (she is the smallest of the cast). Now transform her V1 ordinary mild smile into an OVERFLOWING, RADIANT, CANNOT-HOLD-IT-IN BIG HAPPY LAUGH: her mouth is opened wide in a bright beaming grin showing her upper teeth and a hint of tongue, mouth corners pushed high, cheeks lifted; her big round eyes are wide, bright and sparkling with excitement, the lower lids curving slightly upward in a happy crescent, the outer eye corners crinkling with gleeful, shining excitement; her eyebrows are raised high and curved cheerfully. Her head is tilted cutely to one side. A warm rosy-peach blush glows on her cheeks. Her whole body carries a light bouncy, springy, almost hopping rhythm: weight shifted onto one leg, the other knee softly bent with the heel slightly lifted, spine gently arched with forward lively momentum, twin tails and cape hem bouncing and swaying outward with her happy energy. She must read instantly as the most cheerful, radiant, genki "happy-go-lucky" little sun in the team — NOT a calm smile, NOT a shy closed mouth, NOT a smirk. Cute and wholesome.',
      '2. EYES — SUNLIGHT SOUNDWAVE PUPILS: Big round sparkling flat-graphic Blue Archive anime eyes, bold thick clean warm dark-brown upper eyelashes; a vivid sky-blue (#4FA8E8) upper iris sharply separated from a pale luminous ice-blue lower iris. A crisp, thin, clearly visible warm-gold (#E8B949) SINE WAVEFORM decode pulse line runs horizontally right through the center of each pupil with two or three clean, regular sine cycles, ending at a tiny crisp four-point star spark. Add small golden star-shaped catchlights plus bright pure-white catchlights. The gold sine wave and the little star sparks must be sharp, graphic and immediately readable.',
      '3. HAIR, ORNAMENTS & HEADSET: Keep the V1 hair exactly: creamy champagne-blonde (#F8E3B0) fluffy voluminous high TWIN TAILS on both sides with wavy curling tips, plus soft fluffy bangs and side locks. All outer hair — crown, bangs and every outer lock and tip — is pure creamy champagne-blonde with ZERO bright yellow dye on any outer surface. ONLY the recessed inner underside of the twin tails and the inner hair behind her ears shows a flat luminous warm golden-yellow (#E8B949) inner layer, hard-edge separated by dark ink lines (a two-sided inner layer, NOT ombre, NOT a gradient). At the base of each twin tail: a polished warm-brass SOUNDWAVE RING with a small star-shaped amber ornament and a tiny cyan resonance dot, crisp and prominent. One small curled antenna-like ahoge loops up from her crown. Hair drawn in big chubby glossy flat anime shapes with a bright warm golden highlight band, hard-edged cel shadow and solid ink outlines. HEADSET: a slim, delicate warm-yellow and warm-brass BONE-CONDUCTION ear-hook headset (NOT over-ear headphones, NOT a big headset; it does not cover the twin tails or her face): a neat curved hook resting over her ear with a tiny warm-brass soundwave light bar on the ear module, plus a slender thin brass boom microphone rod curving toward the corner of her mouth ending in a tiny warm-brass mic tip.',
      '4. UPPER OUTFIT — WHITE HOODED SHORT CAPE, REFINED: Keep the V1 cloud-white slightly oversized HOODED short cape / poncho jacket reaching her upper thigh; the big hood rests down behind her neck and shoulders showing a dark graphite inner lining with thin warm-gold piping. Upgrade the cape: crisp refined warm-gold STAR-MAP GEOMETRIC TRIM along the white edges of the cape hem and the wide sleeve openings — a clean double warm-gold border inlaid with elegant thin golden constellation lines connecting tiny four-point stars, dots and fine orbital arcs, precise and clearly drawn. The front neckline is fastened with a prominent warm-brass TWIN-RAIL CLASP at the upper chest: two slim parallel horizontal warm-brass bars joined by round brass studs with a small golden star charm. Warm-gold piping runs down the cape opening edges. Under the cape: a dark graphite high-neck fitted long-sleeve inner top with a small warm-brass frequency-wave emblem at the chest, modest and age-appropriate.',
      '5. BADGE: On her upper chest (center-left, hanging exactly where V1 shows it, fully visible against the dark inner top): ' + BADGE('ZS-03', 'warm-gold (#E8B949)'),
      '6. WAIST, SKIRT & HIP GADGET: A high-waisted dark graphite pleated mini skirt with a thin warm-gold hem line and tiny warm-brass buttons; a small dark-titanium belt with a warm-brass square buckle. On her left hip (viewer-right): a small ornate compact DECODER BOX clipped to the belt — dark-titanium body with warm-brass corner caps, twin slim warm-brass antenna rods, tiny knobs and a small glowing cyan indicator light, crisp and detailed.',
      '7. LEGS & SHOES: Cloud-white over-the-knee socks with twin warm-gold horizontal bands at the top cuff and fine warm-brass vertical scale ticks running down the outer calves. Cloud-white and light titanium-gray chunky platform ankle boots with warm-brass buckles, straps, and warm-gold heel trim, thick pale soles with fine gold accents — the exact V1 design, redrawn crisp and clean.',
      '8. POSE (keep the V1 pose, add bounce): Full-body standing with lively springy bounce — weight lightly on her right leg, left knee slightly bent, left heel lifted as if mid-hop. HER RIGHT hand (viewer-left) is planted jauntily on her hip, fingers spread on her waist, elbow out. HER LEFT arm (viewer-right) is raised to the side at shoulder height, hand gracefully curved with the index finger extended to lightly tap / point at the hovering floating soundwave decode screen beside her. Head tilted cutely, beaming up at the viewer.',
      '9. PROP — FLOATING SOUNDWAVE DECODE SCREEN, sharp precision instrument, de-hazed: a slim solid dark-titanium rectangular panel floating beside her raised left hand, slightly tilted in perspective, with thick warm-brass corner caps, brass rivets and a thin brass inner bezel. Its flat, clean, frosted translucent pale-cyan-white screen displays crisp flat-color instrumentation: several horizontal waveform channels with bold warm-gold sine-wave bursts, clean cyan equalizer bar columns of varying heights, thin cyan grid ticks and a small gold star marker. Sharp-edged graphic bars, vivid gold and teal-cyan, like a precise flat-cel electronic instrument — no fog, no cloudiness, no blur, no readable text.',
      'The whole figure is rendered in the same bold-ink, juicy saturated flat-cel official Blue Archive master style as a 4K key visual; wholesome, age-appropriate, modest outfit.'
    ].join(' ')
  }
};

function buildPrompt(key) {
  const h = HEROES[key];
  return (STYLE_DNA + ' ' + COMMON + ' ' + h.prompt + EXTRA).replace(/\s+/g, ' ').trim();
}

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
  const okSig = sig === '89504e470d0a1a0a';
  if (!okSig) return { png: false, sig };
  const w = buf.readUInt32BE(16), h = buf.readUInt32BE(20);
  const bitDepth = buf[24], colorType = buf[25];
  return { png: true, w, h, bitDepth, colorType, rgba: colorType === 6 };
}

async function runKey(key) {
  const h = HEROES[key];
  const refAbs = path.resolve(h.ref);
  const outAbs = path.resolve(h.out);
  // Hard guard rails: own V1 only, single reference, never Zhou Heng.
  if (!/_base_v1\.png$/.test(refAbs)) throw new Error('ref must be own *_base_v1.png: ' + refAbs);
  if (!refAbs.includes(h.id)) throw new Error('ref id mismatch: ' + refAbs);
  if (/zhouheng/i.test(refAbs) || /zhouheng/i.test(path.basename(refAbs))) throw new Error('FORBIDDEN reference: ' + refAbs);
  if (!fs.existsSync(refAbs)) throw new Error('ref missing: ' + refAbs);
  fs.mkdirSync(path.dirname(outAbs), { recursive: true });

  const prompt = buildPrompt(key);
  const ts = new Date().toISOString().replace(/[:.]/g, '-');
  const t0 = Date.now();
  const form = new FormData();
  form.append('model', MODEL);
  form.append('size', SIZE);
  form.append('quality', QUALITY);
  form.append('background', BACKGROUND);
  // EXACTLY ONE image[] slot: this character's own V1 master only.
  const refBytes = fs.readFileSync(refAbs);
  form.append('image[]', new Blob([refBytes], { type: 'image/png' }), path.basename(refAbs));
  form.append('prompt', prompt);

  const res = await fetch(BASE_URL + '/images/edits', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + API_KEY },
    body: form
  });
  if (!res.ok) throw new Error(key + ' HTTP ' + res.status + ': ' + (await res.text()).slice(0, 800));
  const data = await res.json();
  if (!data || !Array.isArray(data.data) || !data.data.length) throw new Error(key + ' unexpected response: ' + JSON.stringify(data).slice(0, 500));
  const buf = await resolveBuffer(data.data[0]);
  const info = pngInfo(buf);
  if (!info.png) throw new Error(key + ' response is not a PNG: ' + JSON.stringify(info));

  // Archive every attempt (never lose an earlier roll).
  const archive = path.join(WORK_DIR, h.id + '_base_v5_' + ts + '.png');
  fs.writeFileSync(archive, buf);
  if (fs.existsSync(outAbs)) {
    const prev = path.join(WORK_DIR, h.id + '_base_v5_replaced_' + ts + '.png');
    fs.copyFileSync(outAbs, prev);
  }
  fs.writeFileSync(outAbs, buf);
  // Also keep the exact prompt used for this attempt.
  fs.writeFileSync(path.join(WORK_DIR, h.id + '_base_v5_' + ts + '.prompt.txt'), prompt);
  const secs = ((Date.now() - t0) / 1000).toFixed(1);
  console.log('[Done] ' + key + ' ' + h.id + ' -> ' + info.w + 'x' + info.h + ' bitDepth=' + info.bitDepth + ' colorType=' + info.colorType + ' (rgba=' + info.rgba + ') bytes=' + buf.length + ' in ' + secs + 's -> ' + outAbs);
  return { key, id: h.id, ok: true, w: info.w, h: info.h, bitDepth: info.bitDepth, colorType: info.colorType, rgba: info.rgba, bytes: buf.length, secs: Number(secs), path: outAbs, archive, ref: refAbs, refBytes: refBytes.length, imageSlots: 1, ts };
}

const args = process.argv.slice(2).filter(a => !a.startsWith('--'));
const keys = args.length ? args : Object.keys(HEROES);
for (const k of keys) if (!HEROES[k]) { console.error('unknown key ' + k); process.exit(2); }
const queue = keys.slice();
const results = [];
async function worker(wid) {
  while (queue.length) {
    const k = queue.shift();
    try { const r = await runKey(k); r.wid = wid; results.push(r); }
    catch (e) { console.error('[FAIL] ' + k + ' ' + (e && e.stack || e)); results.push({ key: k, ok: false, error: String(e && e.message || e), wid }); }
  }
}
await Promise.all(Array.from({ length: Math.min(2, keys.length) }, (_, i) => worker(i)));
results.sort((a, b) => String(a.key).localeCompare(String(b.key)));
const logFile = path.join(WORK_DIR, 'results_v5_gamma_' + keys.join('_') + '.json');
fs.writeFileSync(logFile, JSON.stringify({ at: new Date().toISOString(), model: MODEL, size: SIZE, quality: QUALITY, background: BACKGROUND, results }, null, 2));
console.log('ALL DONE ' + JSON.stringify(results, null, 2));
if (results.some(r => !r.ok)) process.exitCode = 1;
