// V5 re-roll (second and final attempt) — artist-beta (02 Lu Wei / 03 Jiang Lan)
// First attempts are archived in work/v5_beta/*_base_v5_2026-12-21T16-16-47*.png
// and are automatically copied to *_replaced_<ts>.png before overwrite.
//
// HARD RULE: every request carries EXACTLY ONE image[] slot = that character's own V1 master.
// Zhou Heng's image is NEVER sent to the API; his style is steered by prompt text only.
//
// Usage:
//   $env:OPENAI_API_KEY="..."; node scripts/gen_v5_beta_reroll.mjs 02 03
// Output:
//   public/assets/characters/v2_candidates/02_luwei/02_luwei_base_v5.png
//   public/assets/characters/v2_candidates/03_jianglan/03_jianglan_base_v5.png

import fs from 'node:fs';
import path from 'node:path';

const API_KEY = process.env.OPENAI_API_KEY;
if (!API_KEY) { console.error('OPENAI_API_KEY missing in env'); process.exit(2); }
const BASE_URL = process.env.OPENAI_BASE_URL || 'https://newapi.wr.wstudio.work/v1';
const MODEL = 'gpt-image-2.6-sunburst';
const SIZE = '2730x4096';
const QUALITY = 'high';
const BACKGROUND = 'transparent';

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
  '1girl, solo, exactly ONE single full-body character standing head to toe, centered, with generous even empty transparent margins above the top of her hair/ahoge and below her shoes.',
  'Image 1 is the ONLY reference image and it is the earlier V1 master illustration of THIS EXACT SAME GIRL. Use Image 1 ONLY for her identity: face shape, eye color family, hairstyle, hair color, head-to-body ratio, body proportions, outfit framework and palette. She must be recognizably the same heroine as Image 1.',
  'CRITICAL — DO NOT COPY THE RENDERING FINISH OF IMAGE 1. Image 1 is a soft, thin-lined, slightly hazy, low-contrast older draft. REDRAW the entire illustration from scratch as a pristine modern 4K official Blue Archive key-visual character sprite.',
  'INK: every outline is a confident, thick, smooth, warm dark chocolate-brown (#3B2A24) brush-pen stroke — bold heavy ink on every outer silhouette, jaw, ear, hair mass, collar, jacket edge, pleat, finger, shoe and prop; slightly lighter but still firm warm brown ink on inner folds and details. NO thin grey sketch lines, NO blue-grey or navy outlines, NO blurry edges, NO spindly hairlines.',
  'COLOR: 100% flat cel paint. Each region is clean solid saturated color; shadows are single crisp hard-edged shapes in a clearly separated hue: porcelain skin with one flat warm-peach shadow tone and tiny crisp pink cheek blush strokes; white cloth as pure bright white with hard crisp pale lavender-blue shadow shapes; dark cloth as rich deep cool charcoal-graphite with clean highlights; hair as flat saturated masses with ONE crisp geometric bright highlight band. ZERO airbrush, ZERO soft gradients, ZERO painterly texture, ZERO glow haze, ZERO fog.',
  'FINISH: razor-crisp vector-like edges, clean graphic shapes, vivid high-key daylight contrast, juicy and luminous — clearly crisper, cleaner, brighter, more saturated and more expensive-looking than Image 1 at first glance, like a freshly inked official 4K Blue Archive master.',
  'Hands anatomically correct: exactly five clean, well-formed, clearly separated fingers on each hand (thumb visibly correct), natural wrist joints, no fused, missing or extra fingers. No extra limbs. No second character. No text anywhere except the chest badge lettering specified below. No watermark, no signature, no frame, no border.'
].join(' ');

