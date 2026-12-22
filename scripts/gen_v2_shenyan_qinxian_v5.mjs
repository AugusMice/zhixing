import fs from 'node:fs';
import path from 'node:path';

// V5 refinement for 01 Shen Yan and 05 Qin Xian only.
// Each request carries exactly ONE reference image: that character's own V1 master.
// Usage:
//   $env:OPENAI_API_KEY="..."; node scripts/gen_v2_shenyan_qinxian_v5.mjs
//   $env:OPENAI_API_KEY="..."; node scripts/gen_v2_shenyan_qinxian_v5.mjs 01
//   $env:OPENAI_API_KEY="..."; node scripts/gen_v2_shenyan_qinxian_v5.mjs 05

const API_KEY = process.env.OPENAI_API_KEY;
const BASE_URL = (process.env.OPENAI_BASE_URL || 'https://newapi.wr.wstudio.work/v1').replace(/\/+$/, '');
const MODEL = 'gpt-image-2.6-sunburst';
const SIZE = '2730x4096';
const QUALITY = 'high';
const BACKGROUND = 'transparent';

if (!API_KEY) {
  console.error('OPENAI_API_KEY is not set in the process environment.');
  process.exit(1);
}

const STYLE_DNA = [
  'Official Blue Archive Live2D master character standing sprite, 1girl, solo, exactly ONE full-body character, 100% PURE FLAT 2D CEL SHADING.',
  'Bold, confident, uniform, crisp warm dark-brown ink outlines (#3B2A24) on every outer silhouette, hair lock, cloth seam, finger and prop (upgrade away from V1 thin/soft/greyish lines).',
  'Luminous pure flat high-saturation cel fills with crisp hard-edge 2-tone cel shadows (cool pale lavender-blue shadow on white fabrics, clean 1-tone peach shadow + delicate pink cheek blush on porcelain skin), bright cheerful high-key daylight contrast.',
  'ZERO painterly brushwork, ZERO soft airbrush gradients, ZERO muted dusty grey haze, ZERO mist/fog, ZERO sketchy or blurry edges, ZERO 3D/glossy rendering.',
  'NO halo, NO SCHALE text, NO ground shadow, NO frame, NO background scenery, NO second character, 100% transparent background, generous margins head to toe, whole figure and every prop fully inside the canvas.'
].join(' ');

const COMMON_HAND = [
  'Render hands and props with special care at native 4K: anatomically correct hands with exactly five distinct, naturally proportioned fingers, clean fingertips, correct thumb placement, no fused/missing/extra fingers, no broken wrists.',
  'All lettering must be clean, correctly oriented, correctly spelled and readable at full-body scale.'
].join(' ');

