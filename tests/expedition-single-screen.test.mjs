import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const read = (rel) => readFileSync(join(here, '..', rel), 'utf8');

const view = read('src/game/expedition/ExpeditionView.tsx');
const map = read('src/game/expedition/ExpeditionMap.tsx');
const css = read('src/game/expedition/expedition.css');
const scratchpad = read('src/lib/scratchpad.ts');

/** 取 CSS 中某个选择器块（到第一个 `}` 为止） */
function cssBlock(source, selector) {
  const start = source.indexOf(selector);
  assert.notEqual(start, -1, `缺少 CSS 选择器 ${selector}`);
  const end = source.indexOf('}', start);
  return source.slice(start, end);
}

test('E2-1 单屏战斗骨架：整屏铺满 + 46px HUD + 弹性战场 + 固定高度控制台', () => {
  // 视图骨架：HUD → 战场 → 控制台，三段式单屏
  assert.match(view, /className=\{`exp-shell exp-shell--play\$\{isBattle \? ' is-battle' : ''\}`\}/);
  assert.match(view, /<header className="exp-hud exp-hud--play">/);
  assert.match(view, /<div className="exp-playfield">/);
  assert.match(view, /<footer className="exp-console" aria-label="出牌控制台">/);
  const hudAt = view.indexOf('exp-hud exp-hud--play');
  const fieldAt = view.indexOf('exp-playfield');
  const consoleAt = view.indexOf('exp-console');
  assert.ok(hudAt < fieldAt && fieldAt < consoleAt, '应依次渲染 HUD → 战场 → 控制台');

  // shell：撑满 route-shell、禁止页面纵向滚动、去掉旧版 max-width 与内边距
  const shell = cssBlock(css, '.exp-shell.exp-shell--play {');
  assert.match(shell, /height: 100%/);
  assert.match(shell, /flex: 1 1 auto/);
  assert.match(shell, /min-height: 0/);
  assert.match(shell, /padding: 0/);
  assert.match(shell, /overflow: hidden/);
  assert.match(shell, /max-width: none/);
  // HUD 固定 46px
  const hud = cssBlock(css, '.exp-hud.exp-hud--play {');
  assert.match(hud, /height: 46px/);
  assert.match(hud, /flex: 0 0 auto/);
  // 战场吃剩余高度
  const field = cssBlock(css, '.exp-playfield {');
  assert.match(field, /flex: 1 1 auto/);
  assert.match(field, /overflow: hidden/);
  // 控制台固定高度（手牌区不因手牌数量撑高页面）
  const consoleBlock = cssBlock(css, '.exp-console {');
  assert.match(consoleBlock, /flex: 0 0 auto/);
  assert.match(consoleBlock, /height: clamp\(/);
  assert.match(consoleBlock, /padding: 4px 68px 8px 16px/);
});

test('E2-2 覆盖层全部收进战场，不再撑开主布局', () => {
  // 六个覆盖层都渲染在 .exp-playfield 内部
  const fieldAt = view.indexOf('<div className="exp-playfield">');
  const consoleAt = view.indexOf('<footer className="exp-console"');
  for (const cls of [
    'exp-node-overlay',
    'exp-deck-overlay',
    'exp-pile-overlay',
    'exp-map-overlay',
    'exp-result-overlay',
    'exp-cause-layer',
  ]) {
    const at = view.indexOf(cls);
    assert.ok(at > fieldAt, `${cls} 应位于战场容器内部`);
    assert.ok(at < consoleAt, `${cls} 不应在控制台之后（避免撑开整页）`);
  }
  // 旧版 inline 面板类仍保留用于内部内容（节点/卡组/结算），但容器换成了覆盖层
  assert.match(view, /<section className="exp-node-modal">/);
  assert.match(view, /<section className="exp-deck-drawer">/);
  assert.match(view, /<section className="exp-result-panel">/);
  // CSS：覆盖层统一 absolute inset 0，压在控制台之上
  const overlay = cssBlock(css, '.exp-node-overlay,');
  assert.match(overlay, /position: absolute/);
  assert.match(overlay, /inset: 0/);
  assert.match(overlay, /z-index: 30/);
  assert.match(cssBlock(css, '.exp-map-overlay.is-main {'), /background: transparent/);
  assert.match(cssBlock(css, '.exp-map-overlay.is-peek {'), /rgba\(3, 6, 14, 0\.78\)/);
  // 错误归因层也收进战场
  const cause = cssBlock(css, '.exp-cause-layer {');
  assert.match(cause, /position: absolute/);
  assert.match(cause, /inset: 0/);
});

test('E2-3 航图改为可切换视图：无战斗为主视图、战斗中按 M 只读查阅', () => {
  // 基础激活条件：无战斗/节点交互且未在整备舱
  assert.match(view, /const baseMapActive = Boolean\(/);
  assert.match(
    view,
    /activeRun\.status === 'in_progress' &&\s*!activeRun\.encounter &&\s*!activeRun\.activeNodeType &&\s*!linger/,
  );
  assert.match(view, /const mapVisible = activeRun\.status === 'in_progress' && \(baseMapActive \|\| mapOpen\)/);
  // HUD 航图按钮（带 aria-pressed）
  assert.match(view, /onClick=\{\(\) => setMapOpen\(\(v\) => !v\)\}/);
  assert.match(view, /aria-pressed=\{mapVisible\}/);
  // 主视图 vs 只读覆盖层
  assert.match(view, /className=\{`exp-map-overlay\$\{baseMapActive \? ' is-main' : ' is-peek'\}`\}/);
  assert.match(view, /readOnly=\{!baseMapActive\}/);
  // 只读时地图不可跃迁、按钮禁用
  assert.match(map, /readOnly\?: boolean/);
  assert.match(map, /if \(readOnly\) return;/);
  assert.match(map, /disabled=\{readOnly \|\| !isAvailable \|\| Boolean\(warpTarget\)\}/);
  assert.match(map, /is-readonly/);
  // 进入节点后自动收起航图与覆盖层
  assert.match(
    view,
    /setMapOpen\(false\);\s*\n\s*setPilePreview\(null\);\s*\n\s*setShowDeckDrawer\(false\);/,
  );
});

test('E2-4 牌堆可预览 + 单屏快捷键 M / D / Esc', () => {
  // 抽牌堆 / 弃牌堆按钮打开预览覆盖层
  assert.match(view, /onClick=\{\(\) => setPilePreview\('draw'\)\}/);
  assert.match(view, /onClick=\{\(\) => setPilePreview\('discard'\)\}/);
  assert.match(view, /const \[pilePreview, setPilePreview\] = useState/);
  assert.match(view, /className="exp-pile-overlay"/);
  assert.match(view, /className="exp-pile-modal__grid"/);
  assert.match(view, /className=\{`exp-card exp-card--hand exp-card--static exp-card--cost-\$\{c\.cost\}`\}/);
  // 牌堆预览样式：静态卡面不参与扇形/抬升
  assert.match(css, /\.exp-pile-modal__grid \.exp-card--static \{/);
  // 快捷键：M 航图、D 卡组、Esc 收起；输入框内不触发
  assert.match(view, /const onKeyDown = \(event: KeyboardEvent\) =>/);
  assert.match(view, /tag === 'INPUT' \|\| tag === 'TEXTAREA' \|\| tag === 'SELECT' \|\| target\?\.isContentEditable/);
  assert.match(view, /if \(key === 'm'\) \{/);
  assert.match(view, /if \(key === 'd'\) \{/);
  assert.match(view, /if \(key === 'escape'\) \{/);
  assert.match(view, /event\.preventDefault\(\)/);
  assert.match(view, /window\.addEventListener\('keydown', onKeyDown\)/);
  assert.match(view, /window\.removeEventListener\('keydown', onKeyDown\)/);
  // 战斗中开航图不打断答题弹窗
  assert.match(view, /if \(activeRun\.status !== 'in_progress' \|\| pendingChallenge\) return;/);
  assert.match(view, /if \(pendingChallenge\) return;/);
});

test('E2-5 控制台集成算力球/扇形手牌/结束回合，战斗结算与非战斗时自动隐藏', () => {
  // 非进行中（战败/通关/结算余韵）隐藏控制台，避免覆盖层下仍露出手牌
  assert.match(view, /\{activeRun\.status === 'in_progress' && stageRun && stageEnc && \(/);
  assert.match(view, /<div className="exp-console__left">/);
  assert.match(view, /<div[^>]*className="exp-console__hand"[^>]*>/);
  assert.match(view, /<div className="exp-console__right">/);
  assert.match(view, /<EnergyOrb[\s\S]*?energy=\{stageEnc\.energy\}/);
  assert.match(view, /className=\{`btn btn--primary exp-endturn-btn\$\{/);
  assert.match(view, /<span className="exp-endturn-btn__label">结束回合<\/span>/);
  assert.match(view, /onClick=\{handleEndTurn\}/);
  assert.match(view, /className="exp-hand-empty"/);
  // 控制台样式：三栏网格 + 手牌不撑高
  assert.match(cssBlock(css, '.exp-console {'), /grid-template-columns: 148px minmax\(0, 1fr\) 178px/);
  assert.match(css, /\.exp-console \.exp-endturn-btn \{/);
  assert.match(css, /\.exp-console \.exp-card-grid\.exp-hand-fan \{/);
  // 答题弹窗草稿板按钮仍派发与 scratchpad 模块一致的事件
  const toggleEvent =
    scratchpad.match(/SCRATCHPAD_TOGGLE_EVENT\s*=\s*'([^']+)'/)?.[1] ?? 'zx:toggle-scratchpad';
  assert.match(view, new RegExp(`new CustomEvent\\('${toggleEvent}'\\)`));
  assert.match(view, /exp-scratchpad-btn/);
});

test('E2-6 响应式与减少动效：窄屏压缩、手牌横向滚动、动画降级', () => {
  assert.match(css, /@media \(max-width: 1280px\)/);
  assert.match(css, /@media \(max-width: 1100px\)/);
  assert.match(css, /@media \(max-width: 900px\)/);
  assert.match(css, /@media \(max-width: 768px\)/);
  assert.match(css, /@media \(max-height: 760px\)/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)/);
  // 窄屏手牌区横向滚动
  assert.match(css, /\.exp-console__hand \{[\s\S]*?overflow-x: auto/);
  // 星光漂移关键帧
  assert.match(css, /@keyframes exp-star-drift/);
  // 减少动效：手牌与飞行克隆关闭动画/过渡，悬停不再位移
  const reduceAt = css.indexOf('@media (prefers-reduced-motion: reduce)');
  const reduceTail = css.slice(reduceAt);
  assert.match(reduceTail, /\.exp-playfield__stars \{\s*animation: none;/);
  assert.match(reduceTail, /\.exp-console \.exp-hand-fan \.exp-card--hand \{\s*animation: none !important;/);
  assert.match(reduceTail, /\.exp-card--fly \{\s*animation: none !important;/);
});

test('E2-7 整备舱与节点面板回归保护：入口与内容仍在', () => {
  // 整备舱入口与卡片
  for (const cls of [
    'exp-hangar-grid',
    'exp-preset-card',
    'exp-mode-card',
    'exp-resume-banner',
    'exp-shop-section',
    'exp-rest-grid',
    'exp-event-options',
    'exp-deck-drawer',
    'exp-result-panel',
    'exp-question-modal-backdrop',
  ]) {
    assert.match(view, new RegExp(cls), `缺少 ${cls}`);
  }
  // 旧版切换入口：整备舱 + HUD 各保留一处（battle-route-wiring 断言 ≥2）
  const legacyCount = (view.match(/onClick=\{onSwitchLegacy\}/g) ?? []).length;
  assert.ok(legacyCount >= 2, `onClick={onSwitchLegacy} 应至少出现 2 次，实际 ${legacyCount}`);
  // 结算后 linger 余韵仍在
  assert.match(view, /const \[linger, setLinger\]/);
  assert.match(view, /const stageEnc: EncounterState \| null = activeRun\.encounter \?\? linger\?\.encounter \?\? null/);
});
