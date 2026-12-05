import fs from 'node:fs';
import path from 'node:path';

const API_KEY = 'sk-u7lRYLYZLai1HJCBlcaDuCzA4vS99YyOX31URxl06On3xZSS';
const BASE_URL = 'http://newapi.wr.wstudio.work/v1';

const FINAL_DIR = path.resolve('public/assets/characters/final');
const SCENE_DIR = path.resolve('public/assets/scenes');
const EVENT_DIR = path.resolve('public/assets/events');
const CARD_DIR = path.resolve('public/assets/cards');
const UI_DIR = path.resolve('public/assets/ui');
for (const d of [SCENE_DIR, EVENT_DIR, CARD_DIR, UI_DIR]) fs.mkdirSync(d, { recursive: true });

let quotaExhausted = false;

const CG_DUO_STYLE =
  'Strictly preserve the exact character identities, faces, eyes, hair, hair accessories, ZHISTAR ID badges, and outfits from the reference images. Pure 2D cel-shaded Japanese anime visual novel CG illustration (Blue Archive Memorial Lobby quality, crisp thin lineart, luminous soft sci-fi lighting, NO halos above heads, NO text, NO UI).';

const EVENT_STYLE =
  'Clean bright Japanese anime 2D sci-fi event illustration (Blue Archive / Makoto Shinkai clean modern light sci-fi background painting, NO characters, NO people, NO text, NO UI), atmospheric cinematic framing.';

const CARD_STYLE =
  'Pure 2D flat cel-shaded anime game skill card illustration (Blue Archive / Arknights clean light sci-fi card art style, NO characters, NO people, NO text, NO card frame border, full-bleed square art), crisp luminous vector-like geometric energy aesthetics on sleek deep-indigo contrast.';

const DUO_CGS = [
  {
    file: path.join(SCENE_DIR, 'cg_duo_twins_lab.png'),
    refs: [path.join(FINAL_DIR, '05_qinxian', 'base.png'), path.join(FINAL_DIR, '06_suli', 'base.png')],
    prompt: `${CG_DUO_STYLE} Lively charming duo CG (1536x1024) of twin sisters Qin Xian (image 1: silver-white hair LEFT ponytail, cyan eyes, deadpan pout, LONG LEFT SLEEVE with cyan ZS-04 armband, ROLLED-UP RIGHT SLEEVE) and Su Li (image 2: silver-white hair RIGHT ponytail, purple forehead goggles, smug impish grin, LONG RIGHT SLEEVE with violet ZS-05 armband, ROLLED-UP LEFT SLEEVE) side-by-side at a bright orbital physics-chemistry workbench. Qin Xian calmly steadying a spinning glowing cyan gyroscope while Su Li playfully leans in holding a glowing purple molecular crystal right next to it, contrasting cyan and violet holographic sparks dancing between them.`
  },
  {
    file: path.join(SCENE_DIR, 'cg_duo_seniors_tea.png'),
    refs: [path.join(FINAL_DIR, '01_shenyan', 'base.png'), path.join(FINAL_DIR, '02_luwei', 'base.png')],
    prompt: `${CG_DUO_STYLE} Tranquil elegant duo CG (1536x1024) of Shen Yan (image 1: tall long black hair with hairpin antenna, neo-oriental white top and translucent drape, gentle warm smile) and Lu Wei (image 2: indigo bob hair with silver triangle clip, white-and-cobalt geometric jacket, cool serene expression) sitting across a sleek glass astrolabe tea table by a starry panoramic observatory window at twilight, warm crimson-gold and cool cobalt-blue holographic star-notes floating softly between their teacups.`
  },
  {
    file: path.join(SCENE_DIR, 'cg_duo_warm_study.png'),
    refs: [path.join(FINAL_DIR, '03_jianglan', 'base.png'), path.join(FINAL_DIR, '04_zhouheng', 'base.png')],
    prompt: `${CG_DUO_STYLE} Warm sunny duo CG (1536x1024) of Jiang Lan (image 1: honey-brown wavy side ponytail, cropped charcoal-white jacket with emerald accents, bright beaming smile) and Zhou Heng (image 2: neat dark-brown bob, white blazer with terracotta piping and diamond clasp, gentle attentive smile) studying together beside a bright sunlit orbital window, leaning cheerfully over a shared glowing emerald-and-terracotta holographic world map and structured notes.`
  },
  {
    file: path.join(SCENE_DIR, 'cg_solo_linyu_broadcast.png'),
    refs: [path.join(FINAL_DIR, '07_linyu', 'base.png'), path.join(FINAL_DIR, '07_linyu', 'sheet.png')],
    prompt: `${CG_DUO_STYLE} Energetic sunlit widescreen CG (1536x1024) of Lin Yu / Claire (images 1 & 2: creamy-blonde wavy twin-tails, white-and-yellow translator headset, wide hooded white-and-gold cape-jacket, proud joyful sparkle) standing at a sleek panoramic orbital coordinate-broadcast console, tapping a glowing golden holographic microphone ring as sunlit soundwave arcs radiate out across a bright blue sky and star-orbit horizon.`
  },
];

