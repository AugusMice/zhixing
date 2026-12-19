import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const read = (rel) => readFileSync(join(here, '..', rel), 'utf8');

const view = read('src/game/expedition/ExpeditionView.tsx');
const fx = read('src/game/expedition/ExpeditionFX.tsx');
const map = read('src/game/expedition/ExpeditionMap.tsx');
const css = read('src/game/expedition/expedition.css');
const scratchpad = read('src/lib/scratchpad.ts');

test('E1-1 航路图升级为 SVG 连线分支地图（当前位置航标 + 脉冲可选节点）', () => {
  // 视图不再渲染旧版网格按钮列表，改为独立 ExpeditionMap 组件
  assert.match(view, /import \{ ExpeditionMap \} from '\.\/ExpeditionMap(\.tsx)?'/);
  assert.match(view, /<ExpeditionMap[\s\S]*?onEnterNode=\{handleEnterNode\}/);
  assert.doesNotMatch(view, /className="exp-map-track"/);
  // SVG 航路：连线 + 星野 + 飞船航标 + 幽灵分支
  assert.match(map, /<svg[\s\S]*?viewBox=\{`0 0 \$\{MAP_W\} \$\{MAP_H\}`\}/);
  assert.match(map, /className=\{`exp-map-edge \$\{edge\.cls\}`\}/);
  assert.match(map, /exp-map-ship__body/);
  assert.match(map, /className=\{`exp-map-ship\$\{warpTarget \? ' is-warping' : ''\}`\}/);
  assert.match(map, /isAvailable && !isCurrent \? 'is-pulse' : ''/);
  assert.match(map, /exp-map-warp-trail/);
  assert.match(map, /exp-map-node__tip/);
  assert.match(map, /onEnterNode\(nodeId\)/);
  // 选中可跃迁节点时先播放跃迁轨迹再进入
  assert.match(map, /setWarpTarget\(nodeId\)/);
  assert.match(map, /onEnterNode\(nodeId\);\s*\},\s*560\)/);
});

test('E1-2 手牌升级为扇形弧排 + 悬停抬升避让 + 抽牌/出牌/弃牌飞行动画', () => {
  // 扇形弧排：按手牌序号计算旋转角与弧高，并用 CSS 变量驱动
  assert.match(view, /className="exp-card-grid exp-hand-fan"/);
  assert.match(view, /const rot = distance \* 4\.2;/);
  assert.match(view, /'--rot': `\$\{rot\}deg`/);
  assert.match(view, /'--ty': `\$\{lift\}px`/);
  // 悬停抬升 + 邻居避让
  assert.match(view, /const push =[\s\S]*?hoveredIndex/);
  assert.match(view, /'--tx': `\$\{push\}px`/);
  assert.match(view, /is-hovered/);
  assert.match(view, /onMouseEnter=\{\(\) => setHoveredCardId\(card\.id\)\}/);
  // 出牌：克隆卡面从手牌位置飞向舞台中心
  assert.match(view, /const \[flyingCard, setFlyingCard\]/);
  assert.match(view, /className="exp-card exp-card--hand exp-card--fly"/);
  assert.match(view, /'--fly-dx': `\$\{flyingCard\.dx\}px`/);
  // 弃牌：结束回合时整手飞向弃牌堆
  assert.match(view, /is-discarding/);
  assert.match(view, /setDiscarding\(true\)/);
  // 抽牌 / 弃牌堆视觉
  assert.match(view, /exp-pile exp-pile--draw/);
  assert.match(view, /exp-pile exp-pile--discard/);
  // 卡面：费用宝石 / 学科色条 / 数值 / 角标
  assert.match(fx, /export function ExpeditionCardFace/);
  assert.match(fx, /exp-card__gem/);
  assert.match(fx, /exp-card__subject-bar/);
  assert.match(fx, /exp-card__badge--resonance/);
  assert.match(fx, /exp-card__badge--frontier/);
  // 对应关键帧齐全
  for (const frame of [
    'exp-card-draw',
    'exp-card-discard',
    'exp-card-fly',
  ]) {
    assert.match(css, new RegExp(`@keyframes ${frame}`), `缺少关键帧 ${frame}`);
  }
});

test('E1-3 战场具备己方立绘、敌方星体实体、意图图标、光束、屏震飘字与回合横幅', () => {
  // 己方：真实立绘（按编队队长学科取 crewAsset）+ 受击/出击姿态切换
  assert.match(view, /import \{ crewAsset, crewForSubject \}/);
  assert.match(view, /const captain = activeRun \? crewForSubject\(activeRun\.squad\[0\]\) : null/);
  assert.match(view, /crewAsset\(captain, battlePose\)/);
  assert.match(
    view,
    /const battlePose[^=]*=\s*fx\.attack\s*\?\s*'pose_ult'\s*:\s*fx\.enemyAttack\s*\?\s*'base'\s*:\s*'pose_focus'/,
  );
  assert.match(view, /className="exp-fighter__portrait"/);
  // 敌方：几何星体实体 + 意图徽章 + 血条/护盾条
  assert.match(view, /<EnemyEntity[\s\S]*?variant=\{/);
  assert.match(view, /<IntentBadge damage=\{stageEnc\.enemyIntentDamage\}/);
  assert.match(view, /exp-bar--hull/);
  assert.match(view, /exp-bar--enemy-hp/);
  // 特效层：光束 / 飘字 / 回合横幅
  assert.match(view, /<BeamLayer attack=\{fx\.attack\} enemyAttack=\{fx\.enemyAttack\} \/>/);
  assert.match(view, /<FloatLayer floats=\{fx\.floats\} \/>/);
  assert.match(view, /<TurnBanner banner=\{fx\.banner\} \/>/);
  // 特效引擎：屏震 + 飘字 + 攻防触发
  assert.match(fx, /export function useExpeditionFx/);
  assert.match(fx, /classList\.add\('is-shaking'\)/);
  assert.match(fx, /FRONTIER -\$\{next\.damage\}!/);
  assert.match(fx, /export function EnemyEntity/);
  assert.match(fx, /exp-enemy-entity--\$\{variant\}/);
  assert.match(fx, /export function TurnBanner/);
  assert.match(fx, /PLAYER TURN/);
  assert.match(fx, /ENEMY TURN/);
  // 结算后舞台保留余韵，击杀/战败也能播完动效
  assert.match(view, /const \[linger, setLinger\]/);
  assert.match(
    view,
    /const stageRun: ExpeditionRun = activeRun\.encounter \? activeRun : \(linger\?\.run \?\? activeRun\)/,
  );
  // 关键帧与减少动效降级
  for (const frame of [
    'exp-shake',
    'exp-float-up',
    'exp-beam-core',
    'exp-impact',
    'exp-shockwave',
    'exp-turn-banner',
    'exp-lunge',
    'exp-hit-flash',
  ]) {
    assert.match(css, new RegExp(`@keyframes ${frame}`), `缺少关键帧 ${frame}`);
  }
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)/);
  assert.match(fx, /export function prefersReducedMotion/);
  assert.match(fx, /@media|prefers-reduced-motion/);
});

test('E1-4 答题弹窗草稿板联动（事件名与 scratchpad 模块一致）', () => {
  const toggleEvent =
    scratchpad.match(/SCRATCHPAD_TOGGLE_EVENT\s*=\s*'([^']+)'/)?.[1] ?? 'zx:toggle-scratchpad';
  assert.match(
    view,
    new RegExp(`new CustomEvent\\('${toggleEvent}'\\)`),
    '答题弹窗应派发与 scratchpad 模块一致的切换事件',
  );
  assert.match(view, /exp-scratchpad-btn/);
});
