import fs from 'node:fs';
import path from 'node:path';

const API_KEY = 'sk-u7lRYLYZLai1HJCBlcaDuCzA4vS99YyOX31URxl06On3xZSS';
const BASE_URL = 'http://newapi.wr.wstudio.work/v1';

const FINAL_DIR = path.resolve('public/assets/characters/final');
const CARD_DIR = path.resolve('public/assets/cards');
const SCENE_DIR = path.resolve('public/assets/scenes');
const ICON_DIR = path.resolve('public/assets/icons_sheets');
for (const d of [CARD_DIR, SCENE_DIR, ICON_DIR]) fs.mkdirSync(d, { recursive: true });

let quotaExhausted = false;

const CG_STYLE =
  'Strictly preserve the exact character identity, face, eyes, hair, hair accessories, ZHISTAR 3-section ID badge, and outfit from image 1 and image 2. Pure 2D cel-shaded Japanese anime visual novel Memorial Lobby CG illustration (Blue Archive Memorial Lobby quality, luminous atmospheric lighting, crisp thin outlines, NO halo above head, NO text, NO UI).';

const ROOM_CGS = [
  {
    id: '01_shenyan',
    prompt:
      `${CG_STYLE} Serene atmospheric widescreen CG (1536x1024) of Shen Yan sitting gracefully by a tall curved panoramic window in her quiet orbital literature archive study during golden twilight. Warm brass floating book-hologram shelves behind her, soft crimson-rose sunlight reflections on matte white walls, holding a warm ceramic teacup while smiling softly toward the viewer with her translucent outer sleeve draped gently over her knees.`
  },
  {
    id: '02_luwei',
    prompt:
      `${CG_STYLE} Serene atmospheric widescreen CG (1536x1024) of Lu Wei leaning thoughtfully against a sleek glass drafting desk inside a quiet minimalist white-and-cobalt orbital mathematics calculation room at dusk. Floating pale-blue wireframe geometric polyhedra and crisp coordinate curves softly illuminate her cool face as she glances over her shoulder toward the viewer with a rare subtle gentle expression.`
  },
  {
    id: '03_jianglan',
    prompt:
      `${CG_STYLE} Bright uplifting widescreen CG (1536x1024) of Jiang Lan leaning cheerfully on the railing of a sunlit orbital planetary-observation deck overlooking a breathtaking blue-and-green living planet horizon below. Warm morning sunbeams catching her honey-brown wavy ponytail, a glowing emerald topographic contour hologram spinning beside her, turning to wave brightly at the viewer with a radiant healing smile.`
  },
  {
    id: '04_zhouheng',
    prompt:
      `${CG_STYLE} Warm peaceful widescreen CG (1536x1024) of Zhou Heng seated neatly at a clean warm-ivory table in a serene terracotta-and-brass accented orbital council study bathed in soft afternoon light. Neat holographic briefing cards and two warm cups of tea sit on the table; she looks up warmly toward the viewer with a comforting trustworthy smile as if inviting you to study together.`
  },
  {
    id: '05_qinxian',
    prompt:
      `${CG_STYLE} Cool crisp widescreen CG (1536x1024) of Qin Xian perched casually on the edge of a sleek white-and-cyan electromagnetic laboratory workbench in a bright orbital physics bay, legs swinging lightly. A luminous Cherenkov cyan magnetic gyroscope levitates quietly above her desk casting soft blue light on her amused half-lidded deadpan face as she looks at the viewer with a tiny cute pout. Strictly keep LEFT ponytail, LONG LEFT SLEEVE with cyan ZS-04 armband, and ROLLED-UP RIGHT SLEEVE.`
  },
  {
    id: '06_suli',
    prompt:
      `${CG_STYLE} Luminous playful widescreen CG (1536x1024) of Su Li leaning forward across a sparkling white-and-glass orbital chemistry crystal synthesis bench glowing with floating amethyst-violet molecular prisms. Soft purple holographic crystal light reflects in her mischievous violet eyes as she rests her chin on one hand and flashes a teasing smug grin at the viewer. Strictly keep RIGHT ponytail, translucent violet forehead goggles, LONG RIGHT SLEEVE with violet ZS-05 armband, and ROLLED-UP LEFT SLEEVE.`
  },
  {
    id: '07_linyu',
    prompt:
      `${CG_STYLE} Sunny vibrant widescreen CG (1536x1024) of Lin Yu (Claire) sitting happily in a sleek modern swivel chair inside a bright warm-gold orbital acoustic translation pod surrounded by glowing floating golden soundwave equalizer rings and panoramic clouds outside. Her translator headset rests neatly on her head as she turns around beaming proudly with sparkling sky-blue eyes.`
  },
];