const HEROES = {
  '01': {
    id: '01_shenyan',
    ref: 'public/assets/characters/v2_candidates/01_shenyan/01_shenyan_base_v1.png',
    out: 'public/assets/characters/v2_candidates/01_shenyan/01_shenyan_base_v5.png',
    prompt: [
      'V5 REFINEMENT OF THE EXISTING V1 ILLUSTRATION — Shen Yan (ZS-01), Chinese-language senior scholar.',
      'Image 1 is the ONLY reference. It is the approved V1 master: use it as the exact identity, face, hairstyle, body-proportion, costume, prop, pose and composition blueprint. PRESERVE V1 95%+; this is a precision style-refresh, NOT a redesign, NOT a new pose, NOT a new art direction.',
      'ABSOLUTE PRESERVATION LOCK: Keep the exact same full-body standing composition and silhouette, same head position and slight tilt, same gaze direction toward the viewer, same mature gentle closed-mouth subtle smile, same 172cm tall elegant onee-san proportions of about 6.5-6.8 head-heights with a small refined head, long slender neck, long legs and graceful S-curve stance. Keep the elegant adult oval face shape, tapered chin, slender willow-leaf almond eyes of the SAME size and shape as V1, softly arched brows and warm composed onee-san aura. DO NOT enlarge the head or eyes, DO NOT round or shorten the face, DO NOT turn her into a cute baby-faced moe girl or loli, DO NOT change her into a wide-eyed round-faced style, DO NOT shorten her legs.',
      'HAIR — preserve V1 exactly: long sleek straight glossy ink-black hair cascading past the waist, parted as in V1, with the same sweep of long locks falling over and behind her shoulders. Keep the distinctive inner rose-pink (#DF8293) underlayer visible behind her left ear and along the inner back hair beside her neck (viewer-right); outer hair stays ink-black. Keep the same small warm-brass hairpin pair at the side of her head and the same single graceful curved ahoge at the crown. Draw the hair in clean graphic chunks with crisp warm-brown outlines, flat blue-black fills, a clean hard-edge cel shadow, and one restrained crisp cool highlight band; no wispy painterly strands.',
      'OUTFIT — preserve V1 exactly: fitted cloud-white Chinese stand-collar asymmetrical-placket inner blouse with crisp rose-pink piping down the diagonal closure and crisp rose cuff trim, tucked into a high-waisted charcoal-black long straight skirt. The skirt has the same high slit on her right leg exposing dark sheer tights and the dark thigh garter strap with small warm-brass buckle, with vivid rose-pink pleated inner lining visible inside the slit. Over it the same open-front mid-calf cool slate-gray tailored coat with broad draped sleeves, rose inner facing and subtle rose hem trim, drawn clean and crisp. Keep the black belt with warm-brass rectangular buckle and small dark pouch at her hip. Keep the same white matte low-heeled ankle boots with dark-titanium toe caps, warm-brass side buckles and slim rose heel stripe, black sheer tights throughout. Make white fabrics clean, luminous cool white with hard pale lavender-blue cel shadow; make the coat a clean cool graphite-slate with crisp hard cel shadows instead of muddy grey haze.',
      'LEFT ARM & TABLET — preserve V1 exactly: her left arm (viewer-right) cradles the slim dark-titanium Cinnabar Commentary annotation tablet against her left hip. Keep its solid dark bezel, warm-brass corner caps and frosted off-white screen with restrained flat rose-red / warm-gold seal marks, circles and annotation strokes (no paragraph text, no glow spill, no fog). Keep the hand and fingers holding the tablet clean and anatomically correct.',
      'RIGHT HAND & BRASS LIGHT-PEN — V1 pose corrected for visibility: keep her right arm (viewer-left) in the same raised, poised, graceful gesture near her shoulder/upper chest, but move the right hand and slender warm-brass optical light-pen just a few centimeters OUTWARD to the viewer-left, away from her collar and away from the black hair curtain, so the ENTIRE slim brass pen from its nib/tip to its capped end is unobstructed and clearly visible against empty transparent space, NOT buried in hair and NOT hidden behind the collar. All five slender fingers must be clearly visible and cleanly separated, delicately gripping the pen. The pen is a very slim elegant warm-brass wand/stylus with subtle geometric collar rings and a fine bright tip, held at a slight graceful diagonal. Do not put the hand in front of her face, do not alter the rest of her pose.',
      'EYES — V1 shape, V5 seal detail: keep the exact gentle mature almond eye shape, size, thick upper lashes and calm warm rose-crimson irises. In the exact center of EACH pupil, clearly draw a crisp, perfectly symmetric, slender upright vermilion-rose diamond seal crystal (#D96478) with a very thin warm-brass rim and one tiny crisp pure-white catchlight point; also keep clean bright pure-white catchlights so the eyes look clear and lively. The diamond must read as an intentional fine crystal seal inside the pupil, not a large star replacing the iris.',
      'CHEST BADGE — make V1 clearly legible: on her left chest (viewer-right), the same vertical three-section rectangular ZHISTAR ID badge with thin dark border and brass clip at the top. Top section: deep indigo-blue bar with one warm-gold star emblem. Middle section: pure white with two lines of crisp, sharp, correctly spelled dark navy-black lettering exactly "ZHISTAR" on line 1 and "ZS-01" on line 2. Bottom section: rose-pink bar with a fine gold-trimmed bottom edge. Keep the badge flat to the chest at a slight natural perspective, unobstructed by hair or arms, large enough to read, no gibberish glyphs.',
      'STYLE TARGET: same bold clean warm dark-brown line confidence and luminous flat cel clarity as a modern official Blue Archive 4K standing sprite, while keeping THIS character mature, tall, elegant and faithful to V1. Cleaner, firmer dark-brown/graphite outlines on silhouette, hair, seams and fingers; pure flat fills; crisp two-tone hard-edge shadows; brighter porcelain skin and white blouse; clean saturated rose accents. Not a different artist\'s redesign: exact V1 character, polished rendering.',
      COMMON_HAND
    ].join(' ')
  },
  '05': {
    id: '05_qinxian',
    ref: 'public/assets/characters/v2_candidates/05_qinxian/05_qinxian_base_v1.png',
    out: 'public/assets/characters/v2_candidates/05_qinxian/05_qinxian_base_v5.png',
    prompt: [
      'V5 REFINEMENT OF THE EXISTING V1 ILLUSTRATION — Qin Xian (ZS-04), petite junior-high physics dynamics specialist.',
      'Image 1 is the ONLY reference. It is the beloved approved V1 master: use it as the exact identity, expression, hairstyle, body-proportion, costume, prop, pose and composition blueprint. PRESERVE V1 95%+; this is a precision style-refresh, NOT a redesign, NOT a new pose, NOT a new outfit and NEVER change her expression.',
      'ABSOLUTE EXPRESSION LOCK — THE SOUL OF THIS CHARACTER: preserve V1\'s deadpan three-no expression with extreme fidelity: the same half-lidded, slightly droopy cool cyan eyes looking at the viewer, the same tiny closed mouth with a small pout (a delicate little downturned/neutral pout, cheeks relaxed), the same faint teasing sleepy deadpan charm. DO NOT make her smile, DO NOT open her mouth, DO NOT draw a smirk, tongue, grin, teeth or cheerful open mouth, DO NOT make her blush heavily, DO NOT widen her eyes into a lively genki look. Keep her exact small round childlike face shape and chin as V1. Her blank little pout and half-lidded stare must look identical to V1, only cleaner and clearer.',
      'ABSOLUTE PROPORTION & POSE LOCK: keep the exact same full-body standing pose, stance, weight shift, arm positions and silhouette as V1: petite 151cm junior-high build with the same large head-to-body ratio as V1, slender shoulders, short torso, slim long legs, full figure standing head to toe. Keep her right arm (viewer-left) raised gracefully with the elbow bent, palm turned upward and index/middle fingers delicately poised below the floating gyroscope, exactly as V1; keep her left hand (viewer-right) relaxed tucked at her skirt pocket/hip with its long white sleeve visible. DO NOT lengthen her torso, DO NOT make her adult or mature, DO NOT turn her into a tall slender onee-san, DO NOT change her relaxed hip posture.',
      'HAIR — preserve V1 exactly with one cleanup: pearl silver-white glossy chin-length bob with soft chunky tufts and parted bangs framing the face as in V1; a small high short side ponytail on her left side (viewer-right) tied at the crown. Keep the hard-edged flat cyan (#4EC9C2) inner-hair color visible behind the bob near her neck and inside the underside of the side ponytail; all outer hair remains pure pearl silver-white. Keep the exact warm-brass twin-ring gyroscope hair ornament at the side-ponytail base and the single thin vector-like ahoge curling up from the crown. REMOVE the extra small cyan rectangular hair clip beside her bangs on the viewer-right forehead completely — the hair there must be clean silver-white with NO cyan square/rectangular clip, NO extra hair accessory. Keep ONLY the warm-brass gyroscope ornament at the ponytail base. Render the silver hair with clean cool pale lavender-blue cel shadow, crisp warm-brown outlines and a crisp bright highlight band, not dull flat grey.',
      'EYES — preserve V1 half-lidded shape and refine the pupil: keep V1\'s exact half-lidded, slightly teasing cool gaze and eye size; deep navy-teal upper iris smoothly separated from bright luminous Cherenkov cyan-blue (#4EC9C2) lower iris; in the center of EACH pupil draw one crisp thin glowing cyan ring (Cherenkov radiation ring) with a tiny pure-white electron-dot catchlight and a fine inner orbit arc. The ring must be clean, thin, round and legible at 4K, not a muddy blob. Keep bright clean pure-white catchlights; do not enlarge the eyes into wide round startled eyes.',
      'OUTFIT — preserve V1 exactly: asymmetric cropped black-and-white high stand-collar tech jacket. The main body is clean cloud-white; the asymmetric opposite panel and high inner collar are charcoal black; her LEFT sleeve (viewer-right) is long to the wrist and white with a warm-brass cuff buckle and cyan piping; her RIGHT sleeve (viewer-left) is rolled/short above the elbow with bright cyan inner cuff lining and dark-titanium/brass arm strap detail. Keep the small white triangle tech emblems on the upper chest/shoulder as V1 and the black high-neck inner top with a thin cyan collar line. Over it keep the exact dark-titanium thin belt with rectangular warm-brass buckle and the compact round brass-and-titanium gyroscope device/case at her left hip (viewer-right) with intricate clean mechanical rings. Keep the high-waisted charcoal-black pleated mini skirt, short on her right (viewer-left) and longer on her left (viewer-right), with the same cyan pleated side insert on the viewer-right and small warm-brass tick marks near the hem.',
      'LEGS & SHOES — preserve V1 exactly: bare legs with clean porcelain skin and delicate knee/leg shading; her LEFT leg (viewer-right) wears a white over-the-knee sock with two cyan stripes at the cuff and a vertical row of tiny warm-brass measurement ticks down the outer side; her RIGHT leg (viewer-left) wears a dark charcoal ankle sock. Keep the exact chunky white, cyan and dark-titanium platform sneakers with layered panels, laces and brass accents. Do not swap left/right or change colors.',
      'FLOATING GYROSCOPE PROP — preserve V1 exactly: a miniature three-axis gyroscope floating in mid-air just above her raised right palm on the viewer-left, at the same location and scale as V1. Crisp three-axis concentric dark-titanium and warm-brass gimbal rings crossing around a warm-brass core with a small luminous cyan center; weightless, solid clean rings, restrained cyan glow attached to the core only, no fog or blur. It must not overlap her face or hair.',
      'CHEST BADGE — make V1 clearly legible: on her left chest (viewer-right), replace the tiny V1 badge with a crisp, slightly larger but naturally proportioned vertical three-section rectangular ZHISTAR ID badge with dark border and brass clip. Top section: deep indigo-blue bar with one warm-gold star emblem. Middle section: pure white with two lines of razor-sharp correctly spelled black lettering exactly "ZHISTAR" on line 1 and "ZS-04" on line 2. Bottom section: bright Cherenkov cyan-blue bar. Keep it unobstructed by the jacket edge, arm or hair, flat against the chest at a slight natural perspective, with no gibberish glyphs.',
      'STYLE TARGET: keep the exact V1 cute deadpan character and refresh ONLY the rendering finish toward a crisp modern official Blue Archive 4K standing sprite: stronger confident uniform warm dark-brown ink outlines (#3B2A24) everywhere, clean razor-sharp shapes, luminous pure flat high-saturation cel fills, crisp hard-edge two-tone shadows, cleaner cel separation in white jacket and silver hair, vivid clean cyan accents and bright porcelain skin. Brighter clean daylight finish, zero dusty haze, zero painterly softness, zero redesign of her face, hair silhouette, proportions, outfit or deadpan pout.',
      COMMON_HAND
    ].join(' ')
  }
};

