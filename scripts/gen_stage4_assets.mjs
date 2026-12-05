import fs from 'node:fs';
import path from 'node:path';

const API_KEY = 'sk-u7lRYLYZLai1HJCBlcaDuCzA4vS99YyOX31URxl06On3xZSS';
const BASE_URL = 'http://newapi.wr.wstudio.work/v1';

const BASE_DIR = path.resolve('public/assets/characters/base_v1_zhistar');
const SHEET_DIR = path.resolve('public/assets/characters/stage3_sheets');
const FINAL_DIR = path.resolve('public/assets/characters/final');

fs.mkdirSync(FINAL_DIR, { recursive: true });

const STYLE_LOCK =
  'Strictly preserve the exact character identity, face, eyes, hair, hair accessories, ZHISTAR 3-section ID badge, outfit details, and color palette from image 1 and image 2. Pure 2D flat cel-shaded anime style (Blue Archive clean 2D visual novel aesthetic), crisp thin lineart, clean 2-tone hard shadows, zero 3D render, zero realistic shading, NO halo above head, NO SCHALE text, NO crosshair reticle.';

const CHARS = [
  {
    id: '01_shenyan',
    cn: '01 语文·沈砚',
    seat: 'ZS-01',
    color: 'crimson-rose (#DF8293)',
    praise:
      'Upper-body half-body portrait (from mid-thigh up) of Shen Yan on pure clean solid white background. New pose and expression: eyes curving warmly in a serene appreciative gentle smile, graceful slight nod, one hand lightly raising her slender optical stylus near her chin while the other hand holds her translucent crimson-glow optical annotation tablet. Keep her waist-length black hair, silver-brass hairpin antenna on her left, neo-oriental white mandarin-collar uniform, translucent gray outer drape, and ZS-01 crimson ZHISTAR badge.',
    guide:
      'Upper-body half-body portrait (from mid-thigh up) of Shen Yan on pure clean solid white background. New pose and expression: gentle thoughtful expression with softly knit eyebrows, resting one delicate fingertip lightly against her lower lip/chin in contemplation while her other hand tilts her translucent crimson optical annotation tablet toward the viewer as if guiding close reading of context. Keep all exact outfit and hairpin details.',
    ult:
      'Dynamic horizontal widescreen anime skill cut-in illustration (1536x1024) of Shen Yan on a clean bright minimalist white-to-pale-ivory backdrop with sharp crimson-rose (#DF8293) and warm brass geometric astrolabe light arcs. Dynamic diagonal camera tilt: Shen Yan sweeping her translucent outer sleeve gracefully forward, eyes bright, sharp, and focused with a poised confident slight smile, swinging her glowing optical stylus to trace sleek crimson star-orbit calligraphic geometric light ribbons across the air (abstract glowing geometric strokes, no messy text). Clean 2D cel shading.',
    chibi:
      'Super adorable 2.5-head-tall chibi full-body anime character illustration of Shen Yan standing happily on a pure clean solid white background. Keep her long black hair, tiny titanium-brass hairpin antenna, simplified cute neo-oriental white top with crimson trim, translucent gray mini drape, tiny ZS-01 badge, dark slit skirt, and tiny white-brass boots, hugging a miniature glowing crimson optical tablet with a sweet gentle smile. Pure flat 2D cel shading, crisp outlines.',
    expr:
      'Clean 2x2 grid (four equal square headshot portrait panels neatly separated by thin light-gray border lines, NO text labels anywhere) showing Shen Yan from the shoulders up in the exact same framing, outfit collar, black hair, and hairpin, displaying 4 distinct anime facial expressions: TOP-LEFT calm gentle default smile; TOP-RIGHT beaming warmly proud closed-eye happy smile; BOTTOM-LEFT mildly serious thoughtful furrowed-brow focus; BOTTOM-RIGHT softly surprised widening eyes with a delicate light pink blush. Pure flat 2D cel shading, solid pure white background in every panel.'
  },
  {
    id: '02_luwei',
    cn: '02 数学·陆微',
    seat: 'ZS-02',
    color: 'cobalt-blue (#6C9FF2)',
    praise:
      'Upper-body half-body portrait (from mid-thigh up) of Lu Wei on pure clean solid white background. New pose and expression: a rare, subtle, genuine soft upward curve at the corners of her mouth, looking directly toward the viewer for once with clear approving blue-gray eyes, raising one slender index finger slightly in quiet acknowledgment while holding her holographic geometry tablet tucked under the other arm. Keep her dark indigo shoulder-length hair, silver triangle hairclip, white geometric jacket with cobalt-blue panels, and ZS-02 ZHISTAR chest badge.',
    guide:
      'Upper-body half-body portrait (from mid-thigh up) of Lu Wei on pure clean solid white background. New pose and expression: cool focused analytical expression with gaze lowered intently onto her glowing holographic geometry tablet, one fingertip tapping a floating blue wireframe polyhedron to point out a logical error with calm precision. Keep all exact uniform and ZS-02 badge details.',
    ult:
      'Dynamic horizontal widescreen anime skill cut-in illustration (1536x1024) of Lu Wei on a clean bright minimalist white-to-pale-ice backdrop accented with crisp cobalt-blue (#6C9FF2) geometric coordinate grids and sharp glowing wireframe polyhedra. Dynamic angled action framing: Lu Wei leaning forward decisively with crisp cool sharp eyes, extending one hand forward as her holographic geometric ruler unfolds into a radiant blue mathematical lattice array around her. Clean 2D cel shading.',
    chibi:
      'Super adorable 2.5-head-tall chibi full-body anime character illustration of Lu Wei standing neatly on a pure clean solid white background. Keep her neat dark indigo bob hair, tiny silver triangle clip, cute white geometric jacket with blue trim, tiny ZS-02 badge, pleated skirt, dark tights, and tiny white sneakers, holding a miniature glowing blue wireframe cube with a cool tiny poker-face expression. Pure flat 2D cel shading, crisp outlines.',
    expr:
      'Clean 2x2 grid (four equal square headshot portrait panels neatly separated by thin light-gray border lines, NO text labels anywhere) showing Lu Wei from the shoulders up in the exact same framing, white geometric collar, indigo hair, and silver triangle clip, displaying 4 distinct anime facial expressions: TOP-LEFT calm cool neutral default gaze; TOP-RIGHT rare soft subtle gentle approving smile; BOTTOM-LEFT sharp serious narrowed-eye analytical focus; BOTTOM-RIGHT slight flustered surprise with wide eyes and faint shy blush. Pure flat 2D cel shading, solid pure white background in every panel.'
  },
  {
    id: '03_jianglan',
    cn: '03 地理·江岚',
    seat: 'ZS-07',
    color: 'emerald-green (#5CB88A)',
    praise:
      'Upper-body half-body portrait (from mid-thigh up) of Jiang Lan on pure clean solid white background. New pose and expression: radiant wide beaming sunny smile with sparkling emerald eyes, enthusiastically giving a cheerful thumbs-up with her gloved hand while waving happily with the other, full of warm healing energy. Keep her curvy healthy athletic figure, honey-brown wavy side ponytail, tight cool-white inner top, ZS-07 emerald ZHISTAR chest badge, open charcoal-and-white cropped survey jacket with green accents, and fingerless gloves.',
    guide:
      'Upper-body half-body portrait (from mid-thigh up) of Jiang Lan on pure clean solid white background. New pose and expression: cute caring head-tilt with softly puffed cheeks and earnest emerald eyes, gently poking her glowing emerald holographic planet contour globe with one gloved finger as if playfully reminding the viewer to double-check the map details. Keep all exact outfit, wavy ponytail, and ZS-07 badge details.',
    ult:
      'Dynamic horizontal widescreen anime skill cut-in illustration (1536x1024) of Jiang Lan on a clean bright minimalist white-to-pale-mint backdrop filled with sleek emerald-green (#5CB88A) topographic contour rings and latitude-longitude light arcs. Dynamic energetic framing: her honey-brown wavy ponytail sweeping dramatically in the wind, bright confident smiling eyes, lifting a brilliant spinning holographic emerald globe with both gloved hands as luminous contour waves radiate outward. Clean 2D cel shading.',
    chibi:
      'Super adorable 2.5-head-tall chibi full-body anime character illustration of Jiang Lan standing energetically on a pure clean solid white background. Keep her fluffy honey-brown wavy side ponytail, bright sunny smile, cute cropped charcoal-white jacket with emerald accents, white inner top, tiny ZS-07 badge, charcoal shorts with tiny thigh strap, fingerless gloves, and little field boots, cheerfully hugging a mini glowing green holographic globe. Pure flat 2D cel shading, crisp outlines.',
    expr:
      'Clean 2x2 grid (four equal square headshot portrait panels neatly separated by thin light-gray border lines, NO text labels anywhere) showing Jiang Lan from the shoulders up in the exact same framing, honey-brown wavy ponytail, and emerald-trimmed collar, displaying 4 distinct anime facial expressions: TOP-LEFT bright warm default smile; TOP-RIGHT ecstatic closed-eye sunny laugh; BOTTOM-LEFT cute caring puffed-cheek thinking frown; BOTTOM-RIGHT playful wide-eyed surprised wink with rosy cheeks. Pure flat 2D cel shading, solid pure white background in every panel.'
  },
  {
    id: '04_zhouheng',
    cn: '04 政治·周衡',
    seat: 'ZS-06',
    color: 'terracotta-red (#D86A5B)',
    praise:
      'Upper-body half-body portrait (from mid-thigh up) of Zhou Heng on pure clean solid white background. New pose and expression: heartwarming serene curved-eye smile radiating pure trustworthy charm, neatly clasping her folding transparent dual-screen slate gently against her chest with both hands and a slight graceful bow of her head. Keep her neat inward-curled dark-brown hair, cloud-white symmetrical cropped blazer with terracotta-red piping, diamond terracotta ribbon clasp, and ZS-06 ZHISTAR badge.',
    guide:
      'Upper-body half-body portrait (from mid-thigh up) of Zhou Heng on pure clean solid white background. New pose and expression: calm earnest attentive expression leaning slightly forward, holding open her transparent folding dual-screen slate in one hand while pointing gracefully with the other hand to organize key points clearly and patiently. Keep all exact blazer, terracotta tie clasp, and ZS-06 badge details.',
    ult:
      'Dynamic horizontal widescreen anime skill cut-in illustration (1536x1024) of Zhou Heng on a clean bright minimalist white-to-warm-cream backdrop featuring crisp terracotta-red (#D86A5B) and warm brass geometric balance rings and orbital strategy lines. Dynamic poised framing: Zhou Heng with calm resolute luminous dark-brown eyes, gracefully opening her twin-screen holographic tablet outward so synchronized symmetrical red-and-gold strategy rings expand cleanly behind her. Clean 2D cel shading.',
    chibi:
      'Super adorable 2.5-head-tall chibi full-body anime character illustration of Zhou Heng standing politely on a pure clean solid white background. Keep her neat dark-brown bob hair, gentle sweet smile, tailored mini white blazer with terracotta piping and diamond clasp, tiny ZS-06 badge, dark gray pleated skirt, knee socks, and tiny loafers, neatly holding a miniature folding transparent slate. Pure flat 2D cel shading, crisp outlines.',
    expr:
      'Clean 2x2 grid (four equal square headshot portrait panels neatly separated by thin light-gray border lines, NO text labels anywhere) showing Zhou Heng from the shoulders up in the exact same framing, dark-brown hair, and white blazer with terracotta diamond clasp, displaying 4 distinct anime facial expressions: TOP-LEFT calm reliable gentle default smile; TOP-RIGHT radiant warm closed-eye sweet smile; BOTTOM-LEFT serious focused earnest advising expression; BOTTOM-RIGHT cute flustered mild surprise with soft pink blush. Pure flat 2D cel shading, solid pure white background in every panel.'
  },
  {
    id: '05_qinxian',
    cn: '05 物理·秦弦(双子姐)',
    seat: 'ZS-04',
    color: 'Cherenkov cyan-blue (#4EC9C2)',
    praise:
      'Upper-body half-body portrait (from mid-thigh up) of Qin Xian on pure clean solid white background. New pose and expression: signature deadpan half-lidded cyan eyes now sparkling brightly with quiet amusement and pride, tiny hidden smirk at the corner of her closed mouth, briskly giving a cool little thumbs-up with her rolled-up right hand while a cyan levitating gyroscope spins happily near her left shoulder. Strictly preserve her LEFT side ponytail, cyan hairclip, LONG LEFT SLEEVE with cyan ZS-04 ZHISTAR armband badge, and ROLLED-UP RIGHT SLEEVE.',
    guide:
      'Upper-body half-body portrait (from mid-thigh up) of Qin Xian on pure clean solid white background. New pose and expression: adorably grumpy puffed-cheek pout with half-lidded cyan deadpan eyes staring intently straight at the viewer, arms lightly crossed or one finger poking forward as if saying "re-check the forces", with her miniature cyan gyroscope paused beside her. Strictly keep LEFT ponytail, LONG LEFT SLEEVE with ZS-04 cyan armband, and ROLLED-UP RIGHT SLEEVE.',
    ult:
      'Dynamic horizontal widescreen anime skill cut-in illustration (1536x1024) of Qin Xian on a clean bright minimalist white-to-pale-cyan backdrop bursting with crisp Cherenkov cyan-blue (#4EC9C2) electromagnetic field rings and sleek vector motion lines. Dynamic brisk action framing: Qin Xian leaning forward sharply with fiercely bright half-lidded eyes and determined pout, pressing one palm down onto a blazing high-speed spinning cyan magnetic gyroscope unleashing concentric cyan shock rings. Strictly keep LEFT ponytail and asymmetric sleeves.',
    chibi:
      'Super adorable 2.5-head-tall chibi full-body anime character illustration of Qin Xian standing briskly on a pure clean solid white background. Strictly keep her silver-white hair with LEFT side ponytail, cute deadpan pouty face with cyan eyes, cropped white jacket with LONG LEFT SLEEVE (tiny cyan ZS-04 armband) and ROLLED-UP RIGHT SLEEVE, asymmetric cyan-striped skirt, LEFT WHITE KNEE SOCK and RIGHT SHORT SOCK, and cyan sneakers, balancing a tiny glowing cyan gyroscope on her fingertip. Pure flat 2D cel shading, crisp outlines.',
    expr:
      'Clean 2x2 grid (four equal square headshot portrait panels neatly separated by thin light-gray border lines, NO text labels anywhere) showing Qin Xian from the shoulders up in the exact same framing, silver-white hair with LEFT side ponytail, and cyan hairclip, displaying 4 distinct anime facial expressions: TOP-LEFT signature amused half-lidded deadpan slight pout; TOP-RIGHT bright-eyed quietly pleased tiny closed-mouth smug smile; BOTTOM-LEFT extra grumpy puffed-cheek pout staring sharply; BOTTOM-RIGHT cute startled wide-eyed slight blush. Pure flat 2D cel shading, solid pure white background in every panel.'
  },
  {
    id: '06_suli',
    cn: '06 化学·苏璃(双子妹)',
    seat: 'ZS-05',
    color: 'amethyst violet (#A87CE8)',
    praise:
      'Upper-body half-body portrait (from mid-thigh up) of Su Li on pure clean solid white background. New pose and expression: playful smug impish grin with arched eyebrows and sparkling violet eyes, tilting her head with one hand on her hip and the other playfully beckoning or flashing a cheeky V-sign as if teasing "not bad at all~". Strictly preserve her silver-white wavy hair with RIGHT side ponytail, translucent violet goggles on forehead, LONG RIGHT SLEEVE with violet ZS-05 ZHISTAR armband badge, and ROLLED-UP LEFT SLEEVE.',
    guide:
      'Upper-body half-body portrait (from mid-thigh up) of Su Li on pure clean solid white background. New pose and expression: teasing knowing half-smirk with one raised eyebrow, resting her chin in one palm while holding out her glowing violet geometric prism molecular-bond hologram slightly forward as if dangling the key hint right in front of the viewer. Strictly keep RIGHT ponytail, forehead purple goggles, LONG RIGHT SLEEVE with ZS-05 violet armband, and ROLLED-UP LEFT SLEEVE.',
    ult:
      'Dynamic horizontal widescreen anime skill cut-in illustration (1536x1024) of Su Li on a clean bright minimalist white-to-pale-lavender backdrop energized with vivid amethyst-violet (#A87CE8) hexagonal molecular lattice chains and crystalline prism sparks. Dynamic mischievous action framing: Su Li flashing a bold thrilled impish grin with glowing violet eyes, snapping her fingers as geometric purple molecular prisms erupt in a sleek radiant chain resonance behind her. Strictly keep RIGHT ponytail, forehead purple goggles, and asymmetric sleeves.',
    chibi:
      'Super adorable 2.5-head-tall chibi full-body anime character illustration of Su Li standing mischievously on a pure clean solid white background. Strictly keep her silver-white wavy hair with RIGHT side ponytail, translucent violet forehead goggles, cheeky smug smirk, cropped white jacket with LONG RIGHT SLEEVE (tiny violet ZS-05 armband) and ROLLED-UP LEFT SLEEVE, asymmetric violet-trim skirt, RIGHT DARK CHARCOAL KNEE SOCK and LEFT SHORT SOCK, and purple sneakers, playfully juggling a mini glowing violet molecule crystal. Pure flat 2D cel shading, crisp outlines.',
    expr:
      'Clean 2x2 grid (four equal square headshot portrait panels neatly separated by thin light-gray border lines, NO text labels anywhere) showing Su Li from the shoulders up in the exact same framing, silver-white hair with RIGHT side ponytail, and violet goggles on forehead, displaying 4 distinct anime facial expressions: TOP-LEFT signature teasing smug little smirk; TOP-RIGHT gleeful laughing impish grin with one eye winking; BOTTOM-LEFT skeptical arched-brow mocking stare; BOTTOM-RIGHT caught-off-guard flustered wide-eyed blush. Pure flat 2D cel shading, solid pure white background in every panel.'
  },
  {
    id: '07_linyu',
    cn: '07 英语·林语',
    seat: 'ZS-03',
    color: 'sunlit golden-yellow (#E8B949)',
    praise:
      'Upper-body half-body portrait (from mid-thigh up) of Lin Yu (Claire) on pure clean solid white background. New pose and expression: chin proudly tilted up with a radiant triumphant big smile and sparkling sky-blue eyes, both hands planted confidently on her hips in her wide-sleeved white-and-yellow hooded short cape-jacket, radiating adorable grade-skipping prodigy pride. Keep her creamy-blonde wavy twin-tails, white-and-yellow translator headset, and golden-yellow ZS-03 ZHISTAR chest lanyard badge.',
    guide:
      'Upper-body half-body portrait (from mid-thigh up) of Lin Yu (Claire) on pure clean solid white background. New pose and expression: earnest little-professor expression with slightly furrowed eyebrows, one hand neatly adjusting her white-and-yellow translator headset while the other hand points up one finger decisively to correct pronunciation/grammar, with a small glowing yellow audio waveform floating beside her. Keep all exact cape-jacket, twin-tail, and ZS-03 badge details.',
    ult:
      'Dynamic horizontal widescreen anime skill cut-in illustration (1536x1024) of Lin Yu (Claire) on a clean bright minimalist white-to-pale-gold backdrop illuminated by sleek golden-yellow (#E8B949) holographic soundwave frequency wings and rhythmic acoustic rings. Dynamic energetic framing: her hooded white-and-yellow cape billowing outward, sparkling determined sky-blue eyes with a confident grin, tapping her translator headset with one hand while extending the other to unleash brilliant golden soundwave spectrum beams. Clean 2D cel shading.',
    chibi:
      'Super adorable 2.5-head-tall chibi full-body anime character illustration of Lin Yu (Claire) standing proudly on a pure clean solid white background. Keep her fluffy creamy-blonde twin-tails, tiny white-and-yellow headset, big cute white hooded cape-jacket with golden-yellow trim, tiny ZS-03 chest badge, pleated mini skirt, yellow-striped white thigh-high socks, and chunky white-yellow boots, posing proudly with hands on hips beside a miniature yellow soundwave screen. Pure flat 2D cel shading, crisp outlines.',
    expr:
      'Clean 2x2 grid (four equal square headshot portrait panels neatly separated by thin light-gray border lines, NO text labels anywhere) showing Lin Yu (Claire) from the shoulders up in the exact same framing, creamy-blonde twin-tails, white-and-yellow headset, and hooded collar, displaying 4 distinct anime facial expressions: TOP-LEFT proud beaming confident default smile; TOP-RIGHT overjoyed triumphant closed-eye giggle; BOTTOM-LEFT tiny serious knitted-brow little-teacher frown; BOTTOM-RIGHT adorable startled wide-eyed "eh?!" surprise with rosy cheeks. Pure flat 2D cel shading, solid pure white background in every panel.'
  }
];

