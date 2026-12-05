import fs from 'node:fs';
import path from 'node:path';

const API_KEY = 'sk-u7lRYLYZLai1HJCBlcaDuCzA4vS99YyOX31URxl06On3xZSS';
const BASE_URL = 'http://newapi.wr.wstudio.work/v1';
const SRC_DIR = path.resolve('public/assets/characters/stage2_candidates');
const BADGE_PATH = path.resolve('public/assets/badges/badge_D_dual_system.png');
const OUT_DIR = path.resolve('public/assets/characters/base_v1_zhistar');

fs.mkdirSync(OUT_DIR, { recursive: true });

const badgeBuf = fs.readFileSync(BADGE_PATH);

const JOBS = [
  {
    id: '01_shenyan',
    cn: '01 语文·沈砚',
    seat: 'ZS-01',
    colorDesc: 'crimson-rose pink (#DF8293)',
    srcFile: '01_shenyan_v1.png',
    prompt:
      'Keep everything in image 1 (Shen Yan’s face, expression, hair, hairpin, pose, neo-oriental white and graphite outfit, tablet, artstyle, pure white background) 100% identical. ONLY replace the white rectangular badge on her left chest with a neat compact vertical 3-section ZHISTAR ID badge matching the left ID card in image 2: deep space-indigo top header with a warm brass four-pointed star and tilted orbit-ring emblem, frosted white middle section reading "ZHISTAR" and "ZS-01", and a soft crimson-rose pink (#DF8293) bottom accent tab instead of blue, clipped cleanly onto her chest pocket/lapel. Also replace any tiny lapel pin with the miniature warm brass & crimson-rose star-orbit brooch from the right of image 2. Zero crosshair, zero SCHALE text, pure flat 2D anime cel shading.'
  },
  {
    id: '02_luwei',
    cn: '02 数学·陆微',
    seat: 'ZS-02',
    colorDesc: 'ultramarine cobalt-blue (#6C9FF2)',
    srcFile: '02_luwei_v1.png',
    prompt:
      'Keep everything in image 1 (Lu Wei’s face, glancing-sideways eyes, hair, hairclip, pose, uniform, black tights, sneakers, glowing geometric tablet, artstyle, pure white background) 100% identical. ONLY replace the vertical ID badge hanging on her chest with the exact vertical 3-section ZHISTAR ID card shown on the left of image 2: deep space-indigo top header with a warm brass four-pointed star and tilted orbit-ring emblem, frosted white middle section reading "ZHISTAR" and "ZS-02", and a crisp cobalt-blue (#6C9FF2) bottom accent tab, hung from a silver metallic clip. Completely remove any crosshair reticle or SCHALE lettering anywhere on her badge or sleeves. Pure flat 2D anime cel shading.'
  },
  {
    id: '03_jianglan',
    cn: '03 地理·江岚',
    seat: 'ZS-07',
    colorDesc: 'emerald jade-green (#5CB88A)',
    srcFile: '03_jianglan_v1.png',
    prompt:
      'Keep everything in image 1 (Jiang Lan’s face, bright smile, wavy ponytail, curvy figure, outfit, shorts, gloves, boots, glowing holographic globe, artstyle, pure white background) 100% identical. ONLY replace the white ID card hanging on her chest lanyard with the vertical 3-section ZHISTAR ID card shown on the left of image 2, customized in her emerald-green color: deep space-indigo top header with a warm brass four-pointed star and tilted orbit-ring emblem, frosted white middle section reading "ZHISTAR" and "ZS-07", and a vibrant emerald-green (#5CB88A) bottom accent tab instead of blue. Also replace the circular patch symbol on her right sleeve with the minimalist warm brass & emerald-green four-pointed star-orbit emblem from the right of image 2. Zero crosshair, zero SCHALE text, pure flat 2D anime cel shading.'
  },
  {
    id: '04_zhouheng',
    cn: '04 政治·周衡',
    seat: 'ZS-06',
    colorDesc: 'terracotta-red (#D86A5B)',
    srcFile: '04_zhouheng_v1.png',
    prompt:
      'Keep everything in image 1 (Zhou Heng’s face, gentle smile, dark brown hair, pose, white blazer, pleated skirt, dark gray socks, loafers, folding transparent slate, artstyle, pure white background) 100% identical. ONLY add/update her official insignia cleanly: clip a neat compact vertical 3-section ZHISTAR ID badge matching the left ID card in image 2 onto her right waist/blazer chest area just above or beside her hands (deep space-indigo top header with warm brass four-pointed star & orbit emblem, frosted white middle reading "ZHISTAR" and "ZS-06", and a terracotta-red #D86A5B bottom accent tab instead of blue), AND refine the small emblem on her left lapel into the warm brass & terracotta-red four-pointed star-orbit brooch from the right of image 2. Keep her uniform tidy and elegant, zero crosshair, zero SCHALE text, pure flat 2D anime cel shading.'
  },
  {
    id: '05_qinxian',
    cn: '05 物理·秦弦(双子姐)',
    seat: 'ZS-04',
    colorDesc: 'Cherenkov cyan-blue (#4EC9C2)',
    srcFile: '05_qinxian_v1.png',
    prompt:
      'Keep everything in image 1 (Qin Xian’s face, deadpan half-lidded amused eyes, cute pout, silver-white hair with left side-ponytail, pose, asymmetric sleeves, skirt, asymmetric socks, sneakers, floating cyan gyroscope, artstyle, pure white background) 100% identical. ONLY replace the white arm-band ID card on her left upper sleeve (which currently has a crosshair and SCHALE text) with the exact vertical 3-section ZHISTAR ID card shown on the left of image 2 strapped neatly to her left sleeve: deep space-indigo top header with a warm brass four-pointed star and tilted orbit-ring emblem, frosted white middle section reading "ZHISTAR" and "ZS-04", and a bright Cherenkov cyan-blue (#4EC9C2) bottom accent tab instead of cobalt blue. Completely erase all SCHALE text and crosshair target logos. Pure flat 2D anime cel shading.'
  },
  {
    id: '06_suli',
    cn: '06 化学·苏璃(双子妹)',
    seat: 'ZS-05',
    colorDesc: 'amethyst violet-purple (#A87CE8)',
    srcFile: '06_suli_v1.png',
    prompt:
      'Keep everything in image 1 (Su Li’s face, smug impish smirk, violet eyes, silver-white hair with right side-ponytail, purple goggles on forehead, finger-on-chin pose, mirror-twin outfit, asymmetric dark right knee sock, sneakers, floating violet molecule crystal, artstyle, pure white background) 100% identical. ONLY replace the white arm-band ID card on her right upper sleeve (which currently has a crosshair and SCHALE text) with the exact vertical 3-section ZHISTAR ID card shown on the left of image 2 strapped neatly to her right sleeve: deep space-indigo top header with a warm brass four-pointed star and tilted orbit-ring emblem, frosted white middle section reading "ZHISTAR" and "ZS-05", and a vibrant amethyst violet-purple (#A87CE8) bottom accent tab instead of blue. Completely erase all SCHALE text and crosshair target logos. Pure flat 2D anime cel shading.'
  },
  {
    id: '07_linyu',
    cn: '07 英语·林语',
    seat: 'ZS-03',
    colorDesc: 'bright sunlit golden-yellow (#E8B949)',
    srcFile: '07_linyu_v1.png',
    prompt:
      'Keep everything in image 1 (Lin Yu’s face, proud little smile, sky-blue eyes, creamy-blonde twin-tails, white-and-yellow headset, white hooded short cape-jacket, skirt, white thigh-high socks with yellow stripes, chunky boots, floating yellow audio waveform panel, pose, artstyle, pure white background) 100% identical. ONLY replace the ID badge hanging on her chest lanyard (which currently has a crosshair and SCHALE text) with the exact vertical 3-section ZHISTAR ID card shown on the left of image 2: deep space-indigo top header with a warm brass four-pointed star and tilted orbit-ring emblem, frosted white middle section reading "ZHISTAR" and "ZS-03", and a bright sunlit golden-yellow (#E8B949) bottom accent tab instead of blue. Completely erase all SCHALE text and crosshair target logos. Pure flat 2D anime cel shading.'
  }
];

