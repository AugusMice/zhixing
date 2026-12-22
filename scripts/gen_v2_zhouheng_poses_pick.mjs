import fs from 'node:fs';
import path from 'node:path';
import { readEnv } from './_env.mjs';

const { API_KEY, BASE_URL: ENV_BASE_URL } = readEnv();
const BASE_URL = process.env.OPENAI_BASE_URL || 'https://newapi.wr.wstudio.work/v1' || ENV_BASE_URL;
const MODEL = 'gpt-image-2.6-sunburst';

const SHEET_IMG = path.resolve('public/assets/characters/final_v2/04_zhouheng/sheet.png');
const OUT_DIR = path.resolve('public/assets/characters/v2_candidates/04_zhouheng_poses');
fs.mkdirSync(OUT_DIR, { recursive: true });

const COMMON_LOCK =
  'Official flagship Blue Archive in-game standing character sprite (visual novel / lobby live2D-ready full-body portrait) of the EXACT character Zhou Heng (ZS-06) from the reference turnaround sheet (image 1). ' +
  'STRICT OUTFIT LOCK FROM IMAGE 1 (ZERO REDESIGN): dark tea-brown inward-curled bob hair with tidy bangs, one delicate natural top ahoge strand, warm-brass & red square enamel hairpin on her right temple; FULL SYMMETRIC cloud-white short shoulder capelet covering BOTH shoulders evenly with terracotta-red (#D86A5B) inner lining and warm-brass double-rail collar chain clasps; fitted cloud-white stand-collar blouse with terracotta-red diamond tie clasp, vertical thin red front stripe, sharp swallowtail pointed front hem tucked under a dark titanium waist belt with warm-brass square buckle; clear vertical 3-section ZHISTAR ZS-06 chest ID card (deep indigo top with brass 4-point star, frosted white middle reading ZHISTAR ZS-06, terracotta-red bottom bar); compact dark-gray hip card pouch on her right hip; deep graphite-gray pleated knee-length skirt with the single terracotta-red pleated insert panel and fine brass scale tick marks; dark graphite knee socks with thin terracotta-red & white top cuff stripes; matte black-titanium low-heeled tactical oxford ankle boots with brass buckles. ' +
  'ART STYLE & RENDERING (ZERO GENERIC AI LOOK): authentic Blue Archive clean luminous 2D flat cel-shaded anime art, crisp thin expressive dark-brown lineart, clean airy cool-periwinkle/lavender tint in white fabric shadows (NEVER muddy gray), bright clear porcelain skin, jewel-like expressive warm tea-brown anime eyes with soft warm amber lower iris gradient and lively catchlights making sincere direct eye contact with the viewer. ' +
  'NATURAL CANDID CHARACTER ACTING: authentic, relaxed, personality-filled Blue Archive standing posture that feels like a real candid moment rather than a stiff AI stock pose or product showcase. ' +
  'Isolated on a completely transparent empty background, zero ground shadow, zero background props, crisp closed anime contour, full body standing head to toe with generous margin at top and bottom, NO halo above head, NO SCHALE text.';

const POSES = [
  {
    tag: 'pose1_hug_slate',
    desc:
      'POSE 1 (Gentle Candid Hold — Noah / Hifumi vibe): Natural relaxed standing contrapposto, torso angled about 20 degrees to the viewer left with weight comfortably on her right leg and her left foot lightly stepped slightly forward and relaxed. She holds her CLOSED solid-framed strategic slate (the closed dark-titanium & brass folio shown at bottom-right of image 1 — NOT open, NOT showing off a screen) hugged naturally and comfortably against her chest/midriff with her left arm, while her right hand rests lightly and thoughtfully on the outer edge of the closed slate near her left wrist (an endearing modest honor-student habit). Her head turns gently toward the viewer with a slight natural tilt, serene warm direct eye contact, and a soft genuine welcoming smile as if she just finished organizing notes and looked up to greet you. Her symmetric white capelet and bob hair drape naturally with subtle gentle ease.',
  },
  {
    tag: 'pose2_tuck_stylus',
    desc:
      'POSE 2 (Tucked Slate & Stylus — Yuuka / attentive advisor vibe): Natural approachable three-quarter front standing pose with a very slight attentive forward lean (~5 degrees) as if genuinely listening to you, one leg straight supporting her weight and the other leg relaxed and slightly crossed/offset. Her CLOSED dark-titanium & brass strategic slate (closed folio from bottom-right of image 1) is tucked naturally under her left arm against her side, left hand supporting its bottom edge casually; her right arm hangs naturally bent near waist level lightly holding her slender warm-brass optical stylus (taken from her hip holster) in relaxed fingers ready to jot a note (NOT waving dramatically). Slight endearing 6-degree head tilt, bright clear warm brown eyes looking directly at the viewer with a composed yet gently fond smile, tiny ahoge curving lively.',
  },
  {
    tag: 'pose3_relaxed_hold',
    desc:
      'POSE 3 (Open Silhouette & Relaxed Step — airy light-hearted vibe): Open, uncluttered, effortlessly graceful standing pose angled slightly to the side with one foot taking a light relaxed half-step forward, giving her full symmetric capelet and swallowtail blouse a clean airy silhouette with nothing crowding her chest. Her left arm hangs naturally down at her side loosely carrying the CLOSED dark-titanium & brass strategic slate (from bottom-right of image 1) by its spine/edge along her thigh, while her right hand rests casually and lightly near her waist belt pouch / lightly touching the hem of her symmetric white capelet. Clear bright direct gaze toward the viewer with an easygoing, slightly playful warm smile full of high-school charm and quiet poise.',
  },
];

async function runPose(p) {
  const t0 = Date.now();
  const sheetBuf = fs.readFileSync(SHEET_IMG);
  const form = new FormData();
  form.append('model', MODEL);
  form.append('image[]', new Blob([sheetBuf], { type: 'image/png' }), 'sheet.png');
  form.append('prompt', `${COMMON_LOCK} ${p.desc}`);
  form.append('size', '1024x1536');
  form.append('background', 'transparent');
  form.append('output_format', 'png');

  console.log(`[Start] ${p.tag}`);
  const res = await fetch(`${BASE_URL}/images/edits`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${API_KEY}` },
    body: form,
  });

  if (!res.ok) {
    const txt = await res.text();
    console.error(`[Err] ${p.tag} HTTP ${res.status}: ${txt.slice(0, 300)}`);
    return { tag: p.tag, ok: false, status: res.status, error: txt.slice(0, 300) };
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
    return { tag: p.tag, ok: false, error: JSON.stringify(data).slice(0, 300) };
  }

  const outFile = path.join(OUT_DIR, `04_zhouheng_${p.tag}.png`);
  fs.writeFileSync(outFile, buf);
  const sec = ((Date.now() - t0) / 1000).toFixed(1);
  console.log(`[Done] ${p.tag} in ${sec}s -> ${outFile}`);
  return { tag: p.tag, ok: true, sec, outFile };
}

async function main() {
  const results = await Promise.all(POSES.map(runPose));
  fs.writeFileSync(path.join(OUT_DIR, 'manifest.json'), JSON.stringify(results, null, 2));
  console.log('SUMMARY:', JSON.stringify(results, null, 2));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
