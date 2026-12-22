import fs from 'node:fs';
import path from 'node:path';

const API_KEY = process.env.OPENAI_API_KEY;
const BASE_URL = process.env.OPENAI_BASE_URL || 'https://newapi.wr.wstudio.work/v1';
const MODEL = 'gpt-image-2.6-sunburst';
const V1_REF = path.resolve('public/assets/characters/final/01_shenyan/base.png');
const OUT_DIR = path.resolve('public/assets/characters/v2_candidates/01_shenyan');
fs.mkdirSync(OUT_DIR, { recursive: true });

async function resolveBuffer(item, maxRetries = 5) {
  if (item?.b64_json) return Buffer.from(item.b64_json, 'base64');
  for (let i = 1; i <= maxRetries; i++) {
    try {
      const r = await fetch(item.url);
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return Buffer.from(await r.arrayBuffer());
    } catch (e) {
      console.warn('[Retry ' + i + '/' + maxRetries + '] ' + e.message);
      if (i === maxRetries) throw e;
      await new Promise(res => setTimeout(res, 1500 * i));
    }
  }
}

const STYLE_DNA_V1 =
  'Official Blue Archive game Live2D master character standing sprite & modern Japanese TV anime key visual, 100% PURE FLAT 2D CEL SHADING, 1girl, solo. ' +
  'ULTRA-CRISP 4K VECTOR-GRADE INK LINEART: razor-sharp, clean, uniform, closed single-stroke dark-brown anime ink outlines everywhere (crystal-clear hair tips, sharp eyelashes, crisp collar seams, razor-sharp badge typography, anatomically flawless crisp five-finger hands, zero sketchy double lines, zero fuzzy edges, zero blur, zero compression artifacts). ' +
  'PURE FLAT CEL COLORING: completely flat solid color fills with razor-sharp hard-edge 2-tone cel shadows (cool pale lavender-blue shadow on white fabrics, clean 1-tone peach shadow + delicate pink cheek blush on bright porcelain skin), high-key bright cheerful transparent daylight lighting. ' +
  'BLUE ARCHIVE HAIR & EYE RENDERING: hair drawn in large clean graphic anime chunks with flat base color, 1 razor-sharp hard-edge shadow shape, and crisp geometric anime highlight band (no painterly brushwork, no soft airbrush gradients, no fine oil-painted strands); crisp flat graphic anime eyes with bold clean upper eyelash, hard-edged layered iris colors, and sharp pure-white catchlights. ' +
  'NO halo above head, NO SCHALE text, NO crosshair reticle, NO ground shadow, isolated on 100% transparent empty background.';

const SHENYAN_DESIGN =
  'Character: Shen Yan (ZS-01), elegant tall 172cm Chinese-language senior scholar heroine with gentle mature onee-san composure and subtle playful warmth. ' +
  '1. EYES (Cinnabar Seal-Diamond pupil): Big crisp flat graphic Blue Archive anime eyes, slightly elongated graceful almond shape with bold clean upper eyelashes; deep ink-plum-brown upper iris sharply separated from a luminous soft rose-crimson (#DF8293) lower iris crescent; RIGHT AT THE CENTER OF EACH PUPIL is a razor-sharp, crisp, perfectly symmetric upright slender vermilion-rose DIAMOND seal jewel (#D96478) with a tiny crisp pure-white inner glint, plus sharp pure-white catchlight dots. ' +
  '2. HAIR: Long sleek straight glossy ink-black hair reaching her waist, drawn in large clean graphic anime chunks with a crisp cool lavender-blue anime highlight band and razor-sharp tips; a vivid rose-pink (#DF8293) INNER UNDERSIDE LINING visible ONLY in the recessed inner back-hair surface tucked behind her left ear and beside her neck, hard-edged and separated from the ink-black outer shell by clean dark ink lines — ZERO rose dye or rose gradient on the outer hair surface or outer tips. A sleek asymmetric hair ornament on her right temple (viewer-left): a slim frosted cloud-white and warm-brass BOOKMARK-shaped bar hairpin with a small soft rose optical insert and a tiny warm-brass four-point star stud; one graceful slim curved ink-black ahoge at the crown. ' +
  '3. UPPER OUTFIT & BADGE: Fitted cloud-white matte synthetic modern deconstructed MANDARIN-COLLAR blouse with a crisp high stand collar and hidden magnetic clasp; ONE clean asymmetric diagonal placket running from the collar to her right waist, edged with a razor-sharp thin rose-pink (#DF8293) piping line; full fitted long sleeves to her wrists with neat rose cuff piping; blouse neatly tucked into the high waistband. Over it she wears a long open-front frosted optical-slate GRAY tailored overcoat reaching mid-calf, sharp geometric angular lapels, crisp solid dark-titanium edge binding, clean structured flat cel panels with crisp closed ink outlines, rose-pink inner lapel facing and fine warm-brass vertical seam ticks; sleeves long to wrists. On her left chest a crisp vertical 3-section ZHISTAR chest badge: dark indigo top with warm-gold 4-point star emblem, pure-white middle with razor-sharp legible dark lettering "ZHISTAR" on line 1 and "ZS-01" on line 2, rose-pink (#DF8293) bottom bar. ' +
  '4. MID & PROP: Sleek dark-titanium waist belt with warm-brass rectangular buckle and compact dark-titanium pen case with brass cap at her left hip; high-waisted dark graphite-slate long column skirt with an asymmetric long side slit on her right leg, the slit lined inside with a vivid rose-pink pleated cinnabar-commentary panel and fine warm-brass vertical ruler tick marks along its edge; a crisp folded cloud-white wrap panel at her left hip secured with a small brass bookmark clasp. PROP: the Cinnabar Commentary optical annotation tablet — a slim solid dark-titanium hard-shell rectangular tablet with warm-brass corner caps and a thin rose optical border, held against her left hip; its flat frosted off-white screen shows only crisp flat geometric vector annotation graphics in rose-red and warm-gold (underline strokes, curly bracket, tiny seal box, star-map dots; zero readable text, zero mist, zero glow spill outside the solid bezel). Her right hand elegantly holds a slender warm-brass optical light-pen poised near her upper chest angled outward away from the collar, five crisp separated fingers. ' +
  '5. LOWER BODY (Closed Color Loop): Opaque flat dark graphite tights; on her left thigh a slender dark-titanium elastic strap with thin rose-pink piping and tiny warm-brass square clasp; cloud-white matte technical low-heeled ankle boots with a sharp dark-titanium toe cap, twin warm-brass side buckles, a crisp rose-pink heel trim stripe and a fine vertical warm-brass measurement-scale tick on the outer side of each boot shaft.';

