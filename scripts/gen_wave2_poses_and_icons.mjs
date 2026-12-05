import fs from 'node:fs';
import path from 'node:path';

const API_KEY = 'sk-u7lRYLYZLai1HJCBlcaDuCzA4vS99YyOX31URxl06On3xZSS';
const BASE_URL = 'http://newapi.wr.wstudio.work/v1';

const FINAL_DIR = path.resolve('public/assets/characters/final');
const ICON_DIR = path.resolve('public/assets/icons_sheets');
fs.mkdirSync(ICON_DIR, { recursive: true });

let quotaExhausted = false;

const STYLE_LOCK =
  'Strictly preserve the exact character identity, face, eyes, hair, hair accessories, ZHISTAR 3-section ID badge, outfit details, and color palette from image 1 and image 2. Pure 2D flat cel-shaded anime style (Blue Archive clean 2D visual novel aesthetic), crisp thin lineart, clean 2-tone hard shadows, zero 3D render, NO halo above head, NO SCHALE text.';

const CHARS = [
  {
    id: '01_shenyan',
    focus:
      'Upper-body half-body portrait (from mid-thigh up) of Shen Yan on pure clean solid white background. New pose and expression: calm resolute focused scholarly gaze, head tilted slightly down as she holds her translucent crimson optical tablet steady with one hand and writes swiftly across it with her slender metallic stylus in the other, sleeve draping neatly, quiet concentration.',
    rest:
      'Upper-body half-body portrait (from mid-thigh up) of Shen Yan on pure clean solid white background. New pose and expression: relaxed cozy off-duty smile, eyes softly half-closed in peaceful contentment, cradling a sleek minimalist white-and-brass ceramic teacup with both hands, tiny wisp of gentle steam rising, serene gentle atmosphere.',
    cheer:
      'Super adorable 2.5-head-tall chibi full-body anime character illustration of Shen Yan celebrating happily on pure solid white background. Joyful curved-eye big smile, hopping lightly on one foot with both arms raised gracefully, tiny crimson-rose geometric sparkles around her, keeping her exact long black hair, hairpin antenna, neo-oriental white top, translucent drape, and tiny ZS-01 badge. Pure flat 2D cel shading.'
  },
  {
    id: '02_luwei',
    focus:
      'Upper-body half-body portrait (from mid-thigh up) of Lu Wei on pure clean solid white background. New pose and expression: sharp intense deep-focus analytical gaze, eyes slightly narrowed, holding a sleek transparent blue geometric ruler horizontally with both hands to measure a floating crisp cobalt-blue wireframe graph in front of her, poised and unshakable.',
    rest:
      'Upper-body half-body portrait (from mid-thigh up) of Lu Wei on pure clean solid white background. New pose and expression: rare quiet relaxed off-duty moment, resting her cheek lightly against one palm while her other hand holds a sleek matte-white insulated coffee tumbler, calm sleepy-soft gaze with the faintest peaceful smile.',
    cheer:
      'Super adorable 2.5-head-tall chibi full-body anime character illustration of Lu Wei celebrating quietly on pure solid white background. Cute rare happy gentle smile with sparkling blue-gray eyes, raising one fist modestly in a small victory pump while tiny cobalt-blue wireframe stars sparkle beside her, keeping her exact indigo bob hair, silver triangle clip, white-and-blue geometric jacket, and tiny ZS-02 badge. Pure flat 2D cel shading.'
  },
  {
    id: '03_jianglan',
    focus:
      'Upper-body half-body portrait (from mid-thigh up) of Jiang Lan on pure clean solid white background. New pose and expression: determined earnest field-survey focus, eyes bright and serious, leaning forward slightly while inspecting a glowing emerald holographic topographical contour strip stretched between both gloved hands, confident surveyor energy.',
    rest:
      'Upper-body half-body portrait (from mid-thigh up) of Jiang Lan on pure clean solid white background. New pose and expression: big refreshing carefree stretch with both arms raised behind her head (or one arm stretching up while holding a sleek white sports water bottle in the other), warm sunny relaxed grin, breezy off-duty break mood.',
    cheer:
      'Super adorable 2.5-head-tall chibi full-body anime character illustration of Jiang Lan celebrating energetically on pure solid white background. Big ecstatic open-mouthed sunny laugh, jumping joyfully into the air with both gloved fists thrown up in triumph, tiny emerald compass sparkles around her, keeping her wavy honey-brown side ponytail, cropped jacket, shorts, and tiny ZS-07 badge. Pure flat 2D cel shading.'
  },
  {
    id: '04_zhouheng',
    focus:
      'Upper-body half-body portrait (from mid-thigh up) of Zhou Heng on pure clean solid white background. New pose and expression: poised earnest steady concentration, eyebrows gently drawn in thoughtful precision, looking straight ahead with dependable warm eyes while holding her open twin-screen transparent slate firmly at chest height and organizing structured notes with one fingertip.',
    rest:
      'Upper-body half-body portrait (from mid-thigh up) of Zhou Heng on pure clean solid white background. New pose and expression: soft cozy relaxed smile, clasping a warm matte-cream mug gently in one hand while the other rests comfortably at her collar, peaceful friendly "take a short break" atmosphere.',
    cheer:
      'Super adorable 2.5-head-tall chibi full-body anime character illustration of Zhou Heng celebrating sweetly on pure solid white background. Radiant closed-eye sweet smile, clapping her hands together happily with a cute little bounce, tiny terracotta-red and gold geometric stars floating around her, keeping her dark-brown bob, white blazer with terracotta trim, diamond clasp, and tiny ZS-06 badge. Pure flat 2D cel shading.'
  },
  {
    id: '05_qinxian',
    focus:
      'Upper-body half-body portrait (from mid-thigh up) of Qin Xian on pure clean solid white background. New pose and expression: fiercely focused serious deadpan stare, half-lidded cyan eyes gleaming sharply, pinching the edge of a swiftly spinning glowing cyan magnetic gyroscope floating right in front of her as crisp blue vector lines shimmer around it. Strictly keep LEFT ponytail, LONG LEFT SLEEVE with cyan ZS-04 armband, and ROLLED-UP RIGHT SLEEVE.',
    rest:
      'Upper-body half-body portrait (from mid-thigh up) of Qin Xian on pure clean solid white background. New pose and expression: adorable sleepy relaxed deadpan pout, sipping calmly through a straw from a neat white-and-cyan boxed milk/energy drink carton held in her rolled-up right hand while her left sleeve dangles casually, half-lidded comfy eyes. Strictly keep LEFT ponytail and asymmetric sleeves.',
    cheer:
      'Super adorable 2.5-head-tall chibi full-body anime character illustration of Qin Xian celebrating in her signature deadpan-cute way on pure solid white background. Quietly proud sparkly cyan eyes with a tiny pleased closed-mouth smirk, holding up both tiny peace/thumbs-up gestures briskly as tiny cyan orbit rings pop around her. Strictly keep LEFT ponytail, LONG LEFT SLEEVE with cyan ZS-04 armband, ROLLED-UP RIGHT SLEEVE, LEFT WHITE KNEE SOCK and RIGHT SHORT SOCK. Pure flat 2D cel shading.'
  },
  {
    id: '06_suli',
    focus:
      'Upper-body half-body portrait (from mid-thigh up) of Su Li on pure clean solid white background. New pose and expression: sharp gleefully intense experimental concentration, pulling her translucent violet goggles slightly with one hand (still resting on forehead/brow) while inspecting a bright glowing amethyst geometric molecular crystal hovering above her other palm, mischievous genius spark. Strictly keep RIGHT ponytail, LONG RIGHT SLEEVE with violet ZS-05 armband, and ROLLED-UP LEFT SLEEVE.',
    rest:
      'Upper-body half-body portrait (from mid-thigh up) of Su Li on pure clean solid white background. New pose and expression: lazy playful lounging smile, leaning sideways with one elbow propped on an invisible desk and resting her cheek in her palm while twirling a tiny glowing purple crystal lollipop/stylus between the fingers of her other hand, relaxed smug charm. Strictly keep RIGHT ponytail, forehead goggles, and asymmetric sleeves.',
    cheer:
      'Super adorable 2.5-head-tall chibi full-body anime character illustration of Su Li celebrating mischievously on pure solid white background. Big triumphant cheeky wink and smug laugh, leaping playfully with a double V-sign and glowing amethyst prism sparkles bursting behind her. Strictly keep RIGHT ponytail, violet forehead goggles, LONG RIGHT SLEEVE with violet ZS-05 armband, ROLLED-UP LEFT SLEEVE, RIGHT DARK CHARCOAL KNEE SOCK and LEFT SHORT SOCK. Pure flat 2D cel shading.'
  },
  {
    id: '07_linyu',
    focus:
      'Upper-body half-body portrait (from mid-thigh up) of Lin Yu (Claire) on pure clean solid white background. New pose and expression: serious determined little-prodigy focus, pressing one hand lightly against her white-and-yellow translator headset earcup to listen intently while reading a floating golden-yellow holographic transcript ribbon in front of her, sharp bright sky-blue eyes.',
    rest:
      'Upper-body half-body portrait (from mid-thigh up) of Lin Yu (Claire) on pure clean solid white background. New pose and expression: super cute cozy relaxed break, happily holding a sleek pastel-yellow cup of warm honey lemon tea with both hands tucked slightly inside her wide hooded cape sleeves, bright sweet content smile.',
    cheer:
      'Super adorable 2.5-head-tall chibi full-body anime character illustration of Lin Yu (Claire) celebrating proudly on pure solid white background. Ecstatic sparkling sky-blue eyes and triumphant big laugh, jumping joyfully with her wide hooded white-and-yellow cape flaring out like little wings and golden musical/soundwave sparkles floating around her, keeping blonde twin-tails, headset, and tiny ZS-03 badge. Pure flat 2D cel shading.'
  }
];

