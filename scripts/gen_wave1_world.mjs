import fs from 'node:fs';
import path from 'node:path';

const API_KEY = 'sk-u7lRYLYZLai1HJCBlcaDuCzA4vS99YyOX31URxl06On3xZSS';
const BASE_URL = 'http://newapi.wr.wstudio.work/v1';

const SCENE_DIR = path.resolve('public/assets/scenes');
const ENEMY_DIR = path.resolve('public/assets/enemies');
const EXTRA_DIR = path.resolve('public/assets/characters/extra');
const FINAL_DIR = path.resolve('public/assets/characters/final');
const BADGE_PATH = path.resolve('public/assets/badges/badge_D_dual_system.png');
const STYLE_REF = path.resolve('public/assets/art_test_ba/ba_pure_cel_01.png');

for (const d of [SCENE_DIR, ENEMY_DIR, EXTRA_DIR]) fs.mkdirSync(d, { recursive: true });

let quotaExhausted = false;

const SCENE_STYLE =
  'Clean bright Japanese anime 2D background art (Blue Archive / Makoto Shinkai clean modern light sci-fi aesthetic), crisp architectural perspective, refined luminous atmospheric lighting, serene cutting-edge orbital observatory atmosphere, zero characters, NO people, NO text, NO UI, NO watermark.';

const ENEMY_STYLE =
  'Pure 2D flat cel-shaded anime game enemy sprite illustration on a pure clean solid white background, crisp thin dark outlines, clean 2-tone hard cel shadows, refined light sci-fi design matching Blue Archive aesthetic, centered full silhouette with generous white margin, zero 3D render, NO text, NO UI, NO shadow on ground.';

