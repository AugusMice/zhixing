import fs from 'node:fs';
import path from 'node:path';
import { readEnv } from './_env.mjs';

const { API_KEY, BASE_URL: ENV_BASE_URL } = readEnv();
const BASE_URL = process.env.OPENAI_BASE_URL || 'https://newapi.wr.wstudio.work/v1' || ENV_BASE_URL;
const MODEL = 'gpt-image-2.6-sunburst';

const SRC_UPPER = path.resolve('public/assets/characters/final_v2/04_zhouheng/upper_master_2048.png');
const OUT_DIR = path.resolve('public/assets/characters/v2_candidates/04_zhouheng_expressions_raw');
fs.mkdirSync(OUT_DIR, { recursive: true });

async function fetchRetry(url, maxRetries = 5) {
  for (let i = 1; i <= maxRetries; i++) {
    try {
      const r = await fetch(url);
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return Buffer.from(await r.arrayBuffer());
    } catch (e) {
      if (i === maxRetries) throw e;
      await new Promise(res => setTimeout(res, 1500 * i));
    }
  }
}

const LOCK_PREFIX =
  'STRICT PIXEL-LOCKED EXPRESSION SWAP EDIT of Image 1 (2048x2048 transparent PNG of Zhou Heng ZHISTAR ZS-06, pure flat 2D Blue Archive anime cel-shaded style). ' +
  'CRITICAL LOCK RULE: Keep 100% IDENTICAL framing, scale, head angle, face outline, bangs, outer bright honey-chestnut bob hair, glowing luminous crimson-red inner underside hair cavity, twin parallel warm-brass hairpins (=), neck, white stand collar, twin brass clasps, terracotta bow, white capelet, right hand holding the warm-brass stylus, ZHISTAR ZS-06 chest ID badge, and dark folio corner in the EXACT SAME PIXEL POSITIONS as Image 1! Transparent background only. ' +
  'CHANGE ONLY HER FACIAL EXPRESSION (eyebrows, eyes, cheeks/blush, mouth) AND THE TOP AHOGE SHAPE AS SPECIFIED BELOW: ';

