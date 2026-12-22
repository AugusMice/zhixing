import fs from 'node:fs';
import path from 'node:path';
import { readEnv } from './_env.mjs';

const { API_KEY, BASE_URL: ENV_BASE_URL } = readEnv();
const BASE_URL = process.env.OPENAI_BASE_URL || 'https://newapi.wr.wstudio.work/v1' || ENV_BASE_URL;
const MODEL = 'gpt-image-2.6-sunburst';

const OUT_ROOT = path.resolve('public/assets/characters/v2_candidates/04_zhouheng_modules');
for (const sub of ['eyes', 'hair', 'legs']) fs.mkdirSync(path.join(OUT_ROOT, sub), { recursive: true });

// 锁定自 ba_cel_2_anime_keycel 的纯血 BA 硬边赛璐璐画风基底
const BA_CEL_CORE =
  'Official Blue Archive game character art & Japanese TV anime key visual, 100% PURE FLAT 2D CEL SHADING (zero oil painting, zero painterly brushwork, zero soft airbrush shading, zero 3D render). ' +
  'Crisp uniform thin dark-brown vector-like anime ink outlines, completely flat solid color fills, razor-sharp hard-edge 2-tone cel shadows, high-key bright clean daylight lighting, NO halo above head, NO SCHALE text.';

const EYE_JOBS = [
  {
    id: 'E1_diamond_astrolabe',
    sub: 'eyes',
    size: '1024x1024',
    prompt:
      BA_CEL_CORE + ' Extreme close-up anime headshot portrait (face and eyes filling the frame) of Zhou Heng (cute serene 161cm Chinese senior high school girl, cocoa-brown bob hair in large flat cel chunks, warm gentle smile) on a clean solid pale ivory background (#F6F4EE). ' +
      'SIGNATURE EYE DESIGN E1 (Diamond & Astrolabe Scale Ring): Crisp Blue Archive flat graphic anime eyes with bold clean black upper eyelash; deep flat warm tea-brown upper iris transitioning cleanly in hard flat cel layers to a bright luminous warm amber-terracotta lower crescent; inside the iris rim is a delicate ultra-fine warm-brass (#D8B884) astrolabe calibration tick ring; main eye catchlights are crisp pure-white FOUR-POINTED DIAMOND STARS (one larger upper-left diamond star, one tiny lower-right diamond dot) instead of plain round dots.',
  },
  {
    id: 'E2_dual_balance_dots',
    sub: 'eyes',
    size: '1024x1024',
    prompt:
      BA_CEL_CORE + ' Extreme close-up anime headshot portrait (face and eyes filling the frame) of Zhou Heng (cute serene 161cm Chinese senior high school girl, cocoa-brown bob hair in large flat cel chunks, warm gentle smile) on a clean solid pale ivory background (#F6F4EE). ' +
      'SIGNATURE EYE DESIGN E2 (Dual-Balance Horizon Dots): Crisp Blue Archive flat graphic anime eyes; clear warm cocoa-brown flat iris with bright golden-amber lower arc; inside each iris, TWO crisp symmetrical tiny warm-gold starlight calibration dots aligned horizontally on the left and right of the dark pupil like a balanced precision scale (with a hair-thin horizontal warm-gold equilibrium line subtly linking them across the pupil) plus crisp pure-white geometric upper catchlights.',
  },
  {
    id: 'E3_ba_concentric_terracotta',
    sub: 'eyes',
    size: '1024x1024',
    prompt:
      BA_CEL_CORE + ' Extreme close-up anime headshot portrait (face and eyes filling the frame) of Zhou Heng (cute serene 161cm Chinese senior high school girl, cocoa-brown bob hair in large flat cel chunks, warm gentle smile) on a clean solid pale ivory background (#F6F4EE). ' +
      'SIGNATURE EYE DESIGN E3 (Pure BA Concentric Terracotta Ring): Ultra-iconic Blue Archive flat vector-like concentric layered anime eyes; crisp deep dark-brown outer iris ring, luminous flat warm-amber middle band, and a striking crisp vivid terracotta-red (#D86A5B) thin inner ring encircling the dark pupil, topped with sharp pure-white geometric crescent & dot catchlights. Zero soft blending, crystal-clear jewel readability.',
  },
  {
    id: 'E4_pentagram_gold_refined',
    sub: 'eyes',
    size: '1024x1024',
    prompt:
      BA_CEL_CORE + ' Extreme close-up anime headshot portrait (face and eyes filling the frame) of Zhou Heng (cute serene 161cm Chinese senior high school girl, cocoa-brown bob hair in large flat cel chunks, warm gentle smile) on a clean solid pale ivory background (#F6F4EE). ' +
      'SIGNATURE EYE DESIGN E4 (Refined Warm-Gold 5-Pointed Star Pupil): Crisp Blue Archive flat graphic anime eyes; deep warm tea-brown upper iris and bright warm-amber lower iris in clean flat cel bands; RIGHT AT THE CENTER OF EACH PUPIL sits a crisp, delicate, refined warm-gold (#D8B884) FIVE-POINTED STAR emblem (upright classic 5-pointed star, clean graphic anime style, noble and bright — NOT creepy or occult), paired with crisp white upper catchlights.',
  },
  {
    id: 'E5_pentagram_crimson_spark',
    sub: 'eyes',
    size: '1024x1024',
    prompt:
      BA_CEL_CORE + ' Extreme close-up anime headshot portrait (face and eyes filling the frame) of Zhou Heng (cute serene 161cm Chinese senior high school girl, cocoa-brown bob hair in large flat cel chunks, warm gentle smile) on a clean solid pale ivory background (#F6F4EE). ' +
      'SIGNATURE EYE DESIGN E5 (Crimson-Terracotta 5-Pointed Star Highlight): Crisp Blue Archive flat graphic anime eyes; rich flat dark tea-brown iris with a vivid glowing terracotta-red (#D86A5B) lower crescent arc; featuring a sharp, bright upright FIVE-POINTED STAR in warm terracotta-red & gold glowing cleanly inside the center/lower iris plus crisp white star-sparkle upper catchlights — high-impact iconic anime heroine eyes.',
  },
  {
    id: 'E6_pentagram_astrolabe_fusion',
    sub: 'eyes',
    size: '1024x1024',
    prompt:
      BA_CEL_CORE + ' Extreme close-up anime headshot portrait (face and eyes filling the frame) of Zhou Heng (cute serene 161cm Chinese senior high school girl, cocoa-brown bob hair in large flat cel chunks, warm gentle smile) on a clean solid pale ivory background (#F6F4EE). ' +
      'SIGNATURE EYE DESIGN E6 (5-Pointed Star + Astrolabe Orbit Fusion): Crisp Blue Archive flat graphic anime eyes; deep cocoa-brown flat iris with bright terracotta-amber lower band; a crisp upright warm-gold FIVE-POINTED STAR at the center pupil encircled by a hair-thin luminous terracotta-and-gold orbital calibration ring with tiny tick marks around the iris edge, plus sharp white geometric catchlights. Unites idealistic star symbolism with orbital observatory precision.',
  },
];