// V5 retry for 01 only: the first pass lost V1's open warm eyes, tablet and pen.
// This shorter, stricter brief prioritizes in-place preservation over reinvention.
HEROES['01'].prompt = [
  'V5 FINISH REFINEMENT OF IMAGE 1 — Shen Yan (ZS-01). Image 1 is the approved V1 drawing. Keep the SAME drawing almost unchanged: same pose, same silhouette, same adult face, same hair, same costume, same two props. Edit the rendering finish and the three specified details only. Do NOT redraw or redesign the character.',
  'FACE LOCK — MOST IMPORTANT: Copy her V1 face directly. She is a tall elegant 172cm mature onee-san, about 6.5-6.8 heads tall, but she has a soft, gentle, attractive anime face just like Image 1, NOT a realistic thin long face and NOT a cold stern face. Keep V1\'s exact soft oval face shape, small tapered chin, soft cheeks, tiny nose, warm subtle closed-mouth smile and tranquil gaze. Keep V1\'s exact eye size and shape: large, clear, gentle almond eyes with thick clean upper lashes, NOT tiny narrow squinting eyes. Her irises are luminous rose-red / crimson-rose pink with bright highlights, never amber, gold, olive or brown. Keep the same side-swept ink-black bangs and frontal locks framing her face exactly as V1. Do not age her or make her look more realistic. Clean warm deep-brown outlines around the eyes and face, crisp cel-shaded skin with a very light soft rose blush.',
  'HAIR: same long sleek straight ink-black waist-length hair, same front side-swept bangs and same copious locks falling over her shoulder on viewer-left. Preserve the flat rose-pink (#DF8293) inner back-hair underlayer visible behind her left ear and beside her neck on viewer-right; outer hair stays black. Keep the same two small warm-brass hairpins on the viewer-right side of her head and the same single curled ahoge. Use cleaner graphic hair shapes with crisp warm-brown edge lines, flat near-black fills, a hard-edged cool highlight band and crisp shadow shapes.',
  'PUPILS — refined detail: inside each clear rose-red iris, at the exact center of the dark pupil, draw a neat, sharp, symmetric, slender upright diamond-shaped seal crystal in brighter vermilion-rose (#D96478) with a very thin warm-brass rim and one tiny pure-white catchlight. Keep the iris bright and the eye gentle; the diamond is fine jewelry-like detail inside the pupil, not a giant star and not a replacement for the iris.',
  'PROPS — both must be unmistakably present, exactly as V1: (A) RIGHT HAND on viewer-left: keep the same raised graceful hand near her shoulder, but shift hand and pen a few centimeters outward toward viewer-left into the clear transparent area beside her hair. Her slender fingers delicately hold a clearly visible elongated slim warm-brass optical pen/stylus. The whole pen must be seen, with its fine pointed tip and capped rear end extending clearly beyond her gripping fingers on a gentle diagonal; all five slender fingers are neatly separated and visible. The pen must NOT be missing and must NOT disappear into her black hair or collar. (B) LEFT ARM on viewer-right: keep the large rectangular Cinnabar Commentary tablet tucked against her left hip under her left arm; its dark-titanium frame, subtle warm-brass corners, bright frosted white screen with restrained flat rose-red and gold annotation circles/underlines/seal marks are clearly visible, with her left hand holding its lower edge. Do NOT delete this tablet and do NOT replace it with an empty hand on her skirt.',
  'CHEST BADGE — crisp and readable: same position on her left chest at viewer-right, now a sharp clean flat vertical rectangular ID card, with brass clip at top. Top stripe = deep indigo-blue with ONE simple solid warm-gold five-pointed star. Middle = pure white with crisp, plain, correctly spelled black sans-serif text: line 1 "ZHISTAR", line 2 "ZS-01". Bottom stripe = rose-pink. It is a clean printed ID badge, NOT flowers, NOT a green wreath, NOT a plant, NOT a coat of arms; no green leaves anywhere on the chest.',
  'COSTUME — preserve V1 exactly: cloud-white fitted Chinese stand-collar blouse with narrow rose-pink diagonal placket piping from collar to waist and rose cuff trim; black belt with rectangular warm-brass buckle at waist; charcoal-black high-slit long skirt with vivid rose-pink inner pleats showing at the slit, sheer dark charcoal tights, black garter strap with warm-brass buckle high on her right thigh. Open gray mid-calf coat with broad draped short-ish cape-like sleeves, rose inner facing and small rose hem stripes as V1, clean cool slate-gray with crisp cel shading. White ankle boots with dark toe cap and rose heel stripe, plus visible warm-brass side buckles. Keep the same subtle brass/rose geometric accents and silhouettes as V1; do not invent new garments or change garment colors.',
  'FINISH — V5 rendering polish only: make every silhouette/hair/seam/finger/prop outline confident, clean, uniform warm dark-brown (#3B2A24), replacing V1\'s thin greyish sketch haze; brighten porcelain skin and white cloth; use luminous pure flat cel colors and crisp hard-edged two-tone shadows, with clean saturated rose accents. Same refined official anime game standing-sprite finish, brighter and sharper than V1, ZERO painterly brushwork, ZERO blur/mist/fog, ZERO soft airbrush gradients, ZERO dusty haze. NO halo, NO SCHALE text, NO ground shadow, NO frame, NO scenery, exactly one woman, whole figure with margins, 100% transparent background.',
  COMMON_HAND
].join(' ');

