import fs from 'node:fs';
import path from 'node:path';

const API_KEY = 'sk-u7lRYLYZLai1HJCBlcaDuCzA4vS99YyOX31URxl06On3xZSS';
const BASE_URL = 'http://newapi.wr.wstudio.work/v1';
const BASE_DIR = path.resolve('public/assets/characters/base_v1_zhistar');
const OUT_DIR = path.resolve('public/assets/characters/stage3_sheets');

fs.mkdirSync(OUT_DIR, { recursive: true });

const SHEET_COMMON =
  'Professional 2D anime character turnaround reference sheet based strictly on the exact character design, face, hair, colors, ZHISTAR ID badge, outfit, socks, and shoes in image 1. Show THREE full-body standing views neatly arranged side-by-side in one horizontal row at equal head-to-toe height: LEFT = Front View, CENTER = Side Profile View, RIGHT = Back View. Neutral clean standing A-pose with arms slightly away from torso so every garment seam, pocket, badge, sleeve, and skirt detail is clearly visible (no handheld tablet/hologram props blocking the clothes). Keep the exact pure 2D flat cel-shaded anime artstyle, clean thin lineart, 2-tone hard shadows, bright transparent lighting, NO halo above head, NO SCHALE text, NO crosshair logo, clean solid pure white background.';

const CHARS = [
  {
    id: '01_shenyan',
    cn: '01 语文·沈砚',
    baseFile: '01_shenyan_base.png',
    details:
      'Maintain Shen Yan’s exact waist-length straight black hair with the sleek titanium-silver and warm-brass hairpin antenna on her left side (consistent across front, side, and back views), cloud-white minimalist mandarin-collar diagonal-placket top with crimson-rose (#DF8293) trim and ZHISTAR ZS-01 chest badge, semi-translucent graphite-gray long open outer cape-drape cleanly layered over the back, fitted graphite-gray high-slit tech long skirt, sheer dark tights, and white-and-brass low-heeled ankle boots.'
  },
  {
    id: '02_luwei',
    cn: '02 数学·陆微',
    baseFile: '02_luwei_base.png',
    details:
      'Maintain Lu Wei’s exact shoulder-length dark indigo-black hair with silver triangular hairclip on her right side, cool composed expression, crisp cool-white cropped geometric jacket with cobalt-blue (#6C9FF2) angular shoulder/cuff panels and clean tailored back seam, dark indigo high-neck inner top, ZHISTAR ZS-02 chest lanyard badge (front view), high-waisted dark graphite-indigo pleated mini skirt with thin blue hem line, sheer black tights, and white-and-gray low-top tech sneakers.'
  },
  {
    id: '03_jianglan',
    cn: '03 地理·江岚',
    baseFile: '03_jianglan_base.png',
    details:
      'Maintain Jiang Lan’s exact curvy athletic proportions, honey-brown wavy long hair tied in a lively high side ponytail (clearly showing the back hair tie and cascading waves in side and back views), tight-fitting cool-white synthetic inner top, ZHISTAR ZS-07 chest lanyard badge, cropped open-front charcoal-and-white field jacket with emerald-green (#5CB88A) collar/hem accents and star-orbit sleeve patch (clean geometric back yoke design), charcoal utility shorts with thigh instrument strap on her left thigh, fingerless survey gloves, white mid-calf socks, and white-and-charcoal aerospace boots.'
  },
  {
    id: '04_zhouheng',
    cn: '04 政治·周衡',
    baseFile: '04_zhouheng_base.png',
    details:
      'Maintain Zhou Heng’s exact neat dark-brown shoulder-length inward-curled hair (clean rounded back silhouette in back view), gentle calm expression, symmetrical tailored cloud-white cropped blazer with terracotta-red (#D86A5B) lapel/cuff piping and clean tailored back vent, white collared shirt with terracotta diamond optical ribbon clasp, compact ZHISTAR ZS-06 badge on left chest, knee-length dark graphite pleated skirt, dark gray knee-high socks, and minimalist dark loafers.'
  },
  {
    id: '05_qinxian',
    cn: '05 物理·秦弦(双子姐)',
    baseFile: '05_qinxian_base.png',
    details:
      'Maintain Qin Xian’s exact petite junior-high proportions, deadpan cute pout, pale silver-white short hair with the perky side ponytail strictly on HER anatomical LEFT side and cyan sensor hairclip (consistent in front, side, and back views!). Strictly keep her asymmetric twin outfit: cool-white cropped tech jacket with LONG LEFT SLEEVE (wearing the cyan ZHISTAR ZS-04 armband badge) and ROLLED-UP RIGHT SLEEVE, dark charcoal inner top, asymmetric dark gray short skirt with cyan striped pleat strictly on HER LEFT side, WHITE KNEE-HIGH SOCK strictly on HER LEFT LEG and SHORT ANKLE SOCK on HER RIGHT LEG, and white-and-cyan tech sneakers.'
  },
  {
    id: '06_suli',
    cn: '06 化学·苏璃(双子妹)',
    baseFile: '06_suli_base.png',
    details:
      'Maintain Su Li’s exact petite junior-high proportions, cheeky smug little smirk, pale silver-white wavy short hair with the perky side ponytail strictly on HER anatomical RIGHT side and translucent violet optical goggles resting on her forehead (with goggle strap clearly wrapping around the back in side/back views). Strictly keep her mirror-twin asymmetric outfit: cool-white cropped tech jacket with LONG RIGHT SLEEVE (wearing the violet ZHISTAR ZS-05 armband badge) and ROLLED-UP LEFT SLEEVE, dark charcoal inner top with purple chest strap, asymmetric dark gray pleated mini skirt with violet trim on HER RIGHT side, DARK CHARCOAL KNEE-HIGH SOCK strictly on HER RIGHT LEG and SHORT ANKLE SOCK on HER LEFT LEG, and white-and-violet tech sneakers.'
  },
  {
    id: '07_linyu',
    cn: '07 英语·林语',
    baseFile: '07_linyu_base.png',
    details:
      'Maintain Lin Yu’s exact very petite small childlike proportions, proud cute smile, fluffy creamy-blonde wavy twin-tails, white-and-yellow bone-conduction translator headset over ears, slightly oversized pure-white hooded aerospace short cape-jacket with dark graphite inner lining and bright golden-yellow (#E8B949) edge trim (clearly showing the neat folded hood resting on her back in side and back views), ZHISTAR ZS-03 golden-yellow chest lanyard badge, dark-gray-and-white geometric pleated mini skirt, white thigh-high socks with golden-yellow top stripes, and chunky pure-white futuristic ankle boots with yellow clasps.'
  }
];

