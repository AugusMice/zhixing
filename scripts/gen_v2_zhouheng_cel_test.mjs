import fs from 'node:fs';
import path from 'node:path';
import { readEnv } from './_env.mjs';

const { API_KEY, BASE_URL: ENV_BASE_URL } = readEnv();
const BASE_URL = process.env.OPENAI_BASE_URL || 'https://newapi.wr.wstudio.work/v1' || ENV_BASE_URL;
const MODEL = 'gpt-image-2.6-sunburst';

const POSE2_IMG = path.resolve('public/assets/characters/v2_candidates/04_zhouheng_poses/04_zhouheng_pose2_tuck_stylus.png');
const OUT_DIR = path.resolve('public/assets/characters/v2_candidates/04_zhouheng_cel_test');
fs.mkdirSync(OUT_DIR, { recursive: true });

const PURE_CEL_STYLE =
  'PURE 2D Japanese anime cel-shaded character standing sprite (strictly flat anime cel animation coloring like official Blue Archive / modern Japanese TV anime key visual character sheet, NOT oil painting, NOT impasto, NOT painterly, NOT semi-realistic, NOT soft airbrush shading, NO brushwork texture, NO canvas grain, NO muddy gradients). ' +
  'RENDERING RULES: 100% clean flat solid color fills inside crisp uniform thin dark-brown anime ink outlines; razor-sharp hard-edge 2-tone cel shadows with zero soft blending or airbrush blur; crisp hard-edged geometric hair highlight band; flat clean graphic folds on white blouse, capelet, and pleated skirt using only 1 flat shadow color (clean cool pale blue-gray shadow on white, clean darker tone on charcoal/terracotta); clean bright anime eyes made of crisp flat vector-like color layers and sharp white dot catchlights (NO painterly iris blending).';

async function runRedrawFromPose2() {
  const t0 = Date.now();
  const buf = fs.readFileSync(POSE2_IMG);
  const form = new FormData();
  form.append('model', MODEL);
  form.append('image[]', new Blob([buf], { type: 'image/png' }), 'pose2.png');
  form.append('size', '1024x1536');
  form.append('background', 'transparent');
  form.append('output_format', 'png');
  form.append(
    'prompt',
    PURE_CEL_STYLE + ' ' +
    'Re-render the EXACT character, EXACT pose (left arm tucking closed dark strategic slate, right hand lightly holding brass stylus), and EXACT outfit from image 1 (dark tea-brown inward-curled bob hair with top ahoge and brass-red square hairpin, full symmetric white short shoulder capelet with terracotta-red #D86A5B inner lining and brass chain clasp, white stand-collar shirt with red diamond ribbon clasp and vertical red stripe, swallowtail front blouse hem, ZHISTAR ZS-06 chest ID card, dark waist belt with brass buckle and right-hip pouch, graphite pleated knee-length skirt with single front terracotta-red insert panel and fine brass scale ticks, graphite knee socks with terracotta-white top stripes, black oxford ankle boots) into 100% ULTRA-CLEAN FLAT ANIME CEL SHADING. ' +
    'Strip away ALL painterly brushstrokes, soft airbrushed gradients, oil-paint texture, and smudged shading from image 1. Replace them with crisp razor-sharp hard-edged anime cel shadows, pure flat color blocks, super-clean smooth vector-like ink lineart, and bright clear Japanese gacha visual novel polish. Transparent empty background, zero ground shadow, NO halo.'
  );

  console.log('[Start] cel_1_redraw_from_pose2');
  const res = await fetch(`${BASE_URL}/images/edits`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${API_KEY}` },
    body: form,
  });
  if (!res.ok) throw new Error(`cel_1 HTTP ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const data = await res.json();
  const item = data.data?.[0];
  const outBuf = item?.b64_json ? Buffer.from(item.b64_json, 'base64') : Buffer.from(await (await fetch(item.url)).arrayBuffer());
  const outFile = path.join(OUT_DIR, '04_zhouheng_cel_1_redraw.png');
  fs.writeFileSync(outFile, outBuf);
  console.log(`[Done] cel_1 in ${((Date.now() - t0) / 1000).toFixed(1)}s -> ${outFile}`);
  return { tag: 'cel_1_redraw', ok: true, outFile };
}

async function runPureText2ImgCel() {
  const t0 = Date.now();
  const prompt =
    PURE_CEL_STYLE + ' ' +
    '1girl, solo, full body standing head to toe with generous margin, transparent empty background, zero ground shadow, NO halo, NO SCHALE text. ' +
    'Character: Zhou Heng (ZS-06), graceful slender 161cm Chinese senior high school girl with clean clear anime heroine beauty, dark tea-brown shoulder-length inward-curled bob hair with tidy side bangs, one thin expressive ahoge on top of her head, small flat warm-brass (#D8B884) and terracotta-red square hairpin on her right temple, bright clear warm brown anime eyes with sharp cel-shaded iris layers and crisp white catchlights looking directly at the viewer with a gentle friendly smile. ' +
    'Outfit (strictly flat cel-shaded): full symmetric cloud-white short shoulder capelet covering both shoulders evenly with vivid terracotta-red (#D86A5B) inner lining and warm-brass double-rail collar chain clasps; fitted cloud-white stand-collar blouse with terracotta-red diamond ribbon clasp, thin vertical red center stripe, and sharp swallowtail front hem; vertical 3-section ZHISTAR ZS-06 chest ID card (dark indigo top with brass 4-point star, white middle reading ZHISTAR ZS-06, terracotta-red bottom bar); dark titanium waist belt with warm-brass square buckle and compact dark-gray hip card pouch on her right hip; high-waisted dark graphite-gray pleated knee-length skirt with one clean front terracotta-red pleated insert panel and thin brass scale tick marks; dark graphite knee socks with thin terracotta-red and white top stripes; matte dark-gray low-heeled oxford ankle boots with brass buckles. ' +
    'Pose (natural Blue Archive candid standing posture, NOT stiff stock pose): relaxed three-quarter standing pose with gentle weight shift onto one leg, slightly attentive friendly tilt of her head, closed dark-titanium & warm-brass rectangular folding strategic slate tucked casually under her left arm supported by her left hand, right hand lightly raised near chest/shoulder holding a slender warm-brass stylus ready to jot a note.';

  console.log('[Start] cel_2_pure_native');
  const res = await fetch(`${BASE_URL}/images/generations`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${API_KEY}` },
    body: JSON.stringify({
      model: MODEL,
      prompt,
      n: 1,
      size: '1024x1536',
      background: 'transparent',
      output_format: 'png',
    }),
  });
  if (!res.ok) throw new Error(`cel_2 HTTP ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const data = await res.json();
  const item = data.data?.[0];
  const outBuf = item?.b64_json ? Buffer.from(item.b64_json, 'base64') : Buffer.from(await (await fetch(item.url)).arrayBuffer());
  const outFile = path.join(OUT_DIR, '04_zhouheng_cel_2_pure_native.png');
  fs.writeFileSync(outFile, outBuf);
  console.log(`[Done] cel_2 in ${((Date.now() - t0) / 1000).toFixed(1)}s -> ${outFile}`);
  return { tag: 'cel_2_pure_native', ok: true, outFile };
}

async function main() {
  const results = await Promise.all([runRedrawFromPose2(), runPureText2ImgCel()]);
  console.log('SUMMARY:', JSON.stringify(results, null, 2));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