// V5 retry for 05 only: the first pass kept V1 well but did not draw the
// requested Cherenkov ring inside the pupils and tightened the brows too much.
// Short, strict preservation brief with explicit eye-emblem geometry.
HEROES['05'].prompt = [
  'V5 FINISH REFINEMENT OF IMAGE 1 — Qin Xian (ZS-04). Image 1 is the approved V1 drawing. Keep the SAME drawing almost unchanged: same pose, same silhouette, same petite junior-high body, same face and deadpan expression, same hair, same costume, same floating gyroscope. Refresh only the rendering finish and the specified tiny details. Do NOT redesign her.',
  'FACE & EXPRESSION LOCK — MOST IMPORTANT: Copy V1\'s face directly. Small soft round childlike face with soft small chin, exactly the same large head-to-body ratio as V1, about 5.2-5.4 head-heights tall, petite 151cm build. Keep the exact V1 half-lidded, slightly droopy, calm deadpan eyes with relaxed soft neutral eyebrows (NOT sharply angled angry/frowning brows). Keep V1\'s tiny closed mouth with a small adorable pout: lips closed, tiny downturned pout line, completely deadpan "three-no" expression. DO NOT make her smile, DO NOT open her mouth, DO NOT show teeth or tongue, DO NOT draw a smirk or cheeky grin, DO NOT widen her eyes into a round starry stare, DO NOT make her look stern or angry. She is sleepy-cute, blank and softly pouty exactly like Image 1.',
  'EYES — make the V1 cyan irises read as Cherenkov ring pupils: keep the exact V1 half-lidded eye shape and size, thick clean dark upper lashes, dark navy-teal upper iris and very bright luminous cyan-blue (#4EC9C2) lower iris. In EACH eye, centered on the dark pupil, draw a clearly visible, thin, crisp, perfectly round glowing cyan-white CIRCLE RING (like a small luminous halo/ring inside the iris), with a tiny dark center and one tiny pure-white dot of light on or beside the ring. The ring should be distinct from the bright cyan iris fill: a sharp thin concentric aqua/white ring line clearly readable at full-body view. Add clean small pure-white catchlight highlights; keep the eyelids half lowered. Do NOT make the eyes bigger or rounder; do NOT replace the iris with a flat solid cyan blob; the fine luminous ring must actually be drawn.',
  'HAIR — preserve V1 exactly, with one cleanup: pearl silver-white chin-length bob with glossy chunky locks and side-swept bangs framing her face, a small high short side ponytail on her left side (viewer-right). Keep the flat bright cyan (#4EC9C2) inner-hair color visible behind her neck under the bob and inside the ponytail underside; all outer hair remains clean pearl silver-white. Keep the warm-brass twin-ring gyroscope hair ornament at the ponytail base and the single thin curled ahoge at the crown. There must be NO rectangular cyan hair clip or square cyan hairpin anywhere on her bangs/forehead — V1 had a small cyan rectangle there, REMOVE it completely so only the warm-brass ponytail ornament remains. Hair lines should be clean, crisp, luminous cool silver with pale lavender-blue hard cel shadow, not dull grey and not soft painterly.',
  'POSE & ARMS — preserve V1 exactly: weight relaxed onto one leg, standing full body head to toe. Her right arm on viewer-left is bent and raised, hand gracefully palm-up with slender fingers delicately poised just below the floating gyroscope; her left hand on viewer-right rests relaxed at her hip/skirt pocket, with her long left sleeve visible. Keep hands anatomically clean with five distinct fingers.',
  'OUTFIT — preserve V1 exactly: cloud-white asymmetric cropped high stand-collar short jacket with a charcoal-black high-neck inner top and a thin cyan line at the collar. Viewer-right sleeve is long white with cyan trim and a warm-brass cuff buckle; viewer-left sleeve is rolled/short with bright cyan inner lining and a dark-titanium/warm-brass strap around the upper forearm. Keep the two small dark triangle tech emblems on the white jacket exactly as V1. Dark-titanium slim belt with rectangular warm-brass buckle. High-waisted charcoal-black pleated mini skirt with an asymmetric hem and a bright cyan pleated insert on viewer-right; small warm-brass tick marks near the hem. Keep the compact round brass-and-titanium gyroscope case/device clipped at her left hip on viewer-right. Legs: bare porcelain skin; her left leg on viewer-right wears a white over-the-knee sock with two cyan cuff stripes and a vertical row of tiny warm-brass measurement ticks down the outer calf; her right leg on viewer-left wears a short dark charcoal ankle sock. Keep her chunky white, cyan and dark-titanium platform sneakers with brass accents. Do not swap left/right, recolor or add clothing.',
  'PROPS & BADGE — keep the miniature three-axis gyroscope floating above her raised palm on viewer-left exactly as V1: three concentric crossing dark-titanium and warm-brass gimbal rings around a warm-brass core with a glowing cyan center, clean solid rings, restrained cyan edge glow only, no fog and no overlap with her face. On her left chest at viewer-right keep a crisp vertical rectangular ZHISTAR ID badge hanging from the cyan strap clip: deep indigo-blue top bar with one small warm-gold star; pure-white middle with crisp correctly spelled black text line 1 "ZHISTAR" and line 2 "ZS-04"; bright Cherenkov cyan-blue bottom bar. Keep letters clean, sharp, properly oriented.',
  'FINISH — rendering polish only: stronger confident uniform crisp warm dark-brown (#3B2A24) ink outlines on every silhouette, hair lock, seam, finger and prop; luminous pure flat high-saturation cel fills; crisp hard-edge two-tone shadows; cleaner bright silver hair, vivid pure cyan accents, luminous porcelain skin with delicate soft pink cheek blush. High-key clean bright daylight, same cute modern official Blue Archive standing-sprite finish, ZERO painterly brushwork, ZERO soft airbrush gradient haze, ZERO muted dusty grey, ZERO blur/mist/fog. NO halo, NO SCHALE text, NO ground shadow, NO frame, NO scenery, exactly one girl, whole figure head to toe with generous margins, 100% transparent background.',
  COMMON_HAND
].join(' ');

