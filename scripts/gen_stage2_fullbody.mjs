import fs from 'node:fs';
import path from 'node:path';

const API_KEY = 'sk-u7lRYLYZLai1HJCBlcaDuCzA4vS99YyOX31URxl06On3xZSS';
const BASE_URL = 'http://newapi.wr.wstudio.work/v1';
const OUT_DIR = path.resolve('public/assets/characters/stage2_candidates');

fs.mkdirSync(OUT_DIR, { recursive: true });

// 锁定自 BA-1 的终极 2D 赛璐璐风格前缀与后缀（严格不含光环）
const STYLE_PREFIX = 'pure 2D anime style, blue archive style, official anime character visual, 1girl, solo';
const STYLE_SUFFIX =
  'modern space station synthetic composite fabric uniform, matte technical cloth and translucent frosted optical accents, no traditional cloth, no wood, no halo above head, flat colors, clean sharp hard cel shading, minimal 2-tone shadows, crisp smooth anime lineart, completely flat 2d aesthetic, no 3d render, no realistic gradients, bright cheerful transparent lighting, full body standing from head to toe, isolated on pure clean solid white background';

const CHARACTERS = [
  {
    id: '01_shenyan',
    cn: '沈砚 · 语文',
    variants: [
      {
        tag: 'v1',
        desc: 'Shen Yan, tall slender gentle older sister researcher (height 172cm), long straight silky black hair reaching waist with one side loosely pinned by a minimalist streamlined titanium-silver and warm brass hairpin antenna, soft almond dark-brown eyes with subtle crimson tint, warm serene gentle smile, modern deconstructed neo-oriental space station uniform with minimalist high mandarin collar and asymmetric diagonal placket in cool cloud-white matte synthetic fabric trimmed with delicate crimson-rose (#DF8293) optical light lines and magnetic silver clasps, lightweight semi-translucent graphite-gray long open-front outer drape with sharp geometric tailoring, fitted graphite-gray high-slit tech long skirt, sheer dark tights, minimalist cool-white and warm-brass low-heeled ankle boots, wearing a compact geometric observatory ID badge on chest, gracefully holding a slim translucent optical annotation tablet with faint crimson glow in one hand, calm poised slight side-angle standing pose'
      },
      {
        tag: 'v2',
        desc: 'Shen Yan, tall elegant gentle young woman scholar (height 172cm), graceful waist-length straight black hair partly swept to one side with a sleek minimalist silver-and-brass tech hairpin antenna, warm gentle bright eyes, soft approachable intelligent smile, futuristic minimalist deconstructed mandarin-collar space station uniform jacket in cool white synthetic fabric with soft crimson-pink (#DF8293) thin geometric trim and magnetic buckles, draped translucent slate-gray asymmetric long coat panels, sleek dark graphite-gray tech midi skirt with clean side slit, sheer black stockings, sleek white-and-brass short boots, observatory ID lanyard on chest, holding a glowing translucent optical notepad and slender stylus, poised gentle standing posture'
      }
    ]
  },
  {
    id: '02_luwei',
    cn: '陆微 · 数学',
    variants: [
      {
        tag: 'v1',
        desc: 'Lu Wei, slender sharp young senior student analyst (height 166cm), neat shoulder-length dark indigo-black hair with clean thin bangs and a minimalist silver triangular geometric hairclip on one side, cool calm narrow blue-gray eyes, composed analytical unsmiling expression with gaze slightly angled down toward her data tablet instead of looking straight at the camera, crisp cool-white cropped geometric-cut space station jacket with small stand collar and cobalt-blue (#6C9FF2) geometric shoulder and cuff accents, observatory ID badge hanging on chest, fitted dark indigo-gray high-neck synthetic inner top, high-waisted dark graphite-indigo precision pleated short skirt with ultra-thin blue metric trim at hem, sheer black tights, sleek white-and-gray lightweight tech low-top sneakers, holding a transparent holographic geometric ruler tablet with a small floating fine-line polyhedron wireframe beside it, straight crisp composed standing pose'
      },
      {
        tag: 'v2',
        desc: 'Lu Wei, slim composed female mathematics researcher (height 166cm), neat dark blue-black shoulder-length hair with clean straight bangs and a small geometric silver hair clip, cool calm analytical eyes glancing slightly sideways at her floating hologram rather than direct eye contact, neutral serious expression, clean minimalist cool-white futuristic academy uniform blazer with sharp angular cuts and ultramarine-blue (#6C9FF2) accent panels (about 20% blue accent), dark slate-indigo turtleneck innerwear, observatory chest ID card, dark navy-gray neat pleated mini skirt, black over-the-knee socks, clean white-and-slate futuristic athletic shoes, one hand holding a sleek holographic geometry tablet projecting subtle blue geometric wireframe lines, tidy upright standing pose'
      }
    ]
  },
  {
    id: '03_jianglan',
    cn: '江岚 · 地理',
    variants: [
      {
        tag: 'v1',
        desc: 'Jiang Lan, tall curvy voluptuous cheerful high school girl cartographer (height 165cm, healthy athletic hourglass figure with prominent bust), warm honey-brown wavy long hair tied in a lively high side ponytail with airy wispy bangs, bright emerald-green eyes, radiant warm friendly open smile with relaxed healing vibe, form-fitting high-elasticity cool-white synthetic inner top showing healthy curves with an observatory ID lanyard on chest, short open-front charcoal-gray and warm-white cropped field survey tech jacket with emerald-green (#5CB88A) collar trim, arm patch, and zipper details, charcoal-gray high-waisted utility shorts with a sleek thigh instrument strap, white mid-calf socks, agile white-and-charcoal aerospace field ankle boots with green accents, wearing fingerless tactical survey gloves, casually holding a small floating holographic translucent planet contour globe with glowing emerald latitude lines in one hand, other hand relaxed on hip, bright sunny relaxed standing pose'
      },
      {
        tag: 'v2',
        desc: 'Jiang Lan, tall curvy busty sunny high school girl planetary surveyor (height 165cm, generous graceful figure, wholesome cheerful atmosphere), glossy light chestnut wavy long hair styled in a half-up lively ponytail, sparkling emerald-green eyes, bright open healing smile, sleek tight-fitting off-white high-elastic synthetic inner shirt with observatory ID badge, cropped unbuttoned charcoal-and-white futuristic field jacket slightly off-shoulder at collar with jade-green (#5CB88A) geometric trim and straps, dark charcoal high-waisted A-line utility mini skirt with compact hip strap, white crew socks, modern lightweight field boots with emerald details, fingerless survey gloves, gently holding a glowing emerald holographic topographic globe sphere, open cheerful welcoming stance'
      }
    ]
  },
  {
    id: '04_zhouheng',
    cn: '周衡 · 政治',
    variants: [
      {
        tag: 'v1',
        desc: 'Zhou Heng, graceful neat clean-cut high school girl strategic advisor (height 161cm, balanced slender build, serene gentle first-love vibe), smooth neat dark-brown shoulder-length hair with inward-curled ends and tidy side-swept bangs, clear warm dark-brown eyes, calm trustworthy gentle smile with a hint of natural sweetness, minimalist futuristic academy formal space station uniform featuring a tailored symmetrical cloud-white cropped blazer with fine terracotta-red (#D86A5B) lapel and cuff piping and a geometric observatory lapel emblem, crisp white collared inner shirt with a sleek terracotta-red diamond optical ribbon clasp at neck, neat knee-length dark graphite-gray pleated skirt, dark gray knee-high socks, clean minimalist dark loafers, holding a sleek folding dual-screen transparent data slate neatly in both hands near chest, polite composed slight head-tilt standing pose'
      },
      {
        tag: 'v2',
        desc: 'Zhou Heng, clean gentle refined high school girl advisor (height 161cm), silky dark tea-brown straight medium hair curving softly at shoulders with neat bangs, clear sincere warm brown eyes, steady soft reassuring smile with subtle charm, crisp symmetrical off-white futuristic academy uniform jacket with fine terracotta-crimson (#D86A5B) geometric trim and observatory chest badge, white shirt underneath with a clean terracotta diamond optical neck clasp, modest dark charcoal pleated knee-length skirt, clean white knee-high socks, polished minimalist dark uniform shoes, gracefully cradling a compact folding transparent twin-screen holographic tablet in front of her, upright gentle approachable stance'
      }
    ]
  },
  {
    id: '05_qinxian',
    cn: '秦弦 · 物理(双子姐)',
    variants: [
      {
        tag: 'v1',
        desc: 'Qin Xian, petite agile junior-high school girl physics prodigy (height 151cm, twin older sister), light cool silver-white short hair with a small perky side-ponytail tied on her LEFT side only and a cyan-blue sensor hairclip, half-lidded sharp amused deadpan eyes in bright Cherenkov cyan-blue (#4EC9C2), cute slight pout and closed-mouth deadpan-playful stare (energetic deadpan girl), twin-style futuristic junior space station uniform: cropped cool-white technical zip jacket with LONG LEFT SLEEVE and ROLLED-UP RIGHT SLEEVE, cyan-blue anti-static strap and observatory ID badge on left shoulder, dark graphite-gray crewneck functional inner top, dark gray asymmetric geometric short skirt with cyan-blue light-piping pleat on left side, asymmetric socks with WHITE KNEE-HIGH SOCK ON LEFT LEG and SHORT ANKLE SOCK ON RIGHT LEG, white-and-cyan sleek tech sneakers, a tiny glowing cyan magnetic-levitation gyroscope spinning above her fingertips, brisk slightly leaning-forward alert standing pose'
      },
      {
        tag: 'v2',
        desc: 'Qin Xian, small nimble junior-high girl physicist (height 151cm, twin sister design), pale silver-gray short bob hair with one cute lively side tuft tied on her LEFT side and cyan geometric clip, half-open amused cyan eyes (#4EC9C2), cute pursed-lips pouting expression staring sharply yet playfully at viewer, futuristic minimalist white cropped tech hoodie-jacket worn with left sleeve full length and right sleeve pushed up, cyan (#4EC9C2) trim and observatory badge on left chest, dark charcoal fitted inner shirt, asymmetric charcoal pleated mini skirt with cyan accent flap on left, asymmetric white left knee sock and right short sock, white-and-cyan futuristic athletic shoes, hovering miniature cyan levitating gyroscope over her open palm, crisp dynamic standing pose'
      }
    ]
  },
  {
    id: '06_suli',
    cn: '苏璃 · 化学(双子妹·紫)',
    variants: [
      {
        tag: 'v1',
        desc: 'Su Li, petite mischievous junior-high school girl chemistry prodigy (height 151cm, twin younger sister mirroring Qin Xian), light pale silver-white slightly wavy short hair with a perky side-ponytail tied on her RIGHT side only, wearing translucent amethyst-violet (#A87CE8) anti-corrosion optical goggles pushed up on her forehead, bright crystal-violet eyes, smug playfully arched eyebrows and a cheeky mischievous little smirk (playful smug impish vibe), mirror-twin futuristic junior space station uniform: cropped cool-white frosted semi-translucent synthetic jacket with LONG RIGHT SLEEVE and ROLLED-UP LEFT SLEEVE, violet reagent magnetic buckle strap and observatory ID badge on right shoulder, dark graphite-gray crewneck functional inner top, dark gray asymmetric geometric short skirt with violet light-piping pleat on right side, asymmetric socks with DARK CHARCOAL KNEE-HIGH SOCK ON RIGHT LEG and SHORT ANKLE SOCK ON LEFT LEG, white-and-violet sleek tech sneakers, holding a glowing violet geometric prism molecular-bond hologram device in one hand while the other hand rests near her chin or pocket, cheeky slight head-tilt standing pose'
      },
      {
        tag: 'v2',
        desc: 'Su Li, petite cheeky junior-high girl chemist (height 151cm, mirror twin of physics sister), pale silver-white soft wavy short hair with a lively small side ponytail tied on her RIGHT side, translucent purple-tinted optical lab goggles resting on forehead, sparkling violet eyes (#A87CE8), teasing confident impish grin, mirror-asymmetric cool-white technical cropped jacket with right sleeve long and left sleeve rolled up, bright amethyst-purple (#A87CE8) accents and observatory ID badge on right side, graphite inner top, dark gray asymmetric short skirt with violet geometric accent on right, dark gray knee-high sock on right leg and short sock on left leg, white-and-purple futuristic sneakers, lightly spinning a glowing violet polygonal holographic molecule crystal in one hand, playful smug tilted stance'
      }
    ]
  },
  {
    id: '07_linyu',
    cn: '林语 · 英语(黄)',
    variants: [
      {
        tag: 'v1',
        desc: 'Lin Yu (Claire), very petite grade-skipping prodigy young girl linguist (height 142cm, smallest of the team, cute refined childlike proportions), fluffy slightly wavy light creamy-blonde short twin-tails, wearing a sleek pure-white and bright sunlit-yellow (#E8B949) bone-conduction translator headset over her ears, big sparkling clear sky-blue eyes, chin slightly raised with a proud beaming confident self-satisfied little smile, slightly oversized cute pure-white hooded aerospace short cape-jacket with dark graphite-gray inner lining and crisp bright golden-yellow (#E8B949) glowing edge piping on hood and wide sleeves, slightly large observatory ID badge hanging on chest, fitted dark graphite short-sleeve inner top, fluffy geometric dark-gray-and-white mini skirt, white over-the-knee socks with golden-yellow top stripes, cute chunky-sole pure-white futuristic ankle boots with yellow clasps, a compact glowing yellow audio-waveform holographic panel floating beside her hand, one hand proudly on hip and other hand pointing smartly at the hologram, proud confident standing pose'
      },
      {
        tag: 'v2',
        desc: 'Lin Yu (Claire), petite brilliant young skip-grade girl decoder (height 142cm, tiny adorable proportions), fluffy pale honey-cream wavy twin-tail hair, sleek white-and-yellow (#E8B949) compact futuristic translator earpieces, bright vivid sky-blue eyes, proud smug adorable little smile with chin up, cute slightly loose pure-white futuristic hooded tech poncho-hoodie with charcoal-gray contrast lining and bright warm-yellow (#E8B949) geometric trim and big cuffs, observatory ID card on chest, dark graphite pleated mini skirt, crisp white thigh-high socks with yellow bands, sleek white platform tech short boots with yellow buckles, floating golden-yellow soundwave hologram screen beside her, confident hands-on-hips energetic little genius standing pose'
      }
    ]
  }
];