async function runOne(ch) {
  const srcBuf = fs.readFileSync(path.join(BASE_DIR, ch.baseFile));
  const outFile = path.join(OUT_DIR, `${ch.id}_sheet.png`);
  const prompt = `${SHEET_COMMON} ${ch.details}`;

  for (let attempt = 1; attempt <= 2; attempt++) {
    const t0 = Date.now();
    try {
      console.log(`[Start] ${ch.id}_sheet attempt ${attempt}`);
      const form = new FormData();
      form.append('model', 'gpt-image-2.6-sunburst');
      form.append('image[]', new Blob([srcBuf], { type: 'image/png' }), ch.baseFile);
      form.append('prompt', prompt);
      form.append('size', '1536x1024');

      const res = await fetch(`${BASE_URL}/images/edits`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${API_KEY}` },
        body: form,
      });

      if (!res.ok) {
        const err = await res.text();
        console.warn(`[Err] ${ch.id} HTTP ${res.status}:`, err.slice(0, 220));
        await new Promise(r => setTimeout(r, 3000));
        continue;
      }

      const data = await res.json();
      const url = data.data?.[0]?.url;
      if (!url) {
        console.warn(`[No URL] ${ch.id}`);
        continue;
      }

      const imgRes = await fetch(url);
      if (!imgRes.ok) continue;
      const buf = Buffer.from(await imgRes.arrayBuffer());
      fs.writeFileSync(outFile, buf);
      const sec = ((Date.now() - t0) / 1000).toFixed(1);
      console.log(`[Done] ${ch.id}_sheet in ${sec}s -> ${outFile}`);
      return {
        id: ch.id,
        cn: ch.cn,
        localPath: `public/assets/characters/stage3_sheets/${ch.id}_sheet.png`,
        url,
      };
    } catch (e) {
      console.error(`[Ex] ${ch.id}:`, e.message);
      await new Promise(r => setTimeout(r, 2500));
    }
  }
  return { id: ch.id, cn: ch.cn, failed: true };
}

async function main() {
  const t0 = Date.now();
  console.log('Generating Stage 3 turnaround character sheets for all 7 characters in parallel (1536x1024)...');
  const results = await Promise.all(CHARS.map(runOne));
  fs.writeFileSync(path.join(OUT_DIR, 'manifest.json'), JSON.stringify(results, null, 2), 'utf-8');
  const ok = results.filter(r => !r.failed).length;
  console.log(`\n=== Stage 3 sheets done: ${ok}/${results.length} in ${((Date.now() - t0) / 1000).toFixed(1)}s ===`);
}

main();