const HEROES = {
  '02': {
    id: '02_luwei', tag: 'luwei',
    ref: 'public/assets/characters/v2_candidates/02_luwei/02_luwei_base_v1.png',
    out: 'public/assets/characters/v2_candidates/02_luwei/02_luwei_base_v5.png',
    prompt: [
      'V5 MASTERPIECE UPGRADE of Lu Wei (ZS-02), 166cm lean, tall, cool, composed, intellectually elegant senior mathematics / geometry & structure analyst.',
      'IDENTITY & BODY LOCK: keep the exact V1 refined slightly narrow oval adult face with clean jawline and softly pointed chin; keep the exact V1 lean tall elegant proportions and long slim legs (about 6.3-6.6 head-heights, same head size relative to the body as Image 1 — NOT a round baby face, NOT chibi, NOT loli, never puffy-cheeked or childish). Her V1 deep indigo chin-length bob, white cropped jacket, dark high-neck, pleated skirt, black tights, low-top sneakers and floating icosahedron all stay.',
      '1. FACE, GAZE & EXPRESSION — COOL, BRIGHT, ALIVE, QUIETLY AMUSED (highest priority): Her head is gracefully tilted a little to one side (a small elegant cock of the head). She gives the viewer a cool, SIDEWAYS, slightly upward glance from under her lashes — sharp, appraising, quietly entertained, as if she just noticed a clever trick in your proof. One eyebrow (the one on viewer-left) is subtly arched a little higher in a fine, intelligent curve; the other stays level. Her cool almond eyes are bright, lucid, wide-awake and sparkling with wit — NOT sleepy, NOT droopy, NOT blank, NOT dull. Her lips stay closed but curl up gently at the corners into a very faint, restrained, self-assured little smile with a hint of playful intellectual mischief. Composed, clever, elegant and full of quiet life — never a wooden mannequin, never gloomy, never stern. NOT a toothy grin, NOT an open mouth.',
      '2. EYES — ULTRAMARINE ORBIT-RING PUPILS, bold and clearly visible: Cool, slightly narrow bright almond Blue Archive anime eyes with bold, thick warm dark-brown upper eyelashes and crisp outer lashes. The iris is flat-graphic and generously large: a deep ink-navy upper iris sharply separated from a vivid saturated luminous ULTRAMARINE-BLUE (#2F6BFF) lower iris crescent. RIGHT AT THE CENTER OF EACH IRIS, clearly readable even at full-body view: a luminous ultramarine-blue ELLIPTICAL ORBIT RING — a thin, crisp, bright blue oval outline encircling the dark pupil, slightly tilted like a protractor arc — with ONE tiny pure-white four-point star dot sitting on the upper-right of the ring. Add a crisp pure-white square catchlight and a small round sparkle. Draw the orbit ring and star dot boldly and clearly in BOTH eyes. A very faint, delicate warm peach-pink blush on her porcelain cheeks.',
      '3. HAIR & HAIRPIN — keep the V1 deep indigo bob: Neat, straight, ink-indigo-blue-black CHIN-LENGTH BOB with blunt straight bangs slightly parted, large clean chunky flat anime hair shapes, sharp razor tips, and one bright saturated cobalt-blue glossy highlight band across the crown. ALL outer hair (crown, bangs, side locks and every outer tip) is 100% pure deep indigo-navy; ONLY the recessed inner underside of the back hair tucked behind her ears and beside her neck is flat luminous ultramarine blue (#2F6BFF), hard-edge separated by dark ink lines — a two-sided inner layer, NOT ombre, NOT outer blue dye. One small perky ahoge springs from the crown. On her right temple (viewer-left): her small warm-brass geometric hairpin, drawn clean and recognizable as a tiny drafting-compass / set-square triangle ornament in polished brass with a thin ultramarine inlay — crisp, deliberate, not a scribble.',
      '4. UPPER OUTFIT — cloud-white cropped engineering jacket, crisply upgraded: Keep the V1 silhouette: fitted CROPPED CLOUD-WHITE STAND-COLLAR ENGINEERING JACKET ending at the waist, luminous pure bright white with hard-edged pale lavender-blue cel shadows; sleeves rolled up to mid-forearm revealing vivid saturated ULTRAMARINE-blue inner cuffs lined with thin warm-brass trim. Crisp vivid ultramarine-blue piping traces the stand collar and front placket, and clean sharp geometric panel lines (ultramarine-blue and thin brass) articulate the shoulder seams and chest seams like precision blueprint tailoring; tiny warm-brass ruler tick marks and brass rivets accent the cuffs and shoulder yoke. Underneath: fitted DARK CHARCOAL-GRAPHITE high-neck stretch tech turtleneck (deep clean cool charcoal, never muddy). On her left chest at viewer-right, hanging straight over the edge of the white jacket: ' + 'a crisp vertical rectangular ZHISTAR ID badge, slightly larger and flatter than in Image 1, with thin dark outline and brass clip. TOP bar: deep navy-indigo with ONE simple solid warm-gold five-pointed star only. MIDDLE: pure clean white rectangle with two lines of clean, bold, black sans-serif capital lettering in sharp focus: line 1 spells exactly "ZHISTAR" — seven letters, Z H I S T A R — and line 2 spells exactly "ZS-02" — Z S hyphen zero two. BOTTOM bar: solid vivid saturated ultramarine blue (#2F6BFF). The lettering is crisp vector-like print, upright, perfectly spelled, generous letter height, zero garbling, zero extra symbols.',
      '5. WAIST, SKIRT & HOLSTER: Sleek dark-titanium high-waist belt with warm-brass square buckle and thin ultramarine accent. On her right hip (viewer-left), clearly visible: a compact dark-titanium and stitched-charcoal-leather FOLDED-RULER HOLSTER / sheath charm hanging from the belt, with brass rivets, a brass ruler-scale tip poking out, and a small hanging brass ruler-tick pendant. High-waisted dark graphite-charcoal pleated mini skirt with crisp thick ink pleat lines, clean layered pleats, bright saturated ULTRAMARINE pleated inner insert peeking out on viewer-left, thin ultramarine geometric line along the waistband, and a row of warm-brass vertical RULER TICK MARKS of varying lengths along the hem like a measuring scale. Same length and silhouette as V1.',
      '6. SIGNATURE PROP — OPENED DARK-TITANIUM TWO-ARM FOLDING GEOMETRY RULER WITH BIG BRASS PROTRACTOR HINGE (the star upgrade; draw its geometry exactly as described): In her RIGHT HAND, raised at the viewer-right side of her chest, she holds her folding geometry ruler OPENED INTO A CLEAR V SHAPE, like an opened pair of drafting dividers. As seen on screen: the hinge is the VERTEX, held at her right hand beside her chest (viewer-right of her body, around shoulder height); from that vertex the UPPER ARM extends straight diagonally UP and to the viewer-RIGHT (about 30 degrees above horizontal), and the LOWER ARM extends straight to the viewer-RIGHT and slightly DOWN (about 15 degrees below horizontal). The two arms open outward toward the right side of the picture like an open "<" / an open pair of scissors, forming a crisp ACUTE angle of about 45-50 degrees between them. BOTH arms are fully drawn, straight, rigid flat bars of similar length (each about 1.3 times her forearm), both tips fully visible in the empty transparent space to the right of her body; neither arm crosses her face or chest. AT THE VERTEX: a BIG, prominent, flat round polished WARM-BRASS PROTRACTOR DIAL, about the size of her palm and facing the viewer: thick warm-brass ring engraved with clear degree tick marks all around its rim, a dark round center pivot screw, crisp bright highlights. It is a protractor dial, NOT a clock and NOT a watch. The two arms are deep neutral GUNMETAL-TITANIUM dark grey (NOT blue): flat beveled rectangular bars inlaid along their faces with rows of bright LUMINOUS ULTRAMARINE-BLUE RULER GRADUATION TICKS and tiny glowing blue ruler numerals, with warm-brass end caps, small round calibration holes and clean metallic edge highlights. Her right hand lightly holds the lower arm just beside the brass hinge: pale slender hand, five anatomically correct fingers and thumb clearly drawn, elegant natural grip.',
      '7. FLOATING ICOSAHEDRON: Hovering in mid-air just above and to the viewer-right of her head, clearly separated from the ruler: a crisp perfect regular ICOSAHEDRON wireframe made of thin, straight, solid luminous ultramarine-blue lines linking small polished warm-brass vertex beads, clean sharp geometric triangular facets, subtle tidy glow, zero mist, zero sketchy scribbles.',
      '8. LOWER BODY: Opaque flat matte charcoal-black tights (rich deep cool charcoal with clean crisp cool highlights, never dusty grey) over her long slim legs. On her left outer thigh (viewer-right): dark-titanium elastic garter strap with warm-brass square buckle, thin ultramarine accent line and a tiny dangling warm-brass ruler-tick charm. Cloud-white low-top technical sneakers with saturated ultramarine side stripes and heel panels, dark-titanium toe caps, warm-brass lace aglets and small brass side buckles, crisp charcoal soles — V1 shoes redrawn clean, bold and sharp.',
      '9. POSE — LIVING, BREATHING, EFFORTLESS: Full-body standing, weight rested naturally on her back leg, hip shifted slightly out into a relaxed subtle S-curve; torso turned a little three-quarter toward viewer; her left hand (viewer-right? no — her left hand rests at her hip side) tucked casually into her skirt pocket at viewer-left, elbow relaxed; her right hand raised holding the opened brass-hinged folding geometry ruler out to viewer-right. Shoulders relaxed, one slightly lower; head gently cocked with that cool sideways appraising glance and faint raised-brow smile. Cool, clever, alive, elegant — never a stiff straight-on mannequin.',
      'PALETTE: pure cloud-white, vivid saturated ULTRAMARINE blue (#2F6BFF), rich deep cool charcoal-graphite, polished warm brass. Bright high-key clean daylight contrast, crisp hard-edge cel shading, zero dusty haze. The whole figure is rendered in the bold-ink, juicy saturated flat-cel official Blue Archive master style of a 4K key visual; tasteful, modest, sophisticated outfit.'
    ].join(' ')
  },
  '03': {
    id: '03_jianglan', tag: 'jianglan',
    ref: 'public/assets/characters/v2_candidates/03_jianglan/03_jianglan_base_v1.png',
    out: 'public/assets/characters/v2_candidates/03_jianglan/03_jianglan_base_v5.png',
    prompt: [
      'V5 MASTERPIECE UPGRADE of Jiang Lan (ZS-07), 165cm tall healthy athletic sunlit high-school senior heroine, planet landform & weather surveyor — the warmest, sunniest, most welcoming big-sister of the team.',
      'IDENTITY & BODY LOCK: keep the exact V1 healthy athletic young-woman proportions, bright round-oval face with soft cheeks, and tall fit graceful figure (same head-to-body ratio as Image 1). Sunny, healthy, charming big-sister. Her high voluminous light chestnut-brown wavy high ponytail, cloud-white fitted long-sleeve top, charcoal cropped survey jacket with emerald lining, dark high-waist athletic shorts, emerald pleated hip overlay, thigh strap, white-green socks, charcoal high-top boots and raised contour-globe planet instrument all stay, upgraded only as specified below.',
      '1. FACE, GAZE & EXPRESSION — RADIANT, HEALING, ASUNASONA SUNSHINE (highest priority; push it all the way): Keep her V1 healthy sunny face, and transform her mild V1 smile into an OVERFLOWING, sun-bright, heart-melting, big-dog-friendly GENKI big-sister smile like Ichinose Asuna from Blue Archive — pure sunshine with zero shadow of gloom. Her mouth opens WIDE in a big, radiant, laughing open-mouth GRIN: mouth corners pushed high, a clean row of bright white upper teeth clearly shown, warm pink mouth inside, lifted cheeks. Her big, round, upturned emerald eyes are wide and sparkling with joy, their lower lids gently lifted into a happy smiling crescent, outer eye corners accented with tiny crisp white-gold four-point star sparkles and a couple of small bright catchlights. Her thick warm-brown eyebrows are raised high and happily arched. Her head tilts charmingly toward viewer-left, leaning a little toward the viewer with warm, open, direct, friendly eye contact. A vivid healthy rosy-peach blush glows on both cheeks, with three tiny diagonal blush strokes on each cheek. She radiates candid, sunny, healing, energetic, approachable big-sister charm — beaming, bubbly, full of life. NOT a small timid smile, NOT polite, NOT cool, NOT stiff.',
      '2. EYES — VERDANT CONTOUR PUPILS, bold and clearly visible: Big bright flat-graphic Blue Archive anime eyes with slightly upturned outer corners, bold thick warm dark-brown upper eyelashes and crisp outer lashes. A deep forest-teal upper iris sharply separated from a luminous, saturated EMERALD-GREEN (#1FCB7A) lower iris. Across the lower half of EACH iris draw THREE fine, crisp, clearly visible concentric contour-line arcs in bright light mint-emerald — like topographic elevation lines on a map — centered on the pupil. A warm-white sun-like central star catchlight, plus bright pure-white catchlights. The three contour arcs must be sharply readable.',
      '3. HAIR & HEADBAND — keep the V1 high ponytail, make it bouncy and lush: Long, voluminous LIGHT CHESTNUT-BROWN big wavy hair gathered into a HIGH, high-sprung, bouffant PONYTAIL tied at the top-back of her crown, cascading down in huge glossy bouncy S-wave curls to her waist; soft airy bangs and wispy side locks frame her cheeks. Outer hair is a warm saturated light chestnut-caramel brown with bright golden-caramel glossy highlight bands and crisp razor-sharp curling anime tips, drawn as big chunky flat shapes. ONLY the recessed inner underside layers within the ponytail waves and the hair tucked behind her ears show a hard-edged flat luminous EMERALD-GREEN inner layer, cleanly separated by dark ink lines (a two-sided inner layer, NOT ombre, NOT a gradient, no green on outer surfaces). At the ponytail base: a wide polished warm-brass latitude-longitude cuff ring engraved with a crisp lat-long grid and a small warm-brass four-point compass star ornament. One big springy curved ahoge loops up from her crown.',
      '4. UPPER OUTFIT — cloud-white fitted base + upgraded outdoor star-survey techwear jacket: Underneath, the V1 CLOUD-WHITE high-elastic form-fitting matte long-sleeve STAND-COLLAR base top with a thin vivid emerald-green chevron seam across the chest and thumbhole cuffs, drawn pure bright white with hard lavender-blue cel shadows. Over it, open: the V1 CROPPED CHARCOAL-GRAPHITE SURVEY FIELD JACKET ending at the ribcage, now richer deeper clean saturated slate-charcoal with crisp cool highlights; its wide turned-out high collar / lapel lining is VIVID, BRIGHT, JUICY SATURATED EMERALD GREEN (#16C784) — fresh luminous emerald, never dull grey-green; its sleeves end above the elbow with wide rolled cuffs flashing the same bright emerald lining. UPGRADES: two crisp padded three-dimensional UTILITY CHEST POCKETS with flaps and a row of shiny round WARM-BRASS SNAP BUTTONS; more round brass snap buttons down the front placket; thin bright emerald piping along the jacket edges and hem; tiny brass ruler tick marks at the hem; on her right shoulder (viewer-left) a polished, clearly readable round WARM-BRASS COMPASS BADGE — a brass ring patch with an embossed eight-point compass rose and fine degree ticks. Slim dark fingerless survey gloves on both hands, as in V1.',
      '5. CHEST BADGE — crisp and perfectly legible (must be FIXED from the V1 misspelling): hanging at the center of her chest from the V1 thin emerald lanyard around her neck, a crisp vertical rectangular ZHISTAR ID badge, slightly larger and flatter than in Image 1, with thin dark outline. TOP bar: deep navy-indigo with ONE simple solid warm-gold five-pointed star only. MIDDLE: pure clean white rectangle with two lines of clean, bold, black sans-serif capital lettering in sharp focus: line 1 spells exactly "ZHISTAR" — seven letters, Z H I S T A R (it is Z-H-I, absolutely NOT "ZWISTAR") — and line 2 spells exactly "ZS-07" — Z S hyphen zero seven. BOTTOM bar: solid vivid emerald green (#1FCB7A). The lettering is crisp vector-like print, upright, straight, perfectly spelled, generous letter height, zero garbling, zero extra symbols.',
      '6. WAIST, DOUBLE-ROW QUICK-RELEASE BELT & INSTRUMENTS: At her waist a sturdy dark-titanium DOUBLE-ROW QUICK-RELEASE SURVEY BELT: two parallel rows of deep charcoal webbing with emerald stitching, warm-brass ladder buckles, brass grommets and two clearly visible quick-release brass side-release clasps at the front. Hanging from the belt on the viewer-right hip: a refined compact round WARM-BRASS COMPASS BOX with hinged lid engraved with a compass rose, next to a round warm-brass ALTIMETER charm with a crisp white dial, fine black tick marks and a red needle. On the viewer-left hip: a compact dark-titanium contour-map card case with emerald trim. High-waisted dark charcoal-graphite athletic shorts with crisp flat cel folds, bright emerald trim stripes and a small warm-brass clasp — same shape and length as V1.',
      '7. PLEATED OVERLAY & THIGH RIG: On her hip at viewer-left, as in V1, a VIVID SATURATED EMERALD-GREEN pleated overlay panel peeks out from under the shorts hem, its sharp pleats crisply inked and bouncing outward. On her thigh at viewer-right, as in V1: dark-titanium elastic SURVEY THIGH STRAP with a warm-brass rectangular buckle, and a small refined warm-brass cylindrical instrument charm clipped on the outer side beside a small dark pouch — crisp brass highlights.',
      '8. SIGNATURE PROP — LATITUDE-LONGITUDE CONTOUR PLANET INSTRUMENT, bigger, brighter, sharper: Held aloft just above her upturned open LEFT PALM on the viewer-right side at shoulder-to-head height. A solid round dark-titanium outer cage with engraved latitude-longitude tick marks, enclosed by a thick polished warm-brass MERIDIAN RING with fine degree ticks and a small warm-brass weather ring, topped by a tiny warm-brass four-point pole-star finial. Inside: a luminous, saturated EMERALD-GREEN translucent-looking planet sphere filled with crisp, bright, clearly visible flat topographic contour ring lines swirling across it, with clean glassy highlights. Crisp solid frame, restrained clean glow, zero mist, zero fog, zero blur. Her gloved left fingers are delicately splayed beneath the globe, five clearly drawn fingers.',
      '9. LOWER BODY — bright emerald accents: CLOUD-WHITE mid-calf crew socks with twin vivid emerald-green stripes at the top and fine warm-brass vertical scale ticks on the outer calves. CHUNKY CHARCOAL-GRAPHITE HIGH-TOP SURVEY BOOTS with double warm-brass buckles, dark straps, polished warm-brass eyelets, VIVID SATURATED EMERALD-GREEN heel guard panels and bright juicy emerald-green rubber treads on the thick lugged soles — the green on the boots must read as fresh bright emerald matching her jacket lining, never grey or olive. Same boot design as V1, redrawn bold and glossy.',
      '10. POSE — buoyant, bouncy, cheerful big-sister energy: Full-body standing, head to toe. Keep the V1 stance — her right hand (viewer-left) planted on her hip with elbow out, left arm raised to the side holding the planet instrument above her open palm — but make it lighter, livelier and springier: her hip pops to one side in a lively S-curve, torso leaning slightly forward toward the viewer, shoulders relaxed and slightly tilted, head tilted toward her raised globe at a warm inviting angle, one knee softly bent with that heel just barely lifted as if she is happily stepping forward to greet you; her huge ponytail, ahoge and the cropped jacket hem sway and bounce outward with airy motion, a few curls trailing. Buoyant, bouncy, radiant, full of genki charm — never stiff, never planted like a mannequin.',
      'PALETTE: pure cloud-white, rich clean deep charcoal-graphite, VIVID fresh saturated EMERALD GREEN (#1FCB7A / #16C784) on the jacket lining and collar, socks stripes, boot heels, pleated overlay and eyes; polished warm-brass hardware; bright sunlit porcelain skin with warm peach cel shadows. Cheerful high-key daylight, zero dusty grey veil, zero muddiness. The whole figure is rendered in the bold-ink, juicy saturated flat-cel official Blue Archive master style of a 4K key visual; wholesome, sporty, tasteful outfit.'
    ].join(' ')
  }
};