async function generateOne(charInfo, variant, preferredSize = '1024x1536') {
  const fileKey = `${charInfo.id}_${variant.tag}`;
  const fullPrompt = `${STYLE_PREFIX}, ${variant.desc}, ${STYLE_SUFFIX}`;
  const outFile = path.join(OUT_DIR, `${fileKey}.png`);

  for (const size of [preferredSize, '1024x1024']) {
    const start = Date.now();
    try {
      console.log(`[Start] ${fileKey} (${size})`);
      const res = await fetch(`${BASE_URL}/images/generations`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${API_KEY}`,
        },
        body: JSON.stringify({
          model: 'gpt-image-2.6-sunburst',
          prompt: fullPrompt,
          n: 1,
          size,
        }),
      });

      if (!res.ok) {
        const errText = await res.text();
        console.warn(`[Retry/Err] ${fileKey} (${size}) HTTP ${res.status}: ${errText.slice(0, 180)}`);
        if (res.status === 400 && size === '1024x1536') continue;
        // simple retry once on 5xx/429
        await new Promise(r => setTimeout(r, 3000));
        continue;
      }

      const data = await res.json();
      const imgUrl = data.data?.[0]?.url;
      if (!imgUrl) {
        console.warn(`[No URL] ${fileKey}:`, JSON.stringify(data).slice(0, 180));
        continue;
      }

      const imgRes = await fetch(imgUrl);
      if (!imgRes.ok) {
        console.warn(`[Download Err] ${fileKey}: HTTP ${imgRes.status}`);
        continue;
      }
      const buf = Buffer.from(await imgRes.arrayBuffer());
      fs.writeFileSync(outFile, buf);
      const sec = ((Date.now() - start) / 1000).toFixed(1);
      console.log(`[Done] ${fileKey} (${size}) in ${sec}s -> ${outFile}`);
      return {
        id: charInfo.id,
        cn: charInfo.cn,
        tag: variant.tag,
        fileKey,
        size,
        localPath: `public/assets/characters/stage2_candidates/${fileKey}.png`,
        url: imgUrl,
        prompt: fullPrompt,
      };
    } catch (err) {
      console.error(`[Exception] ${fileKey} (${size}):`, err.message);
      await new Promise(r => setTimeout(r, 2000));
    }
  }
  return { id: charInfo.id, cn: charInfo.cn, tag: variant.tag, fileKey, failed: true };
}

async function runPool(tasks, concurrency = 7) {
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
  for (const ch of CHARACTERS) {
    for (const v of ch.variants) {
      tasks.push(() => generateOne(ch, v, '1024x1536'));
    }
  }
  console.log(`Launching Stage 2 full-body generation: ${tasks.length} images (concurrency=7)...`);
  const t0 = Date.now();
  const results = await runPool(tasks, 7);
  const totalSec = ((Date.now() - t0) / 1000).toFixed(1);
  fs.writeFileSync(path.join(OUT_DIR, 'manifest.json'), JSON.stringify(results, null, 2), 'utf-8');
  const ok = results.filter(r => !r.failed).length;
  console.log(`\n=== Stage 2 complete: ${ok}/${results.length} succeeded in ${totalSec}s ===`);
}

main();
