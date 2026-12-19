/**
 * 知星 · 全站悬浮草稿板（Scratchpad）核心模型
 * ---------------------------------------------------------------------------
 * 纯逻辑层：不依赖 React / DOM，可被 Node 单测直接 import。
 * 负责：墨色解析（双主题）、笔刷尺寸、笔迹模型（归一化坐标）、撤销/重做/清屏、
 *       草稿持久化快照解析、以及 Canvas 2D 平滑笔迹渲染。
 *
 * 设计要点：
 * - 笔迹坐标归一化到 [0,1]，画布尺寸变化（悬浮 / 停靠 / 叠层 / 旋转）后仍能正确重放。
 * - 画布本体透明，纸张背景由 CSS 提供；橡皮使用 destination-out 真正擦除像素，
 *   因此在透明叠层模式下擦除也不会留下纸色补丁。
 * - 历史采用快照栈（past / strokes / future），清屏也可撤销，避免「清屏后无法恢复」。
 */

export type ScratchMode = 'float' | 'dock' | 'overlay';
export type ScratchTool = 'pen' | 'eraser';
export type ScratchTheme = 'dark' | 'light';

export interface ScratchPoint {
  x: number;
  y: number;
}

export interface ScratchStroke {
  id: string;
  tool: ScratchTool;
  /** 调色板 id（见 SCRATCH_PALETTE），如 'auto' / 'gold' / 'blue'。 */
  color: string;
  /** 笔刷直径，单位 CSS px。 */
  size: number;
  /** 归一化坐标序列 [x0,y0,x1,y1,...]，每个分量 0..1。 */
  points: number[];
}

export interface ScratchSettings {
  color: string;
  size: number;
  tool: ScratchTool;
  mode: ScratchMode;
}

export interface ScratchDoc {
  strokes: ScratchStroke[];
  /** 撤销栈：每个快照是一份完整的笔迹数组。 */
  past: ScratchStroke[][];
  /** 重做栈。 */
  future: ScratchStroke[][];
}

export interface ScratchSnapshot {
  open: boolean;
  settings: ScratchSettings;
  strokes: ScratchStroke[];
}

export interface ScratchRenderOptions {
  /** 画布 CSS 宽度（逻辑像素）。 */
  width: number;
  /** 画布 CSS 高度（逻辑像素）。 */
  height: number;
  /** devicePixelRatio，用于设置画布变换矩阵。 */
  dpr: number;
  theme: ScratchTheme;
}

export const SCRATCHPAD_STORAGE_KEY = 'zhixing:scratchpad:v1';
export const SCRATCHPAD_VERSION = 1;
/** 页面内任意「草稿板 (Alt+D)」按钮派发的开合事件，与全局 Alt+D 快捷键等价。 */
export const SCRATCHPAD_TOGGLE_EVENT = 'zx:toggle-scratchpad';
/** 只展开不切换：供「打开草稿板」入口使用（避免已展开时被误收起）。 */
export const SCRATCHPAD_OPEN_EVENT = 'zx:open-scratchpad';

export const SCRATCH_MIN_SIZE = 1;
export const SCRATCH_MAX_SIZE = 24;
export const SCRATCH_DEFAULT_SIZE = 4;

/** 撤销 / 重做最多保留的快照数。 */
export const SCRATCH_HISTORY_LIMIT = 60;
/** 单张草稿板最多保留的笔迹数，超出时丢弃最旧的笔迹。 */
export const SCRATCH_MAX_STROKES = 400;
/** 单条笔迹最多采样点数，防止长时间书写拖垮序列化与重放。 */
export const SCRATCH_MAX_POINTS = 2000;
/** 相邻采样点的最小归一化距离，过滤抖动与重复事件。 */
export const SCRATCH_POINT_MIN_DISTANCE = 0.004;

export interface ScratchPaletteEntry {
  id: string;
  label: string;
  dark: string;
  light: string;
}

/**
 * 双主题墨色：同一调色板 id 在空夜 / 晨曦主题下解析为不同明度的颜色，
 * 保证浅色纸面上不出现「白字看不见」、深色纸面上不出现「黑字糊住」。
 */