const EVENTS = [
  { file: path.join(EVENT_DIR, 'evt_derelict_probe.png'), prompt: `${EVENT_STYLE} Close-up cinematic space scene of a weathered sleek white-and-brass ancient reconnaissance probe drifting quietly in soft indigo nebula dust, its central amber-gold optical lens flickering warmly with an unread star-data transmission beam.` },
  { file: path.join(EVENT_DIR, 'evt_crystal_nebula.png'), prompt: `${EVENT_STYLE} Breathtaking serene space phenomenon: colossal translucent Cherenkov-cyan and amethyst geometric crystal spires floating weightlessly inside a glowing pastel-violet stardust cloud, refracting crisp harmonic light beams.` },
  { file: path.join(EVENT_DIR, 'evt_merchant_barge.png'), prompt: `${EVENT_STYLE} Cozy clean sci-fi scene of a friendly neutral orbital trade barge docked beside an observation deck, warm amber lantern-like holographic display pods showcasing tidy glowing geometric relics and star-chart scrolls.` },
  { file: path.join(EVENT_DIR, 'evt_time_rift.png'), prompt: `${EVENT_STYLE} Serene awe-inspiring temporal anomaly in deep space: concentric golden-white clockwork light rings and shimmering cobalt refraction ripples suspending floating white geometric shards in stillness.` },
  { file: path.join(EVENT_DIR, 'evt_ancient_archive.png'), prompt: `${EVENT_STYLE} Quiet sacred floating orbital monolith shrine: pristine matte-white stone-ceramic tablets ringed by brushed brass astrolabe arcs hovering over a mirror-like glass platform reflecting a starry galaxy.` },
  { file: path.join(EVENT_DIR, 'evt_supply_drop.png'), prompt: `${EVENT_STYLE} Crisp clean sci-fi orbital supply cache pod floating gently in sunlit low orbit, sleek matte-white hexagonal crate with warm brass latches and a bright pulsing emerald-cyan recovery beacon beam.` },
];

