import fs from 'node:fs';
import path from 'node:path';
import { readEnv } from './_env.mjs';

const { API_KEY, BASE_URL: ENV_BASE_URL } = readEnv();
const BASE_URL = process.env.OPENAI_BASE_URL || 'https://newapi.wr.wstudio.work/v1' || ENV_BASE_URL;
const MODEL = 'gpt-image-2.6-sunburst';

const OUT_DIR = path.resolve('public/assets/characters/v2_candidates/04_zhouheng_sheet_4k');
fs.mkdirSync(OUT_DIR, { recursive: true });

const BASE_4K = path.resolve('public/assets/characters/final_v2/04_zhouheng/base.png');
const UPPER_2K = path.resolve('public/assets/characters/final_v2/04_zhouheng/upper_master_2048.png');

async function fetchRetry(url, maxRetries = 5) {
  for (let i = 1; i <= maxRetries; i++) {
    try {
      const r = await fetch(url);
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return Buffer.from(await r.arrayBuffer());
    } catch (e) {
      console.warn(`[Retry ${i}/${maxRetries}] ${e.message}`);
      if (i === maxRetries) throw e;
      await new Promise(res => setTimeout(res, 1500 * i));
    }
  }
}

const SHEET_PROMPT_CORE =
  'OFFICIAL 4K ANIME STUDIO PRODUCTION CHARACTER MODEL SHEET / ORTHOGRAPHIC TURNAROUND REFERENCE SHEET (4096x2730 landscape) for Zhou Heng (ZHISTAR ZS-06), 100% faithfully matching Image 1 (full-body master sprite) and Image 2 (2K upper-body detail master). ' +
  'STYLE: Pure flat 2D Blue Archive & Japanese TV anime production model sheet, ultra-crisp uniform closed single-stroke dark-brown vector-grade ink lineart, 100% flat solid cel color fills with minimal crisp 2-tone cel shadows, clean pale warm-ivory paper studio background (#F6F4EE) with faint horizontal alignment guide lines at crown, chin, shoulders, waist, skirt hem, knees, and soles. NO halo above head, NO SCHALE text, NO painterly shading. ' +
  'STRICT LAYOUT (LEFT TO RIGHT): Three full-body orthographic views standing at 100% IDENTICAL HEIGHT on the same horizontal ground line — (1) FRONT VIEW, (2) SIDE PROFILE VIEW (facing left, showing her right side with hip pouch, hairpins, terracotta skirt panel, thigh strap, and boot profile), (3) BACK VIEW — PLUS a clean organized (4) DETAIL & PROP CALLOUT COLUMN on the far right side. ' +
  'CRITICAL POSE RULE (STRICT NEUTRAL UPRIGHT STANDING — ZERO EXTRA POSES): In ALL THREE full-body views (Front, Side, Back), she MUST stand completely straight, upright, and disciplined in a neutral anime production reference A-pose: head perfectly straight and level (NO head tilt), spine vertical, both feet flat on the ground standing evenly side-by-side (NO lifted heel, NO crossed legs), BOTH arms hanging cleanly and naturally straight down slightly away from her sides with relaxed open hands (NO bent elbows, NO hand raised near face, NO props held in hand during the 3 body views so NOTHING blocks her chest badge, blouse, waist belt, pouch, or skirt!). ' +
  'STRICT 100% INFORMATION FIDELITY (preserve EVERY detail from Image 1 & Image 2 consistently across Front, Side, and Back): ' +
  '- HEADER: Clean minimalist studio header at top-left reading "ZHISTAR // ZS-06  ZHOU HENG (周衡)  V2 OFFICIAL MODEL SHEET". ' +
  '- HAIR & INNER GLOW: Lively bright sunlit warm honey-chestnut bob outer shell (100% pure chestnut down to all outer tips, ZERO red on outer surface) + ACTIVELY GLOWING LUMINOUS BRIGHT CRIMSON-RED INNER UNDERSIDE CAVITY behind her ears and flanking her neck (subtly visible along the inner lower back neckline in the Back View as well); curved top ahoge; sleek twin parallel warm-brass bar hairpins (=) pinned on her right temple (clearly visible on viewer-left in Front View and on Side View). ' +
  '- EYES (Front View): Crisp flat cel tea-brown & golden-amber eyes with a razor-sharp symmetrical upright warm-gold FIVE-POINTED STAR centered in each pupil and calm gentle neutral smile. ' +
  '- SYMMETRIC CAPELET (Front, Side, Back): Full symmetric cloud-white short shoulder capelet evenly draping over BOTH shoulders (continuous symmetric back drape in Back View) with vivid terracotta-red (#D86A5B) inner lining visible along the bottom underside edge, twin horizontal warm-brass double-rail clasps at the front stand collar, and neat terracotta-red bow tie beneath. ' +
  '- BLOUSE & CHEST BADGE: Fitted long-sleeve cloud-white stand-collar shirt (full long sleeves to wrists) cleanly tucked into the high waist with a thin vertical terracotta-red center stripe on the front; crisp vertical 3-section chest ID badge on her left chest clearly reading "ZHISTAR" / "ZS-06" (dark indigo top with warm-gold 4-point star, white middle, terracotta-red bottom bar). ' +
  '- WAIST & SKIRT: Dark titanium waist belt with warm-brass square buckle and compact dark-gray hip card pouch on her right hip (viewer-left in Front View, clearly visible in Side and Back views); high-waisted dark graphite-gray pleated above-knee skirt featuring ONE vivid terracotta-red (#D86A5B) pleated insert panel on her front-right side (viewer-left in Front View) and neat fine warm-brass vertical scale tick marks spaced evenly around the ENTIRE bottom hem (front, side, and back). ' +
  '- LOWER BODY (L1, Front, Side, Back): Modest sleek dark titanium-gray elastic thigh strap with thin terracotta-red piping and tiny warm-brass buckle on her RIGHT thigh just below the skirt hem (same side as terracotta skirt insert); dark graphite knee-high socks with thin terracotta-red & white top cuff stripes and a crisp thin vertical warm-brass scale tick line running down the outer side of each calf; two-tone matte charcoal-and-crisp-cloud-white front-tongue buckled oxford ankle boots with twin warm-brass ankle buckles and a sharp thin terracotta-red heel trim stripe clearly visible from Front, Side, and Back. ' +
  '- FAR-RIGHT DETAIL & PROP CALLOUT COLUMN (separated cleanly by thin layout frame): (a) Large crisp close-up of ONE eye clearly showing the geometric upright warm-gold FIVE-POINTED STAR pupil + twin parallel brass bar hairpins (=); (b) Crisp close-up of the ZHISTAR ZS-06 3-section chest ID badge with razor-sharp legible text; (c) Her standalone props cleanly drawn side-by-side: the closed dark-titanium & warm-brass rectangular strategic folio with gold 4-point star emblem AND the slender warm-brass stylus.';