async function resolveBuffer(item, maxRetries = 5) {
  if (item && item.b64_json) return Buffer.from(item.b64_json, 'base64');
  if (!item || !item.url) throw new Error('Response item has neither b64_json nor url');
  let lastError;
  for (let i = 1; i <= maxRetries; i++) {
    try {
      const r = await fetch(item.url);
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return Buffer.from(await r.arrayBuffer());
    } catch (e) {
      lastError = e;
      console.warn('[Download retry ' + i + '/' + maxRetries + '] ' + e.message);
      if (i < maxRetries) await new Promise(resolve => setTimeout(resolve, 1500 * i));
    }
  }
  throw lastError;
}

function inspectHeader(buf) {
  const png = buf.length > 24 && buf.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  if (png) {
    return {
      format: 'PNG',
      width: buf.readUInt32BE(16),
      height: buf.readUInt32BE(20),
      bitDepth: buf[24],
      colorType: buf[25]
    };
  }
  return { format: 'NON-PNG', width: null, height: null, bitDepth: null, colorType: null };
}

async function runKey(key) {
  const hero = HEROES[key];
  if (!hero) throw new Error('Unknown key: ' + key);
  const refPath = path.resolve(hero.ref);
  const outPath = path.resolve(hero.out);
  if (!fs.existsSync(refPath)) throw new Error('Missing reference: ' + refPath);

  const form = new FormData();
  form.append('model', MODEL);
  form.append('size', SIZE);
  form.append('quality', QUALITY);
  form.append('background', BACKGROUND);
  // HARD RULE: exactly one image[] part, and it is always this character's own V1.
  form.append(
    'image[]',
    new Blob([fs.readFileSync(refPath)], { type: 'image/png' }),
    hero.id + '_v1_identity_only.png'
  );
  form.append('prompt', STYLE_DNA + ' ' + hero.prompt);

  const t0 = Date.now();
  const res = await fetch(BASE_URL + '/images/edits', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + API_KEY },
    body: form
  });
  if (!res.ok) {
    throw new Error('HTTP ' + res.status + ': ' + (await res.text()).slice(0, 1200));
  }
  const data = await res.json();
  const item = Array.isArray(data.data) ? data.data[0] : null;
  if (!item) throw new Error('No image item in response: ' + JSON.stringify(data).slice(0, 800));
  const buf = await resolveBuffer(item);
  const meta = inspectHeader(buf);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, buf);
  const result = {
    key,
    id: hero.id,
    ok: true,
    path: outPath,
    ref: refPath,
    bytes: buf.length,
    ...meta,
    elapsedSec: Number(((Date.now() - t0) / 1000).toFixed(1)),
    model: MODEL,
    requestedSize: SIZE,
    quality: QUALITY,
    background: BACKGROUND
  };
  console.log('[Done] ' + key + ' ' + hero.id + ' -> ' + JSON.stringify(result));
  return result;
}

const requested = process.argv.slice(2);
const keys = requested.length ? requested : Object.keys(HEROES);
const results = await Promise.all(keys.map(async key => {
  try {
    return await runKey(key);
  } catch (e) {
    console.error('[FAIL] ' + key + ' ' + (e && e.stack || e));
    return { key, ok: false, error: String(e && e.message || e) };
  }
}));

const logFile = path.resolve('public/assets/characters/v2_candidates/results_v5_' + keys.join('_') + '.json');
fs.writeFileSync(logFile, JSON.stringify(results, null, 2));
console.log('ALL DONE ' + JSON.stringify(results, null, 2));
if (results.some(r => !r.ok)) process.exitCode = 1;