const HAIR_JOBS = [
  {
    id: 'H1_sidebraid_longlocks',
    sub: 'hair',
    size: '1024x1024',
    prompt:
      BA_CEL_CORE + ' Clean anime upper-body bust portrait (head to mid-chest, front-three-quarter view) of Zhou Heng on a clean solid pale ivory background (#F6F4EE), wearing her symmetric cloud-white short shoulder capelet with terracotta-red inner lining, warm-brass collar chain clasp, white stand-collar shirt with terracotta diamond ribbon clasp, and ZHISTAR ZS-06 chest badge. ' +
      'SIGNATURE HAIR DESIGN H1 (Face-Framing Side Locks + Single Fine Side Braid): Clean flat cel-shaded warm cocoa-brown shoulder-length inward-curled bob hair drawn in large clean graphic anime chunks with a hard-edged geometric highlight band; TWO graceful longer slender face-framing side locks falling past her chin toward her collarbones; on her RIGHT temple, one delicate thin neat 3-strand side braid pinned neatly with a warm-brass & terracotta-red enamel balance-beam hairpin; one cute thin expressive ahoge on top of her head. Pure cocoa-brown color, refined heroine silhouette.',
  },
  {
    id: 'H2_terracotta_inner_dye',
    sub: 'hair',
    size: '1024x1024',
    prompt:
      BA_CEL_CORE + ' Clean anime upper-body bust portrait (head to mid-chest, front-three-quarter view) of Zhou Heng on a clean solid pale ivory background (#F6F4EE), wearing her symmetric cloud-white short shoulder capelet with terracotta-red inner lining, warm-brass collar chain clasp, white stand-collar shirt with terracotta diamond ribbon clasp, and ZHISTAR ZS-06 chest badge. ' +
      'SIGNATURE HAIR DESIGN H2 (Subtle Terracotta Inner Ear-Peek Highlight / 挂耳染 + Side Braid): Clean flat cel-shaded warm cocoa-brown shoulder-length inward-curled bob hair with two slender collarbone-length face-framing locks, one thin right-side braid pinned with a warm-brass & terracotta balance-beam hairpin, and one cute top ahoge; PLUS a refined, tasteful muted terracotta-red (#D86A5B) INNER UNDER-LAYER peekaboo highlight tucked behind her ears and peeking cleanly from the inner curled hair tips (echoing her capelet lining and skirt insert without looking flashy).',
  },
  {
    id: 'H3_halfup_side_twists',
    sub: 'hair',
    size: '1024x1024',
    prompt:
      BA_CEL_CORE + ' Clean anime upper-body bust portrait (head to mid-chest, front-three-quarter view) of Zhou Heng on a clean solid pale ivory background (#F6F4EE), wearing her symmetric cloud-white short shoulder capelet with terracotta-red inner lining, warm-brass collar chain clasp, white stand-collar shirt with terracotta diamond ribbon clasp, and ZHISTAR ZS-06 chest badge. ' +
      'SIGNATURE HAIR DESIGN H3 (Asymmetric Half-Up Side Twist + Brass Pin): Clean flat cel-shaded warm cocoa-brown shoulder-length bob hair; the hair on her right side is neatly twisted back into an elegant asymmetric half-up style fastened behind her ear with a warm-brass & terracotta balance-beam clasp and a tiny tailored terracotta ribbon tail, cleanly revealing her graceful right ear and jawline while the left side drapes softly in a full inward-curled bob with a slender collarbone-framing lock; cute top ahoge. Classic Blue Archive honor-student heroine charm.',
  },
  {
    id: 'H4_hime_layered_flip',
    sub: 'hair',
    size: '1024x1024',
    prompt:
      BA_CEL_CORE + ' Clean anime upper-body bust portrait (head to mid-chest, front-three-quarter view) of Zhou Heng on a clean solid pale ivory background (#F6F4EE), wearing her symmetric cloud-white short shoulder capelet with terracotta-red inner lining, warm-brass collar chain clasp, white stand-collar shirt with terracotta diamond ribbon clasp, and ZHISTAR ZS-06 chest badge. ' +
      'SIGNATURE HAIR DESIGN H4 (Modern Layered Cheek-Cut Bob + Lively Flipped Tips): Clean flat cel-shaded warm cocoa-brown medium-short bob hair with crisp graphic 2-tier side locks (shorter neat cheek-framing tier + longer slender collarbone-framing tier) and lively slightly outward-flipped outer hair tips at the shoulders for an instantly recognizable silhouette, accented by a sleek warm-brass & terracotta geometric hairpin on her right temple and a perky top ahoge.',
  },
];

