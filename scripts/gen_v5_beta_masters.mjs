// V5 4K transparent master generator — artist-beta (02 Lu Wei / 03 Jiang Lan)
// HARD RULE: every request carries EXACTLY ONE image[] slot = that character's own V1 master.
// Zhou Heng's image is NEVER sent to the API; his style is steered by prompt text only.
//
// Usage:
//   $env:OPENAI_API_KEY="..."; node scripts/gen_v5_beta_masters.mjs 02 03
//   (no args = both; optional env V5_EXTRA="extra prompt tail" appended for a targeted re-roll)
// Output:
//   public/assets/characters/v2_candidates/02_luwei/02_luwei_base_v5.png
//   public/assets/characters/v2_candidates/03_jianglan/03_jianglan_base_v5.png
// Attempt archive + result log: work/v5_beta/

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
const WORK_DIR = path.resolve('work/v5_beta');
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
  '1girl, solo, exactly ONE single full-body character standing head to toe, centered, with generous even empty margins above the ahoge/ponytail and below the shoes.',
  'Image 1 is the ONLY reference image and it is the V1 master illustration of THIS EXACT SAME GIRL.',
  'KEEP FROM IMAGE 1 (identity lock): her exact face shape and eye shape family, her head-to-body ratio and height impression, her hairstyle and hair color, her eye color family, her outfit framework, her props and her palette. The result must be recognizably the same heroine as Image 1, only elevated.',
  'CHANGE FROM IMAGE 1 (style upgrade): do NOT copy the soft, thin, greyish lineart or the muted/soft shading of Image 1. Completely REDRAW every silhouette, hair lock, eyelash, cloth seam, fold, finger, shoe and prop line at native 4K razor sharpness with BOLD warm dark-brown ink (#3B2A24) outlines and luminous, clean, saturated flat cel color exactly as specified in the STYLE DNA above.',
  'A completely flat, clean, bright, high-key official game sprite: crisp closed ink lines everywhere, hard-edged cel shadows only, zero grain, zero soft blur, zero fog.',
  'Hands anatomically correct: five clean, well-formed, clearly separated fingers on each hand, natural wrist joints, no fused or extra fingers. No extra limbs. No second character. No text anywhere except the chest badge lettering specified below. No watermark, no signature, no frame, no border.'
].join(' ');

const BADGE = (code, bottom) =>
  'a crisp vertical three-section ZHISTAR chest badge: a dark navy-indigo top bar with a warm-gold four-point star emblem, a pure-white middle section with razor-sharp, perfectly legible dark navy sans-serif lettering — line 1 spells exactly "ZHISTAR" (Z-H-I-S-T-A-R, seven letters), line 2 spells exactly "' + code + '" — and a ' + bottom + ' bottom bar. Every badge letter is clear, upright, correctly spelled, in sharp focus and large enough to read; NO garbled letters, NO extra letters, NO misspelling.';