export const SCRATCH_PALETTE: readonly ScratchPaletteEntry[] = [
  { id: 'auto', label: '星墨', dark: '#f2f5fb', light: '#1b2333' },
  { id: 'gold', label: '黄铜', dark: '#e8b949', light: '#a1712d' },
  { id: 'blue', label: '群青', dark: '#6c9ff2', light: '#2f62c8' },
  { id: 'cyan', label: '切伦青', dark: '#4ec9c2', light: '#0f8f88' },
  { id: 'red', label: '警示红', dark: '#ff7d8c', light: '#d23a52' },
  { id: 'violet', label: '鸢尾紫', dark: '#b49bff', light: '#6e4fd8' },
  { id: 'green', label: '极光绿', dark: '#4fd6a4', light: '#0f8f66' },
];

export const DEFAULT_SCRATCH_SETTINGS: ScratchSettings = {
  color: 'auto',
  size: SCRATCH_DEFAULT_SIZE,
  tool: 'pen',
  mode: 'float',
};

export function isScratchMode(value: unknown): value is ScratchMode {
  return value === 'float' || value === 'dock' || value === 'overlay';
}

export function isScratchTool(value: unknown): value is ScratchTool {
  return value === 'pen' || value === 'eraser';
}

export function isScratchTheme(value: unknown): value is ScratchTheme {
  return value === 'dark' || value === 'light';
}

export function isScratchColor(value: unknown): value is string {
  return typeof value === 'string' && SCRATCH_PALETTE.some((entry) => entry.id === value);
}

export function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  if (value < 0) return 0;
  if (value > 1) return 1;
  return value;
}

export function clampBrushSize(value: number): number {
  if (!Number.isFinite(value)) return SCRATCH_DEFAULT_SIZE;
  return Math.min(SCRATCH_MAX_SIZE, Math.max(SCRATCH_MIN_SIZE, Math.round(value)));
}

/** 把调色板 id 解析为当前主题下的实际墨色；未知 id 回退到星墨。 */
export function resolveInkColor(colorId: string, theme: ScratchTheme): string {
  const entry = SCRATCH_PALETTE.find((candidate) => candidate.id === colorId) ?? SCRATCH_PALETTE[0];
  return theme === 'light' ? entry.light : entry.dark;
}

export function paletteLabel(colorId: string): string {
  const entry = SCRATCH_PALETTE.find((candidate) => candidate.id === colorId) ?? SCRATCH_PALETTE[0];
  return entry.label;
}

/* ------------------------------ 笔迹采样 ------------------------------ */

/** 把指针的视口坐标换算成画布内的归一化坐标。 */
export function normalizeScratchPoint(
  clientX: number,
  clientY: number,
  rect: { left: number; top: number; width: number; height: number },
): ScratchPoint {
  const width = rect.width > 0 ? rect.width : 1;
  const height = rect.height > 0 ? rect.height : 1;
  return {
    x: clamp01((clientX - rect.left) / width),
    y: clamp01((clientY - rect.top) / height),
  };
}

/**
 * 追加一个采样点：过滤过近的抖动点，并限制单条笔迹的最大点数。
 * 原地修改 points，返回是否真的追加了。
 */
export function appendScratchPoint(points: number[], x: number, y: number): boolean {
  const count = points.length >> 1;
  if (count >= SCRATCH_MAX_POINTS) return false;
  const nx = clamp01(x);
  const ny = clamp01(y);
  if (count > 0) {
    const dx = nx - points[points.length - 2];
    const dy = ny - points[points.length - 1];
    if (dx * dx + dy * dy < SCRATCH_POINT_MIN_DISTANCE * SCRATCH_POINT_MIN_DISTANCE) return false;
  }
  points.push(nx, ny);
  return true;
}

let strokeCounter = 0;

/** 生成笔迹 id（时间戳 + 递增计数，足够单机唯一）。 */
export function nextScratchStrokeId(): string {
  strokeCounter += 1;
  return `s${Date.now().toString(36)}-${strokeCounter.toString(36)}`;
}

/* ------------------------------ 历史（撤销 / 重做 / 清屏） ------------------------------ */