const EXTRA_CARDS = [
  { file: path.join(CARD_DIR, 'card_chinese_pulse.png'), prompt: `${CARD_STYLE} Chinese Literature "Pulse / Flow" skill card art: flowing translucent crimson-rose (#DF8293) and pale-gold silk-like light rivers weaving gracefully around floating geometric jade-white inkstones.` },
  { file: path.join(CARD_DIR, 'card_chinese_flaw.png'), prompt: `${CARD_STYLE} Chinese Literature "Discernment / Flaw" skill card art: precision warm-brass optical magnifying astrolabe lens piercing through hazy mist to illuminate a single sharp crimson-glowing geometric key prism.` },
  { file: path.join(CARD_DIR, 'card_math_function.png'), prompt: `${CARD_STYLE} Mathematics "Function / Derivative" skill card art: luminous cobalt-blue (#6C9FF2) sweeping parabolic and exponential light curves intersecting tangent laser beams across a crisp Cartesian star-plane.` },
  { file: path.join(CARD_DIR, 'card_math_prob.png'), prompt: `${CARD_STYLE} Mathematics "Probability / Bell Curve" skill card art: translucent glowing cobalt-and-silver holographic crystal polyhedral dice suspended above a radiant Gaussian distribution light wave.` },
  { file: path.join(CARD_DIR, 'card_english_affix.png'), prompt: `${CARD_STYLE} English "Morphology / Affix" skill card art: interlocking glowing golden-yellow (#E8B949) and matte-white geometric modular crystal tiles snapping smoothly into an orbital ring lattice.` },
  { file: path.join(CARD_DIR, 'card_english_search.png'), prompt: `${CARD_STYLE} English "Scanning / Retrieval" skill card art: crisp golden-yellow holographic radar sweep beam scanning layered translucent text-free crystal pages and locking onto a bright star-node.` },
  { file: path.join(CARD_DIR, 'card_physics_dynamics.png'), prompt: `${CARD_STYLE} Physics "Dynamics / Momentum" skill card art: high-velocity glowing Cherenkov-cyan (#4EC9C2) orbital collision spheres transferring crisp luminous force vector arrows through sleek kinetic rings.` },
  { file: path.join(CARD_DIR, 'card_physics_energy.png'), prompt: `${CARD_STYLE} Physics "Work & Energy Conservation" skill card art: pristine luminous cyan-and-gold perpetual pendulum wave arcing gracefully through a glowing potential-energy geometric valley.` },
  { file: path.join(CARD_DIR, 'card_chemistry_reverse.png'), prompt: `${CARD_STYLE} Chemistry "Reversible Equilibrium" skill card art: balanced twin glowing amethyst-violet (#A87CE8) and cyan luminous energy vortex arrows orbiting a shimmering crystalline equilibrium balance core.` },
  { file: path.join(CARD_DIR, 'card_chemistry_etch.png'), prompt: `${CARD_STYLE} Chemistry "Ion Etching / Redox" skill card art: intense amethyst-violet and bright electric-lavender crystalline spark discharge dissolving a dark geometric lattice into radiant pure light droplets.` },
  { file: path.join(CARD_DIR, 'card_politics_plan.png'), prompt: `${CARD_STYLE} Politics "Macro Coordination" skill card art: structured terracotta-red (#D86A5B) and warm-gold holographic constellation network linking balanced triangular architectural nodes in serene precision.` },
  { file: path.join(CARD_DIR, 'card_politics_verdict.png'), prompt: `${CARD_STYLE} Politics "Principle Verdict" skill card art: luminous terracotta-and-brass ceremonial precision compass gavel hovering above symmetrical glowing geometric seal rings.` },
  { file: path.join(CARD_DIR, 'card_geography_circulation.png'), prompt: `${CARD_STYLE} Geography "Atmospheric & Ocean Circulation" skill card art: sweeping emerald-green (#5CB88A) and aqua-cyan luminous global wind-current and ocean-gyre ribbons swirling elegantly around a translucent glass sphere.` },
  { file: path.join(CARD_DIR, 'card_geography_location.png'), prompt: `${CARD_STYLE} Geography "Spatial Location & Transport" skill card art: sleek isometric holographic emerald-and-brass topographic city-grid beacon linked by luminous orbital trade routes and elevation arcs.` },
];

const UI_ASSETS = [
  {
    file: path.join(UI_DIR, 'card_back_zhistar.png'),
    size: '1024x1536',
    prompt:
      'Luxury vertical tarot/roguelike card back design (NO text, NO letters, NO numbers). Deep velvety void-night indigo (#0C101A) background framed by ultra-clean geometric warm brushed brass (#D8B884) Art-Deco light sci-fi double borders, centered symmetrical luminous four-pointed star and delicate concentric orbital astrolabe rings with subtle cyan starlight accents, crisp clean 2D vector illustration.'
  },
  {
    file: path.join(UI_DIR, 'medal_tiers_3x3.png'),
    size: '1024x1024',
    prompt:
      'Clean 3x3 icon sprite sheet grid on a pure clean solid white background (9 equal square cells separated by faint thin light-gray lines, NO text, NO letters, NO numbers). Pure 2D flat cel-shaded anime game achievement medals and rank emblems (matte white, brushed brass, deep indigo, luminous gem accents): ROW 1: (1) grand golden-star platinum laurel crest, (2) sleek silver-cobalt hexagonal star crest, (3) refined bronze-brass chevron shield crest; ROW 2: (4) blazing seven-day streak flame-star badge, (5) crystalline negative-entropy lotus-star badge, (6) glowing seven-star constellation crown badge; ROW 3: (7) perfect flawless diamond compass badge, (8) joint-observation twin-orbit ring badge, (9) horizon expedition winged astrolabe badge.'
  },
  {
    file: path.join(UI_DIR, 'emotions_bubbles_3x3.png'),
    size: '1024x1024',
    prompt:
      'Clean 3x3 icon sprite sheet grid on a pure clean solid white background (9 equal square cells separated by faint thin light-gray lines, NO text, NO words). Pure 2D flat cel-shaded cute anime visual novel chibi emote stickers (Blue Archive style, clean crisp outlines, bright pastel + warm brass accents): ROW 1: (1) bright golden lightbulb inspiration spark, (2) crisp crimson exclamation alert mark, (3) cute cobalt question mark; ROW 2: (4) joyful floating golden musical notes, (5) cute sky-blue nervous sweat drop, (6) sparkling pink-gold star eyes burst; ROW 3: (7) cozy steaming white teacup break bubble, (8) cute puffy cloud sleep "z" symbol, (9) radiant golden crown sparkle stamp.'
  }
];

