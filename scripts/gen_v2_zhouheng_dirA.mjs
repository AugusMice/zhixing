import fs from 'node:fs';
import path from 'node:path';
import { readEnv } from './_env.mjs';

const { API_KEY, BASE_URL: ENV_BASE_URL } = readEnv();
const BASE_URL = process.env.OPENAI_BASE_URL || 'https://newapi.wr.wstudio.work/v1' || ENV_BASE_URL;
const MODEL = 'gpt-image-2.6-sunburst';

const OUT_DIR = path.resolve('public/assets/characters/v2_candidates/04_zhouheng_dirA');
fs.mkdirSync(OUT_DIR, { recursive: true });

const STYLE_PREFIX =
  'Masterpiece top-tier Japanese gacha game lobby standing sprite, authentic Blue Archive flagship illustrator aesthetic (ultra-luminous high-key 2D anime cel shading, crisp expressive fine lineart with subtle warm brown-ink contours, airy translucent atmosphere, zero muddy gray shadows, zero generic AI look), 1girl, solo';

const COLOR_AND_RENDER =
  'radiant clean anime coloring: crisp pale periwinkle-blue and cool lavender-tinted shadows on white fabric (NEVER muddy dark gray), luminous porcelain skin with soft warm peach subsurface rim light, silky hair with clean crisp anime halo highlight and semi-translucent bangs softly revealing expressive eyebrows, breathtaking jewel-like large anime eyes with delicate thick-thin upper eyelashes, deep warm tea-brown iris fading into a glowing warm amber-terracotta lower gradient with crisp sparkling star-like catchlights and lively direct eye contact with the viewer';

const ZHOUHENG_OUTFIT =
  'Zhou Heng (seat ZS-06), graceful slender 161cm Chinese senior high school girl civilizational strategy advisor with captivating first-love heroine charm and subtle endearing earnest warmth, silky dark tea-brown shoulder-length inward-curled bob hair with airy wispy side bangs, one cute expressive thin stray ahoge hair strand on top of her head, minimalist warm astrolabe-brass (#D8B884) and terracotta-red enamel balance-beam hairpin clipped neatly on her right temple, ' +
  'wearing a stylish high-precision futuristic observatory academy uniform: fitted cloud-white cropped dress-blazer with sharp swallowtail front hem and clean structural seams, layered with a FULL SYMMETRIC tailored cloud-white short shoulder capelet draping evenly over BOTH shoulders (NOT half-missing) gently fluttering to reveal its vivid terracotta-red (#D86A5B) inner lining, fastened symmetrically at the collar by a refined warm-brass double-rail chain clasp, crisp white stand-collar shirt with a vivid terracotta-red diamond ribbon clasp framed in thin brass, compact vertical 3-section ZHISTAR ID card (deep indigo top with warm brass 4-pointed star-orbit emblem, frosted white middle reading ZHISTAR ZS-06, terracotta-red bottom bar) clipped cleanly on her chest, ' +
  'high-waisted double-layer pleated mini-midi skirt in clean deep charcoal-slate with vivid terracotta-red (#D86A5B) inner pleat panels and fine warm-brass scale ticks peeking cleanly at the opening, slim dark waist belt with warm-brass magnetic square buckle and a sleek compact hip card-pouch with stylus holster, smooth dark charcoal knee-high socks with crisp terracotta-red and white technical top stripes creating flattering graceful leg proportions, sleek matte black-titanium low-heeled tactical oxford ankle boots with delicate warm-brass buckles, ' +
  'holding a sleek solid-framed folding dual-screen strategic slate made of thin deep titanium-gray metallic bezel and warm-brass hinge (opaque solid outer frame, NO floating glass edge), its inner screen glowing softly inside the frame with crisp terracotta-red and warm-gold astrolabe diagram lines';

const TRANSPARENT_SUFFIX =
  'isolated on a completely transparent empty background, zero background props, zero ground shadow, crisp closed anime lineart contour around the entire silhouette, full body standing head to toe with generous margin around head and feet, NO halo above head, NO SCHALE text, NO crosshair reticle, NO wood or ancient ornate filigree, zero 3D render, zero painterly blur';

const VARIANTS = [
  {
    tag: 'dirA_1_breeze_hero',
    pose:
      'captivating Blue Archive lobby heroine contrapposto pose: body gracefully angled with gentle S-curve weight shift onto one leg and the other foot stepped lightly forward, a soft breeze lightly lifting her bob hair tips, symmetric capelet hem, and pleated skirt edges for lively motion, cradling the half-open solid-framed terracotta-and-brass folding slate comfortably against her left hip while her right hand rests lightly near her collarbone/ribbon clasp, gentle charming head tilt looking directly at the viewer with a radiant heartwarming heroine smile',
  },
  {
    tag: 'dirA_2_lean_charm',
    pose:
      'lively engaging Blue Archive lobby pose: leaning slightly forward toward the viewer with an endearing energetic contrapposto stance, one heel lightly lifted in a buoyant step, holding the open solid-framed terracotta-and-brass folding strategic slate slightly tilted at waist height with both hands as if happily sharing a brilliant thought, breeze ruffling her symmetric short capelet and hair ends, eyes wide and sparkling with warm amber highlights and a bright cheerful open smile, cute ahoge perking lively',
  },
  {
    tag: 'dirA_3_bright_advisor',
    pose:
      'expressive charming Blue Archive lobby pose: standing dynamically at a light three-quarter angle with relaxed graceful posture and slight hip tilt, holding the open solid-framed terracotta-and-brass folding strategic slate neatly in her left hand while raising her right index finger playfully near her cheek/chin as if earnestly about to share an insightful point, soft wind gently sweeping her symmetric white-and-terracotta capelet and skirt pleats, sparkling jewel-like eyes looking straight at the viewer with a sweet lively smile full of personality',
  },
];

async function generateOne(v) {
  const t0 = Date.now();
  const outFile = path.join(OUT_DIR, `04_zhouheng_${v.tag}.png`);
  const prompt = `${STYLE_PREFIX}, ${COLOR_AND_RENDER}, ${ZHOUHENG_OUTFIT}, ${v.pose}, ${TRANSPARENT_SUFFIX}`;
  const body = {
    model: MODEL,
    prompt,
    n: 1,
    size: '1024x1536',
    background: 'transparent',
    output_format: 'png',
  };

  console.log(`[Start] ${v.tag}`);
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
    console.error(`[Err] ${v.tag} HTTP ${res.status}: ${txt.slice(0, 300)}`);
    return { tag: v.tag, ok: false, status: res.status, error: txt.slice(0, 300) };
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
    return { tag: v.tag, ok: false, error: JSON.stringify(data).slice(0, 300) };
  }

  fs.writeFileSync(outFile, buf);
  const sec = ((Date.now() - t0) / 1000).toFixed(1);
  console.log(`[Done] ${v.tag} in ${sec}s -> ${outFile}`);
  return { tag: v.tag, ok: true, sec, outFile };
}

async function main() {
  const results = await Promise.all(VARIANTS.map(generateOne));
  fs.writeFileSync(path.join(OUT_DIR, 'manifest.json'), JSON.stringify(results, null, 2));
  console.log('SUMMARY:', JSON.stringify(results, null, 2));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