const CARD_STYLE =
  'Pure 2D flat cel-shaded anime game skill card illustration (Blue Archive / Arknights clean light sci-fi card art style, NO characters, NO people, NO text, NO card frame border, full-bleed square art), crisp luminous vector-like geometric energy aesthetics on sleek deep-indigo-and-white contrast.';

const CARDS = [
  {
    file: path.join(CARD_DIR, 'card_chinese_rhythm.png'),
    prompt: `${CARD_STYLE} Chinese Literature skill card art: luminous crimson-rose (#DF8293) and warm brass calligraphic light ribbons weaving through suspended concentric astrolabe rings and floating holographic ink-crystal petals in deep serene space.`
  },
  {
    file: path.join(CARD_DIR, 'card_math_lattice.png'),
    prompt: `${CARD_STYLE} Mathematics skill card art: razor-sharp cobalt-blue (#6C9FF2) glowing holographic icosahedron unfolding inside an infinite luminous geometric coordinate grid and golden Fibonacci spiral arcs.`
  },
  {
    file: path.join(CARD_DIR, 'card_english_wave.png'),
    prompt: `${CARD_STYLE} English skill card art: radiant sunlit golden-yellow (#E8B949) symmetric holographic soundwave wings expanding from a sleek white-and-gold orbital resonance crystal transmitter.`
  },
  {
    file: path.join(CARD_DIR, 'card_physics_field.png'),
    prompt: `${CARD_STYLE} Physics skill card art: high-speed spinning Cherenkov cyan (#4EC9C2) electromagnetic gyroscope emitting crisp concentric vector force-field rings and clean blue lightning arcs.`
  },
  {
    file: path.join(CARD_DIR, 'card_chemistry_chain.png'),
    prompt: `${CARD_STYLE} Chemistry skill card art: dazzling amethyst-violet (#A87CE8) crystalline hexagonal molecular bond chain catalyzing in mid-air with prism refraction shards and luminous reaction rings.`
  },
  {
    file: path.join(CARD_DIR, 'card_politics_balance.png'),
    prompt: `${CARD_STYLE} Politics skill card art: stately terracotta-red (#D86A5B) and brushed brass luminous geometric precision equilibrium rings and orbital strategic compass arcs harmonizing in sleek symmetry.`
  },
  {
    file: path.join(CARD_DIR, 'card_geography_contour.png'),
    prompt: `${CARD_STYLE} Geography skill card art: glowing emerald-green (#5CB88A) holographic miniature planet core wrapped in layered topographic elevation contour rings, ocean current ribbons, and latitude-longitude light arcs.`
  },
];

const EXTRA_SCENES = [
  {
    file: path.join(SCENE_DIR, 'station_exterior_space.png'),
    size: '1536x1024',
    prompt:
      'Clean bright Japanese anime 2D sci-fi illustration (Blue Archive / Makoto Shinkai clean modern light sci-fi aesthetic, NO text, NO characters). Majestic exterior wide shot of the ZHISTAR Orbital Observatory space station hovering gracefully in low orbit above a luminous blue-and-cloud-swirled planet: sleek matte-white concentric ring structures accented with warm brushed brass astronomical arcs and gentle cyan docking lights, surrounded by crisp starry cosmos and golden sunrise rim light.'
  },
  {
    file: path.join(SCENE_DIR, 'joint_obs_bridge.png'),
    size: '1536x1024',
    prompt:
      'Clean bright Japanese anime 2D sci-fi background illustration (Blue Archive aesthetic, NO characters, NO text). Interior of the Joint Observation Protocol Co-op Bridge: serene symmetrical semi-circular white-and-slate command room with four neat adjacent holographic study consoles arranged in a gentle arc facing a massive central floating star-constellation projection globe and panoramic starry glass dome.'
  },
  {
    file: path.join(ICON_DIR, 'icons_map_nodes_3x3.png'),
    size: '1024x1024',
    prompt:
      'Clean 3x3 icon sprite sheet grid on a pure clean solid white background (9 equal square map-node icon cells separated by ultra-faint thin light-gray guide lines, NO text, NO numbers anywhere). Pure 2D flat cel-shaded sci-fi roguelike star-map node icons (matte white, deep indigo, warm brass, clean accent glows): ROW 1: (1) normal swarm battle icon (twin crossed cyan-brass vector blades), (2) elite threat icon (fierce crimson-brass horned geometric crest), (3) Deity Construct boss icon (radiant golden astrolabe crown emblem); ROW 2: (4) Waystation Port rest icon (warm amber teacup & docking ring), (5) Research Station shop icon (emerald-cyan crystal prism flask), (6) Unknown Event icon (mysterious luminous violet diamond star); ROW 3: (7) Stargate Warp portal icon (glowing cobalt circular star-ring), (8) Supply Cache chest icon (sleek white-and-brass sealed orbital supply crate), (9) Breakthrough Frontier icon (soaring golden-white star chevron).'
  }
];