async function runOne(job) {
  const srcBuf = fs.readFileSync(path.join(SRC_DIR, job.srcFile));
  const outFile = path.join(OUT_DIR, `${job.id}_base.png`);

  for (let attempt = 1; attempt <= 2; attempt++) {
    const t0 = Date.now();
    try {
      console.log(`[Start] ${job.id} (${job.seat}) attempt ${attempt}`);
      const form = new FormData();
      form.append('model', 'gpt-image-2.6-sunburst');
      form.append('image[]', new Blob([srcBuf], { type: 'image/png' }), job.srcFile);
      form.append('image[]', new Blob([badgeBuf], { type: 'image/png' }), 'badge_D.png');
      form.append('prompt', job.prompt);
      form.append('size', '1024x1536');

      const res = await fetch(`${BASE_URL}/images/edits`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${API_KEY}` },
        body: form,
      });

      if (!res.ok) {
        const err = await res.text();
        console.warn(`[Err] ${job.id} HTTP ${res.status}:`, err.slice(0, 200));
        await new Promise(r => setTimeout(r, 3000));
        continue;
      }

      const data = await res.json();
      const url = data.data?.[0]?.url;
      if (!url) {
        console.warn(`[No URL] ${job.id}`);
        continue;
      }

      const imgRes = await fetch(url);
      if (!imgRes.ok) continue;
      const buf = Buffer.from(await imgRes.arrayBuffer());
      fs.writeFileSync(outFile, buf);
      const sec = ((Date.now() - t0) / 1000).toFixed(1);
      console.log(`[Done] ${job.id} in ${sec}s -> ${outFile}`);
      return {
        id: job.id,
        cn: job.cn,
        seat: job.seat,
        colorDesc: job.colorDesc,
        localPath: `public/assets/characters/base_v1_zhistar/${job.id}_base.png`,
        url,
      };
    } catch (e) {
      console.error(`[Ex] ${job.id}:`, e.message);
      await new Promise(r => setTimeout(r, 2500));
    }
  }
  return { id: job.id, cn: job.cn, seat: job.seat, failed: true };
}

async function main() {
  const t0 = Date.now();
  console.log('Applying ZHISTAR Badge D to all 7 V1 characters in parallel...');
  const results = await Promise.all(JOBS.map(runOne));
  fs.writeFileSync(path.join(OUT_DIR, 'manifest.json'), JSON.stringify(results, null, 2), 'utf-8');
  const ok = results.filter(r => !r.failed).length;
  console.log(`\n=== Badge D replacement done: ${ok}/${results.length} in ${((Date.now() - t0) / 1000).toFixed(1)}s ===`);
}

main();
