import fs from 'node:fs';
import path from 'node:path';

const API_KEY = 'sk-u7lRYLYZLai1HJCBlcaDuCzA4vS99YyOX31URxl06On3xZSS';
const BASE_URL = 'http://newapi.wr.wstudio.work/v1';
const OUT_DIR = path.resolve('public/assets/badges');

fs.mkdirSync(OUT_DIR, { recursive: true });

const STYLE =
  'pure 2D anime game prop concept art, clean crisp vector-like anime lineart, flat cel shading, sleek futuristic sci-fi observatory aesthetic, no 3d realistic photo render, no crosshair, no target reticle, centered product showcase, isolated on clean solid pure white background';

const DESIGNS = [
  {
    id: 'badge_A_optical_glass',
    cn: '方案A · 星盘透明光学卡',
    prompt:
      'Detailed 2D anime prop design sheet of a futuristic space observatory ID badge pass (Optical Glass Pass): a vertical rounded rectangular translucent frosted optical acrylic card with a sharp 45-degree beveled cut on the top-right corner, thin brushed titanium-silver and warm brass (#D8B884) metallic outer rim. Center emblem features a sharp slender four-pointed star pierced diagonally by a sleek open elliptical star-orbit ring with a tiny dot satellite in metallic warm brass and deep indigo. Bottom 18% features a glowing cobalt-blue (#6C9FF2) optical accent bar with minimalist clean text "ZHISTAR" and "ZS-02". Attached to a sleek dark graphite magnetic quick-release clasp and slim silver-gray woven lanyard. Also shows a smaller alternate arm-band clip view beside it. ' +
      STYLE
  },
  {
    id: 'badge_B_obsidian_brass',
    cn: '方案B · 深空黑金仪器铭牌',
    prompt:
      'Detailed 2D anime prop design sheet of a luxury futuristic sci-fi observatory security pass (Obsidian & Brass Plate): a sleek vertical elongated hexagonal chamfered-corner pass plate made of matte deep space-indigo dark graphite titanium (#131926). Central precision emblem in inlaid warm astrolabe brass gold (#D8B884) depicting a sharp four-pointed star inside a slanted orbital ring with fine astronomical tick marks. Along the left vertical edge runs a crisp glowing cyan-blue (#6C9FF2) slim light-bar stripe. Clean minimalist gold-stamped lettering "ZHISTAR" and "02" at the bottom. Fitted with a warm brass geometric quick-release buckle and matte dark-gray narrow lanyard strap. High-precision aerospace instrument aesthetic. ' +
      STYLE
  },
  {
    id: 'badge_C_cloud_white',
    cn: '方案C · 云雾白极简学院观测证',
    prompt:
      'Detailed 2D anime prop design sheet of a clean bright sci-fi academy observatory student researcher ID card (Cloud-White Minimalist ID): a crisp vertical rounded rectangular matte cloud-white synthetic card with a neat subtle trapezoid notch at the bottom edge, encased in a slim semi-transparent frosted protective sleeve with a tiny warm brass rivet at the top-right corner. Top header bar in clean cobalt-blue (#6C9FF2). Center features a clean deep-indigo lineart emblem of a slender four-pointed star encircled by a thin slanted orbit ring with a small satellite dot, paired with two minimalist data stripe accents and tidy clean lettering "ZHISTAR" and "ZS-02". Attached to a clean white-and-blue dual-tone thin lanyard with a compact geometric clasp. Fresh, bright, airy 2D anime game UI prop aesthetic. ' +
      STYLE
  },
  {
    id: 'badge_D_dual_system',
    cn: '方案D · 几何双件套（挂牌+礼服胸徽）',
    prompt:
      'Detailed 2D anime prop design sheet showing a matching two-piece futuristic observatory insignia set side-by-side: LEFT side shows a sleek modular vertical ID card pass in three clean geometric sections—deep space-indigo (#131926) top header containing a warm brass (#D8B884) four-pointed star and tilted orbit-ring emblem, translucent cloud-white frosted middle body with clean text "ZHISTAR" and "ZS-02", and a crisp cobalt-blue (#6C9FF2) bottom accent tab, hung from a silver magnetic clip; RIGHT side shows a matching compact formal lapel pin brooch made of warm brass metal and cobalt enamel shaped as the exact same slender four-pointed star pierced by an asymmetric star-orbit ring with a tiny dot satellite. Cohesive institutional sci-fi design. ' +
      STYLE
  }
];

async function gen(item) {
  const t0 = Date.now();
  console.log(`[Start] ${item.id}`);
  try {
    const res = await fetch(`${BASE_URL}/images/generations`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${API_KEY}`,
      },
      body: JSON.stringify({
        model: 'gpt-image-2.6-sunburst',
        prompt: item.prompt,
        n: 1,
        size: '1024x1024',
      }),
    });
    if (!res.ok) {
      console.error(`[Err] ${item.id} HTTP ${res.status}:`, (await res.text()).slice(0, 200));
      return { ...item, failed: true };
    }
    const data = await res.json();
    const url = data.data?.[0]?.url;
    if (!url) return { ...item, failed: true };
    const imgRes = await fetch(url);
    const buf = Buffer.from(await imgRes.arrayBuffer());
    const outPath = path.join(OUT_DIR, `${item.id}.png`);
    fs.writeFileSync(outPath, buf);
    console.log(`[Done] ${item.id} in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
    return {
      id: item.id,
      cn: item.cn,
      localPath: `public/assets/badges/${item.id}.png`,
      url,
      prompt: item.prompt,
    };
  } catch (e) {
    console.error(`[Ex] ${item.id}:`, e.message);
    return { ...item, failed: true };
  }
}

async function main() {
  const results = await Promise.all(DESIGNS.map(gen));
  fs.writeFileSync(path.join(OUT_DIR, 'manifest.json'), JSON.stringify(results, null, 2), 'utf-8');
  console.log('Done badges:', results.filter(r => !r.failed).length, '/', results.length);
}

main();
