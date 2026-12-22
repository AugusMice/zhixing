import fs from 'node:fs';
import path from 'node:path';
import { readEnv } from './_env.mjs';

const { API_KEY, BASE_URL: ENV_BASE_URL } = readEnv();
const BASE_URL = process.env.OPENAI_BASE_URL || 'https://newapi.wr.wstudio.work/v1' || ENV_BASE_URL;
const MODEL = 'gpt-image-2.6-sunburst';

const OUT_DIR = path.resolve('public/assets/characters/v2_candidates/04_zhouheng_ba_cel');
fs.mkdirSync(OUT_DIR, { recursive: true });

const OUTFIT_AND_POSE =
  'Character: Zhou Heng (ZS-06), graceful slender 161cm Chinese senior high school girl, clean shoulder-length inward-curled warm cocoa-brown bob hair drawn in large simplified clean anime hair chunks with neat side-swept bangs, one thin cute ahoge on top of her head, tiny flat warm-brass (#D8B884) and terracotta-red square enamel hairpin on her right temple. ' +
  'Outfit (strictly flat cel-colored): full symmetric cloud-white short shoulder capelet covering both shoulders evenly with vivid terracotta-red (#D86A5B) inner lining and warm-brass double-rail collar chain clasps; fitted LONG-SLEEVE cloud-white stand-collar blouse (full long sleeves to wrists) with terracotta-red diamond ribbon clasp, thin vertical red center front stripe, and sharp symmetrical swallowtail pointed front hem; vertical 3-section ZHISTAR ZS-06 chest ID card (dark indigo top with brass 4-point star, white middle reading ZHISTAR ZS-06, terracotta-red bottom bar); dark titanium waist belt with warm-brass square buckle and compact dark-gray hip card pouch on her right hip; high-waisted dark graphite-gray pleated knee-length skirt with one clean front terracotta-red pleated insert panel and fine brass scale tick marks along the hem; dark graphite knee socks with thin terracotta-red and white top stripes; matte dark-gray low-heeled oxford ankle boots with brass buckles. ' +
  'Pose (natural Blue Archive visual novel standing pose): relaxed three-quarter standing pose with gentle weight shift onto one leg, slight friendly head tilt looking straight at the viewer with a bright gentle smile, closed dark-titanium & warm-brass rectangular strategic folio tucked naturally under her left arm supported by her left hand, right hand lightly raised near chest holding a slender warm-brass stylus.';

const COMMON_END =
  'full body standing head to toe with generous margin, isolated on completely transparent empty background, zero ground shadow, NO halo above head, NO SCHALE text, NO crosshair reticle.';

const VARIANTS = [
  {
    tag: 'ba_cel_1_gacha_sprite',
    style:
      'Official Blue Archive game character standing sprite, pure 2D Japanese anime cel-shaded visual novel art, 1girl, solo. ' +
      'ULTRA-AUTHENTIC BLUE ARCHIVE HAIR & EYES: bright clean pastel-luminous palette; hair drawn in big clean simplified anime ribbons with crisp thin uniform lineart, ONLY 1 flat solid shadow tone, and a crisp hard-edged graphic anime highlight ring (clean geometric anime shine blocks, zero fuzzy strands, zero soft blending); ' +
      'eyes drawn in pure crisp Blue Archive flat graphic anime style — clean sharp black upper eyelash curve, bright luminous sclera with one thin flat pale-gray top shadow strip, crisp flat layered warm amber-brown iris made of 3 distinct hard-edged color shapes (dark flat top half, bright glowing warm-amber bottom crescent, tiny crisp pupil) and 2 sharp pure-white dot catchlights; ' +
      'bright clean porcelain skin with minimal crisp 1-tone peach shadow and clean pink cheek blush; crisp thin dark-brown anime ink outlines throughout, 100% flat clean solid color fills with razor-sharp hard-edge 2-tone cel shadows (cool pale lavender-blue shadow on white clothes), zero soft airbrushing, completely flat 2D anime game graphic polish.',
  },
  {
    tag: 'ba_cel_2_anime_keycel',
    style:
      'Official Japanese TV anime character key visual & Blue Archive Live2D standing sprite, 100% pure flat 2D cel animation art, 1girl, solo. ' +
      'STRICT ANIME CEL PRODUCTION SHEET TECHNIQUE: crisp clean uniform thin vector-like ink lineart; completely flat solid cel color fills like a modern Kyoto Animation / Blue Archive anime cel frame; ' +
      'hair simplified into clean large graphic locks with flat cocoa-brown base, 1 razor-sharp hard-edged flat shadow shape, and a crisp flat geometric anime highlight band (no fine painted hair strands, no soft gradient shading); ' +
      'eyes in pure iconic clean 2D anime cel style with clean bold curved upper lash, bright crisp flat layered warm-brown & golden-amber iris bands with hard color boundaries and sharp pure-white oval highlights; ' +
      'high-key bright cheerful transparent daylight lighting, crisp 2-tone hard-edge cel shadows everywhere on uniform and skirt, pure flat 2D graphic clarity.',
  },
];

async function runOne(v) {
  const t0 = Date.now();
  const prompt = `${v.style} ${OUTFIT_AND_POSE} ${COMMON_END}`;
  console.log(`[Start] ${v.tag}`);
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
  if (!res.ok) throw new Error(`${v.tag} HTTP ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const data = await res.json();
  const item = data.data?.[0];
  const buf = item?.b64_json ? Buffer.from(item.b64_json, 'base64') : Buffer.from(await (await fetch(item.url)).arrayBuffer());
  const outFile = path.join(OUT_DIR, `04_zhouheng_${v.tag}.png`);
  fs.writeFileSync(outFile, buf);
  console.log(`[Done] ${v.tag} in ${((Date.now() - t0) / 1000).toFixed(1)}s -> ${outFile}`);
  return { tag: v.tag, ok: true, outFile };
}

async function main() {
  const results = await Promise.all(VARIANTS.map(runOne));
  console.log('SUMMARY:', JSON.stringify(results, null, 2));
}

main().catch((e) => { console.error(e); process.exit(1); });
