import fs from 'node:fs';
import path from 'node:path';
import { HEROES } from './six_heroes_data.mjs';

const API_KEY = process.env.OPENAI_API_KEY;
const BASE_URL = process.env.OPENAI_BASE_URL || 'https://newapi.wr.wstudio.work/v1';
const MODEL = 'gpt-image-2.6-sunburst';
const STYLE_REF = path.resolve('public/assets/characters/final_v2/04_zhouheng/base.png');

// === Playbook v1.5 Module A: Style DNA V2 — locked to Zhou Heng 4K final master (Image 1 = house style bible) ===
const STYLE_BIBLE_V2 = [
  'Official Blue Archive live2D character master standing sprite, 1girl, solo, ONE single full-body character, 100% PURE FLAT 2D CEL ANIME ILLUSTRATION.',
  'IMAGE 1 IS THE OFFICIAL HOUSE-STYLE BIBLE (the final 4K master of a DIFFERENT heroine, Zhou Heng): reproduce her EXACT art style, NOT her identity. COPY FROM IMAGE 1: (1) her very BOLD, THICK, uniform, smooth warm dark-brown ink outlines on every outer silhouette and inner detail (confident brush-pen line, thick and crisp, warm chocolate-brown #3B2A24, NEVER thin grey pencil lines, NEVER delicate hairlines, NEVER pure black); (2) her 100% FLAT, BRIGHT, HIGH-SATURATION cel coloring: clean solid flat color fills, exactly two flat tones per material (pure base color + ONE crisp hard-edge cel shadow shape with sharp ink outline), luminous clean white fabrics, vivid saturated accent colors, ZERO airbrushing, ZERO soft gradient, ZERO painterly brushwork, ZERO texture noise, ZERO muted dusty greys; (3) her BLUE ARCHIVE CUTE-ANIME PROPORTIONS: a noticeably bigger, rounder, cuter anime head with BIG, TALL, WIDE-OPEN sparkling anime eyes (bold thick upper eyelashes, large flat graphic iris with layered flat colors, clear graphic pupil emblem, bright pure-white catchlights), tiny simple nose, small clean mouth, soft cheeks, slim small shoulders and cute delicate hands; (4) her BLUE ARCHIVE HAIR: thick chunky graphic hair masses drawn as clean flat shapes with crisp pointy anime tips, ONE sharp geometric glossy highlight band, hard-edged cel shadow, bold ink outlines; (5) her bright high-key cheerful daylight look with strong clean contrast, crisp readable bold prop shapes, and the exact same eye-drawing style.',
  'DO NOT COPY FROM IMAGE 1: her chestnut-brown bob hair, her gold five-pointed star pupils, her white capelet, her terracotta pleated skirt, her pose, or her badge. The girl described below is a completely DIFFERENT heroine with her own hair color and hairstyle, her own eye color and pupil emblem, her own outfit, prop and pose. Do NOT include a second character.',
  'FORBIDDEN: thin spindly lineart, soft/painterly/semi-realistic rendering, subtle gradient skin shading, airbrush glow, mist, bloom, glossy 3D rendering, small narrow realistic eyes, tiny head, elongated adult fashion-model face, realistic 7.5-8 head fashion-model body ratio with spindly legs, wispy individual hair strands. NO halo, NO SCHALE text, NO crosshair reticle, NO ground shadow, NO wooden/parchment ornaments. Full body standing head to toe, generous even margins, isolated on 100% transparent empty background, zero ground shadow.'
].join(' ');