function buildPrompt(key) {
  const h = HEROES[key];
  return (STYLE_DNA + ' ' + COMMON + ' ' + h.prompt).replace(/\s+/g, ' ').trim();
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
  const refSha = (await import('node:crypto')).createHash('sha256').update(refBytes).digest('hex');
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
  const archive = path.join(WORK_DIR, h.id + '_base_v5_reroll_' + ts + '.png');
  fs.writeFileSync(archive, buf);
  if (fs.existsSync(outAbs)) {
    const prev = path.join(WORK_DIR, h.id + '_base_v5_replaced_' + ts + '.png');
    fs.copyFileSync(outAbs, prev);
  }
  fs.writeFileSync(outAbs, buf);
  fs.writeFileSync(path.join(WORK_DIR, h.id + '_base_v5_reroll_' + ts + '.prompt.txt'), prompt);
  const secs = ((Date.now() - t0) / 1000).toFixed(1);
  console.log('[Done] ' + key + ' ' + h.id + ' -> ' + info.w + 'x' + info.h + ' bitDepth=' + info.bitDepth + ' colorType=' + info.colorType + ' (rgba=' + info.rgba + ') bytes=' + buf.length + ' in ' + secs + 's -> ' + outAbs);
  return { key, id: h.id, ok: true, w: info.w, h: info.h, bitDepth: info.bitDepth, colorType: info.colorType, rgba: info.rgba, bytes: buf.length, secs: Number(secs), path: outAbs, archive, ref: refAbs, refBytes: refBytes.length, refSha256: refSha, imageSlots: 1, ts };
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
const logFile = path.join(WORK_DIR, 'results_v5_beta_reroll_' + keys.join('_') + '_' + Date.now() + '.json');
fs.writeFileSync(logFile, JSON.stringify({ at: new Date().toISOString(), model: MODEL, size: SIZE, quality: QUALITY, background: BACKGROUND, results }, null, 2));
console.log('ALL DONE ' + JSON.stringify(results, null, 2));
if (results.some(r => !r.ok)) process.exitCode = 1;