const HEROES = {
  '02': {
    id: '02_luwei', tag: 'luwei',
    ref: 'public/assets/characters/v2_candidates/02_luwei/02_luwei_base_v1.png',
    out: 'public/assets/characters/v2_candidates/02_luwei/02_luwei_base_v5.png',
    prompt: [
      'COMPLETE 4K VECTOR-SHARP V5 UPGRADE of Lu Wei (ZS-02), 166cm lean, tall, cool, composed and intellectually elegant senior mathematics / geometry & structure analyst: a quiet genius who is sparing with her smiles and sharper than everyone else in the room.',
      'PROPORTION LOCK: keep her exact V1 lean tall elegant proportions and refined, slightly narrow oval adult face with clean jawline and softly pointed chin (about 6.3-6.6 head-heights, long slim legs, NOT a cute round child face, NOT chibi, NOT loli, never babyish, never puffy cheeks; her head stays the same size relative to her body as Image 1). She is a mature, poised, cool-eyed senior — ethereal, intellectual, slender.',
      '1. FACE, GAZE & EXPRESSION — COOL, ALIVE, QUIETLY AMUSED (highest priority, make it unmistakable at thumbnail size): Keep her V1 cold-cool refined beauty, but BANISH every trace of wooden stiffness, blankness or deadpan gloom. Her head is tilted a little to one side (a small graceful cock of the head), and she looks at the viewer with a SIDEWAYS, slightly upward GLANCE from under her lashes — an appraising, sharp, quietly entertained look, as if she just spotted a clever trick in your proof. Her eyebrows are asymmetrical: the eyebrow on the viewer-left is lightly raised in a fine, delicate, intelligent arch; the other sits level. Her cool almond eyes are bright, lucid, wide-awake and sparkling with wit — NOT sleepy, NOT droopy, NOT dull. Her lips are closed but softly curved up at the corners into a very faint, restrained, self-assured little smile with a touch of playful intellectual mischief. Composed, elegant, a little teasing, full of breathing life. NOT a toothy grin, NOT a wide open mouth, NOT a frown.',
      '2. EYES — ULTRAMARINE ORBIT-RING PUPILS, razor clear: Cool, slightly narrow almond Blue Archive anime eyes with bold thick clean warm dark-brown upper eyelashes and long outer lashes. Deep ink-navy upper iris cleanly separated from a bright saturated luminous ULTRAMARINE blue (#2F6BFF) lower iris crescent. RIGHT AT THE EXACT CENTER OF EACH PUPIL: a crisp thin, clearly visible, luminous ultramarine ELLIPTICAL ORBIT RING (a clean closed oval ring, slightly tilted like a protractor arc), and seated on that ring ONE tiny pure-white four-point star-dot; plus a crisp pure-white square catchlight and a smaller round sparkle. Both the orbit ring and the tiny white star dot must be sharply drawn, bright and readable in both eyes. A faint cool rosy-peach blush warms her porcelain cheeks, very restrained.',
      '3. HAIR & HAIRPIN — keep the V1 deep indigo bob: Neat, straight, ink-indigo-blue-black CHIN-LENGTH BOB with blunt straight bangs slightly parted to her right, clean chunky graphic hair masses, crisp sharp razor tips and a bright saturated cobalt-blue glossy highlight band across the crown. ALL outer hair surfaces (crown, bangs, side locks, every outer tip) stay 100% pure deep indigo-navy black; ONLY the recessed inner underside of the back hair tucked behind her ears beside her neck shows a hard-edged flat luminous ultramarine blue (#2F6BFF) inner layer, cleanly separated by dark ink lines — a two-sided inner layer, NOT ombre, NOT outer blue dye, NOT a gradient. A small perky thin ahoge springs up from the crown. On her right temple (viewer-left), clearly drawn and recognizable: her warm-brass geometric hairpin — a tiny drafting-compass with its round hinge and two slim legs, paired with a small cloud-white set-square triangle and a thin ultramarine inlay, crisp gold-brass and solid, not blurred into a blob.',
      '4. UPPER OUTFIT — cloud-white cropped engineering jacket, upgraded with crisp geometry: Keep the V1 silhouette: a fitted CROPPED CLOUD-WHITE STAND-COLLAR ENGINEERING JACKET ending at the waist, now in luminous pure clean white with crisp cool pale lavender-blue hard-edge cel shadows; the sleeves are rolled up to mid-forearm, their turned cuffs revealing a vivid saturated ULTRAMARINE blue inner lining trimmed with a thin warm-brass edge. Sharp crisp ultramarine-blue structural piping traces the stand collar and the front placket, and adds clean angular GEOMETRIC PANEL LINES across the shoulder seams and chest seams (like precision tailoring / blueprint seams), with tiny warm-brass ruler tick marks and brass rivets on the cuffs and shoulder yokes — bold, clean, intentional, not cluttered. Underneath: a fitted DARK CHARCOAL-GRAPHITE high-neck stretch tech turtleneck (rich clean deep cool charcoal, never dusty muddy brown). On her left chest (viewer-right of image): ' + BADGE('ZS-02', 'saturated ultramarine blue (#2F6BFF)') + ' The badge is crisp, flat, rectangular, hanging straight and large enough to read clearly.',
      '5. WAIST, BELT & SKIRT: A sleek dark-titanium high-waist belt with a warm-brass square buckle and thin ultramarine accent line. On her right hip (viewer-left): a compact, clearly readable folded-ruler HOLSTER / leather sheath charm with stitched edge, brass rivets, a ruler-shaped brass tip and a small strap loop — a refined draftsperson\'s tool pouch hanging from the belt. High-waisted dark graphite charcoal pleated mini skirt with crisp thick ink pleat lines, layered clean pleats and a bright saturated ULTRAMARINE pleated inner insert peeking out on viewer-left between the pleats; the waistband and pleats are accented with crisp thin ultramarine geometric structure lines, and the hem carries a row of warm-brass vertical RULER TICK MARKS of varying lengths like a measuring scale. Same skirt length and silhouette as V1.',
      '6. SIGNATURE PROP — DARK-TITANIUM TWO-SECTION FOLDING GEOMETRY RULER, the star prop of this upgrade: In her RIGHT HAND (viewer-left side) she gracefully holds up, at chest height beside her, an unmistakable folding GEOMETRY RULER / sector — TWO rigid flat dark-titanium ruler arms joined at ONE BIG, PROMINENT, ROUND WARM-BRASS 360-DEGREE PROTRACTOR DISC HINGE. The two arms are UNFOLDED into a crisp open V forming a sharp acute angle (about 55-65 degrees, razor-clean), like an opened drafting sector — NOT a single straight rod, NOT a collapsed stick, NOT a tablet, NOT a book. At the vertex where the two arms meet sits the large circular brass PROTRACTOR DIAL: a thick warm-brass ring with clear engraved degree tick marks all around its rim, engraved numerals of degrees, and a visible round center pivot screw/rivet; it faces the viewer and reads instantly as a brass protractor hinge. Each dark-titanium arm is a clean solid flat bar with a beveled edge, inlaid with bright LUMINOUS ULTRAMARINE GRADUATION LINES and crisp fine glowing blue scale tick marks along its entire length, a few small inlaid circular calibration holes and warm-brass end caps. Faint clean blue edge glow only, crisp and graphic, zero fog. Her right hand is elegant and anatomically correct, fingers lightly curled around one arm just below the hinge, thumb visible on the front, five slender fingers clearly drawn.',
      '7. FLOATING ICOSAHEDRON: Hovering in mid-air beside her head on the viewer-right side: a crisp, perfect regular ICOSAHEDRON wireframe made of thin solid luminous ULTRAMARINE blue lines connecting small warm-brass node beads at every vertex (about 12 brass beads), clean sharp geometric triangular facets, restrained clean blue glow, zero mist, zero haze. Solid, graphic, precise.',
      '8. LOWER BODY: Opaque flat matte charcoal-black tights (clean rich deep charcoal with crisp cool blue-lavender hard-edge cel highlights along the shins and thighs, never dusty grey), her same long slim elegant legs. On her left outer thigh (viewer-right): a dark-titanium elastic garter strap with a warm-brass square buckle now upgraded with a thin ultramarine line and a tiny hanging warm-brass ruler-tick pendant. Cloud-white low-top technical sneakers with saturated ultramarine side stripes and heel panels, dark-titanium toe caps, warm-brass lace aglets and small brass side buckles, crisp graphite-gray treaded soles — V1 shoe design redrawn clean and bold with flashes of vivid blue.',
      '9. POSE — LIVING, BREATHING, EFFORTLESS (de-stiffen the V1 stance): Full-body standing, weight resting naturally on her back leg with her hip shifted slightly out so the body flows in a subtle relaxed S-curve; torso turned a little three-quarter toward the viewer; her left hand (viewer-right) casually tucked into her skirt pocket with the elbow relaxed; her right hand raised holding the open brass-hinged folding geometry ruler beside her chest. Her shoulders are relaxed and one drops slightly; her head cocks slightly to one side with that cool sideways appraising glance and the faint raised-brow little smile. The floating ultramarine icosahedron wireframe hovers near her on the other side. Whole figure: cool, clever, alive, elegant — never a wooden straight-on mannequin.',
      'PALETTE: pure cloud-white, saturated vivid ULTRAMARINE blue (#2F6BFF) accents, rich deep cool charcoal-graphite, warm polished brass. High-key clean daylight contrast, crisp hard-edge two-tone cel shading, zero dusty haze.',
      'The whole figure is rendered in the same bold-ink, juicy saturated flat-cel official Blue Archive master style as a 4K key visual; tasteful, modest, sophisticated outfit.'
    ].join(' ')
  },
  '03': {
    id: '03_jianglan', tag: 'jianglan',
    ref: 'public/assets/characters/v2_candidates/03_jianglan/03_jianglan_base_v1.png',
    out: 'public/assets/characters/v2_candidates/03_jianglan/03_jianglan_base_v5.png',
    prompt: [
      'COMPLETE 4K VECTOR-SHARP V5 UPGRADE of Jiang Lan (ZS-07), 165cm tall healthy athletic sunlit high-school senior heroine, planet landform & weather surveyor — the warmest, sunniest, most welcoming big-sister of the team.',
      'PROPORTION LOCK: keep her exact V1 healthy athletic young-woman proportions, bright round-oval face with soft cheeks, and her tall, fit, graceful figure (about 6.0-6.3 head-heights, long athletic legs, same head-to-body ratio as Image 1). Sunny, healthy, charming big-sister — never gaunt, never chibi.',
      '1. FACE, GAZE & EXPRESSION — RADIANT, HEALING, ASUNASONA SUNSHINE (highest priority, make it unmistakable at thumbnail size): Keep her V1 healthy sunny face, but turn her mild V1 smile all the way up into an overflowing, bright, open, heart-melting, big-dog-friendly GENKI smile like Ichinose Asuna from Blue Archive: pure sunshine with zero trace of gloom. Her mouth opens wide in a big radiant toothy laugh-grin — mouth corners pushed high, a clean row of bright upper teeth clearly shown, cheerful lifted cheeks. Her big upturned eyes are wide, clear, sparkling and alive, their lower lids softly lifted in a joyful smiling crescent, outer corners crinkling with happiness and accented by tiny crisp star-shaped sparkle glints. Her eyebrows are thick, bright, raised and happily arched. Her head tilts cutely to one side, leaning slightly toward the viewer with warm, direct, friendly eye contact. A vivid healthy rosy-peach blush with two tiny energetic blush lines glows on both cheeks. She radiates approachable, candid, healing, energetic big-sister charm — beaming, bright, bubbly. NOT a timid small smile, NOT a polite closed mouth, NOT a cool smirk, NOT a blank face.',
      '2. EYES — VERDANT CONTOUR PUPILS, razor clear: Big bright crisp flat-graphic Blue Archive anime eyes with slightly upturned outer corners, bold thick clean warm dark-brown upper eyelashes. A deep forest-teal upper iris sharply separated from a luminous saturated EMERALD green (#1FCB7A) lower iris. Within the lower half of EACH iris run 3 clearly visible fine thin concentric CONTOUR LINE arcs, like topographic elevation lines glowing in bright light mint-emerald. A warm-white sun-like star catchlight sits at the center, plus crisp pure-white catchlights and small star sparkles at the corners.',
      '3. HAIR & HEADBAND — keep the V1 high ponytail: Long, lush, voluminous LIGHT CHESTNUT-BROWN big wavy hair gathered up into a HIGH, HIGH-SPRUNG, bouffant PONYTAIL tied at the top-back of her crown, cascading down in huge glossy bouncy S-wave curls to her waist; soft loose airy bangs and wispy side locks frame her face. Outer hair is pure warm light chestnut-brown with bright golden-caramel glossy highlight bands and crisp razor-sharp curling tips. ONLY the recessed inner underside layers within the ponytail waves and the hair tucked behind her ears show a hard-edged flat luminous EMERALD GREEN inner layer, cleanly separated by dark ink lines (a two-sided inner layer — NOT ombre, NOT a gradient, no green dye on outer surfaces). At the ponytail base: a wide polished warm-brass latitude-longitude cuff ring engraved with crisp latitude/longitude tick grid lines and a small warm-brass four-point compass star ornament. One big springy curved ahoge loops up from her crown. Draw the hair in big glossy chunky flat anime shapes.',
      '4. UPPER OUTFIT — cloud-white base + upgraded star-survey techwear jacket: Underneath, keep the V1 CLOUD-WHITE high-elastic form-fitting matte long-sleeve STAND-COLLAR base top with a thin vivid EMERALD green chevron seam across the chest and thumbhole cuffs covering her forearms to the wrists. Over it: the V1 CROPPED CHARCOAL-GRAPHITE SURVEY FIELD JACKET ending at the ribcage, worn open; now a richer, cleaner, deeper saturated slate-charcoal with crisp cool highlights, and its wide turned-out collar / lapel inner lining is a VIVID, BRIGHT, SATURATED EMERALD GREEN (fresh luminous emerald, NOT dull grey-green, NOT muddy). Jacket sleeves end above the elbow in wide folded cuffs that flash the same bright emerald lining. UPGRADES: crisp padded three-dimensional UTILITY CHEST POCKETS with flaps, visible polished warm-brass SNAP BUTTONS down the front edges and pocket flaps, crisp emerald piping along the jacket edges and hem, tiny warm-brass ruler tick marks at the hem; on her right shoulder (viewer-left) a clearly readable, refined round WARM-BRASS COMPASS BADGE patch — a brass ring with an embossed compass rose / eight-point star and fine degree ticks. Slim dark fingerless survey gloves on both hands (as in V1). Around her neck, as in V1: a thin emerald lanyard holding ' + BADGE('ZS-07', 'vivid emerald green (#1FCB7A)') + ' The badge hangs at the center of her chest against the white top, perfectly straight and sharply readable — line 1 is "ZHISTAR" with a Z-H-I, NEVER "ZWISTAR"; line 2 is "ZS-07".',
      '5. WAIST, DOUBLE-ROW QUICK-RELEASE BELT & INSTRUMENTS: At her waist a sturdy dark-titanium DOUBLE-ROW QUICK-RELEASE SURVEY BELT — two parallel rows of charcoal-olive webbing with emerald edge stitching, warm-brass ladder buckles, brass grommets and two visible quick-release brass clasps at the front. Hanging from the belt on the viewer-right hip: a refined, compact WARM-BRASS COMPASS BOX with a hinged lid and an engraved compass rose, and beside it a round warm-brass ALTIMETER charm with a crisp white dial, fine black tick marks and a red needle. On the viewer-left hip: a compact dark-titanium contour-map card case with emerald trim. Dark high-waisted athletic shorts with crisp clean flat cel folds, bright emerald trim stripes and a small brass clasp — same shape and length as V1.',
      '6. PLEATED OVERLAY & THIGH RIG: On her hip at viewer-left, as in V1, a VIVID SATURATED EMERALD-GREEN pleated overlay panel peeking from under the shorts hem, its sharp pleats crisply inked. On her thigh at viewer-right, as in V1: a dark-titanium elastic SURVEY THIGH STRAP with a warm-brass rectangular buckle and a small refined warm-brass cylindrical instrument charm clipped to the outer side, crisp highlights.',
      '7. SIGNATURE PROP — LATITUDE-LONGITUDE CONTOUR PLANET INSTRUMENT, sharper and more luminous: Held aloft just above her upturned LEFT PALM on the viewer-right side, at shoulder/head height: her signature planet instrument. A solid round dark-titanium outer cage with engraved latitude-longitude tick marks, a polished warm-brass MERIDIAN RING crossing it, a small warm-brass weather ring, and a tiny warm-brass four-point pole-star finial at the top. Inside: a luminous EMERALD-GREEN translucent-looking planet sphere filled with crisp, bright, clearly visible flat contour ring lines swirling like topographic maps, bright mint highlights. More saturated and refined than V1: crisp solid frame, crisp clean glass-like edge highlights, restrained clean glow, zero mist, zero fog, zero blur. Her gloved left fingers are delicately splayed under the globe, clearly drawn.',
      '8. LOWER BODY — bright emerald accents: CLOUD-WHITE mid-calf crew socks with twin vivid emerald-green stripes at the top and fine warm-brass vertical scale ticks on her outer calves. CHUNKY CHARCOAL-GRAPHITE HIGH-TOP SURVEY BOOTS with double warm-brass buckles, dark straps, polished warm-brass eyelets, vivid SATURATED EMERALD-GREEN heel guard panels and bright emerald-green rubber tread accents on the thick lugged soles — the green on the boots must read as fresh, bright, juicy emerald (NOT grey, NOT dull olive), matching her jacket lining. Same boot design as V1, redrawn bold and clean.',
      '9. POSE — light, buoyant, cheerful big-sister energy: Full-body standing, head to toe. Keep the V1 overall stance — her right hand (viewer-left) planted on her hip with the elbow out, left arm raised to the side holding the planet instrument above her open palm — but make it lighter, livelier and more springy: her hip pops to one side in a lively S-curve, torso leaning slightly forward toward viewer, shoulders relaxed and a little tilted, head tilted toward the raised globe side at a warm, inviting angle, one knee bent softly with that heel just barely lifted as if she is happily stepping forward to greet you; her huge ponytail, ahoge, and the cropped jacket hem sway and bounce outward with airy motion, a few curling locks trailing. Buoyant, bouncy, radiant, full of genki charm — never stiff, never planted like a mannequin.',
      'PALETTE: pure cloud-white, rich clean charcoal-graphite, VIVID fresh saturated emerald green (#1FCB7A) on the jacket lining, outer collar, socks stripes, boot heels, pleated overlay and eyes, plus polished warm-brass hardware and bright sunlit porcelain skin with warm peach shadows. Cheerful high-key daylight, zero dusty grey veil, zero muddiness.',
      'The whole figure is rendered in the same bold-ink, juicy saturated flat-cel official Blue Archive master style as a 4K key visual; wholesome, sporty, tasteful outfit.'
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
  if (!outAbs.startsWith(OUT_ROOT + path.sep) || !outAbs.endsWith(h.id + '_base_v5.png')) throw new Error('bad out path: ' + outAbs);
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
const logFile = path.join(WORK_DIR, 'results_v5_beta_' + keys.join('_') + '_' + Date.now() + '.json');
fs.writeFileSync(logFile, JSON.stringify({ at: new Date().toISOString(), model: MODEL, size: SIZE, quality: QUALITY, background: BACKGROUND, results }, null, 2));
console.log('ALL DONE ' + JSON.stringify(results, null, 2));
if (results.some(r => !r.ok)) process.exitCode = 1;