const STYLE_EXTRA_V3 = [
  'CRITICAL HOUSE-STYLE MATCH (THE ZHOU HENG FEEL — look at Image 1 again): Draw this heroine as if by the SAME ARTIST who drew Image 1, sharing the exact same rendering DNA.',
  '(A) LINE: BOLD — even bolder than before. A confident thick dark warm-brown ink pen line (rich warm chocolate #42281F, never grey, never thin) outlines EVERY silhouette, hair lock, cloth fold, finger, shoe and prop with the same heavy weight; inner details use a slightly thinner but still firm crisp ink line, ZERO thin grey pencil lines.',
  '(B) COLOR: JUICY, BRIGHT, LUMINOUS HIGH-SATURATION FLAT CEL COLORS exactly as vivid as Image 1. Clean pure white fabrics; deep dark fabrics rendered in a RICH SATURATED dark tone (deep indigo-navy / blue-black / violet-graphite with crisp colored shadow shapes, NEVER flat muddy brown-grey or dusty mauve); EVERY accent color bright and saturated; strong high-key clean daylight contrast between bright base and hard cel shadow; absolutely NO muted, dusty or greyish palette.',
  '(C) HEAD & FACE: Follow each character-specific FACE ARCHETYPE below for the exact face shape, eye shape/size, expression and head-to-body ratio — the cast does NOT share one single face: the mature onee-san has an elegant oval adult face and slender almond eyes, the cool analyst has a refined narrow face and sharp half-lidded eyes, the healthy athletic girl has a round-oval sunny face with big upturned eyes, and the petite girls / tiniest loli have small round childlike faces with big round eyes. Regardless of archetype, every face is rendered in the same uniform Blue Archive flat-cel style: crisp bold dark-brown ink outlines, flat clean skin color with one hard-edge cel shadow, soft rosy pink cheek blush, tiny simple nose, thick bold upper eyelashes, big flat graphic irises with vivid saturated colors, large crisp pupil emblems, and bright pure-white catchlights.',
  '(D) HAIR: big clean chunky hair shapes with a BIG crisp geometric glossy highlight band in a bright saturated tint across the crown/bangs (like the bright highlight band on Image 1) and a hard-edge cel shadow; crisp sharp anime tips; lively springy silhouette.',
  '(E) LIVELINESS: engaging lively posture and bright vivid expression (sparkling eyes, visible cheerful energy); the whole sprite must feel like an official Blue Archive Live2D character — fresh, bright, cute and full of life, never stiff, never moody, never muted.'
].join(' ');

const V3_PATCH = {
  '01': [
    ['frosted optical-slate GRAY tailored overcoat', 'bright clean luminous cool slate-blue-gray (fresh steel-blue gray with crisp pure white & vivid rose contrast, NOT muddy brown-grey, NOT dusty mauve) tailored overcoat'],
    ['serene warm closed-lip smile and bright gentle eyes', 'warm bright open-mouth gentle smile (small visible teeth, cheerful onee-san warmth) and big bright lively eyes with rosy blush']
  ],
  '02': [
    ['composed, half-lidded cool gaze', 'cool confident lively gaze, eyes wide open and bright (composed cool brows, NOT sleepy half-closed eyes)'],
    ['a crisp cool highlight band and razor-sharp tips', 'a crisp vivid cobalt-blue glossy highlight band and razor-sharp tips'],
    ['tiny restrained closed-mouth smile at the corner of her lips', 'small mischievous cool closed-mouth smirk with one eyebrow slightly raised and big bright amused eyes (lively cool charm)']
  ],
  '03': [
    ['bright warm open-mouth smile showing teeth (not an extreme grin)', 'big bright joyful open-mouth grin showing teeth (lively sunlit Blue Archive heroine smile, warm and healing, not an extreme grin)']
  ],
  '05': [
    ['half-lidded eyes with a teasing hint of a smile, slight pout', 'bright amused teasing eyes with a cheeky lopsided smirk and a tiny cute pout (lively deadpan charm, NOT sleepy)'],
    ['half-lidded with a teasing hint of a smile (lively deadpan)', 'big bright teasing eyes with a cheeky playful smirk (lively deadpan charm)'],
    ['half-lidded teasing deadpan eyes with a faint smile and tiny pout', 'big bright teasing deadpan eyes with a cheeky lopsided smirk and tiny pout']
  ],
  '06': [
    ['a crisp cool highlight band and razor-sharp tips', 'a crisp vivid lavender-violet glossy highlight band and razor-sharp tips']
  ],
  '07': [
    ['a crisp cool highlight band and razor-sharp tips', 'a crisp vivid warm-golden glossy highlight band and razor-sharp tips']
  ]
};

