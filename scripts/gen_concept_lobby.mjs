/**
 * scripts/gen_concept_lobby.mjs
 * 生成大厅主界面视觉概念图（闸门2）
 * 目标：明日方舟风格 × 极简科幻观测站，三种构图方案各出1张
 * 
 * 方案 A: 人物偏左，右侧错落竖向功能磁贴，宇宙大弧面行星横切右下
 * 方案 B: 人物居中偏右，左侧精密仪表盘HUD，远景双星系与深空星场
 * 方案 C: 人物偏右，左侧工业精密感多层HUD，巨型黑洞+吸积盘光环作舷窗主视角
 */

import fs from 'node:fs';
import path from 'node:path';

const API_KEY = 'sk-u7lRYLYZLai1HJCBlcaDuCzA4vS99YyOX31URxl06On3xZSS';
const BASE_URL = 'https://newapi.wr.wstudio.work/v1';

const OUT_DIR = 'shots/lobby_concepts';
fs.mkdirSync(OUT_DIR, { recursive: true });

// 通用风格前缀
const STYLE =
  'anime game main lobby screen concept art, 16:9 widescreen, ultra-high quality CG, '
  + 'Arknights / Arknights-Endfield main menu aesthetic, '
  + 'extreme precision industrial futuristic minimalism, '
  + 'warm brass-gold (#D8B884) + deep void-navy (#0A0D14) color palette, '
  + 'crisp 1px precision borderlines, clean orthogonal HUD geometry, monospace numbers, '
  + 'NO text, NO watermark, NO logo, NO UI labels, masterpiece illustration quality';

const CONCEPTS = [
  {
    id: 'A_arknights_right_hud',
    prompt:
      `${STYLE}. `
      + `COMPOSITION: tall slender anime girl (white-hair, sci-fi uniform, holding holographic tablet) standing in left-center area, `
      + `full body, slightly facing right, occupying ~40% of frame width, richly lit by warm golden starlight from right. `
      + `RIGHT SIDE: a vertical stack of 4-5 semi-transparent asymmetric HUD panels with thin gold outlines — `
      + `each panel slightly offset like Arknights "irregular stagger" design, showing abstract data bars and minimal iconography, `
      + `NO readable text. `
      + `BACKGROUND through floor-to-ceiling panoramic window: `
      + `a massive planet arc (blue-white gas giant, only the right 1/3 visible, cutting diagonally across upper-right), `
      + `dense star field with visible nebula color, NGC-quality deep blue-purple cosmic atmosphere. `
      + `FLOOR: polished dark graphite reflecting faint golden light. `
      + `MOOD: calm grandeur, technological warmth, human small against cosmic scale.`,
  },
  {
    id: 'B_twin_star_observatory',
    prompt:
      `${STYLE}. `
      + `COMPOSITION: anime girl (dark-hair, neat academy uniform, sitting slightly relaxed on a sleek observer chair) `
      + `positioned center-right, three-quarter angle. Left side has 2 large transparent glass HUD displays floating at different depths. `
      + `BACKGROUND: a vast deep-space observatory interior — `
      + `enormous arched panoramic windows 3 stories tall, beyond which: a BINARY STAR SYSTEM in the far distance, `
      + `two stars one warm-gold and one blue-white, connected by a glowing plasma bridge, casting dramatic directional light. `
      + `A ring-shaped space station silhouette crosses the lower window. `
      + `Ceiling: intricate suspended astrolabe ring structure in warm brass, slow-rotating. `
      + `MOOD: scholarly warmth, civilization at its peak, quietly awe-inspiring.`,
  },
  {
    id: 'C_blackhole_frontier',
    prompt:
      `${STYLE}. `
      + `COMPOSITION: anime girl (silver-hair, standing upright in sleek void-black and brass uniform, arms slightly relaxed) `
      + `standing RIGHT-CENTER, occupying ~35% frame. Left 55% = a dense multi-layer HUD wall: `
      + `3 overlapping semi-transparent panels at different Z-depths showing sine waves, orbit diagrams, '
      + 'hexagonal grid data, 1px line matrices — Arknights irregular stagger layout, all semi-transparent. `
      + `BACKGROUND: through the full-height viewport window: a MASSIVE BLACK HOLE directly ahead — `
      + `Interstellar / Gargantua reference, perfectly circular shadow, a glowing white-gold thin accretion disk ring, `
      + `gravitational lensing bending background stars into arcs. `
      + `The floor glows faint cobalt-blue from navigation lighting. `
      + `MOOD: humbling cosmic scale, girl as the observer, technological precision meets cosmic mystery.`,
  },
];

async function generate(concept) {
  const outFile = path.join(OUT_DIR, `${concept.id}.png`);
  if (fs.existsSync(outFile) && fs.statSync(outFile).size > 50000) {
    console.log(`[Skip] ${concept.id}`);
    return { id: concept.id, file: outFile };
  }

  console.log(`[Gen] ${concept.id}...`);
  const t0 = Date.now();

  const res = await fetch(`${BASE_URL}/images/generations`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${API_KEY}` },
    body: JSON.stringify({
      model: 'gpt-image-2.6-sunburst',
      prompt: concept.prompt,
      n: 1,
      size: '1536x1024',
    }),
  });

  if (!res.ok) {
    const txt = await res.text();
    console.error(`[Err] ${concept.id} HTTP ${res.status}: ${txt.slice(0, 200)}`);
    return { id: concept.id, failed: true };
  }

  const data = await res.json();
  const url = data.data?.[0]?.url;
  if (!url) {
    console.error(`[Err] ${concept.id} no url: ${JSON.stringify(data).slice(0, 200)}`);
    return { id: concept.id, failed: true };
  }

  const imgRes = await fetch(url);
  if (!imgRes.ok) return { id: concept.id, failed: true };

  fs.writeFileSync(outFile, Buffer.from(await imgRes.arrayBuffer()));
  console.log(`[Done] ${concept.id} in ${((Date.now() - t0) / 1000).toFixed(1)}s → ${outFile}`);
  return { id: concept.id, file: outFile };
}

async function main() {
  const results = await Promise.all(CONCEPTS.map(generate));
  console.log('\n=== RESULTS ===');
  for (const r of results) {
    console.log(r.failed ? `FAILED: ${r.id}` : `OK: ${r.file}`);
  }
}

main();
