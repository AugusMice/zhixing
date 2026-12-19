import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

import {
  DEFAULT_SCRATCH_SETTINGS,
  SCRATCHPAD_OPEN_EVENT,
  SCRATCHPAD_STORAGE_KEY,
  SCRATCHPAD_TOGGLE_EVENT,
  SCRATCHPAD_VERSION,
  SCRATCH_DEFAULT_SIZE,
  SCRATCH_HISTORY_LIMIT,
  SCRATCH_MAX_POINTS,
  SCRATCH_MAX_SIZE,
  SCRATCH_MAX_STROKES,
  SCRATCH_MIN_SIZE,
  SCRATCH_PALETTE,
  SCRATCH_POINT_MIN_DISTANCE,
  appendScratchPoint,
  canRedoScratch,
  canUndoScratch,
  clamp01,
  clampBrushSize,
  clearScratch,
  commitScratchStroke,
  createDefaultSnapshot,
  createScratchDoc,
  drawScratchStroke,
  isScratchColor,
  isScratchMode,
  isScratchTool,
  nextScratchStrokeId,
  normalizeScratchPoint,
  paletteLabel,
  parseScratchpadSnapshot,
  redrawScratchpad,
  redoScratch,
  resolveInkColor,
  serializeScratchpadSnapshot,
  undoScratch,
} from '../src/lib/scratchpad.ts';

const here = dirname(fileURLToPath(import.meta.url));
const read = (rel) => readFileSync(join(here, '..', rel), 'utf8');

const component = read('src/components/Scratchpad.tsx');
const css = read('src/styles-scratchpad.css');
const app = read('src/App.tsx');

/* ------------------------------ 测试工具 ------------------------------ */

function stroke(id, points, patch = {}) {
  return {
    id,
    tool: 'pen',
    color: 'auto',
    size: 4,
    points,
    ...patch,
  };
}

/** 记录调用的 Canvas 2D 上下文替身：只覆盖草稿板用到的 API。 */
function makeCtx() {
  const calls = [];
  const ctx = {
    calls,
    globalCompositeOperation: 'source-over',
    strokeStyle: '',
    fillStyle: '',
    lineCap: 'butt',
    lineJoin: 'miter',
    lineWidth: 1,
    save() {
      calls.push(['save']);
    },
    restore() {
      calls.push(['restore']);
    },
    setTransform(...args) {
      calls.push(['setTransform', ...args]);
    },
    beginPath() {
      calls.push(['beginPath']);
    },
    moveTo(...args) {
      calls.push(['moveTo', ...args]);
    },
    lineTo(...args) {
      calls.push(['lineTo', ...args]);
    },
    quadraticCurveTo(...args) {
      calls.push(['quadraticCurveTo', ...args]);
    },
    arc(...args) {
      calls.push(['arc', ...args]);
    },
    fill() {
      calls.push(['fill', { fillStyle: ctx.fillStyle, op: ctx.globalCompositeOperation }]);
    },
    stroke() {
      calls.push([
        'stroke',
        {
          strokeStyle: ctx.strokeStyle,
          lineWidth: ctx.lineWidth,
          lineCap: ctx.lineCap,
          lineJoin: ctx.lineJoin,
          op: ctx.globalCompositeOperation,
        },
      ]);
    },
    clearRect(...args) {
      calls.push(['clearRect', ...args]);
    },
  };
  return ctx;
}

const kinds = (ctx) => ctx.calls.map((call) => call[0]);
const findCall = (ctx, name) => ctx.calls.find((call) => call[0] === name);

/* ==========================================================================
   调色板与双主题墨色
   ========================================================================== */