async function callGenerate(file, size, prompt, label) {
  if (quotaExhausted) return { label, skipped: 'quota' };
  if (fs.existsSync(file) && fs.statSync(file).size > 20000) return { label, skipped: 'exists' };
  for (let attempt = 1; attempt <= 2; attempt++) {
    if (quotaExhausted) return { label, skipped: 'quota' };
    const t0 = Date.now();
    try {
      console.log(`[Gen] ${label} #${attempt}`);
      const res = await fetch(`${BASE_URL}/images/generations`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${API_KEY}` },
        body: JSON.stringify({ model: 'gpt-image-2.6-sunburst', prompt, size }),
      });
      if (res.status === 403) {
        const txt = await res.text();
        if (txt.includes('quota')) { quotaExhausted = true; console.error(`[QUOTA] ${label}`); return { label, failed: 'quota' }; }
      }
      if (!res.ok) { await new Promise(r => setTimeout(r, 2500)); continue; }
      const data = await res.json();
      const url = data.data?.[0]?.url;
      if (!url) continue;
      const imgRes = await fetch(url);
      if (!imgRes.ok) continue;
      fs.writeFileSync(file, Buffer.from(await imgRes.arrayBuffer()));
      console.log(`[Done] ${label} in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
      return { label, file };
    } catch (e) { await new Promise(r => setTimeout(r, 2500)); }
  }
  return { label, failed: true };
}

async function callEdit(file, size, refPaths, prompt, label) {
  if (quotaExhausted) return { label, skipped: 'quota' };
  if (fs.existsSync(file) && fs.statSync(file).size > 20000) return { label, skipped: 'exists' };
  for (let attempt = 1; attempt <= 2; attempt++) {
    if (quotaExhausted) return { label, skipped: 'quota' };
    const t0 = Date.now();
    try {
      console.log(`[Edit] ${label} #${attempt}`);
      const form = new FormData();
      form.append('model', 'gpt-image-2.6-sunburst');
      for (const rp of refPaths) {
        form.append('image[]', new Blob([fs.readFileSync(rp)], { type: 'image/png' }), path.basename(rp));
      }
      form.append('prompt', prompt);
      form.append('size', size);
      const res = await fetch(`${BASE_URL}/images/edits`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${API_KEY}` },
        body: form,
      });
      if (res.status === 403) {
        const txt = await res.text();
        if (txt.includes('quota')) { quotaExhausted = true; console.error(`[QUOTA] ${label}`); return { label, failed: 'quota' }; }
      }
      if (!res.ok) { await new Promise(r => setTimeout(r, 2500)); continue; }
      const data = await res.json();
      const url = data.data?.[0]?.url;
      if (!url) continue;
      const imgRes = await fetch(url);
      if (!imgRes.ok) continue;
      fs.writeFileSync(file, Buffer.from(await imgRes.arrayBuffer()));
      console.log(`[Done] ${label} in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
      return { label, file };
    } catch (e) { await new Promise(r => setTimeout(r, 2500)); }
  }
  return { label, failed: true };
}

async function runPool(tasks, concurrency = 12) {
  const results = new Array(tasks.length);
  let idx = 0;
  async function worker() {
    while (idx < tasks.length && !quotaExhausted) {
      const i = idx++;
      results[i] = await tasks[i]();
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, tasks.length) }, worker));
  return results;
}

async function main() {
  const tasks = [];
  for (const d of DUO_CGS) tasks.push(() => callEdit(d.file, '1536x1024', d.refs, d.prompt, `duo/${path.basename(d.file)}`));
  for (const u of UI_ASSETS) tasks.push(() => callGenerate(u.file, u.size, u.prompt, `ui/${path.basename(u.file)}`));
  for (const e of EVENTS) tasks.push(() => callGenerate(e.file, '1536x1024', e.prompt, `evt/${path.basename(e.file)}`));
  for (const c of EXTRA_CARDS) tasks.push(() => callGenerate(c.file, '1024x1024', c.prompt, `card/${path.basename(c.file)}`));

  console.log(`=== Wave 5: Launching ${tasks.length} assets (concurrency=12) ===`);
  const t0 = Date.now();
  const res = await runPool(tasks, 12);
  const ok = res.filter(r => r && !r.failed && r.skipped !== 'quota').length;
  console.log(`\n=== Wave 5 finished: ${ok}/${tasks.length} ready in ${((Date.now() - t0) / 1000).toFixed(1)}s (quotaExhausted=${quotaExhausted}) ===`);
}

main();