export function createScratchDoc(strokes: ScratchStroke[] = []): ScratchDoc {
  return {
    strokes: strokes.slice(-SCRATCH_MAX_STROKES),
    past: [],
    future: [],
  };
}

export function canUndoScratch(doc: ScratchDoc): boolean {
  return doc.past.length > 0;
}

export function canRedoScratch(doc: ScratchDoc): boolean {
  return doc.future.length > 0;
}

function pushPast(past: ScratchStroke[][], snapshot: ScratchStroke[]): ScratchStroke[][] {
  return [...past, snapshot].slice(-SCRATCH_HISTORY_LIMIT);
}

/** 提交一条笔迹：入栈、清空重做栈；超过上限时丢弃最旧笔迹。 */
export function commitScratchStroke(doc: ScratchDoc, stroke: ScratchStroke): ScratchDoc {
  const past = pushPast(doc.past, doc.strokes);
  const strokes = [...doc.strokes, stroke];
  if (strokes.length > SCRATCH_MAX_STROKES) {
    strokes.splice(0, strokes.length - SCRATCH_MAX_STROKES);
  }
  return { strokes, past, future: [] };
}

export function undoScratch(doc: ScratchDoc): ScratchDoc {
  if (doc.past.length === 0) return doc;
  const previous = doc.past[doc.past.length - 1];
  return {
    strokes: previous,
    past: doc.past.slice(0, -1),
    future: [doc.strokes, ...doc.future].slice(0, SCRATCH_HISTORY_LIMIT),
  };
}

export function redoScratch(doc: ScratchDoc): ScratchDoc {
  if (doc.future.length === 0) return doc;
  const next = doc.future[0];
  return {
    strokes: next,
    past: pushPast(doc.past, doc.strokes),
    future: doc.future.slice(1),
  };
}

/** 清屏：把空数组作为一次可撤销的历史提交。 */
export function clearScratch(doc: ScratchDoc): ScratchDoc {
  if (doc.strokes.length === 0) return doc;
  return {
    strokes: [],
    past: pushPast(doc.past, doc.strokes),
    future: [],
  };
}

/* ------------------------------ Canvas 2D 渲染 ------------------------------ */

/**
 * 绘制单条笔迹（中点二次贝塞尔平滑，端点圆头）。
 * 单点笔迹绘制成圆点，便于点按留痕。
 */
