import fs from 'node:fs';
import path from 'node:path';
import { readEnv } from './_env.mjs';

const { API_KEY, BASE_URL: ENV_BASE_URL } = readEnv();
const BASE_URL = process.env.OPENAI_BASE_URL || 'https://newapi.wr.wstudio.work/v1' || ENV_BASE_URL;
const MODEL = 'gpt-image-2.6-sunburst';

const BASE_IMG = path.resolve('public/assets/characters/final_v2/04_zhouheng/base.png');
const RAW_DIR = path.resolve('public/assets/characters/v2_candidates/04_zhouheng/pack1_raw');
const FINAL_DIR = path.resolve('public/assets/characters/final_v2/04_zhouheng');
fs.mkdirSync(RAW_DIR, { recursive: true });
fs.mkdirSync(FINAL_DIR, { recursive: true });

const LOCK_BODY =
  'CRITICAL LOCK: Keep the exact character, camera framing, full-body pose, arms, hands, folding dual-screen slate, outfit, detachable shoulder capelet, ZS-06 chest ID badge, belt pouch, pleated skirt, socks, boots, lineart, lighting, and proportions from image 1 100% IDENTICAL pixel-for-pixel. DO NOT move her body, arms, shoulders, or clothes at all. ONLY change her facial expression (eyes, eyebrows, mouth, blush/effects) and the small ahoge hair strand on top of her head. Pure 2D Blue Archive clean cel-shaded anime art style, crisp thin dark lineart, NO halo, transparent empty background.';

const JOBS = [
  {
    name: 'sheet',
    size: '1536x1024',
    transparent: false,
    outPath: path.join(FINAL_DIR, 'sheet.png'),
    prompt:
      'Official 2D anime character design turnaround reference sheet (3 full-body views side-by-side: FRONT view, SIDE profile view, BACK view) of the exact character in image 1 (Zhou Heng, ZS-06) standing neutrally in clean T/A-pose on a flat clean off-white studio reference background (#F6F4EE). Strictly preserve 100% of every outfit detail from image 1: dark tea-brown inward-curled bob hair with tiny top ahoge and warm-brass + terracotta-red enamel hairpin on her right temple, cloud-white matte technical short blazer with swallowtail front hem, asymmetric detachable cloud-white shoulder capelet with terracotta-red (#D86A5B) inner lining and warm-brass collar chain clasps, white stand-collar shirt with terracotta diamond ribbon clasp, vertical 3-section ZHISTAR ZS-06 ID card, deep titanium-gray waist belt with brass buckle and hip card pouch + stylus holster, double-layer deep graphite-gray pleated midi skirt with terracotta-red inner pleat panel and warm-brass scale ticks, graphite knee socks with terracotta-white cuff stripe, black-titanium oxford ankle boots with brass buckles. Also include a neat small detail callout on the far right corner showing the open & folded solid-framed titanium-and-brass dual-screen strategic slate with terracotta-gold diagram UI. Pure flat 2D cel shading, crisp thin anime lineart, NO halo, NO cluttered text.',
  },
  {
    name: 'expr_happy',
    size: '1024x1536',
    transparent: true,
    outPath: path.join(RAW_DIR, 'expr_happy.png'),
    prompt:
      LOCK_BODY + ' New facial expression ONLY: radiant, genuinely joyful proud anime smile, both eyes curving happily into warm crescent arcs (closed-eye or joyful sparkling curved eyes), bright open cheerful smile, delicate warm rosy blush on cheeks, tiny ahoge curving happily upward. Pure Blue Archive lively warmth.',
  },
  {
    name: 'expr_thinking',
    size: '1024x1536',
    transparent: true,
    outPath: path.join(RAW_DIR, 'expr_thinking.png'),
    prompt:
      LOCK_BODY + ' New facial expression ONLY: earnest, focused analytical thinking expression — brows gently knit together in serious concentration, clear warm brown eyes focused slightly sideward/thoughtfully as if weighing a dialectical problem, small pursed thoughtful closed mouth, tiny ahoge tilted slightly in thought.',
  },
  {
    name: 'expr_shy_gap',
    size: '1024x1536',
    transparent: true,
    outPath: path.join(RAW_DIR, 'expr_shy_gap.png'),
    prompt:
      LOCK_BODY + ' New facial expression ONLY: adorably flustered sudden full-face blush (steam-maiden gap moe after realizing she made a silly clumsy mistake) — bright rosy blush stripes across both cheeks and nose bridge, wide startled shimmering eyes glancing slightly away in embarrassment, cute wavy flustered open "awa" mouth, tiny ahoge perking straight up in shock, subtle tiny comic sweatdrop near temple.',
  },
  {
    name: 'expr_tease_or_stern',
    size: '1024x1536',
    transparent: true,
    outPath: path.join(RAW_DIR, 'expr_tease_or_stern.png'),
    prompt:
      LOCK_BODY + ' New facial expression ONLY: cute earnest lightly stern scolding / advising expression (reminding you "dialectics must look at both sides!") — gently puffed cheeks with a tiny determined pout, eyebrows angled seriously yet affectionately, bright clear eyes looking directly at the viewer with playful academic seriousness.',
  },
  {
    name: 'expr_meme',
    size: '1024x1536',
    transparent: true,
    outPath: path.join(RAW_DIR, 'expr_meme.png'),
    prompt:
      LOCK_BODY + ' New facial expression ONLY: hilarious Blue Archive Aru-style 0.5-second soul-leaving-body / brain-short-circuit comic shock meme face (like realizing mid-speech that she was holding her notes upside down) — eyes wide open with tiny shocked pinprick pupils and pale comic shock shading across her upper forehead, frozen awkward "eh?!" open mouth, dramatic comic shock lines / tiny sweatdrop beside her cheek, ahoge sticking straight up like a lightning rod. Still clean 2D anime cel-shaded style matching the rest of her sprite.',
  },
];