const LEG_JOBS = [
  {
    id: 'L1_thighring_scaleticks_twotone',
    sub: 'legs',
    size: '1024x1536',
    prompt:
      BA_CEL_CORE + ' Clean anime lower-body character design showcase (from waist belt down to shoes, clean front three-quarter standing view) of Zhou Heng on a clean solid pale ivory background (#F6F4EE). Keep her exact waist belt with warm-brass square buckle, compact dark-gray right-hip card pouch, sharp white swallowtail blouse hem, and dark graphite-gray pleated knee-length skirt with the single front terracotta-red (#D86A5B) pleated insert panel and fine brass hem tick marks. ' +
      'SIGNATURE LOWER-BODY DESIGN L1 (Thigh Strap + Vertical Brass Scale Socks + Two-Tone Red-Heel Boots): On her right thigh (same side as the terracotta skirt insert, just below the skirt hem), a sleek modest dark titanium-gray elastic thigh strap with thin terracotta-red edge piping and a tiny warm-brass square clasp; dark graphite knee-high socks featuring a crisp thin vertical warm-brass measurement scale tick line running down the outer side of each calf plus terracotta-white top cuff stripes; upgraded tactical oxford ankle boots in matte black-titanium with a crisp CLOUD-WHITE tongue/collar accent panel, twin warm-brass buckles, and a sharp thin TERRACOTTA-RED heel trim stripe.',
  },
  {
    id: 'L2_modest_brass_buckle_boots',
    sub: 'legs',
    size: '1024x1536',
    prompt:
      BA_CEL_CORE + ' Clean anime lower-body character design showcase (from waist belt down to shoes, clean front three-quarter standing view) of Zhou Heng on a clean solid pale ivory background (#F6F4EE). Keep her exact waist belt with warm-brass square buckle, compact dark-gray right-hip card pouch, sharp white swallowtail blouse hem, and dark graphite-gray pleated knee-length skirt with the single front terracotta-red (#D86A5B) pleated insert panel and fine brass hem tick marks. ' +
      'SIGNATURE LOWER-BODY DESIGN L2 (Modest Honor-Student Polish — No Thigh Strap): Clean bare thighs with NO thigh strap; sleek deep graphite-gray knee-high socks with double terracotta-red and warm-brass technical cuff bands and a small gold geometric emblem printed on the outer calf; refined tailored academy tactical ankle boots featuring matte charcoal leather, crisp white contrast welt stitching, ornate double warm-brass ankle straps, and a subtle terracotta-red sole accent line.',
  },
  {
    id: 'L3_asym_socks_lively',
    sub: 'legs',
    size: '1024x1536',
    prompt:
      BA_CEL_CORE + ' Clean anime lower-body character design showcase (from waist belt down to shoes, clean front three-quarter standing view) of Zhou Heng on a clean solid pale ivory background (#F6F4EE). Keep her exact waist belt with warm-brass square buckle, compact dark-gray right-hip card pouch, sharp white swallowtail blouse hem, and dark graphite-gray pleated knee-length skirt with the single front terracotta-red (#D86A5B) pleated insert panel and fine brass hem tick marks. ' +
      'SIGNATURE LOWER-BODY DESIGN L3 (Gentle Blue Archive Asymmetric Socks): Subtle charming asymmetry — right leg wears a dark graphite over-the-knee sock topped with a crisp terracotta-red & brass garter band, while left leg wears a slightly lower mid-calf graphite sock with terracotta-white stripes, paired with sleek two-tone charcoal-and-cloud-white low-heeled buckled oxford boots with warm-brass clasps and a terracotta-red heel accent.',
  },
  {
    id: 'L4_sheer_tights_white_accent_boots',
    sub: 'legs',
    size: '1024x1536',
    prompt:
      BA_CEL_CORE + ' Clean anime lower-body character design showcase (from waist belt down to shoes, clean front three-quarter standing view) of Zhou Heng on a clean solid pale ivory background (#F6F4EE). Keep her exact waist belt with warm-brass square buckle, compact dark-gray right-hip card pouch, sharp white swallowtail blouse hem, and dark graphite-gray pleated knee-length skirt with the single front terracotta-red (#D86A5B) pleated insert panel and fine brass hem tick marks. ' +
      'SIGNATURE LOWER-BODY DESIGN L4 (Refined Senior Advisor Sheer Tights + Lace-Up Boots): Sleek semi-sheer dark charcoal tights with a delicate thin warm-brass vertical seam/tick line down the outer leg and a minimalist terracotta-and-brass thigh garter band on the right thigh over the tights; crisp futuristic cloud-white and dark-titanium two-tone lace-up short boots with warm-brass eyelets and terracotta-red sole edge.',
  },
];

