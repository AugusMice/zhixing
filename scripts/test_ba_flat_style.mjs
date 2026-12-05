import fs from 'node:fs';
import path from 'node:path';

const API_KEY = 'sk-u7lRYLYZLai1HJCBlcaDuCzA4vS99YyOX31URxl06On3xZSS';
const BASE_URL = 'http://newapi.wr.wstudio.work/v1';
const OUT_DIR = path.resolve('public/assets/art_test_ba');

if (!fs.existsSync(OUT_DIR)) {
  fs.mkdirSync(OUT_DIR, { recursive: true });
}

// 4 种针对“极致平面赛璐璐 / 蔚蓝档案纯2D”方向的微调提示词（以数学·陆微 为基准对比）
const BA_STYLES = [
  {
    id: 'ba_pure_cel_01',
    name: 'BA-1: 经典纯正 2D 赛璐珞 (Pure 2D Cel Shading & Blue Archive Artstyle)',
    prompt: 'pure 2D anime style, blue archive style, official anime character visual, 1girl, Lu Wei, young high school researcher, neat dark shoulder-length hair, calm analytical cool purple eyes, modern space station academy sailor uniform, clean geometric tailoring, flat colors, clean sharp hard cel shading, minimal shadows, crisp smooth anime lineart, completely flat 2d aesthetic, no 3d render, no realistic gradients, bright cheerful transparent lighting, full body standing, solid clean white background'
  },
  {
    id: 'ba_visual_novel_02',
    name: 'BA-2: 手游立绘立像风 (Clean Visual Novel Sprite & Hard Shadows)',
    prompt: 'anime visual novel character sprite, blue archive official art, 1girl, Lu Wei, school uniform with light science lab coat, dark short hair, cool confident poker face, thin clean vector outlines, bold solid flat cel-shading, vibrant simple anime coloring, 2d digital anime drawing, sharp cut shadows, completely flat shading, zero 3d effect, full body portrait, isolated on pure white background'
  },
  {
    id: 'ba_key_visual_03',
    name: 'BA-3: 极简纯平面动画主视觉 (TV Anime Key Frame / Flat Cel)',
    prompt: 'japanese anime key visual, 1990s and 2000s modernized flat cel anime style, blue archive concept art, 1girl, cool researcher girl, sharp clean bangs, futuristic tech school uniform, simple 2-tone cel shading, hard-edged shadows, no soft gradients, flat solid colors, distinct black ink lineart, highly stylized 2D anime illustration, full body, plain pure white background'
  },
  {
    id: 'ba_chibi_cute_04',
    name: 'BA-4: 纯正萌系二次元灵动风 (Moetron / Expressive Anime Cel)',
    prompt: 'cute anime girl, blue archive style illustration, 1girl, Lu Wei, dark hair with subtle blue tint, bright cool eyes, expressive anime face, modern tech academy uniform, pleated skirt, clean white sneakers, vibrant flat cel shading, crisp outlines, lighthearted bright anime atmosphere, strictly 2D flat drawing, clean solid white background'
  }
];

async function generate(item) {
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
      console.error(`[Error] ${item.id}:`, await res.text());
      return null;
    }

    const data = await res.json();
    const imgUrl = data.data?.[0]?.url;
    if (!imgUrl) return null;

    const imgRes = await fetch(imgUrl);
    const buffer = Buffer.from(await imgRes.arrayBuffer());
    const filePath = path.join(OUT_DIR, `${item.id}.png`);
    fs.writeFileSync(filePath, buffer);

    console.log(`[Done] ${item.id} saved in ${((Date.now() - startTime) / 1000).toFixed(1)}s`);
    return { ...item, filePath };
  } catch (err) {
    console.error(`[Fail] ${item.id}:`, err.message);
    return null;
  }
}

async function main() {
  console.log(`Testing ${BA_STYLES.length} flat Blue Archive variations...`);
  await Promise.all(BA_STYLES.map(s => generate(s)));
  console.log('Finished generating flat BA variations!');
}

main();