const EXPRESSIONS = [
  {
    id: 'happy',
    desc: 'EXPRESSION: Radiant joyful beaming smile (Blue Archive warm happy expression). Both eyes gently closed into crisp cheerful upward-curving crescent smile arcs (^ ^) with neat dark lashes, bright joyful wide open smile showing cheerful warmth, soft healthy rosy pink cheek blush, and her top chestnut ahoge perking happily higher upward. Pure crisp 2D cel lineart.',
  },
  {
    id: 'thinking',
    desc: 'EXPRESSION: Focused analytical thinking / puzzling over a tricky question. Delicate eyebrows softly knitted slightly inward, eyes slightly narrowed and glancing gently up-and-right in deep thought (KEEP her exact tea-brown/amber irises with razor-sharp upright warm-gold FIVE-POINTED STAR pupils cleanly shifted up-right), small thoughtful closed pursed mouth (a neat tiny straight/slightly curved thoughtful line), and her top ahoge tilted slightly forward like an antenna concentrating.',
  },
  {
    id: 'serious',
    desc: 'EXPRESSION: Sharp scholar debate & earnest reminder mode. Eyebrows lowered decisively with crisp focus, eyes sharply focused looking directly at the viewer with gleaming razor-sharp upright warm-gold FIVE-POINTED STAR pupils (brighter golden star glint), confident determined closed mouth with a firm composed expression, top ahoge poised cleanly upright. High-rigor strategist aura.',
  },
  {
    id: 'shy',
    desc: 'EXPRESSION: Sudden flustered blushing steam-maiden recovery (Blue Archive classic shy gap moe!). Vivid warm rosy-red blush spreading generously across both cheeks and across the bridge of her nose WITH crisp subtle anime diagonal pink blush hatch lines (///), flustered raised worried eyebrows, eyes glancing nervously sideways with slightly smaller shimmering warm-gold FIVE-POINTED STAR pupils, small flustered wavy open mouth (~) as if stammering an excuse, and her top ahoge popped STRAIGHT UP vertically like a startled little exclamation antenna!',
  },
  {
    id: 'meme_aru',
    desc: 'EXPRESSION: Iconic Blue Archive Rikuhachima Aru-style 0.5-second soul-leaving-body / CPU-crash shock meme face! Wide shocked eyes with lots of clean white sclera where her warm-gold FIVE-POINTED STAR pupils have hilariously shrunk to tiny pinprick stars (one tiny star slightly tilted!), raised stiff shocked eyebrows, a subtle pale blue-gray anime vertical gloom-shock shadow across the upper forehead, ONE crisp glossy anime cyan-white sweat drop sliding down her cheek near her temple, tiny frozen stiff boxy open shock mouth (like an anime stunned gasp), and her top chestnut ahoge hilariously curled into the shape of a QUESTION MARK (?)! Keep the exact crisp flat 2D Blue Archive anime art style and exact locked body.',
  },
  {
    id: 'meme_derp',
    desc: 'EXPRESSION: Pure innocent goofy blank-out meme face (Blue Archive Hifumi / Anya-style cute dumbstruck "huh?" dot-eye expression — adorably clueless!). Both eyes humorously simplified into tiny minimalist cute blank round dot-eyes (tiny clean dark-brown outlined circles with tiny warm-gold dot centers, looking completely blank and innocent), tiny flat neutral eyebrows raised high, tiny cute round clueless "o" mouth, faint cute pink cheek dots, and her top chestnut ahoge standing stiffly straight up in total blank-brain mode! Keep the exact crisp 2D Blue Archive cel style and exact locked body.',
  },
  {
    id: 'meme_dizzy',
    desc: 'EXPRESSION: Comical self-tangled dialectics dizzy swirl-eye meme face! Both eyes turned into crisp hilarious golden-amber anime SPIRAL SWIRL eyes (@_@) with neat dark-brown cel outlines (replacing the stars with comical dizzy spirals), tilted confused eyebrows, warm rosy flushed dizzy cheeks, cute wobbly wavy cat-like dizzy mouth (~), and her top chestnut ahoge twisted into a cute tiny spiral loop! Keep the exact crisp flat 2D Blue Archive anime art style and exact locked body.',
  },
];

async function runOne(ex) {
  const t0 = Date.now();
  console.log(`[Start] ${ex.id}`);
  const form = new FormData();
  form.append('model', MODEL);
  form.append('size', '2048x2048');
  form.append('quality', 'high');
  form.append('background', 'transparent');
  form.append('image[]', new Blob([fs.readFileSync(SRC_UPPER)], { type: 'image/png' }), 'zhouheng_upper_2048.png');
  form.append('prompt', LOCK_PREFIX + ex.desc);
  const res = await fetch(`${BASE_URL}/images/edits`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${API_KEY}` },
    body: form,
  });
  if (!res.ok) throw new Error(`${ex.id} HTTP ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const data = await res.json();
  const item = data.data?.[0];
  const buf = item?.b64_json ? Buffer.from(item.b64_json, 'base64') : await fetchRetry(item.url);
  const w = buf.readUInt32BE(16), h = buf.readUInt32BE(20);
  const outFile = path.join(OUT_DIR, `04_zhouheng_expr_${ex.id}_raw.png`);
  fs.writeFileSync(outFile, buf);
  console.log(`[Done] ${ex.id} -> ${w}x${h} in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
  return { id: ex.id, ok: true, width: w, height: h, outFile };
}

async function main() {
  // Run in 2 batches: 4 + 3
  const batch1 = await Promise.all(EXPRESSIONS.slice(0, 4).map(runOne));
  const batch2 = await Promise.all(EXPRESSIONS.slice(4).map(runOne));
  console.log('ALL DONE:', JSON.stringify([...batch1, ...batch2], null, 2));
}

main().catch(e => { console.error(e); process.exit(1); });