const ARCHETYPE = {
  '01': 'FACE ARCHETYPE — MATURE ONEE-SAN / 御姐 (must stay distinctly MATURE and elegant, NOT a cute round baby face like Image 1): an elegant oval adult face slightly longer than Image 1\'s, soft graceful tapered chin, gently arched slender willow-leaf ALMOND eyes — narrower and more elongated than Image 1\'s huge round eyes (eye height about 70% of Image 1, width graceful), still sparkling and vivid with long thick eyelashes, calm bright rose-red irises; a serene gentle warm smile with lips softly closed or barely parted (NO wide open-mouth grin), delicate rosy blush; elegant adult proportions about 6.4-6.7 head-heights tall, long slender legs, graceful posture — mature, refined, gentle onee-san aura; SAME bold warm-brown ink line weight, vivid flat cel colors and glossy hair highlight band as Image 1.',
  '02': 'FACE ARCHETYPE — COOL REFINED / 清冷知性 (distinctly cool & composed, NOT a cute round baby face like Image 1): a refined slightly narrow oval face with clean jawline and softly pointed chin; cool composed sharp ALMOND eyes, half-lidded and narrower than Image 1\'s round eyes (about 75% of Image 1 eye height), calm confident gaze with bright ultramarine irises and crisp catchlights; one eyebrow slightly raised, small closed-mouth cool smirk (NO open mouth); cool intellectual proportions about 6.2-6.5 head-heights tall, slender and poised; SAME bold warm-brown ink line weight, vivid flat cel colors, glossy cobalt hair highlight band as Image 1.',
  '03': 'FACE ARCHETYPE — SUNNY ATHLETIC / 元气爽朗 (healthy sunny big-sister energy, distinct from the cool and mature heroines): a bright healthy round-oval face with soft cheeks and a cheerful wide open-mouth grin showing teeth, big lively upturned eyes with emerald contour irises, thick bouncy eyebrows, rosy sun-kissed blush; healthy athletic proportions about 5.9-6.2 head-heights tall; SAME bold warm-brown ink line weight, vivid flat cel colors, glossy chestnut highlight band as Image 1.',
  '05': 'FACE ARCHETYPE — PETITE DEADPAN TEASER / 娇小萝莉感·呆萌坏笑 (small childlike round face, NOT a mature face): small round soft-featured face, small chin, BIG big round eyes with cyan Cherenkov-ring irises (half-lidded deadpan eyelids but still big and bright), tiny cheeky lopsided smirk with a small pout, rosy blush; petite proportions about 5.2-5.4 head-heights tall with a big head, short cute body & slender legs; SAME bold warm-brown ink line weight, vivid flat cel colors, glossy silver highlight band as Image 1.',
  '06': 'FACE ARCHETYPE — PETITE CHEEKY LITTLE DEVIL / 娇小萝莉·小恶魔 (small childlike round face, NOT a mature face): small round soft-featured face, small chin, BIG big round bright eyes with amethyst hexagon irises and mischievous glint, one raised eyebrow, cheeky closed-mouth smirk showing ONE tiny cute fang, rosy blush; petite proportions about 5.2-5.4 head-heights tall with a big head, short cute body & slender legs; SAME bold warm-brown ink line weight, vivid flat cel colors, glossy silver-lavender highlight band as Image 1.',
  '07': 'FACE ARCHETYPE — TINIEST GENKI LOLI / 萝莉 (smallest childlike round face): small round baby-cute face, tiny nose, HUGE round sparkling eyes with sky-blue soundwave irises (eye height big like Image 1), bright proud open-mouth smile, rosy blush; smallest proportions about 4.9-5.2 head-heights tall with a big head & small short body; SAME bold warm-brown ink line weight, vivid flat cel colors, glossy golden highlight band as Image 1.'
};

const V4_PATCH = {
  '01': [
    ['big sparkling graceful almond shape, tall and wide open like Image 1', 'elegant slender willow-leaf almond shape, narrower and more elongated than Image 1 round eyes (mature onee-san eyes), long thick eyelashes'],
    ['about 5.9-6.2 heads tall', 'about 6.4-6.7 heads tall (mature onee-san proportion, still in Blue Archive style)'],
    ['warm bright open-mouth gentle smile (small visible teeth, cheerful onee-san warmth) and big bright lively eyes with rosy blush', 'serene gentle warm smile with lips softly closed (subtle onee-san smile) and bright elegant lively eyes with soft rosy blush']
  ],
  '02': [
    ['big cool almond shape, still tall and wide open like Image 1 (composed half-lidded gaze, NOT tiny slit eyes)', 'refined cool slender almond eyes, half-lidded and narrower than Image 1 (about 75% of Image 1 eye height), calm sharp gaze'],
    ['cool confident lively gaze, eyes wide open and bright (composed cool brows, NOT sleepy half-closed eyes)', 'cool composed confident half-lidded gaze with calm sharp eyes and crisp catchlights'],
    ['about 5.9-6.1 heads tall', 'about 6.2-6.5 heads tall'],
    ['small mischievous cool closed-mouth smirk with one eyebrow slightly raised and big bright amused eyes (lively cool charm)', 'small cool closed-mouth smirk with one eyebrow slightly raised and calm bright amused eyes (cool charm)']
  ],
  '05': [
    ['about 5.3-5.5 heads tall', 'about 5.2-5.4 heads tall with a big childlike head and short cute body'],
    ['big bright teasing deadpan eyes with a cheeky lopsided smirk and tiny pout', 'big bright half-lidded deadpan eyes with a tiny cheeky lopsided smirk and small pout']
  ],
  '06': [
    ['about 5.3-5.5 heads tall', 'about 5.2-5.4 heads tall with a big childlike head and short cute body'],
    ['a smug smirk showing one tiny cute fang', 'a cheeky closed-mouth smirk showing one tiny cute fang']
  ],
  '07': [
    ['crisp highlight bands and razor-sharp tips', 'crisp vivid warm-golden glossy highlight bands and razor-sharp tips']
  ]
};