export function drawScratchStroke(
  ctx: CanvasRenderingContext2D,
  stroke: ScratchStroke,
  options: ScratchRenderOptions,
): void {
  const { width, height, dpr, theme } = options;
  if (!(width > 0) || !(height > 0)) return;
  const count = Math.min(stroke.points.length >> 1, SCRATCH_MAX_POINTS);
  if (count <= 0) return;

  const eraser = stroke.tool === 'eraser';
  const ink = eraser ? 'rgba(0, 0, 0, 1)' : resolveInkColor(stroke.color, theme);
  const size = clampBrushSize(stroke.size);
  const px = (index: number) => clamp01(stroke.points[index * 2]) * width;
  const py = (index: number) => clamp01(stroke.points[index * 2 + 1]) * height;

  ctx.save();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.globalCompositeOperation = eraser ? 'destination-out' : 'source-over';
  ctx.strokeStyle = ink;
  ctx.fillStyle = ink;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.lineWidth = size;

  if (count === 1) {
    ctx.beginPath();
    ctx.arc(px(0), py(0), Math.max(0.7, size / 2), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  ctx.beginPath();
  ctx.moveTo(px(0), py(0));
  if (count === 2) {
    ctx.lineTo(px(1), py(1));
  } else {
    // 中点二次贝塞尔：以相邻采样点的中点为曲线终点，当前采样点为控制点，得到顺滑笔迹。
    for (let i = 1; i < count - 1; i += 1) {
      const midX = (px(i) + px(i + 1)) / 2;
      const midY = (py(i) + py(i + 1)) / 2;
      ctx.quadraticCurveTo(px(i), py(i), midX, midY);
    }
    ctx.lineTo(px(count - 1), py(count - 1));
  }
  ctx.stroke();
  ctx.restore();
}

/** 清空整块画布并按顺序重放全部笔迹（橡皮的 destination-out 也在重放中生效）。 */
export function redrawScratchpad(
  ctx: CanvasRenderingContext2D,
  strokes: ScratchStroke[],
  options: ScratchRenderOptions,
): void {
  const { width, height, dpr } = options;
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, Math.max(0, Math.round(width * dpr)), Math.max(0, Math.round(height * dpr)));
  ctx.restore();
  for (const stroke of strokes) drawScratchStroke(ctx, stroke, options);
}

/* ------------------------------ 持久化快照 ------------------------------ */

export function createDefaultSnapshot(open: boolean): ScratchSnapshot {
  return {
    open,
    settings: { ...DEFAULT_SCRATCH_SETTINGS },
    strokes: [],
  };
}

export function serializeScratchpadSnapshot(snapshot: ScratchSnapshot): string {
  return JSON.stringify({
    version: SCRATCHPAD_VERSION,
    open: snapshot.open,
    settings: snapshot.settings,
    strokes: snapshot.strokes,
  });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function sanitizeStroke(value: unknown, index: number): ScratchStroke | null {
  if (!isRecord(value)) return null;
  const pointsRaw = value.points;
  if (!Array.isArray(pointsRaw)) return null;
  const points: number[] = [];
  for (let i = 0; i + 1 < pointsRaw.length && points.length < SCRATCH_MAX_POINTS * 2; i += 2) {
    const x = pointsRaw[i];
    const y = pointsRaw[i + 1];
    if (typeof x !== 'number' || typeof y !== 'number' || !Number.isFinite(x) || !Number.isFinite(y)) {
      continue;
    }
    points.push(clamp01(x), clamp01(y));
  }
  if (points.length < 2) return null;
  const tool: ScratchTool = value.tool === 'eraser' ? 'eraser' : 'pen';
  const color = isScratchColor(value.color) ? value.color : DEFAULT_SCRATCH_SETTINGS.color;
  const size =
    typeof value.size === 'number' && Number.isFinite(value.size)
      ? clampBrushSize(value.size)
      : SCRATCH_DEFAULT_SIZE;
  const id = typeof value.id === 'string' && value.id ? value.id : `restored-${index}`;
  return { id, tool, color, size, points };
}

/**
 * 解析 localStorage 里的草稿快照；任何字段非法都安全回退，绝不抛错。
 * `fallbackOpen` 用于没有存档时决定默认开合（桌面默认展开、手机默认收起）。
 */
export function parseScratchpadSnapshot(
  raw: string | null | undefined,
  fallbackOpen: boolean,
): ScratchSnapshot {
  const fallback = createDefaultSnapshot(fallbackOpen);
  if (!raw) return fallback;
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return fallback;
  }
  if (!isRecord(data) || data.version !== SCRATCHPAD_VERSION) return fallback;

  const settingsRaw = isRecord(data.settings) ? data.settings : {};
  const settings: ScratchSettings = {
    color: isScratchColor(settingsRaw.color)
      ? settingsRaw.color
      : DEFAULT_SCRATCH_SETTINGS.color,
    size:
      typeof settingsRaw.size === 'number' && Number.isFinite(settingsRaw.size)
        ? clampBrushSize(settingsRaw.size)
        : DEFAULT_SCRATCH_SETTINGS.size,
    tool: isScratchTool(settingsRaw.tool) ? settingsRaw.tool : DEFAULT_SCRATCH_SETTINGS.tool,
    mode: isScratchMode(settingsRaw.mode) ? settingsRaw.mode : DEFAULT_SCRATCH_SETTINGS.mode,
  };

  const strokesRaw = Array.isArray(data.strokes) ? data.strokes : [];
  const strokes = strokesRaw
    .map((item, index) => sanitizeStroke(item, index))
    .filter((item): item is ScratchStroke => item !== null)
    .slice(-SCRATCH_MAX_STROKES);

  return {
    open: typeof data.open === 'boolean' ? data.open : fallbackOpen,
    settings,
    strokes,
  };
}