const SLOTS = [
  { key: 'pose_praise', label: 'T2 赞许态', size: '1024x1024', field: 'praise' },
  { key: 'pose_guide', label: 'T3 纠偏态', size: '1024x1024', field: 'guide' },
  { key: 'pose_ult', label: 'T4 高能Cut-in', size: '1536x1024', field: 'ult' },
  { key: 'chibi_idle', label: 'T5 Q版小人', size: '1024x1024', field: 'chibi' },
  { key: 'expr_grid', label: 'T6 表情四格', size: '1024x1024', field: 'expr' }
];

async function generateJob(ch, slot) {
  const charDir = path.join(FINAL_DIR, ch.id);
  fs.mkdirSync(charDir, { recursive: true });

  // Copy base & sheet into final folder for complete self-contained archive
  const baseSrc = path.join(BASE_DIR, `${ch.id}_base.png`);
  const sheetSrc = path.join(SHEET_DIR, `${ch.id}_sheet.png`);
  const baseDst = path.join(charDir, 'base.png');
  const sheetDst = path.join(charDir, 'sheet.png');
  if (!fs.existsSync(baseDst)) fs.copyFileSync(baseSrc, baseDst);
  if (!fs.existsSync(sheetDst)) fs.copyFileSync(sheetSrc, sheetDst);

  const outFile = path.join(charDir, `${slot.key}.png`);
  if (fs.existsSync(outFile) && fs.statSync(outFile).size > 20000) {
    console.log(`[Skip existing] ${ch.id}/${slot.key}.png`);
    return {
      charId: ch.id,
      cn: ch.cn,
      slot: slot.key,
      label: slot.label,
      size: slot.size,
      localPath: `public/assets/characters/final/${ch.id}/${slot.key}.png`,
      skipped: true,
    };
  }

  const baseBuf = fs.readFileSync(baseSrc);
  const sheetBuf = fs.readFileSync(sheetSrc);
  const prompt = `${STYLE_LOCK} ${ch[slot.field]}`;

  for (let attempt = 1; attempt <= 3; attempt++) {
    const t0 = Date.now();
    try {
      console.log(`[Start] ${ch.id}/${slot.key} (${slot.size}) #${attempt}`);
      const form = new FormData();
      form.append('model', 'gpt-image-2.6-sunburst');
      form.append('image[]', new Blob([baseBuf], { type: 'image/png' }), `${ch.id}_base.png`);
      form.append('image[]', new Blob([sheetBuf], { type: 'image/png' }), `${ch.id}_sheet.png`);
      form.append('prompt', prompt);
      form.append('size', slot.size);

      const res = await fetch(`${BASE_URL}/images/edits`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${API_KEY}` },
        body: form,
      });

      if (!res.ok) {
        const err = await res.text();
        console.warn(`[Err] ${ch.id}/${slot.key} HTTP ${res.status}: ${err.slice(0, 180)}`);
        await new Promise(r => setTimeout(r, 3500 * attempt));
        continue;
      }

      const data = await res.json();
      const url = data.data?.[0]?.url;
      if (!url) {
        console.warn(`[NoURL] ${ch.id}/${slot.key}`);
        await new Promise(r => setTimeout(r, 2500));
        continue;
      }

      const imgRes = await fetch(url);
      if (!imgRes.ok) {
        console.warn(`[DLSerr] ${ch.id}/${slot.key} HTTP ${imgRes.status}`);
        await new Promise(r => setTimeout(r, 2500));
        continue;
      }

      const buf = Buffer.from(await imgRes.arrayBuffer());
      fs.writeFileSync(outFile, buf);
      const sec = ((Date.now() - t0) / 1000).toFixed(1);
      console.log(`[Done] ${ch.id}/${slot.key} in ${sec}s`);
      return {
        charId: ch.id,
        cn: ch.cn,
        slot: slot.key,
        label: slot.label,
        size: slot.size,
        localPath: `public/assets/characters/final/${ch.id}/${slot.key}.png`,
        url,
      };
    } catch (e) {
      console.error(`[Ex] ${ch.id}/${slot.key}:`, e.message);
      await new Promise(r => setTimeout(r, 3000 * attempt));
    }
  }
  return { charId: ch.id, cn: ch.cn, slot: slot.key, label: slot.label, failed: true };
}

async function runPool(tasks, concurrency = 10) {
  const results = new Array(tasks.length);
  let nextIdx = 0;
  async function worker() {
    while (nextIdx < tasks.length) {
      const i = nextIdx++;
      results[i] = await tasks[i]();
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, tasks.length) }, worker));
  return results;
}

async function main() {
  const tasks = [];
  // Order by slot first so T2 finishes first, then T3, T4, T5, T6
  for (const slot of SLOTS) {
    for (const ch of CHARS) {
      tasks.push(() => generateJob(ch, slot));
    }
  }
  console.log(`Launching Stage 4 full asset batch: ${tasks.length} images (concurrency=10)...`);
  const t0 = Date.now();
  const results = await runPool(tasks, 10);
  const totalSec = ((Date.now() - t0) / 1000).toFixed(1);
  fs.writeFileSync(path.join(FINAL_DIR, 'manifest_stage4.json'), JSON.stringify(results, null, 2), 'utf-8');
  const ok = results.filter(r => !r.failed).length;
  console.log(`\n=== Stage 4 complete: ${ok}/${results.length} succeeded in ${totalSec}s ===`);
}

main();