test('调色板提供 7 色，且每色在深/浅主题下解析为不同墨色', () => {
  assert.equal(SCRATCH_PALETTE.length, 7);
  assert.equal(DEFAULT_SCRATCH_SETTINGS.color, 'auto');
  assert.ok(isScratchColor('auto'));
  assert.ok(isScratchColor('gold'));
  assert.ok(!isScratchColor('rainbow'));

  const ids = new Set(SCRATCH_PALETTE.map((entry) => entry.id));
  assert.equal(ids.size, SCRATCH_PALETTE.length, '调色板 id 不允许重复');

  for (const entry of SCRATCH_PALETTE) {
    assert.match(entry.dark, /^#[0-9a-f]{6}$/i, `${entry.id} 深色应为 6 位 hex`);
    assert.match(entry.light, /^#[0-9a-f]{6}$/i, `${entry.id} 浅色应为 6 位 hex`);
    assert.notEqual(entry.dark, entry.light, `${entry.id} 双主题必须使用不同明度的墨色`);
    assert.equal(resolveInkColor(entry.id, 'dark'), entry.dark);
    assert.equal(resolveInkColor(entry.id, 'light'), entry.light);
    assert.equal(paletteLabel(entry.id), entry.label);
  }

  // 星墨：深色纸面用近白，浅色纸面用近黑，保证任何主题都看得清。
  assert.equal(resolveInkColor('auto', 'dark'), '#f2f5fb');
  assert.equal(resolveInkColor('auto', 'light'), '#1b2333');
});

test('未知墨色 id 安全回退到星墨，不抛错', () => {
  assert.equal(resolveInkColor('nope', 'dark'), '#f2f5fb');
  assert.equal(resolveInkColor('nope', 'light'), '#1b2333');
  assert.equal(paletteLabel('nope'), '星墨');
});

/* ==========================================================================
   数值与笔刷
   ========================================================================== */

test('clampBrushSize / clamp01 处理越界与非有限值', () => {
  assert.equal(clampBrushSize(SCRATCH_MIN_SIZE), SCRATCH_MIN_SIZE);
  assert.equal(clampBrushSize(SCRATCH_MAX_SIZE), SCRATCH_MAX_SIZE);
  assert.equal(clampBrushSize(0), SCRATCH_MIN_SIZE);
  assert.equal(clampBrushSize(-8), SCRATCH_MIN_SIZE);
  assert.equal(clampBrushSize(999), SCRATCH_MAX_SIZE);
  assert.equal(clampBrushSize(4.6), 5);
  assert.equal(clampBrushSize(Number.NaN), SCRATCH_DEFAULT_SIZE);
  assert.equal(clampBrushSize(Number.POSITIVE_INFINITY), SCRATCH_DEFAULT_SIZE);

  assert.equal(clamp01(-0.5), 0);
  assert.equal(clamp01(0.42), 0.42);
  assert.equal(clamp01(1.5), 1);
  assert.equal(clamp01(Number.NaN), 0);
});

test('normalizeScratchPoint 把视口坐标换算成 0..1 并裁剪到画布内', () => {
  const rect = { left: 100, top: 50, width: 200, height: 100 };
  const inside = normalizeScratchPoint(150, 75, rect);
  assert.deepEqual(inside, { x: 0.25, y: 0.25 });

  const clamped = normalizeScratchPoint(1000, -50, rect);
  assert.deepEqual(clamped, { x: 1, y: 0 });

  // 尺寸为 0 的退化矩形不产生 NaN / Infinity。
  const degenerate = normalizeScratchPoint(10, 10, { left: 0, top: 0, width: 0, height: 0 });
  assert.ok(Number.isFinite(degenerate.x));
  assert.ok(Number.isFinite(degenerate.y));
});

test('appendScratchPoint 过滤抖动点、裁剪坐标并限制单笔最大点数', () => {
  const points = [];
  assert.equal(appendScratchPoint(points, 0.2, 0.2), true);
  assert.equal(points.length, 2);

  // 与上一点距离小于阈值：视为抖动丢弃。
  const tooClose = SCRATCH_POINT_MIN_DISTANCE / 4;
  assert.equal(appendScratchPoint(points, 0.2 + tooClose, 0.2 + tooClose), false);
  assert.equal(points.length, 2);

  // 距离足够：追加并裁剪到 0..1。
  assert.equal(appendScratchPoint(points, 1.8, -0.4), true);
  assert.deepEqual(points.slice(-2), [1, 0]);

  // 单笔最多 SCRATCH_MAX_POINTS 个采样点。
  const long = [];
  let accepted = 0;
  for (let i = 0; i < SCRATCH_MAX_POINTS + 300; i += 1) {
    // 交替 0 / 1，保证每次都与上一点足够远。
    if (appendScratchPoint(long, 0.5, i % 2)) accepted += 1;
  }
  assert.equal(accepted, SCRATCH_MAX_POINTS);
  assert.equal(long.length, SCRATCH_MAX_POINTS * 2);
});

test('nextScratchStrokeId 连续生成唯一 id', () => {
  const ids = new Set(Array.from({ length: 50 }, () => nextScratchStrokeId()));
  assert.equal(ids.size, 50);
  for (const id of ids) assert.match(id, /^s[0-9a-z]+-[0-9a-z]+$/);
});

test('页面按钮事件名与 Session 顶部「草稿板 (Alt+D)」按钮约定一致', () => {
  assert.equal(SCRATCHPAD_TOGGLE_EVENT, 'zx:toggle-scratchpad');
  assert.equal(SCRATCHPAD_OPEN_EVENT, 'zx:open-scratchpad');
});

/* ==========================================================================
   历史：提交 / 撤销 / 重做 / 清屏
   ========================================================================== */

test('提交笔迹后可逐步撤销、重做；新提交会清空重做栈', () => {
  let doc = createScratchDoc();
  assert.equal(canUndoScratch(doc), false);
  assert.equal(canRedoScratch(doc), false);
  assert.equal(undoScratch(doc), doc, '无历史时撤销应为空操作');
  assert.equal(redoScratch(doc), doc, '无重做时重做应为空操作');

  doc = commitScratchStroke(doc, stroke('a', [0.1, 0.1, 0.2, 0.2]));
  doc = commitScratchStroke(doc, stroke('b', [0.3, 0.3, 0.4, 0.4]));
  doc = commitScratchStroke(doc, stroke('c', [0.5, 0.5, 0.6, 0.6]));
  assert.deepEqual(doc.strokes.map((s) => s.id), ['a', 'b', 'c']);
  assert.equal(canUndoScratch(doc), true);
  assert.equal(canRedoScratch(doc), false);

  doc = undoScratch(doc);
  assert.deepEqual(doc.strokes.map((s) => s.id), ['a', 'b']);
  assert.equal(canRedoScratch(doc), true);

  doc = undoScratch(doc);
  doc = undoScratch(doc);
  assert.deepEqual(doc.strokes, []);
  assert.equal(canUndoScratch(doc), false);

  doc = redoScratch(doc);
  doc = redoScratch(doc);
  assert.deepEqual(doc.strokes.map((s) => s.id), ['a', 'b']);
  assert.equal(canRedoScratch(doc), true);

  // 撤销后再提交新笔迹：重做栈被清空。
  doc = commitScratchStroke(doc, stroke('d', [0.7, 0.7, 0.8, 0.8]));
  assert.equal(canRedoScratch(doc), false);
  assert.deepEqual(doc.strokes.map((s) => s.id), ['a', 'b', 'd']);
});

test('撤销栈最多保留 SCRATCH_HISTORY_LIMIT 步', () => {
  let doc = createScratchDoc();
  for (let i = 0; i < SCRATCH_HISTORY_LIMIT + 12; i += 1) {
    doc = commitScratchStroke(doc, stroke(`s${i}`, [0.1, 0.1, 0.2, 0.2]));
  }
  assert.equal(doc.past.length, SCRATCH_HISTORY_LIMIT);

  let steps = 0;
  while (canUndoScratch(doc)) {
    doc = undoScratch(doc);
    steps += 1;
  }
  assert.equal(steps, SCRATCH_HISTORY_LIMIT);
  // 最旧的 60 份快照被保留：全部撤销后回到提交第 12 笔之前的 12 笔状态。
  assert.equal(doc.strokes.length, 12);
  assert.equal(doc.strokes[0].id, 's0');
  assert.equal(doc.strokes[11].id, 's11');
});

test('单张草稿板超过 SCRATCH_MAX_STROKES 笔时丢弃最旧笔迹', () => {
  let doc = createScratchDoc();
  for (let i = 0; i < SCRATCH_MAX_STROKES + 5; i += 1) {
    doc = commitScratchStroke(doc, stroke(`s${i}`, [0.1, 0.1, 0.2, 0.2]));
  }
  assert.equal(doc.strokes.length, SCRATCH_MAX_STROKES);
  assert.equal(doc.strokes[0].id, 's5');
  assert.equal(doc.strokes[doc.strokes.length - 1].id, `s${SCRATCH_MAX_STROKES + 4}`);

  // createScratchDoc 同样会裁剪超量历史笔迹。
  const restored = createScratchDoc(doc.strokes.concat(doc.strokes));
  assert.equal(restored.strokes.length, SCRATCH_MAX_STROKES);
  assert.deepEqual(restored.past, []);
  assert.deepEqual(restored.future, []);
});

test('清屏可作为一次撤销提交；空画布清屏为空操作', () => {
  let doc = createScratchDoc([stroke('a', [0.1, 0.1, 0.2, 0.2]), stroke('b', [0.3, 0.3, 0.4, 0.4])]);

  doc = clearScratch(doc);
  assert.deepEqual(doc.strokes, []);
  assert.equal(canUndoScratch(doc), true);
  assert.equal(canRedoScratch(doc), false);

  doc = undoScratch(doc);
  assert.deepEqual(doc.strokes.map((s) => s.id), ['a', 'b']);
  assert.equal(canRedoScratch(doc), true);
  const empty = createScratchDoc();
  assert.equal(clearScratch(empty), empty, '空文档清屏不改变引用');
});

/* ==========================================================================
   Canvas 2D 渲染
   ========================================================================== */

test('drawScratchStroke 对 3+ 点使用中点二次贝塞尔平滑并圆头描边', () => {
  const ctx = makeCtx();
  const options = { width: 400, height: 200, dpr: 2, theme: 'dark' };
  drawScratchStroke(
    ctx,
    stroke('a', [0, 0, 0.25, 0.25, 0.5, 0.5, 0.75, 0.75], { color: 'gold', size: 6 }),
    options,
  );

  const callKinds = kinds(ctx);
  assert.deepEqual(callKinds, [
    'save',
    'setTransform',
    'beginPath',
    'moveTo',
    'quadraticCurveTo',
    'quadraticCurveTo',
    'lineTo',
    'stroke',
    'restore',
  ]);
  assert.deepEqual(findCall(ctx, 'setTransform'), ['setTransform', 2, 0, 0, 2, 0, 0]);
  assert.deepEqual(findCall(ctx, 'moveTo'), ['moveTo', 0, 0]);
  // 第 2 个采样点 (0.25,0.25) 作为控制点，相邻中点 (0.375,0.375) 作为曲线终点。
  assert.deepEqual(findCall(ctx, 'quadraticCurveTo'), ['quadraticCurveTo', 100, 50, 150, 75]);
  assert.deepEqual(findCall(ctx, 'lineTo'), ['lineTo', 300, 150]);

  const paint = findCall(ctx, 'stroke')[1];
  assert.equal(paint.strokeStyle, '#e8b949');
  assert.equal(paint.fillStyle, undefined);
  assert.equal(paint.lineWidth, 6);
  assert.equal(paint.lineCap, 'round');
  assert.equal(paint.lineJoin, 'round');
  assert.equal(paint.op, 'source-over');
});

test('drawScratchStroke 单点画圆点、两点画直线', () => {
  const options = { width: 100, height: 100, dpr: 1, theme: 'light' };
  const single = makeCtx();
  drawScratchStroke(single, stroke('a', [0.5, 0.5], { color: 'red', size: 8 }), options);
  assert.deepEqual(kinds(single), ['save', 'setTransform', 'beginPath', 'arc', 'fill', 'restore']);
  assert.deepEqual(findCall(single, 'arc'), ['arc', 50, 50, 4, 0, Math.PI * 2]);
  const fill = findCall(single, 'fill')[1];
  assert.equal(fill.fillStyle, '#d23a52');
  assert.equal(fill.op, 'source-over');

  const two = makeCtx();
  drawScratchStroke(two, stroke('b', [0, 0, 1, 1]), options);
  assert.deepEqual(kinds(two), ['save', 'setTransform', 'beginPath', 'moveTo', 'lineTo', 'stroke', 'restore']);
  assert.deepEqual(findCall(two, 'lineTo'), ['lineTo', 100, 100]);
  assert.equal(findCall(two, 'stroke')[1].strokeStyle, '#1b2333');
});

test('橡皮使用 destination-out 且不依赖纸色，保证透明叠层擦除不留补丁', () => {
  const ctx = makeCtx();
  const options = { width: 200, height: 200, dpr: 1, theme: 'dark' };
  drawScratchStroke(
    ctx,
    stroke('e', [0, 0, 0.5, 0.5, 1, 1], { tool: 'eraser', size: 18 }),
    options,
  );
  const paint = findCall(ctx, 'stroke')[1];
  assert.equal(paint.op, 'destination-out');
  assert.equal(paint.strokeStyle, 'rgba(0, 0, 0, 1)');
  assert.equal(paint.lineWidth, 18);
});

test('drawScratchStroke 对退化尺寸/空笔迹安全返回，不触碰画布', () => {
  const ctx = makeCtx();
  drawScratchStroke(ctx, stroke('a', [0, 0, 1, 1]), { width: 0, height: 100, dpr: 1, theme: 'dark' });
  drawScratchStroke(ctx, stroke('b', []), { width: 100, height: 100, dpr: 1, theme: 'dark' });
  assert.equal(ctx.calls.length, 0);
});

test('redrawScratchpad 先按物理像素清屏，再按顺序重放全部笔迹', () => {
  const ctx = makeCtx();
  const options = { width: 320, height: 180, dpr: 2, theme: 'dark' };
  const strokes = [
    stroke('a', [0.1, 0.1, 0.2, 0.2, 0.3, 0.3]),
    stroke('b', [0.4, 0.4, 0.5, 0.5], { tool: 'eraser', size: 10 }),
  ];
  redrawScratchpad(ctx, strokes, options);

  assert.deepEqual(ctx.calls[0], ['save']);
  assert.deepEqual(ctx.calls[1], ['setTransform', 1, 0, 0, 1, 0, 0]);
  assert.deepEqual(ctx.calls[2], ['clearRect', 0, 0, 640, 360]);
  assert.deepEqual(ctx.calls[3], ['restore']);

  // 两条笔迹依次重放：第一条 source-over 描边，第二条 destination-out 描边。
  const ops = ctx.calls.filter((call) => call[0] === 'stroke').map((call) => call[1].op);
  assert.deepEqual(ops, ['source-over', 'destination-out']);
  assert.equal(ctx.calls.filter((call) => call[0] === 'clearRect').length, 1);
});

/* ==========================================================================
   持久化快照
   ========================================================================== */

test('快照序列化/解析往返保持开合、设置与笔迹', () => {
  const snapshot = {
    open: true,
    settings: { color: 'cyan', size: 9, tool: 'eraser', mode: 'overlay' },
    strokes: [
      stroke('a', [0.1, 0.2, 0.3, 0.4], { color: 'blue', size: 7 }),
      stroke('b', [0.5, 0.6, 0.7, 0.8], { tool: 'eraser', color: 'red', size: 12 }),
    ],
  };
  const raw = serializeScratchpadSnapshot(snapshot);
  assert.equal(JSON.parse(raw).version, SCRATCHPAD_VERSION);
  assert.equal(SCRATCHPAD_STORAGE_KEY, 'zhixing:scratchpad:v1');

  const parsed = parseScratchpadSnapshot(raw, false);
  assert.deepEqual(parsed, snapshot);
});

test('无存档 / 坏 JSON / 版本不符时回退到默认快照（保留传入的开合默认值）', () => {
  for (const raw of [null, undefined, '', '{not json', '[]', '42', 'null']) {
    const parsed = parseScratchpadSnapshot(raw, true);
    assert.deepEqual(parsed, createDefaultSnapshot(true));
    assert.equal(parsed.open, true);
  }

  const wrongVersion = parseScratchpadSnapshot(
    JSON.stringify({ version: 99, open: false, settings: {}, strokes: [] }),
    true,
  );
  assert.equal(wrongVersion.open, true);
  assert.deepEqual(wrongVersion.settings, DEFAULT_SCRATCH_SETTINGS);
  assert.deepEqual(wrongVersion.strokes, []);

  // 合法对象但缺少 open：使用 fallbackOpen。
  const noOpen = parseScratchpadSnapshot(JSON.stringify({ version: 1 }), false);
  assert.equal(noOpen.open, false);
});

test('快照解析逐字段校验：非法设置回退默认、坏笔迹被过滤、坐标裁剪', () => {
  const raw = JSON.stringify({
    version: SCRATCHPAD_VERSION,
    open: 'yes',
    settings: { color: 'neon', size: 999, tool: 'spray', mode: 'popup' },
    strokes: [
      null,
      { id: 'bad-points' },
      { id: 'bad-coords', points: ['a', 'b'] },
      { id: 'short', points: [0.5] },
      { id: 'ok', tool: 'laser', color: 'nope', size: -5, points: [-1, 2, 0.5, 0.5] },
      { id: 'eraser', tool: 'eraser', color: 'red', size: 8.4, points: [0.1, 0.1, 0.2, 0.2] },
    ],
  });
  const parsed = parseScratchpadSnapshot(raw, true);

  assert.equal(parsed.open, true, '非布尔 open 回退到 fallbackOpen');
  assert.deepEqual(parsed.settings, {
    color: 'auto',
    size: SCRATCH_MAX_SIZE,
    tool: 'pen',
    mode: 'float',
  });
  assert.deepEqual(
    parsed.strokes.map((s) => s.id),
    ['ok', 'eraser'],
    '非法笔迹应被过滤，且不破坏后续笔迹',
  );
  const ok = parsed.strokes[0];
  assert.deepEqual(ok.points, [0, 1, 0.5, 0.5], '坐标应裁剪到 0..1');
  assert.equal(ok.tool, 'pen', '未知工具回退为画笔');
  assert.equal(ok.color, 'auto', '未知墨色回退为星墨');
  assert.equal(ok.size, SCRATCH_MIN_SIZE, '笔刷尺寸裁剪到下限');
  assert.equal(parsed.strokes[1].size, 8, '笔刷尺寸取整');
  assert.equal(parsed.strokes[1].tool, 'eraser');
});

test('快照解析限制超量笔迹，缺失 id 时补稳定 id', () => {
  const strokes = Array.from({ length: SCRATCH_MAX_STROKES + 20 }, (_, i) => ({
    tool: 'pen',
    color: 'gold',
    size: 4,
    points: [0.1, 0.1, 0.2, 0.2],
  }));
  const parsed = parseScratchpadSnapshot(
    JSON.stringify({ version: SCRATCHPAD_VERSION, open: false, settings: {}, strokes }),
    true,
  );
  assert.equal(parsed.strokes.length, SCRATCH_MAX_STROKES);
  assert.equal(parsed.open, false);
  assert.equal(parsed.strokes[0].id, `restored-20`);
  assert.equal(parsed.strokes[parsed.strokes.length - 1].id, `restored-${SCRATCH_MAX_STROKES + 19}`);
});

/* ==========================================================================
   组件静态契约
   ========================================================================== */

test('Scratchpad 组件接入 Pointer Events、合并采样与指针捕获（触屏 + 鼠标 + 手写笔）', () => {
  assert.match(component, /import '\.\.\/styles-scratchpad\.css'/);
  assert.match(component, /onPointerDown=\{onPointerDown\}/);
  assert.match(component, /onPointerMove=\{onPointerMove\}/);
  assert.match(component, /onPointerUp=\{finishStroke\}/);
  assert.match(component, /onPointerCancel=\{finishStroke\}/);
  assert.match(component, /onLostPointerCapture=\{finishStroke\}/);
  assert.match(component, /setPointerCapture\(event\.pointerId\)/);
  assert.match(component, /getCoalescedEvents/);
  assert.match(component, /normalizeScratchPoint\(/);
  assert.match(component, /appendScratchPoint\(/);
  assert.match(component, /paintLive\(/);
  // 触屏书写时不触发 App 的左右滑动切 tab。
  assert.match(component, /data-no-swipe=""/);
});

test('Scratchpad 提供调色、笔刷、橡皮、撤销/重做/清屏与三形态切换', () => {
  assert.match(component, /SCRATCH_PALETTE\.map/);
  assert.match(component, /type="range"/);
  assert.match(component, /min=\{SCRATCH_MIN_SIZE\}/);
  assert.match(component, /max=\{SCRATCH_MAX_SIZE\}/);
  assert.match(component, /clampBrushSize\(Number\(event\.target\.value\)\)/);
  assert.match(component, /updateSettings\(\{ tool: 'eraser' \}\)/);
  assert.match(component, /runAction\(undoScratch\)/);
  assert.match(component, /runAction\(redoScratch\)/);
  assert.match(component, /runAction\(clearScratch\)/);
  for (const mode of ['float', 'dock', 'overlay']) {
    assert.ok(component.includes(`id: '${mode}'`), `缺少形态 ${mode}`);
    assert.match(component, /data-mode=\{mode\.id\}/);
  }
  // 三形态按钮都要有可读文案与 aria-pressed。
  assert.match(component, /label: '悬浮'/);
  assert.match(component, /label: '停靠'/);
  assert.match(component, /label: '叠层'/);
  assert.match(component, /aria-pressed=\{active\}/);
  assert.match(component, /scratch--\$\{settings\.mode\}/);
});

test('Scratchpad 支持 Alt+D 全局开合、Esc 收起、Ctrl+Z 撤销与双主题跟随', () => {
  assert.match(component, /event\.altKey/);
  assert.match(component, /event\.code !== 'KeyD'/);
  assert.match(component, /window\.addEventListener\('keydown', onKeyDown, true\)/);
  assert.match(component, /aria-keyshortcuts="Alt\+D"/);
  // 与 Session 顶部「草稿板 (Alt+D)」按钮对齐：监听 zx:toggle-scratchpad 自定义事件。
  assert.match(component, /window\.addEventListener\(SCRATCHPAD_TOGGLE_EVENT, onToggleEvent\)/);
  assert.match(component, /const onToggleEvent = \(\) => toggleOpen\(\)/);
  assert.match(component, /event\.key === 'Escape'/);
  assert.match(component, /event\.ctrlKey \|\| event\.metaKey/);
  assert.match(component, /undoScratch : redoScratch|event\.shiftKey \? redoScratch : undoScratch/);
  // 双主题：监听 html[data-theme]，墨色由 resolveInkColor(theme) 解析。
  assert.match(component, /new MutationObserver\(sync\)/);
  assert.match(component, /attributeFilter: \['data-theme'\]/);
  assert.match(component, /resolveInkColor\(settings\.color, theme\)/);
  assert.match(component, /localStorage\.setItem\(SCRATCHPAD_STORAGE_KEY/);
  assert.match(component, /parseScratchpadSnapshot\(/);
  // 顶栏避让：非首页存在 52px 轻顶栏时停靠/叠层下移。
  assert.match(component, /hasTopBar\?: boolean/);
  assert.match(component, /scratch--topbar/);
});

test('顶栏右侧提供草稿板入口（pen 图标按钮派发 toggle 事件），并支持只展开事件', () => {
  const topbar = read('src/components/TopBar.tsx');
  const icon = read('src/components/Icon.tsx');
  // 图标：只追加 pen，不改现有图标。
  assert.match(icon, /\|\s*'pen';/);
  assert.match(icon, /pen: \(/);
  // 顶栏右侧工具区：轻量画笔按钮，点击派发 zx:toggle-scratchpad。
  assert.match(topbar, /import \{ SCRATCHPAD_TOGGLE_EVENT \} from '\.\.\/lib\/scratchpad'/);
  assert.match(topbar, /dispatchEvent\(new CustomEvent\(SCRATCHPAD_TOGGLE_EVENT\)\)/);
  assert.match(topbar, /aria-label="草稿板（Alt\+D）"/);
  assert.match(topbar, /<Icon name="pen" size=\{16\} \/>/);
  // 只展开事件：监听并在触发时 setOpen(true)，已展开时不会被误收起。
  assert.match(component, /window\.addEventListener\(SCRATCHPAD_OPEN_EVENT, onOpenEvent\)/);
  assert.match(component, /const onOpenEvent = \(\) => setOpen\(true\)/);
  assert.match(component, /window\.removeEventListener\(SCRATCHPAD_OPEN_EVENT, onOpenEvent\)/);
});

test('App.tsx 全站挂载草稿板并透传 showTopBar（置于底栏之后、.app 之内）', () => {
  assert.match(app, /import \{ Scratchpad \} from '\.\/components\/Scratchpad'/);
  assert.match(app, /<Scratchpad hasTopBar=\{showTopBar\} \/>/);
  const navIndex = app.indexOf('<BottomNav active={path} />');
  const scratchIndex = app.indexOf('<Scratchpad hasTopBar={showTopBar} />');
  assert.ok(navIndex > 0 && scratchIndex > navIndex, '草稿板应在 BottomNav 之后挂载');
  // 挂载点位于 .app 容器内（在返回前最后一个 </div> 之前）。
  const mountTail = app.slice(scratchIndex);
  assert.match(mountTail, /<\/div>\s*\);\s*\}\s*$/);
});

/* ==========================================================================
   样式静态契约
   ========================================================================== */

test('样式：双主题、三形态、层级与移动端触控护栏', () => {
  // 双主题：浅色主题覆盖局部变量。
  assert.match(css, /:root\[data-theme='light'\] \.scratch \{/);
  assert.match(css, /--sc-paper:/);
  assert.match(css, /--sc-brass:/);
  // 根层不拦截页面事件，仅面板/启动按钮可交互。
  assert.match(css, /\.scratch \{[^}]*pointer-events: none;/s);
  assert.match(css, /\.scratch__panel \{[^}]*pointer-events: auto;/s);
  // 画布禁用浏览器手势，保证触屏书写不滚动页面。
  assert.match(css, /\.scratch__canvas \{[^}]*touch-action: none;/s);
  assert.match(css, /\.scratch__canvas \{[^}]*user-select: none;/s);
  // 三形态定位。
  assert.match(css, /\.scratch--float \.scratch__panel/);
  assert.match(css, /\.scratch--dock \.scratch__panel/);
  assert.match(css, /\.scratch--overlay \.scratch__panel/);
  assert.match(css, /\.scratch--overlay \.scratch__stage \{[^}]*position: fixed;/s);
  assert.match(css, /\.scratch--overlay \.scratch__head,\s*\n?\.scratch--overlay \.scratch__tools/);
  // 层级：高于顶栏 70 / 底栏 80；叠层再抬到弹层之上。
  assert.match(css, /\.scratch \{[^}]*z-index: 85;/s);
  assert.match(css, /\.scratch--overlay \{[^}]*z-index: 150;/s);
  // 顶栏与底栏避让。
  assert.match(css, /\.scratch--topbar/);
  assert.match(css, /\.app--tabbed \.scratch--float \.scratch__panel/);
  assert.match(css, /\.app--tabbed \.scratch--dock \.scratch__panel/);
  assert.match(css, /\.app--tabbed \.scratch--overlay \.scratch__tools/);
  // 窄面板（悬浮 360 / 停靠 380）隐藏英文副标题，避免与形态切换重叠。
  assert.match(css, /\.scratch--float \.scratch__title small,\s*\n?\.scratch--dock \.scratch__title small \{[^}]*display: none;/s);
  // 移动端触控尺寸与安全区。
  assert.match(css, /@media \(max-width: 719px\)/);
  assert.match(css, /\.scratch__launcher \{[^}]*height: 44px;/s);
  assert.match(css, /@media \(max-width: 719px\)[\s\S]*\.scratch__btn \{[^}]*height: 44px;/);
  assert.match(css, /env\(safe-area-inset-bottom\)/);
  assert.match(css, /@media \(min-width: 720px\)/);
  assert.match(css, /prefers-reduced-motion: reduce/);
});
