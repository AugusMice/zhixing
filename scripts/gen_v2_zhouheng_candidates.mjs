import fs from 'node:fs';
import path from 'node:path';

import { readEnv } from './_env.mjs';

const { API_KEY, BASE_URL: ENV_BASE_URL } = readEnv();
const BASE_URL = process.env.OPENAI_BASE_URL || 'https://newapi.wr.wstudio.work/v1' || ENV_BASE_URL;
const MODEL = 'gpt-image-2.6-sunburst';

const OUT_DIR = path.resolve('public/assets/characters/v2_candidates/04_zhouheng');
const BADGE_PATH = path.resolve('public/assets/badges/badge_D_dual_system.png');
fs.mkdirSync(OUT_DIR, { recursive: true });

const STYLE_PREFIX =
  'Official high-precision 2D anime character standing sprite, Blue Archive clean luminous 2D cel-shaded anime aesthetic combined with Arknights intricate modern sci-fi uniform tailoring, 1girl, solo';

const CHROMA_GREEN_BG =
  'isolated on a completely flat uniform bright chroma-key green (#00FF55) studio backdrop, zero background props, zero ground shadow, zero green color spill or green reflection on the character, crisp closed dark anime lineart contour around the entire silhouette for clean alpha cutout';

const STYLE_SUFFIX =
  'modern orbital observatory synthetic matte composite fabric uniform with fine structural seams and subtle warm astrolabe brass (#D8B884) metallic clasps, NO halo above head, NO SCHALE text, NO crosshair reticle, NO traditional wood or ancient ornate filigree, flat clean 2-tone cel shading, crisp thin anime lineart, zero 3D render, zero painterly blur, full body standing head to toe with generous margin around head and feet';

const ZHOUHENG_CORE =
  'Zhou Heng (seat ZS-06), graceful slender 161cm Chinese senior high school girl civilizational strategy advisor with serene clean first-love beauty and a subtle endearing earnest-goofy warmth, smooth silky dark tea-brown shoulder-length inward-curled bob hair with tidy side-swept bangs, one small delicate expressive stray ahoge hair strand curving gently on top of her head, a minimalist warm brass (#D8B884) and terracotta-red enamel balance-beam hairpin clipped on her left temple, clear luminous warm dark-brown eyes, ' +
  'wearing a precision-tailored futuristic observatory youth strategic advisor uniform: fitted cloud-white matte technical short dress-blazer with structured titanium-gray seam panels, layered with an asymmetric detachable cloud-white short shoulder capelet featuring a vivid terracotta-red (#D86A5B) inner lining fastened at the collar by a refined warm-brass magnetic double-rail chain clasp, crisp white stand-collar inner shirt with a sleek terracotta-red diamond optical ribbon clasp framed in thin brass, compact vertical 3-section ZHISTAR ID card (deep indigo top with warm brass 4-pointed star-orbit emblem, frosted white middle reading ZHISTAR ZS-06, terracotta-red bottom accent tab) clipped neatly on her chest beside a tiny warm-brass star-orbit lapel pin, ' +
  'high-waisted double-layer deconstructed pleated midi skirt in deep graphite-gray matte technical fabric with terracotta-red (#D86A5B) contrast inner pleat panels and fine warm-brass scale ticks peeking at the side opening, slim deep titanium-gray tactical waist belt with warm-brass magnetic square buckle carrying a compact titanium-and-brass card pouch and stylus holster on her hip, deep graphite-gray knee-high socks with a thin terracotta-red and cloud-white technical stripe at the cuff, sleek black-titanium matte low-heeled tactical oxford ankle boots with small warm-brass buckles, ' +
  'holding a sleek solid-framed folding dual-screen strategic slate made of ultra-thin deep titanium-gray metallic bezel and warm-brass precision hinge (opaque solid outer frame, NO floating transparent glass edge), its inner screen glowing subtly inside the frame with crisp terracotta-red (#D86A5B) and warm-gold (#D8B884) dialectical dual-track diagram lines (NO blue screen)' ;