async function runJob(job) {
  const t0 = Date.now();
  const baseBuf = fs.readFileSync(BASE_IMG);
  const form = new FormData();
  form.append('model', MODEL);
  form.append('image[]', new Blob([baseBuf], { type: 'image/png' }), 'base.png');
  form.append('prompt', job.prompt);
  form.append('size', job.size);
  if (job.transparent) {
    form.append('background', 'transparent');
    form.append('output_format', 'png');
  }

  console.log(`[Start] ${job.name} (${job.size}, transparent=${job.transparent})`);
  const res = await fetch(`${BASE_URL}/images/edits`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${API_KEY}` },
    body: form,
  });

  if (!res.ok) {
    const txt = await res.text();
    console.error(`[Err] ${job.name} HTTP ${res.status}: ${txt.slice(0, 300)}`);
    return { name: job.name, ok: false, status: res.status, error: txt.slice(0, 300) };
  }

  const data = await res.json();
  const item = data.data?.[0];
  let buf;
  if (item?.b64_json) {
    buf = Buffer.from(item.b64_json, 'base64');
  } else if (item?.url) {
    const r = await fetch(item.url);
    buf = Buffer.from(await r.arrayBuffer());
  } else {
    return { name: job.name, ok: false, error: JSON.stringify(data).slice(0, 300) };
  }

  fs.writeFileSync(job.outPath, buf);
  const sec = ((Date.now() - t0) / 1000).toFixed(1);
  console.log(`[Done] ${job.name} in ${sec}s -> ${job.outPath}`);
  return { name: job.name, ok: true, sec, outPath: job.outPath };
}

async function main() {
  // 并发度控制为 3，避免网关限流
  const results = [];
  for (let i = 0; i < JOBS.length; i += 3) {
    const batch = JOBS.slice(i, i + 3);
    const r = await Promise.all(batch.map(runJob));
    results.push(...r);
  }
  fs.writeFileSync(path.join(RAW_DIR, 'manifest.json'), JSON.stringify(results, null, 2));
  console.log('SUMMARY:', JSON.stringify(results, null, 2));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