const SCENES = [
  {
    file: path.join(SCENE_DIR, 'obs_hall_night.png'),
    size: '1536x1024',
    prompt: `${SCENE_STYLE} Interior of the ZHISTAR Orbital Observatory Main Hall at deep night ("Void Night" theme). Deep indigo (#0C101A) starry cosmos visible through huge sweeping curved panoramic glass windows, sleek matte charcoal-navy (#131926) architectural ribs, warm brushed brass (#D8B884) suspended astrolabe rings and subtle golden floor guide strips, glowing holographic star chart table in the center, calm quiet scholarly grandeur.`
  },
  {
    file: path.join(SCENE_DIR, 'obs_hall_dawn.png'),
    size: '1536x1024',
    prompt: `${SCENE_STYLE} Interior of the ZHISTAR Orbital Observatory Main Hall in soft morning light ("Dawn" theme). Warm ivory-white (#F5F3EE) and drafting-paper white (#FCFBF8) clean futuristic minimalist walls, warm golden sunlight streaming through tall arched panoramic orbital glass overlooking a bright blue planetary horizon and soft clouds, warm brass (#9E773B) precision astrolabe sculptures and holographic glass desk, airy peaceful academic clarity.`
  },
  {
    file: path.join(SCENE_DIR, 'study_desk_night.png'),
    size: '1536x1024',
    prompt: `${SCENE_STYLE} Cozy quiet futuristic orbital study room desk view at night. Looking slightly across a clean dark slate desk with a warm brass architectural desk lamp casting gentle golden light, a translucent floating holographic notepad and subtle star-orbit projection, neat notebooks, a ceramic mug, and a large panoramic window behind showing deep indigo space and gentle starlight.`
  },
  {
    file: path.join(SCENE_DIR, 'study_desk_dawn.png'),
    size: '1536x1024',
    prompt: `${SCENE_STYLE} Bright serene futuristic orbital study room desk view in morning sunlight. Clean warm-white drafting desk bathed in soft golden morning rays, floating pale-blue translucent holographic study tablet, warm brass pen stand, neat textbooks, tiny potted green succulent, panoramic window overlooking bright clouds and orbital ring silhouette.`
  },
  {
    file: path.join(SCENE_DIR, 'act1_dust_belt.png'),
    size: '1536x1024',
    prompt: `${SCENE_STYLE} Sci-fi space battle backdrop for Act 1 "Dust Belt". Expansive asteroid ring illuminated by warm amber-brass starlight, floating crystalline mineral rocks, luminous pale-gold dust veils, a distant slender white-and-brass orbital stargate ring glowing softly in deep navy-violet space. Clean anime skybox painting, uncluttered center-lower area for gameplay.`
  },
  {
    file: path.join(SCENE_DIR, 'act2_deep_space.png'),
    size: '1536x1024',
    prompt: `${SCENE_STYLE} Sci-fi space battle backdrop for Act 2 "Deep Space". Vast serene deep indigo and Cherenkov cyan-blue nebula clouds, distant shimmering pulsar starlight, delicate geometric navigation star-lane light threads stretching into infinite dark cosmos, quiet mysterious grandeur. Clean anime skybox painting.`
  },
  {
    file: path.join(SCENE_DIR, 'act3_horizon.png'),
    size: '1536x1024',
    prompt: `${SCENE_STYLE} Sci-fi space battle backdrop for Act 3 "Event Horizon". Awe-inspiring serene cosmic horizon with a luminous golden-white and cobalt-blue gravitational light ring curving around a tranquil dark singularity, subtle sacred geometric refraction arcs and distant floating white monolith rings in the sky. High-clarity anime skybox painting.`
  },
  {
    file: path.join(SCENE_DIR, 'node_port.png'),
    size: '1536x1024',
    prompt: `${SCENE_STYLE} Futuristic orbital rest dock "Waystation Port". Clean white and soft-gray pressurized hangar lounge with warm brass light accents, sleek glass bay overlooking docked minimalist white research shuttles and blue planet curvature, comfortable quiet seating alcove with warm tea counter, safe relaxing sanctuary feeling.`
  },
  {
    file: path.join(SCENE_DIR, 'node_station.png'),
    size: '1536x1024',
    prompt: `${SCENE_STYLE} High-tech orbital "Research Station" laboratory interior. Crisp white and glass cylindrical dome lab, glowing cyan and warm-gold holographic specimen pedestals, tidy floating geometric crystal samples, sleek curved data screens along the walls, bright clean scientific wonder.`
  },
  {
    file: path.join(SCENE_DIR, 'node_event_ruin.png'),
    size: '1536x1024',
    prompt: `${SCENE_STYLE} Mysterious tranquil drifting space anomaly "Unclaimed Ruin". Ancient white-ceramic and tarnished-brass broken ring fragments floating silently in soft violet-indigo nebula mist, faint glowing holographic star-glyph light motes drifting between fragments, poetic quiet mystery.`
  },
  {
    file: path.join(SCENE_DIR, 'starmap_backdrop_night.png'),
    size: '1536x1024',
    prompt: `${SCENE_STYLE} Ultra-clean low-contrast dark space wallpaper for UI background. Deep matte indigo (#0B101B) gradient cosmos with very subtle faint navy-violet nebula wash, delicate fine distant pinprick stars, and ultra-faint thin brass celestial sphere latitude curves near the edges. Very calm, unobstructed center for UI overlay.`
  },
  {
    file: path.join(SCENE_DIR, 'starmap_backdrop_dawn.png'),
    size: '1536x1024',
    prompt: `${SCENE_STYLE} Ultra-clean low-contrast light drafting wallpaper for UI background. Soft warm ivory-paper (#F6F4EE) and pale sky-mist gradient with ultra-faint fine warm-brass astronomical compass arcs and delicate star chart grid lines near the corners. Airy, spotless, unobtrusive center for UI overlay.`
  },
];