const ALL_JOBS = [...EYE_JOBS, ...HAIR_JOBS, ...LEG_JOBS];

async function runJob(job) {
  const t0 = Date.now();
  const outFile = path.join(OUT_ROOT, job.sub, `${job.id}.png`);
  if (fs.existsSync(outFile)) {
    console.log(`[Skip] ${job.id}`);
    return { id: job.id, ok: true, skipped: true, outFile };
  }
  console.log(`[Start] ${job.id}`);
  const res = await fetch(`${BASE_URL}/images/generations`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${API_KEY}` },
    body: JSON.stringify({ model: MODEL, prompt: job.prompt, n: 1, size: job.size }),
  });
  if (!res.ok) {
    const txt = await res.text();
    console.error(`[Err] ${job.id} HTTP ${res.status}: ${txt.slice(0, 250)}`);
    return { id: job.id, ok: false, status: res.status };
  }
  const data = await res.json();
  const item = data.data?.[0];
  const buf = item?.b64_json ? Buffer.from(item.b64_json, 'base64') : Buffer.from(await (await fetch(item.url)).arrayBuffer());
  fs.writeFileSync(outFile, buf);
  console.log(`[Done] ${job.id} in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
  return { id: job.id, ok: true, outFile };
}

async function main() {
  const filter = process.argv[2]; // optional: eyes | hair | legs
  const list = filter ? ALL_JOBS.filter(j => j.sub === filter) : ALL_JOBS;
  const results = [];
  const CONC = 4;
  for (let i = 0; i < list.length; i += CONC) {
    const batch = list.slice(i, i + CONC);
    results.push(...(await Promise.all(batch.map(runJob))));
  }
  console.log('SUMMARY:', JSON.stringify(results, null, 2));
}

main().catch((e) => { console.error(e); process.exit(1); });
