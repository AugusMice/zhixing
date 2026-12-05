import fs from 'node:fs';
import path from 'node:path';

const API_KEY = 'sk-u7lRYLYZLai1HJCBlcaDuCzA4vS99YyOX31URxl06On3xZSS';
const BASE_URL = 'http://newapi.wr.wstudio.work/v1';

const FINAL_DIR = path.resolve('public/assets/characters/final');
const EXTRA_DIR = path.resolve('public/assets/characters/extra');
const CARD_DIR = path.resolve('public/assets/cards');
const SHIP_DIR = path.resolve('public/assets/ships');
for (const d of [CARD_DIR, SHIP_DIR]) fs.mkdirSync(d, { recursive: true });

let quotaExhausted = false;

const STYLE_LOCK =
  'Strictly preserve the exact character identity, face, eyes, hair, hair accessories, ZHISTAR 3-section ID badge, outfit details, and color palette from image 1 and image 2. Pure 2D flat cel-shaded anime style (Blue Archive clean 2D visual novel aesthetic), crisp thin lineart, clean 2-tone hard shadows, zero 3D render, NO halo above head, NO SCHALE text.';

const CHARS = [
  {
    id: '01_shenyan',
    victory:
      'Upper-body half-body portrait (from mid-thigh up) of Shen Yan on pure clean solid white background. New pose and expression: radiant serene triumphant smile, gently folding one hand over her chest while holding her glowing crimson stylus elegantly outward as tiny crimson-and-brass starlight petals swirl lightly beside her sleeve.',
    fluster:
      'Upper-body half-body portrait (from mid-thigh up) of Shen Yan on pure clean solid white background. New pose and expression: rare adorable surprised expression, eyes slightly wide with a delicate rosy blush on her cheeks, raising one graceful sleeve-draped hand lightly near her lips in gentle flustered astonishment.'
  },
  {
    id: '02_luwei',
    victory:
      'Upper-body half-body portrait (from mid-thigh up) of Lu Wei on pure clean solid white background. New pose and expression: poised subtle proud smile with crystal-clear approving blue-gray eyes, closing her holographic geometry slate neatly with both hands and giving a crisp satisfied nod ("Q.E.D.").',
    fluster:
      'Upper-body half-body portrait (from mid-thigh up) of Lu Wei on pure clean solid white background. New pose and expression: rare adorable flustered expression when praised unexpectedly, glancing slightly away to the side with widened blue-gray eyes and a faint pink blush across her cheeks, hugging her geometry tablet slightly higher near her chest.'
  },
  {
    id: '03_jianglan',
    victory:
      'Upper-body half-body portrait (from mid-thigh up) of Jiang Lan on pure clean solid white background. New pose and expression: dazzling triumphant sunny grin, winking cheerfully with one eye while flashing a crisp energetic peace sign beside her cheek and resting her other gloved hand proudly on her hip.',
    fluster:
      'Upper-body half-body portrait (from mid-thigh up) of Jiang Lan on pure clean solid white background. New pose and expression: cute bashful surprised expression, rosy cheeks and wide sparkling emerald eyes, playfully scratching the back of her neck/ponytail with a sheepish "ehehe, caught me!" grin.'
  },
  {
    id: '04_zhouheng',
    victory:
      'Upper-body half-body portrait (from mid-thigh up) of Zhou Heng on pure clean solid white background. New pose and expression: glowing proud heartwarming smile, holding up a tiny bright thumbs-up with a gentle encouraging posture and her transparent slate tucked neatly under her other arm.',
    fluster:
      'Upper-body half-body portrait (from mid-thigh up) of Zhou Heng on pure clean solid white background. New pose and expression: adorable flustered surprise, soft pink blush on her cheeks, wide round dark-brown eyes, gently pressing both fingertips near her chin as if shyly flattered.'
  },
  {
    id: '05_qinxian',
    victory:
      'Upper-body half-body portrait (from mid-thigh up) of Qin Xian on pure clean solid white background. New pose and expression: quietly triumphant cool deadpan look, eyes gleaming brightly with a tiny satisfied smirk, effortlessly balancing two spinning glowing cyan gyroscopes above her fingertips. Strictly keep LEFT ponytail, LONG LEFT SLEEVE with cyan ZS-04 armband, and ROLLED-UP RIGHT SLEEVE.',
    fluster:
      'Upper-body half-body portrait (from mid-thigh up) of Qin Xian on pure clean solid white background. New pose and expression: super cute startled wide-eyed fluster, deadpan composure momentarily broken with rosy cheeks and tiny "o" mouth, pulling her long left sleeve cuff slightly up near her chin. Strictly keep LEFT ponytail and asymmetric sleeves.'
  },
  {
    id: '06_suli',
    victory:
      'Upper-body half-body portrait (from mid-thigh up) of Su Li on pure clean solid white background. New pose and expression: exuberant triumphant smug grin with one eye winking mischievously, snapping her fingers proudly as glowing purple crystal sparkles pop behind her shoulder. Strictly keep RIGHT ponytail, translucent violet forehead goggles, LONG RIGHT SLEEVE with violet ZS-05 armband, and ROLLED-UP LEFT SLEEVE.',
    fluster:
      'Upper-body half-body portrait (from mid-thigh up) of Su Li on pure clean solid white background. New pose and expression: hilarious rare flustered panic when her teasing backfires, blushing bright pink with wide startled violet eyes and slightly waving both hands defensively in "w-wait a second!" embarrassment. Strictly keep RIGHT ponytail, forehead goggles, and asymmetric sleeves.'
  },
  {
    id: '07_linyu',
    victory:
      'Upper-body half-body portrait (from mid-thigh up) of Lin Yu (Claire) on pure clean solid white background. New pose and expression: beaming radiant triumphant wink, making a confident finger-gun / "A+!" gesture with sparkling golden star motes around her, hooded yellow-trimmed cape flaring cutely.',
    fluster:
      'Upper-body half-body portrait (from mid-thigh up) of Lin Yu (Claire) on pure clean solid white background. New pose and expression: adorable pouty flustered blush, wide sparkling sky-blue eyes with puffed pink cheeks, holding both hands up near her headset earcups in cute "eh?! no fair!" surprise.'
  },
];

