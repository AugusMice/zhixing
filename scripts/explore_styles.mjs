import fs from 'node:fs';
import path from 'node:path';

const API_KEY = 'sk-u7lRYLYZLai1HJCBlcaDuCzA4vS99YyOX31URxl06On3xZSS';
const BASE_URL = 'http://newapi.wr.wstudio.work/v1';
const OUT_DIR = path.resolve('public/assets/art_test');

if (!fs.existsSync(OUT_DIR)) {
  fs.mkdirSync(OUT_DIR, { recursive: true });
}

// 5 种不同细分画风探索（以陆微：数学·冷清理性学姐 为基准人物统一测试）
const STYLES = [
  {
    id: 'style_A_blue_archive',
    name: '风格 A：清透赛璐珞 / 蔚蓝档案风 (Clean Cel-Shading & Transparent Lighting)',
    desc: '高明度、明澈清透、干净利落的线条、轻度赛璐珞阴影，空间站合成面料与极简几何。',
    prompt: 'masterpiece, best quality, 1girl, Lu Wei, young female researcher, shoulder-length black hair, calm analytical cool gaze, rational focused expression, futuristic space station student uniform, clean geometric tailoring, matte composite fabric, subtle cyan glowing holographic wrist interface, clean precise anime lineart, bright transparent lighting, cel shading, high-key anime concept art, full body portrait, isolated on clean light gray background, studio lighting'
  },
  {
    id: 'style_B_arknights_techwear',
    name: '风格 B：机能风轻科幻 / 明日方舟风 (Sleek Techwear & Sophisticated Tone)',
    desc: '低饱和克制配色、高级机能剪裁、质感哑光面料、细致的仪器配饰与科技细节。',
    prompt: 'masterpiece, best quality, 1girl, Lu Wei, mathematics researcher, shoulder-length dark hair with neat bangs, sharp cool eyes, slight calm neutral expression, sleek modern aerospace techwear uniform, dark and white layered composite fabrics, precise straps and geometric badges, subtle warm brass accents, refined semi-realistic anime style, subdued atmospheric studio rim lighting, clean silhouettes, mobile game character concept art, full body, isolated solid neutral background'
  },
  {
    id: 'style_C_light_novel_painterly',
    name: '风格 C：轻小说插画 / 京阿尼系柔和质感 (Soft Painterly & Emotional Detail)',
    desc: '发丝与光影更柔和细腻、眼神灵动内敛、温润质感、柔光漫射，亲和耐看。',
    prompt: 'masterpiece, best quality, 1girl, Lu Wei, high school mathematics prodigy, shoulder-length silky dark hair, gentle yet cold thoughtful gaze, delicate facial features, modern aerospace academy daily uniform, soft fabric folds, subtle floating mathematical holographic formula particles, soft painterly anime style, crystal clear diffuse lighting, intricate hair detail, high-end light novel cover illustration, full body, solid minimalist background'
  },
  {
    id: 'style_D_neo_minimalist',
    name: '风格 D：极简平滑高科 / 崩铁清透立绘风 (Modern Crisp Vector / Pristine Sci-Fi)',
    desc: '锐利高对比高光、半透明全息光效、流线型太空常服、高精度游戏全独立立绘。',
    prompt: 'masterpiece, best quality, 1girl, Lu Wei, futuristic calculus researcher, neat shoulder-length dark hair, intense cool rational eyes, elegant posture, modern space station formal uniform, streamlined geometric panels, translucent holographic interface hair clip, sharp crisp anime shading, pristine digital illustration, eye-friendly pastel and deep navy contrast, full body standing, clean flat gray background'
  },
  {
    id: 'style_E_neo_oriental',
    name: '风格 E：新中式解构轻科幻 (以语文沈砚测试新中式流线)',
    desc: '高挑温柔姐姐、科技解构新中式长裙常服、流线型发簪兼天线、青灰与暖铜色调。',
    prompt: 'masterpiece, best quality, 1girl, Shen Yan, tall elegant gentle older sister, long graceful black hair with sleek minimalist modern metallic hairpin antenna, warm serene gentle smile, modern deconstructed neo-oriental aerospace outfit, flowing streamlined synthetic fabric, subtle warm brass and celadon jade accents, poetic quiet atmosphere, refined anime illustration, soft studio lighting, full body standing, clean solid light background'
  }
];

async function generateStyle(item) {
  console.log(`[Starting] ${item.id} - ${item.name}`);
  const startTime = Date.now();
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
      const errText = await res.text();
      console.error(`[Error] ${item.id}: HTTP ${res.status}`, errText);
      return null;
    }

    const data = await res.json();
    const imgUrl = data.data?.[0]?.url;
    if (!imgUrl) {
      console.error(`[Error] ${item.id}: No image URL returned`, data);
      return null;
    }

    // 下载到本地
    console.log(`[Downloading] ${item.id} from ${imgUrl}`);
    const imgRes = await fetch(imgUrl);
    const buffer = Buffer.from(await imgRes.arrayBuffer());
    const filePath = path.join(OUT_DIR, `${item.id}.png`);
    fs.writeFileSync(filePath, buffer);

    const cost = ((Date.now() - startTime) / 1000).toFixed(1);
    console.log(`[Done] ${item.id} saved to ${filePath} (${cost}s)`);
    return { ...item, filePath, imgUrl };
  } catch (err) {
    console.error(`[Exception] ${item.id}:`, err.message);
    return null;
  }
}

async function main() {
  console.log(`Starting batch style exploration (${STYLES.length} styles in parallel)...`);
  const results = await Promise.all(STYLES.map(s => generateStyle(s)));
  console.log('\n=== All exploration generation completed ===');
  const valid = results.filter(Boolean);
  fs.writeFileSync(path.join(OUT_DIR, 'summary.json'), JSON.stringify(valid, null, 2));
}

main();