const ENEMIES = [
  {
    file: path.join(ENEMY_DIR, 'swarm_scout_moth.png'),
    prompt: `${ENEMY_STYLE} Cosmic space-fauna enemy: "Stardust Scout Moth". Sleek biomechanical space moth with translucent pale-cyan and violet crystalline geometric wings, dark charcoal sleek carapace, subtle glowing antennae, graceful agile silhouette hovering in space.`
  },
  {
    file: path.join(ENEMY_DIR, 'swarm_crystal_crab.png'),
    prompt: `${ENEMY_STYLE} Cosmic space-fauna enemy: "Mineral Shell Beetle". Compact asteroid-dwelling armored space crustacean made of dark slate mineral plates with glowing warm-amber crystal spikes along its back and neat mechanical-organic pincers.`
  },
  {
    file: path.join(ENEMY_DIR, 'swarm_void_jelly.png'),
    prompt: `${ENEMY_STYLE} Cosmic space-fauna enemy: "Void Plasma Jellyfish". Ethereal floating space jellyfish with translucent ice-blue crystalline dome bell, glowing golden nucleus inside, and delicate ribbon-like luminous cyan energy tendrils.`
  },
  {
    file: path.join(ENEMY_DIR, 'swarm_spore_pod.png'),
    prompt: `${ENEMY_STYLE} Cosmic space-fauna enemy: "Migrating Spore Pod". Geometric floating bio-crystal seed cluster, pale pearl-white hexagonal outer petals opening slightly to reveal a glowing violet-pink luminous core and tiny orbiting light spores.`
  },
  {
    file: path.join(ENEMY_DIR, 'swarm_razor_ray.png'),
    prompt: `${ENEMY_STYLE} Cosmic space-fauna enemy: "Starlight Manta Ray". Sleek aerodynamic space manta ray with glossy dark-navy fins trimmed in bright Cherenkov cyan energy edges and a slender luminous tail fin.`
  },
  {
    file: path.join(ENEMY_DIR, 'swarm_leech_worm.png'),
    prompt: `${ENEMY_STYLE} Cosmic space-fauna enemy: "Entropy Segmented Wyrm". Coiled floating space serpent composed of interlocking matte-black and dull-brass geometric armored rings with a glowing crimson-orange sensor eye at the head.`
  },
  {
    file: path.join(ENEMY_DIR, 'elite_hive_carrier.png'),
    prompt: `${ENEMY_STYLE} Elite cosmic space-fauna enemy: "Hive Cruiser Whale". Majestic medium-large floating space whale with sleek white-and-navy plated dorsal armor, glowing teal bioluminescent vent lines along its flanks, and three tiny crystalline scout drones orbiting peacefully around it.`
  },
  {
    file: path.join(ENEMY_DIR, 'elite_prism_mantis.png'),
    prompt: `${ENEMY_STYLE} Elite cosmic space-fauna enemy: "Prism Blade Mantis". Agile fierce space-fauna predator with sharp translucent amethyst-and-cyan crystal scythe forelimbs, sleek pearl-white and charcoal articulated exoskeleton, glowing violet compound eyes.`
  },
  {
    file: path.join(ENEMY_DIR, 'elite_iron_leviathan.png'),
    prompt: `${ENEMY_STYLE} Elite cosmic space-fauna enemy: "Aegis Crust Tortoise". Heavily armored floating space tortoise whose shell is a miniature fractured asteroid dome ringed by two glowing emerald-and-brass orbital shield halos.`
  },
  {
    file: path.join(ENEMY_DIR, 'boss_act1_astrolabe.png'),
    prompt: `${ENEMY_STYLE} Cosmic Boss entity "Dust Belt Astrolabe Construct" (Deity-tier ancient mechanical relic). Grand floating concentric rings of matte white ceramic and polished warm brass rotating around a radiant golden-amber geometric octahedron star core, emitting crisp delicate brass light arcs, serene awe-inspiring alien intelligence.`
  },
  {
    file: path.join(ENEMY_DIR, 'boss_act2_monolith.png'),
    prompt: `${ENEMY_STYLE} Cosmic Boss entity "Deep Space Monolith Array" (Deity-tier ancient construct). Symmetrical floating formation of sleek white-marble and obsidian hexagonal monolith pillars suspended around a levitating glowing cobalt-cyan quantum ring and central crystalline eye, minimalist sacred sci-fi elegance.`
  },
  {
    file: path.join(ENEMY_DIR, 'boss_act3_singularity.png'),
    prompt: `${ENEMY_STYLE} Final Cosmic Boss entity "Event Horizon Observer" (Deity-tier transcendent geometric construct). Magnificent serene white-gold celestial polyhedron crown and multi-layered concentric golden-and-cobalt light halos framing a tranquil dark-indigo starry core with delicate geometric light wings, breathtaking clean anime boss design.`
  },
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
      console.log(`[Gen] ${label} (${size}) #${attempt}`);
      const res = await fetch(`${BASE_URL}/images/generations`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${API_KEY}`,
        },
        body: JSON.stringify({ model: 'gpt-image-2.6-sunburst', prompt, size }),
      });
      if (res.status === 403) {
        const txt = await res.text();
        if (txt.includes('quota')) {
          quotaExhausted = true;
          console.error(`[QUOTA EXHAUSTED] ${label}: ${txt.slice(0, 140)}`);
          return { label, failed: 'quota' };
        }
      }
      if (!res.ok) {
        const txt = await res.text();
        console.warn(`[Err] ${label} HTTP ${res.status}: ${txt.slice(0, 140)}`);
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
      return { label, file, url };
    } catch (e) {
      console.warn(`[Ex] ${label}: ${e.message}`);
      await new Promise(r => setTimeout(r, 2500));
    }
  }
  return { label, failed: true };
}

async function callEdit(file, size, refPaths, prompt, label, force = false) {
  if (quotaExhausted) return { label, skipped: 'quota' };
  if (!force && fs.existsSync(file) && fs.statSync(file).size > 20000) {
    console.log(`[Skip] ${label}`);
    return { label, skipped: 'exists', file };
  }
  for (let attempt = 1; attempt <= 2; attempt++) {
    if (quotaExhausted) return { label, skipped: 'quota' };
    const t0 = Date.now();
    try {
      console.log(`[Edit] ${label} (${size}) #${attempt}`);
      const form = new FormData();
      form.append('model', 'gpt-image-2.6-sunburst');
      for (const rp of refPaths) {
        const buf = fs.readFileSync(rp);
        form.append('image[]', new Blob([buf], { type: 'image/png' }), path.basename(rp));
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
          console.error(`[QUOTA EXHAUSTED] ${label}: ${txt.slice(0, 140)}`);
          return { label, failed: 'quota' };
        }
      }
      if (!res.ok) {
        const txt = await res.text();
        console.warn(`[Err] ${label} HTTP ${res.status}: ${txt.slice(0, 140)}`);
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
      return { label, file, url };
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

  for (const s of SCENES) {
    tasks.push(() => callGenerate(s.file, s.size, s.prompt, `scene/${path.basename(s.file)}`));
  }
  for (const e of ENEMIES) {
    tasks.push(() => callGenerate(e.file, '1024x1024', e.prompt, `enemy/${path.basename(e.file)}`));
  }

  // Fix Lu Wei Cut-in badge text clearly as ZS-02
  tasks.push(() =>
    callEdit(
      path.join(FINAL_DIR, '02_luwei', 'pose_ult.png'),
      '1536x1024',
      [
        path.join(FINAL_DIR, '02_luwei', 'base.png'),
        path.join(FINAL_DIR, '02_luwei', 'sheet.png'),
        BADGE_PATH,
      ],
      'Strictly preserve Lu Wei from image 1 and image 2, and make her chest lanyard ID badge match image 3 exactly with crisp legible text "ZHISTAR" and "ZS-02" and cobalt-blue (#6C9FF2) bottom bar. Pure 2D flat cel-shaded anime style (Blue Archive clean 2D aesthetic), NO halo above head. Dynamic horizontal widescreen anime skill cut-in illustration (1536x1024) on a bright clean minimalist white-to-pale-ice backdrop filled with sharp cobalt-blue coordinate grids and glowing wireframe polyhedra. Dynamic angled action pose: Lu Wei leaning decisively forward with sharp cool eyes, extending one hand as her holographic geometric ruler unfolds into a radiant blue mathematical lattice array.',
      'fix/02_luwei_ult_v2',
      true
    )
  );

  // Reserved Seat 08 Biology (ZS-08, #99C25B leaf green)
  tasks.push(() =>
    callEdit(
      path.join(EXTRA_DIR, '08_biology_base.png'),
      '1024x1536',
      [STYLE_REF, BADGE_PATH],
      'Match the exact pure 2D flat cel-shaded anime art style, crisp thin lineart, 2-tone hard shadows, and pure solid white background of image 1 (NO halo above head). Full-body standing character design (head to toe, fully visible shoes) for ZHISTAR Observatory seat ZS-08 Biology specialist: gentle warm high-school girl with soft wavy olive-chestnut half-up hair adorned with a tiny geometric leaf-green glass clip, bright gentle hazel-green eyes, serene warm smile. Wearing clean matte-white modern space-station botanical lab jacket with fresh leaf-green (#99C25B) geometric piping over a neat charcoal inner dress, sheer lightweight protective lab apron panel, carrying a small glowing glass cylindrical bio-specimen pod in one hand, white lace-free sleek field boots with green accents. Wearing the exact 3-section ZHISTAR lanyard ID badge from image 2 on her chest with text "ZHISTAR" and "ZS-08" and leaf-green (#99C25B) bottom bar.',
      'extra/08_biology_base'
    )
  );

  // Reserved Seat 09 History (ZS-09, #BFA37C warm parchment gold)
  tasks.push(() =>
    callEdit(
      path.join(EXTRA_DIR, '09_history_base.png'),
      '1024x1536',
      [STYLE_REF, BADGE_PATH],
      'Match the exact pure 2D flat cel-shaded anime art style, crisp thin lineart, 2-tone hard shadows, and pure solid white background of image 1 (NO halo above head). Full-body standing character design (head to toe, fully visible shoes) for ZHISTAR Observatory seat ZS-09 History & Archive specialist: calm poised intellectual senior girl with long neat warm-espresso braided hair over one shoulder, delicate thin brass rimless glasses, gentle observant amber eyes. Wearing a sleek minimalist cloud-white space-station archivist long coat with warm parchment-gold (#BFA37C) geometric trim over a dark charcoal pleated skirt and neat dark tights, sleek white-and-brass ankle boots, holding a slender translucent holographic archive scroll case. Wearing the exact 3-section ZHISTAR lanyard ID badge from image 2 on her chest with text "ZHISTAR" and "ZS-09" and warm parchment-gold (#BFA37C) bottom bar.',
      'extra/09_history_base'
    )
  );

  // Key Visual Group Banner (7 core members)
  tasks.push(() =>
    callEdit(
      path.join(SCENE_DIR, 'key_visual_zhistar_main.png'),
      '1536x1024',
      [
        path.join(FINAL_DIR, '01_shenyan', 'base.png'),
        path.join(FINAL_DIR, '02_luwei', 'base.png'),
        path.join(FINAL_DIR, '03_jianglan', 'base.png'),
        path.join(FINAL_DIR, '04_zhouheng', 'base.png'),
        path.join(FINAL_DIR, '05_qinxian', 'base.png'),
        path.join(FINAL_DIR, '06_suli', 'base.png'),
        path.join(FINAL_DIR, '07_linyu', 'base.png'),
      ],
      'Pure 2D flat cel-shaded Japanese anime key visual group illustration (Blue Archive promo banner quality, NO halos above heads, NO text/logos). All 7 exact girls from images 1 to 7 gathered happily together inside the sunlit bright white-and-brass panoramic glass hall of an orbital space observatory overlooking a shimmering blue planet and starry horizon: center-back tall black-haired Shen Yan (img 1) smiling serenely with her optical tablet; left-center indigo-haired Lu Wei (img 2) looking calmly with her geometric slate; right-center honey-brown wavy ponytail Jiang Lan (img 3) waving brightly with her green globe; mid-left brown-bob Zhou Heng (img 4) smiling warmly; front-left silver-white twin Qin Xian (img 5, cyan eyes, left ponytail) giving a cool deadpan look; front-right silver-white twin Su Li (img 6, violet goggles, right ponytail) flashing a cheeky smirk; front-center blonde twin-tail Lin Yu (img 7, yellow hooded cape & headset) beaming proudly. Crisp luminous 2D anime lighting, joyful serene academic sci-fi atmosphere.',
      'scene/key_visual_zhistar_main'
    )
  );

  console.log(`=== Wave 1: Launching ${tasks.length} assets (concurrency=12) ===`);
  const t0 = Date.now();
  const res = await runPool(tasks, 12);
  const ok = res.filter(r => r && !r.failed && r.skipped !== 'quota').length;
  console.log(`\n=== Wave 1 finished: ${ok}/${tasks.length} ready in ${((Date.now() - t0) / 1000).toFixed(1)}s (quotaExhausted=${quotaExhausted}) ===`);
}

main();