const INTRO = {
  '01': 'CHARACTER: Shen Yan (ZS-01), the elegant tall senior Chinese-language scholar heroine with gentle mature onee-san composure and subtle playful warmth; long sleek straight ink-black hair, cloud-white / slate-gray / rose-pink palette, cinnabar seal-diamond pupils. Entire V2 design below:',
  '02': 'CHARACTER: Lu Wei (ZS-02), a lean cool composed young senior mathematics geometry & structure analyst, sparing in smiles, who looks at problems more than people; neat straight ink-navy-black chin-length bob, cloud-white / dark-graphite / ultramarine palette, ultramarine orbit-ring pupils. Entire V2 design below:',
  '03': 'CHARACTER: Jiang Lan (ZS-07), a tall healthy athletic high-school senior heroine, sunlit healing candid relaxed energy, planet landform & weather surveyor; long voluminous light chestnut-brown wavy high ponytail, cloud-white / charcoal / emerald palette, verdant contour pupils. Entire V2 design below:',
  '05': 'CHARACTER: Qin Xian (ZS-04), petite junior-high twin elder sister, physics field & dynamics specialist, a lively deadpan girl with a teasing hint of a smile and slight pout; pearl silver-white chin-length bob with a small high LEFT side ponytail, cloud-white / charcoal / cyan palette, Cherenkov ring pupils. Entire V2 design below:',
  '06': 'CHARACTER: Su Li (ZS-05), petite junior-high twin younger sister, chemistry substance & equilibrium specialist, a cheeky little-devil teaser with a light smirk and a soft heart; pearl silver-white chin-length bob with a small high RIGHT side ponytail, forehead safety goggles, cloud-white / charcoal / violet palette, amethyst hexagon pupils. Entire V2 design below:',
  '07': 'CHARACTER: Lin Yu / Claire (ZS-03), 142cm the tiniest grade-skipping genius little sister, English cross-star translation officer, lively, proud and playful; creamy champagne-blonde fluffy twin-tails, bone-conduction ear-hook headset, cloud-white / dark-graphite / warm-gold palette, sunlight soundwave pupils. Entire V2 design below:'
};

// Rewrite pose-proportion clauses so every heroine keeps the cute Blue Archive head/eye proportion of Image 1
// while preserving her relative height ranking.
const PROPORTION_PATCH = {
  '01': [
    ['exact 172cm tall slender proportions', 'tall elegant 172cm-cast silhouette (the tallest heroine) but drawn in the SAME cute Blue Archive proportion as Image 1: larger rounded anime head and big expressive eyes, about 5.9-6.2 heads tall, NOT realistic fashion-model proportions'],
    ['slightly elongated graceful almond shape', 'big sparkling graceful almond shape, tall and wide open like Image 1']
  ],
  '02': [
    ['exact 166cm lean tall proportions', 'tall cool 166cm-cast silhouette but drawn in the SAME cute Blue Archive proportion as Image 1: larger rounded anime head and big expressive eyes, about 5.9-6.1 heads tall, NOT realistic fashion-model proportions'],
    ['cool slightly narrow almond shape', 'big cool almond shape, still tall and wide open like Image 1 (composed half-lidded gaze, NOT tiny slit eyes)']
  ],
  '03': [
    ['exact 165cm tall graceful athletic proportions', 'tall athletic 165cm-cast silhouette but drawn in the SAME cute Blue Archive proportion as Image 1: larger rounded anime head and big expressive eyes, about 5.9-6.1 heads tall, NOT realistic fashion-model proportions']
  ],
  '05': [
    ['exact 151cm petite junior-high proportions', 'petite 151cm junior-high proportions drawn in the SAME cute Blue Archive proportion as Image 1, about 5.3-5.5 heads tall: big rounded anime head and huge expressive eyes like Image 1']
  ],
  '06': [
    ['exact 151cm petite junior-high proportions', 'petite 151cm junior-high proportions drawn in the SAME cute Blue Archive proportion as Image 1, about 5.3-5.5 heads tall: big rounded anime head and huge expressive eyes like Image 1']
  ],
  '07': [
    ['exact 142cm smallest petite childlike proportions', 'smallest 142cm petite childlike proportions drawn in the SAME cute Blue Archive proportion as Image 1, about 5-5.2 heads tall: big rounded anime head and huge expressive eyes like Image 1 (cute and wholesome)']
  ]
};