async function callGenerate(file, size, prompt, label) {
  if (quotaExhausted) return { label, skipped: 'quota' };
  if (fs.existsSync(file) && fs.statSync(file).size > 20000) {
    console.log(`[Skip] ${label}`);
    return { label, skipped: 'exists', file };
  }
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
        if (txt.includes('quota')) {
          quotaExhausted = true;
          console.error(`[QUOTA EXHAUSTED] ${label}`);
          return { label, failed: 'quota' };
        }
      }
      if (!res.ok) {
        await new Promise(r => setTimeout(r, 2500));
        continue;
      }
      const data = await res.json();
      const url = data.data?.[0]?.url;
      if (!url) continue;
      const imgRes = await fetch(url);
      if (!imgRes.ok) continue;
      fs.writeFileSync(file, Buffer.from(await imgRes.arrayBuffer()));
      console.log(`[Done] ${label} in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
      return { label, file };
    } catch (e) {
      console.warn(`[Ex] ${label}: ${e.message}`);
      await new Promise(r => setTimeout(r, 2500));
    }
  }
  return { label, failed: true };
}

async function callEdit(file, size, refPaths, prompt, label) {
  if (quotaExhausted) return { label, skipped: 'quota' };
  if (fs.existsSync(file) && fs.statSync(file).size > 20000) {
    console.log(`[Skip] ${label}`);
    return { label, skipped: 'exists', file };
  }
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
        if (txt.includes('quota')) {
          quotaExhausted = true;
          console.error(`[QUOTA EXHAUSTED] ${label}`);
          return { label, failed: 'quota' };
        }
      }
      if (!res.ok) {
        await new Promise(r => setTimeout(r, 2500));
        continue;
      }
      const data = await res.json();
      const url = data.data?.[0]?.url;
      if (!url) continue;
      const imgRes = await fetch(url);
      if (!imgRes.ok) continue;
      fs.writeFileSync(file, Buffer.from(await imgRes.arrayBuffer()));
      console.log(`[Done] ${label} in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
      return { label, file };
    } catch (e) {
      console.warn(`[Ex] ${label}: ${e.message}`);
      await new Promise(r => setTimeout(r, 2500));
    }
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
  // Priority 1: 7 character memorial lobby CGs
  for (const cg of ROOM_CGS) {
    const dir = path.join(FINAL_DIR, cg.id);
    tasks.push(() =>
      callEdit(
        path.join(dir, 'cg_room.png'),
        '1536x1024',
        [path.join(dir, 'base.png'), path.join(dir, 'sheet.png')],
        cg.prompt,
        `${cg.id}/cg_room`
      )
    );
  }
  // Priority 2: 3 key scenes/node icons
  for (const s of EXTRA_SCENES) {
    tasks.push(() => callGenerate(s.file, s.size, s.prompt, `extra/${path.basename(s.file)}`));
  }
  // Priority 3: 7 subject skill card arts
  for (const c of CARDS) {
    tasks.push(() => callGenerate(c.file, '1024x1024', c.prompt, `card/${path.basename(c.file)}`));
  }

  console.log(`=== Wave 3: Launching ${tasks.length} assets (concurrency=12) ===`);
  const t0 = Date.now();
  const res = await runPool(tasks, 12);
  const ok = res.filter(r => r && !r.failed && r.skipped !== 'quota').length;
  console.log(`\n=== Wave 3 finished: ${ok}/${tasks.length} ready in ${((Date.now() - t0) / 1000).toFixed(1)}s (quotaExhausted=${quotaExhausted}) ===`);
}

main();