const VARIANTS = [
  {
    id: 'sheet_v2_A_clean_orthographic',
    extra: 'Keep generous clean spacing between Front, Side, Back, and the Right Callout Column; ensure zero overlapping limbs or text, razor-sharp crisp typography on the badge and header, and 100% strict neutral standing posture in all 3 views.',
  },
  {
    id: 'sheet_v2_B_studio_blueprint',
    extra: 'Render like a flagship official Blue Archive artbook character setting sheet: crisp thin architectural height guide lines, clean small view labels (FRONT / SIDE / BACK) underneath each figure, 100% upright motionless reference pose in all 3 views, and ultra-sharp callout zooms on the right.',
  },
];

async function runOne(v) {
  const t0 = Date.now();
  console.log(`[Start] ${v.id} (4096x2730)`);
  const form = new FormData();
  form.append('model', MODEL);
  form.append('size', '4096x2730');
  form.append('quality', 'high');
  form.append('image[]', new Blob([fs.readFileSync(BASE_4K)], { type: 'image/png' }), 'zhouheng_base_4k.png');
  form.append('image[]', new Blob([fs.readFileSync(UPPER_2K)], { type: 'image/png' }), 'zhouheng_upper_2k.png');
  form.append('prompt', SHEET_PROMPT_CORE + ' ' + v.extra);
  const res = await fetch(`${BASE_URL}/images/edits`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${API_KEY}` },
    body: form,
  });
  if (!res.ok) throw new Error(`${v.id} HTTP ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const data = await res.json();
  const item = data.data?.[0];
  if (item?.url) console.log(`[URL] ${v.id} -> ${item.url}`);
  const buf = item?.b64_json ? Buffer.from(item.b64_json, 'base64') : await fetchRetry(item.url);
  const w = buf.readUInt32BE(16), h = buf.readUInt32BE(20);
  const outFile = path.join(OUT_DIR, `04_zhouheng_${v.id}.png`);
  fs.writeFileSync(outFile, buf);
  console.log(`[Done] ${v.id} -> ${w}x${h} in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
  return { id: v.id, ok: true, width: w, height: h, outFile };
}

Promise.all(VARIANTS.map(runOne))
  .then((r) => console.log('ALL DONE:', JSON.stringify(r, null, 2)))
  .catch((e) => { console.error(e); process.exit(1); });