async function resolveBuffer(item, maxRetries = 5) {
  if (item && item.b64_json) return Buffer.from(item.b64_json, 'base64');
  for (let i = 1; i <= maxRetries; i++) {
    try { const r = await fetch(item.url); if (!r.ok) throw new Error('HTTP ' + r.status); return Buffer.from(await r.arrayBuffer()); }
    catch (e) { console.warn('[Retry ' + i + '/' + maxRetries + '] ' + e.message); if (i === maxRetries) throw e; await new Promise(res => setTimeout(res, 1500 * i)); }
  }
}

async function runKey(key) {
  const h = HEROES[key];
  const outDir = path.resolve('public/assets/characters/v2_candidates/' + h.id);
  fs.mkdirSync(outDir, { recursive: true });
  const outFile = path.join(outDir, h.id + '_base_v4.png');
  let body = h.desc.slice(h.desc.indexOf('1. EYES'));
  for (const [a, b] of (PROPORTION_PATCH[key] || [])) {
    if (!body.includes(a)) console.warn('[warn] proportion patch target not found for ' + key + ': ' + a);
    body = body.split(a).join(b);
  }
  for (const [a, b] of (V3_PATCH[key] || [])) {
    if (!body.includes(a)) console.warn('[warn] v3 patch target not found for ' + key + ': ' + a);
    body = body.split(a).join(b);
  }
  for (const [a, b] of (V4_PATCH[key] || [])) {
    if (!body.includes(a)) console.warn('[warn] v4 patch target not found for ' + key + ': ' + a);
    body = body.split(a).join(b);
  }
  const prompt = STYLE_BIBLE_V2 + ' ' + STYLE_EXTRA_V3 + ' ' + (ARCHETYPE[key] || '') + ' ' + INTRO[key] + ' ' + body;
  const t0 = Date.now();
  const form = new FormData();
  form.append('model', MODEL);
  form.append('size', '2730x4096');
  form.append('quality', 'high');
  form.append('background', 'transparent');
  form.append('image[]', new Blob([fs.readFileSync(STYLE_REF)], { type: 'image/png' }), 'STYLE_BIBLE_zhouheng_4k_master.png');
  form.append('prompt', prompt);
  const res = await fetch(BASE_URL + '/images/edits', { method: 'POST', headers: { Authorization: 'Bearer ' + API_KEY }, body: form });
  if (!res.ok) throw new Error(key + ' HTTP ' + res.status + ': ' + (await res.text()).slice(0, 500));
  const data = await res.json();
  const buf = await resolveBuffer(data.data && data.data[0]);
  const w = buf.readUInt32BE(16), hh = buf.readUInt32BE(20);
  fs.writeFileSync(outFile, buf);
  console.log('[Done] ' + key + ' ' + h.id + ' -> ' + w + 'x' + hh + ' in ' + ((Date.now() - t0) / 1000).toFixed(1) + 's -> ' + outFile);
  return { key, id: h.id, ok: true, w, h: hh, path: outFile, tag: h.tag };
}

const args = process.argv.slice(2);
const keys = args.length ? args : Object.keys(HEROES);
const CONC = 3;
const queue = keys.slice();
const results = [];
async function worker(wid) {
  while (queue.length) {
    const k = queue.shift();
    try { const r = await runKey(k); r.wid = wid; results.push(r); }
    catch (e) { console.error('[FAIL] ' + k + ' ' + (e && e.stack || e)); results.push({ key: k, ok: false, error: String(e && e.message || e), wid }); }
  }
}
await Promise.all(Array.from({ length: Math.min(CONC, keys.length) }, (_, i) => worker(i)));
const resDir = path.resolve('public/assets/characters/v2_candidates');
const logFile = path.join(resDir, 'results_six_masters_v4_' + keys.join('_') + '.json');
fs.writeFileSync(logFile, JSON.stringify(results, null, 2));
console.log('ALL DONE ' + JSON.stringify(results, null, 2));