const ICON_SHEETS = [
  {
    file: path.join(ICON_DIR, 'icons_relics_3x3.png'),
    prompt:
      'Clean 3x3 icon sprite sheet grid on a pure clean solid white background (9 equal square icon cells separated by ultra-faint thin light-gray guide lines, NO text, NO numbers, NO labels anywhere). Pure 2D flat cel-shaded anime game UI item icons (Blue Archive clean light sci-fi item icon style), matte white, deep indigo, and warm brushed brass palette with subtle cyan/gold highlights, centered with generous white padding: ROW 1: (1) precision brass orbital astrolabe ring, (2) sleek glass quantum hourglass with glowing cyan sand, (3) translucent faceted diamond prism core; ROW 2: (4) minimalist white-and-brass vernier caliper badge, (5) luminous negative-entropy blue crystal shard in brass cradle, (6) compact superconducting cyan coil module; ROW 3: (7) sleek circular star-chart brass compass, (8) translucent holographic bookmark ribbon with gold clasp, (9) glowing miniature stellar battery cell.'
  },
  {
    file: path.join(ICON_DIR, 'icons_protocols_3x3.png'),
    prompt:
      'Clean 3x3 icon sprite sheet grid on a pure clean solid white background (9 equal square icon cells separated by ultra-faint thin light-gray guide lines, NO text, NO numbers, NO labels anywhere). Pure 2D flat cel-shaded anime game tactical consumable & battle card skill icons (Blue Archive crisp modern sci-fi UI icon style), crisp thin outlines, centered with generous white padding: ROW 1: (1) glowing cyan energy battery cell, (2) hexagonal blue holographic shield emitter, (3) sleek white-and-gold time-dilation capsule; ROW 2: (4) precision optical correction monocle lens, (5) geometric brass-and-white data decryption key, (6) glowing twin-prong resonance tuning fork; ROW 3: (7) heavy sleek orbital stabilizer anchor, (8) crimson-gold overdrive breakthrough chip module, (9) luminous white-and-cyan stargate beacon transmitter.'
  },
  {
    file: path.join(ICON_DIR, 'icons_subjects_emblems_3x3.png'),
    prompt:
      'Clean 3x3 emblem badge sprite sheet grid on a pure clean solid white background (9 equal square emblem cells separated by ultra-faint thin light-gray guide lines, NO text, NO letters, NO numbers anywhere). Minimalist luxury futuristic academy subject division metal-and-glass emblems (Blue Archive / Arknights clean geometric insignia style, pure 2D flat cel vector aesthetic, crisp dark outlines, warm brushed brass outer ring + matte white + exact subject accent color): ROW 1: (1) Chinese Literature emblem — crimson-rose (#DF8293) stylized calligraphy nib & star orbit arc; (2) Mathematics emblem — cobalt-blue (#6C9FF2) intersecting wireframe polyhedron & golden spiral; (3) English emblem — sunlit golden-yellow (#E8B949) symmetric acoustic soundwave wings & globe meridian; ROW 2: (4) Physics emblem — Cherenkov cyan (#4EC9C2) precision gyroscope rings & electromagnetic vector; (5) Chemistry emblem — amethyst violet (#A87CE8) crystalline benzene hexagon & molecular bonds; (6) Politics emblem — terracotta-red (#D86A5B) balanced precision scales & concentric orbit; ROW 3: (7) Geography emblem — emerald-green (#5CB88A) topographic contour globe & compass needle; (8) Biology emblem — leaf-green (#99C25B) geometric DNA helix & botanical leaf; (9) History emblem — warm parchment-gold (#BFA37C) open holographic scroll & hourglass.'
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
  // Priority 1: 3 icon sheets (27 high-value icons!)
  for (const s of ICON_SHEETS) {
    tasks.push(() => callGenerate(s.file, '1024x1024', s.prompt, `icons/${path.basename(s.file)}`));
  }
  // Priority 2: 7x pose_focus, 7x pose_rest, 7x chibi_cheer
  const slots = [
    { key: 'pose_focus', field: 'focus' },
    { key: 'pose_rest', field: 'rest' },
    { key: 'chibi_cheer', field: 'cheer' },
  ];
  for (const sl of slots) {
    for (const ch of CHARS) {
      const charDir = path.join(FINAL_DIR, ch.id);
      tasks.push(() =>
        callEdit(
          path.join(charDir, `${sl.key}.png`),
          '1024x1024',
          [path.join(charDir, 'base.png'), path.join(charDir, 'sheet.png')],
          `${STYLE_LOCK} ${ch[sl.field]}`,
          `${ch.id}/${sl.key}`
        )
      );
    }
  }
  console.log(`=== Wave 2: Launching ${tasks.length} assets (concurrency=12) ===`);
  const t0 = Date.now();
  const res = await runPool(tasks, 12);
  const ok = res.filter(r => r && !r.failed && r.skipped !== 'quota').length;
  console.log(`\n=== Wave 2 finished: ${ok}/${tasks.length} ready in ${((Date.now() - t0) / 1000).toFixed(1)}s (quotaExhausted=${quotaExhausted}) ===`);
}

main();