const GENERAL_ASSETS = [
  {
    file: path.join(SHIP_DIR, 'ship_zhistar_flagship.png'),
    size: '1024x1024',
    prompt:
      'Pure 2D flat cel-shaded anime game spaceship sprite on pure clean solid white background (Blue Archive clean light sci-fi mecha/vehicle design, crisp thin dark outlines, 2-tone cel shading, NO text, NO UI). Player flagship "ZHISTAR Observation Frigate": sleek minimalist matte-white and deep-indigo hull with delicate warm brushed brass astrolabe wing-rings, luminous cyan twin ion thrusters, graceful scholarly research-cruiser silhouette viewed in clean 3/4 side-top angle.'
  },
  {
    file: path.join(SHIP_DIR, 'ship_probe_drone.png'),
    size: '1024x1024',
    prompt:
      'Pure 2D flat cel-shaded anime game sci-fi probe sprite on pure clean solid white background (Blue Archive clean light sci-fi design, crisp thin dark outlines, NO text). "ZHISTAR Reconnaissance Drone": adorable sleek spherical matte-white orbital survey drone ringed by a polished brass gimbal halo, glowing cyan lens eye, and tiny folding solar-wing fins.'
  },
  {
    file: path.join(CARD_DIR, 'card_schedule_0cost.png'),
    size: '1024x1024',
    prompt:
      'Pure 2D flat cel-shaded anime game skill card illustration (NO text, NO frame, NO people). "0-Cost Schedule Operator" tactical card art: sleek minimalist white-and-cyan rotating holographic tactical clockwork wheel and crisp light-blue flow arrows connecting translucent data cubes on a clean deep indigo background.'
  },
  {
    file: path.join(CARD_DIR, 'card_overclock_3cost.png'),
    size: '1024x1024',
    prompt:
      'Pure 2D flat cel-shaded anime game skill card illustration (NO text, NO frame, NO people). "3-Cost Restricted Algorithm Overclock" ultimate card art: blazing golden-white and crimson-brass supernova geometric star-lattice erupting inside a triple concentric orbital containment ring, intense luminous crisp anime sci-fi energy.'
  },
  {
    file: path.join(CARD_DIR, 'card_emergence_revenge.png'),
    size: '1024x1024',
    prompt:
      'Pure 2D flat cel-shaded anime game skill card illustration (NO text, NO frame, NO people). "Positive Emergence" (wrong-question redemption) card art: fractured dark geometric prism crystal mending itself with blazing warm gold and luminous sky-blue light beams radiating upward like a phoenix of pure geometry.'
  },
  {
    file: path.join(CARD_DIR, 'card_shield_protocol.png'),
    size: '1024x1024',
    prompt:
      'Pure 2D flat cel-shaded anime game skill card illustration (NO text, NO frame, NO people). "Negative-Entropy Barrier" defense card art: pristine layered translucent hexagonal cyan-and-white energy shield dome reinforced by warm brushed brass orbital anchor rings deflecting tiny dark-red entropy sparks.'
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
  // 1. Ships & generic tactical cards (6)
  for (const g of GENERAL_ASSETS) {
    tasks.push(() => callGenerate(g.file, g.size, g.prompt, `gen/${path.basename(g.file)}`));
  }
  // 2. 7x victory + 7x fluster poses (14)
  for (const key of ['victory', 'fluster']) {
    for (const ch of CHARS) {
      const dir = path.join(FINAL_DIR, ch.id);
      tasks.push(() =>
        callEdit(
          path.join(dir, `pose_${key}.png`),
          '1024x1024',
          [path.join(dir, 'base.png'), path.join(dir, 'sheet.png')],
          `${STYLE_LOCK} ${ch[key]}`,
          `${ch.id}/pose_${key}`
        )
      );
    }
  }
  // 3. Reserved Bio & History sheets + chibis + expr grids (6)
  const extras = [
    { id: '08_biology', label: 'Biology specialist (ZS-08, leaf-green #99C25B)' },
    { id: '09_history', label: 'History archivist (ZS-09, warm parchment-gold #BFA37C)' }
  ];
  for (const ex of extras) {
    const base = path.join(EXTRA_DIR, `${ex.id}_base.png`);
    if (fs.existsSync(base)) {
      tasks.push(() =>
        callEdit(
          path.join(EXTRA_DIR, `${ex.id}_sheet.png`),
          '1536x1024',
          [base],
          `Pure 2D flat cel-shaded anime character turnaround reference sheet (Blue Archive style, pure solid white background, NO text, NO halo). Strictly preserve the exact character ${ex.label} from image 1 in 3 full-body views side-by-side at identical height: LEFT front view, CENTER side profile view, RIGHT back view.`,
          `extra/${ex.id}_sheet`
        )
      );
      tasks.push(() =>
        callEdit(
          path.join(EXTRA_DIR, `${ex.id}_chibi.png`),
          '1024x1024',
          [base],
          `Super adorable 2.5-head-tall chibi full-body anime character illustration of ${ex.label} from image 1 on pure clean solid white background, keeping all exact hair, outfit, badge, and color details, cheerful cute pose. Pure flat 2D cel shading, NO halo.`,
          `extra/${ex.id}_chibi`
        )
      );
      tasks.push(() =>
        callEdit(
          path.join(EXTRA_DIR, `${ex.id}_expr_grid.png`),
          '1024x1024',
          [base],
          `Clean 2x2 grid (four equal square headshot portrait panels separated by thin light-gray lines, NO text labels) of the exact character ${ex.label} from image 1 on pure solid white background: TOP-LEFT gentle default smile; TOP-RIGHT beaming closed-eye happy smile; BOTTOM-LEFT serious thoughtful focus; BOTTOM-RIGHT cute startled blush. Pure flat 2D cel shading.`,
          `extra/${ex.id}_expr_grid`
        )
      );
    }
  }

  console.log(`=== Wave 4: Launching ${tasks.length} assets (concurrency=12) ===`);
  const t0 = Date.now();
  const res = await runPool(tasks, 12);
  const ok = res.filter(r => r && !r.failed && r.skipped !== 'quota').length;
  console.log(`\n=== Wave 4 finished: ${ok}/${tasks.length} ready in ${((Date.now() - t0) / 1000).toFixed(1)}s (quotaExhausted=${quotaExhausted}) ===`);
}

main();