const VARIANTS = [
  {
    tag: 'v2_c1_native_alpha',
    mode: 'transparent_test',
    desc: ZHOUHENG_CORE + ', lively natural lobby idle pose: body angled 15 degrees to the side with relaxed weight shift onto one foot, gently cradling the half-open solid-framed terracotta-and-brass folding slate against her left side while her right index finger rests thoughtfully near her cheek, slight endearing head tilt, warm clear sincere smile full of lively Blue Archive charm',
  },
  {
    tag: 'v2_c2_chroma_a',
    mode: 'chroma_green',
    desc: ZHOUHENG_CORE + ', lively natural lobby idle pose: body angled 15 degrees to the side with graceful weight shift, cradling the half-open solid-framed terracotta-and-brass folding strategic slate comfortably in her left arm while her right hand lightly touches the edge of the slate, slight cheerful head tilt with a bright clear gentle smile and subtle earnest warmth',
  },
  {
    tag: 'v2_c3_chroma_b',
    mode: 'chroma_green',
    desc: ZHOUHENG_CORE + ', charming energetic lobby idle pose: standing at a light three-quarter angle with one foot slightly forward, holding the open solid-framed terracotta-and-brass folding strategic slate in her left hand while raising her right index finger lightly as if just about to earnestly explain a dialectical point, soft confident yet slightly adorably earnest smile, tiny ahoge perking slightly',
  },
];

async function generateVariant(v) {
  const t0 = Date.now();
  const outFile = path.join(OUT_DIR, `04_zhouheng_${v.tag}.png`);
  const bgClause = v.mode === 'transparent_test'
    ? 'isolated on a completely transparent empty background, zero background props, zero ground shadow, crisp closed dark anime lineart contour around the entire silhouette'
    : CHROMA_GREEN_BG;
  const prompt = `${STYLE_PREFIX}, ${v.desc}, ${bgClause}, ${STYLE_SUFFIX}`;

  const body = {
    model: MODEL,
    prompt,
    n: 1,
    size: '1024x1536',
  };
  if (v.mode === 'transparent_test') {
    body.background = 'transparent';
    body.output_format = 'png';
  }

  console.log(`[Start] ${v.tag} (${v.mode})`);
  const res = await fetch(`${BASE_URL}/images/generations`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${API_KEY}`,
    },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const txt = await res.text();
    console.warn(`[Err] ${v.tag} HTTP ${res.status}: ${txt.slice(0, 300)}`);
    // 如果 transparent 参数不被支持，自动降级为 chroma_green 重试一次
    if (v.mode === 'transparent_test') {
      console.log(`[Fallback] ${v.tag} retrying with chroma_green...`);
      return generateVariant({ ...v, mode: 'chroma_green' });
    }
    return { tag: v.tag, ok: false, status: res.status, error: txt.slice(0, 300) };
  }

  const data = await res.json();
  const item = data.data?.[0];
  let buf;
  if (item?.b64_json) {
    buf = Buffer.from(item.b64_json, 'base64');
  } else if (item?.url) {
    const imgRes = await fetch(item.url);
    if (!imgRes.ok) {
      return { tag: v.tag, ok: false, error: `Download HTTP ${imgRes.status}` };
    }
    buf = Buffer.from(await imgRes.arrayBuffer());
  } else {
    return { tag: v.tag, ok: false, error: JSON.stringify(data).slice(0, 300) };
  }

  fs.writeFileSync(outFile, buf);
  const sec = ((Date.now() - t0) / 1000).toFixed(1);
  console.log(`[Done] ${v.tag} in ${sec}s -> ${outFile}`);
  return { tag: v.tag, ok: true, mode: v.mode, file: outFile, sec };
}

async function main() {
  const results = await Promise.all(VARIANTS.map(generateVariant));
  fs.writeFileSync(
    path.join(OUT_DIR, 'manifest.json'),
    JSON.stringify({ generatedAt: new Date().toISOString(), model: MODEL, baseUrl: BASE_URL, results }, null, 2)
  );
  console.log('SUMMARY:', JSON.stringify(results, null, 2));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