const POSE =
  'POSE: Full-body Blue Archive Live2D master standing pose, calm poised onee-san elegance with a gentle S-curve weight shift onto her right leg and left heel lightly lifted; torso turned slightly three-quarter toward viewer-left; head tilted gently with a serene warm closed-lip smile and bright gentle eyes looking straight at the viewer; left arm calmly cradling the tablet against her left hip, right hand gracefully holding the slender brass pen near her upper chest angled outward so all five fingers are clearly separated from the collar; long straight hair and long open coat panels falling with a light natural sway. Full body standing head to toe with generous even margins, exact 172cm tall slender proportions, isolated on 100% transparent empty background, zero ground shadow.';

async function runEdit1hop(tag) {
  const t0 = Date.now();
  const form = new FormData();
  form.append('model', MODEL);
  form.append('size', '2730x4096');
  form.append('quality', 'high');
  form.append('background', 'transparent');
  form.append('image[]', new Blob([fs.readFileSync(V1_REF)], { type: 'image/png' }), 'shenyan_v1_identity_ref.png');
  form.append('prompt',
    STYLE_DNA_V1 + ' ' +
    'COMPLETE 4K VECTOR-SHARP V2 REDESIGN of Shen Yan using Image 1 (shenyan_v1_identity_ref.png) ONLY as reference for her face identity, long ink-black hair length, tall gentle onee-san temperament and general cloud-white / slate-gray / rose palette. DO NOT copy any low-resolution blur, soft painterly shading, fragile see-through fog, or small badge text from Image 1 — REDRAW EVERY LINE, HAIR STRAND, FINGER, EYE AND BADGE AT NATIVE 4K RAZOR SHARPNESS and strictly apply the new V2 outfit, hair construction, eyes and props described below. ' +
    SHENYAN_DESIGN + ' ' +
    POSE + ' ' +
    'STRICT HAIR CHECK: The outer hair surface and every outer hair tip stay 100% pure sleek ink-black with crisp cool highlight bands; ONLY the recessed inner back-hair underside behind her left ear and neck is flat luminous rose-pink, separated by crisp clean ink lines — no rose dye on outer hair. ' +
  );
  const res = await fetch(BASE_URL + '/images/edits', { method: 'POST', headers: { Authorization: 'Bearer ' + API_KEY }, body: form });
  if (!res.ok) throw new Error(tag + ' HTTP ' + res.status + ': ' + (await res.text()).slice(0, 400));
  const data = await res.json();
  const item = data.data?.[0];
  const buf = await resolveBuffer(item);
  const w = buf.readUInt32BE(16), h = buf.readUInt32BE(20);
  const outFile = path.join(OUT_DIR, '01_shenyan_' + tag + '.png');
  fs.writeFileSync(outFile, buf);
  console.log('[Done] ' + tag + ' -> ' + w + 'x' + h + ' in ' + ((Date.now() - t0) / 1000).toFixed(1) + 's -> ' + outFile);
  return { tag, ok: true, width: w, height: h, outFile };
}

async function runNative(tag) {
  const t0 = Date.now();
  const prompt = STYLE_DNA_V1 + ' ' + SHENYAN_DESIGN + ' ' + POSE;
  const res = await fetch(BASE_URL + '/images/generations', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + API_KEY }, body: JSON.stringify({ model: MODEL, prompt, n: 1, size: '2730x4096', quality: 'high', background: 'transparent', output_format: 'png' }) });
  if (!res.ok) throw new Error(tag + ' HTTP ' + res.status + ': ' + (await res.text()).slice(0, 400));
  const data = await res.json();
  const item = data.data?.[0];
  const buf = await resolveBuffer(item);
  const w = buf.readUInt32BE(16), h = buf.readUInt32BE(20);
  const outFile = path.join(OUT_DIR, '01_shenyan_' + tag + '.png');
  fs.writeFileSync(outFile, buf);
  console.log('[Done] ' + tag + ' -> ' + w + 'x' + h + ' in ' + ((Date.now() - t0) / 1000).toFixed(1) + 's -> ' + outFile);
  return { tag, ok: true, width: w, height: h, outFile };
}

Promise.all([
  runEdit1hop('A_1hop_4K'),
  runNative('B_0hop_4K'),
])
  .then((r) => { fs.writeFileSync(path.join(OUT_DIR, 'results_master_v1.json'), JSON.stringify(r, null, 2)); console.log('ALL DONE:', JSON.stringify(r, null, 2)); })
  .catch((e) => { console.error(e); process.exit(1); });