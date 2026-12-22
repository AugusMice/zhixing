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
  'STRICT PIXEL-LOCKED EXPRESSION SWAP EDIT of Image 1 (2048x2048 transparent PNG of Zhou Heng ZHISTAR ZS-06, authentic hand-drawn 2D Blue Archive anime cel-shaded style). ' +
  'CRITICAL LOCK RULE: Keep 100% IDENTICAL framing, scale, head angle, face contour, bangs, outer bright honey-chestnut bob hair, glowing luminous crimson-red inner underside hair cavity, twin parallel warm-brass hairpins (=), neck, white stand collar, twin brass clasps, terracotta bow, white capelet, right hand holding the warm-brass stylus, ZHISTAR ZS-06 chest ID badge, and dark folio corner in the EXACT SAME PIXEL POSITIONS as Image 1! Transparent background only. ' +
  'AHOGE ROOT LOCK: Her top chestnut ahoge MUST sprout from the EXACT SAME crown hair-parting root location as Image 1 (upper-left-center of the crown where the original curved ahoge attaches) — NEVER shift the ahoge root left or right. ' +
  'CHANGE ONLY HER FACIAL EXPRESSION (eyebrows, eyes, cheeks/blush, mouth) AND THE AHOGE SHAPE AS SPECIFIED BELOW: ';

const TARGETS = [
  {
    id: 'serious',
    desc: 'EXPRESSION: Sharp scholar debate & earnest reminder mode. Decisively lowered focused eyebrows, sharply focused tea-brown/amber eyes looking straight at the viewer with gleaming crisp upright warm-gold FIVE-POINTED STAR pupils, firm composed closed mouth. AHOGE REQUIREMENT: Keep the EXACT SAME FULL LENGTH, slender thickness, and crown root position as Image 1\'s ahoge (DO NOT shorten it or make it stubby!) — only straighten/pull its long slender sweeping curve slightly tauter and angled gently backward-upward while preserving 100% of its original full length and volume.',
  },
  {
    id: 'meme_aru',
    desc: 'EXPRESSION: Authentic Blue Archive Rikuhachima Aru iconic comedic panic / soul-leaving-body / "Unwelcome School" frozen shock face! CRITICAL EYE STYLE: COMPLETELY REMOVE her brown irises, amber gradients, five-pointed stars, and glossy highlights! Replace with huge wide-open blank white shocked eyes framed by slightly shaky hand-drawn dark-brown anime eye outlines, containing ONLY tiny trembling hollow/pinpoint shocked pupils (classic Aru completely empty stunned stare, NOT detailed star irises!), stiff panicked raised uneven eyebrows, soft cool pale-indigo/blue-gray vertical anime dread shadow across her upper forehead and eye bridge, ONE crisp hand-drawn glossy anime sweat drop near her temple, pale shocked cheeks, and a stiff frozen-open panicked wavy anime gasp mouth (like Aru realizing her grand plan just blew up!). AHOGE REQUIREMENT: From the EXACT original crown hair root, her ahoge shoots STRAIGHT UP vertically as a thin, slender, startled antenna (exact same thin delicate upright hair-strand feel as a startled anime exclamation ahoge — NOT a thick question mark!). Authentic hand-drawn 2D Blue Archive anime lineart.',
  },
  {
    id: 'meme_derp',
    desc: 'EXPRESSION: Authentic hand-drawn Japanese anime comedic dot-eye blank face ("doudou-yan" / Blue Archive cute clueless "huh?" face — must look genuinely HAND-DRAWN by the same anime illustrator, NEVER like geometric shapes pasted onto the face!). Replace her detailed eyes with small, charming, softly hand-drawn solid dark warm-brown anime ink dot-eyes (the exact same warm dark-brown ink tone as her bangs/eyelash lineart, slightly organic hand-drawn vertical-oval brush dabs with subtle soft tapered ink edges and a tiny understated hand-painted warm-skin/pale specular speck, with delicate minimal hand-drawn upper-lid suggestion and tiny high-raised worried/clueless eyebrows — NO concentric rings, NO mechanical vector circles, NO bullseye geometric discs, NO rigid clipart!). Add a small natural hand-drawn open "o" mouth with soft tongue shading and faint cute pink cheek blush ticks. AHOGE REQUIREMENT: Thin slender straight upright ahoge sprouting from the EXACT original crown hair root in Image 1.',
  },
  {
    id: 'meme_dizzy',
    desc: 'EXPRESSION: Authentic hand-drawn Japanese anime dizzy swirl-eye face (must look 100% loosely HAND-DRAWN in the exact same Blue Archive illustrator\'s warm dark-brown ink brush style, NEVER like rigid vector spiral clipart!). Replace her eyes with expressive, slightly lopsided, organic hand-drawn 2-to-2.5-turn spiral/swirl eyes sketched in warm dark-brown cel lineart (matching her eyelash ink color and tapering brush thickness — thicker outer lash stroke tapering thinner inward, subtly tinted with soft pale warm-cream/amber wash inside the eye socket, naturally integrated with her upper/lower eyelid contours and slightly uneven hand-sketched wobble — NO mechanical concentric vector spirals, NO heavy flat yellow geometric discs!). Pair with tilted helpless eyebrows, soft rosy flushed cheeks, and a cute hand-drawn wobbly wavy dizzy mouth (~). AHOGE REQUIREMENT: Sprouting STRICTLY from the EXACT SAME crown hair-parting root as Image 1 (DO NOT shift the root sideways!), rising up cleanly as a slender hair strand and curling into a light delicate small spiral ONLY at the upper tip.',
  },
];

async function runOne(ex) {
  const t0 = Date.now();
  console.log(`[Start] ${ex.id} (v2 fix)`);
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
  // Backup v1 raw first if not backed up
  const targetFile = path.join(OUT_DIR, `04_zhouheng_expr_${ex.id}_raw.png`);
  const bakFile = path.join(OUT_DIR, `04_zhouheng_expr_${ex.id}_raw_v1.png`);
  if (fs.existsSync(targetFile) && !fs.existsSync(bakFile)) fs.copyFileSync(targetFile, bakFile);
  fs.writeFileSync(targetFile, buf);
  console.log(`[Done] ${ex.id} -> ${w}x${h} in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
  return { id: ex.id, ok: true, width: w, height: h, outFile: targetFile };
}

Promise.all(TARGETS.map(runOne))
  .then(r => console.log('ALL 4 REGEN DONE:', JSON.stringify(r, null, 2)))
  .catch(e => { console.error(e); process.exit(1); });
