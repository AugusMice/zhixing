import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import {
  SCRATCHPAD_OPEN_EVENT,
  SCRATCHPAD_STORAGE_KEY,
  SCRATCHPAD_TOGGLE_EVENT,
  SCRATCH_MAX_SIZE,
  SCRATCH_MIN_SIZE,
  SCRATCH_PALETTE,
  appendScratchPoint,
  canRedoScratch,
  canUndoScratch,
  clampBrushSize,
  clearScratch,
  commitScratchStroke,
  createScratchDoc,
  drawScratchStroke,
  nextScratchStrokeId,
  normalizeScratchPoint,
  paletteLabel,
  parseScratchpadSnapshot,
  redrawScratchpad,
  redoScratch,
  resolveInkColor,
  serializeScratchpadSnapshot,
  undoScratch,
  type ScratchDoc,
  type ScratchMode,
  type ScratchSettings,
  type ScratchSnapshot,
  type ScratchStroke,
  type ScratchTheme,
  type ScratchTool,
} from '../lib/scratchpad';
import '../styles-scratchpad.css';

export interface ScratchpadProps {
  /**
   * 非首页 / 非沉浸路由存在轻量顶栏（52px）时，停靠模式从顶栏下缘开始，
   * 避免草稿板盖住顶栏的返回、主题与校准按钮。
   */
  hasTopBar?: boolean;
}

type ScratchIconName =
  | 'pen'
  | 'eraser'
  | 'undo'
  | 'redo'
  | 'trash'
  | 'close'
  | 'grip'
  | 'float'
  | 'dock'
  | 'overlay';

const ICON_PATHS: Record<ScratchIconName, React.ReactNode> = {
  pen: (
    <>
      <path d="M4 20l4.2-1 10-10-3.2-3.2-10 10L4 20z" />
      <path d="M13.5 7.3l3.2 3.2" />
    </>
  ),
  eraser: (
    <>
      <path d="M9.5 19.5L4 14l8-8 6.5 6.5-6 6H9.5z" />
      <path d="M9.5 19.5H20" />
      <path d="M8.5 9.5l6.5 6.5" />
    </>
  ),
  undo: (
    <>
      <path d="M9 14L4 9l5-5" />
      <path d="M4 9h9.5a6 6 0 010 12H9" />
    </>
  ),
  redo: (
    <>
      <path d="M15 14l5-5-5-5" />
      <path d="M20 9h-9.5a6 6 0 000 12H15" />
    </>
  ),
  trash: <path d="M4 7h16M9 7V4.5h6V7M6.5 7l1 13h9l1-13M10 11v5M14 11v5" />,
  close: <path d="M18 6L6 18M6 6l12 12" />,
  grip: (
    <path
      d="M9 6h.01M9 12h.01M9 18h.01M15 6h.01M15 12h.01M15 18h.01"
      strokeWidth="2.4"
      strokeLinecap="round"
    />
  ),
  float: (
    <>
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <rect x="11.5" y="9.5" width="7" height="8" rx="1.2" fill="currentColor" stroke="none" opacity="0.72" />
    </>
  ),
  dock: (
    <>
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <path d="M15 4v16" />
      <path d="M6 8h6M6 12h6M6 16h4" />
    </>
  ),
  overlay: (
    <>
      <rect x="3.5" y="3.5" width="11" height="11" rx="2" />
      <rect x="9.5" y="9.5" width="11" height="11" rx="2" strokeDasharray="2.4 2.2" />
    </>
  ),
};

function ScratchIcon({ name, size = 16 }: { name: ScratchIconName; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {ICON_PATHS[name]}
    </svg>
  );
}

const MODES: { id: ScratchMode; label: string; hint: string; icon: ScratchIconName }[] = [
  { id: 'float', label: '悬浮', hint: '悬浮窗：拖动标题栏移动，随页书写', icon: 'float' },
  { id: 'dock', label: '停靠', hint: '停靠：贴靠屏幕边缘，不遮正文', icon: 'dock' },
  { id: 'overlay', label: '叠层', hint: '透明叠层：整页批注，Alt+D 收起后可操作页面', icon: 'overlay' },
];

interface LiveStroke {
  pointerId: number;
  stroke: ScratchStroke;
}

interface DragState {
  pointerId: number;
  dx: number;
  dy: number;
}

interface LauncherDragState {
  pointerId: number;
  startX: number;
  startY: number;
  originX: number;
  originY: number;
  width: number;
  height: number;
  moved: boolean;
}

const LAUNCHER_POS_STORAGE_KEY = 'zhixing:scratchpad:launcher-pos:v1';
const LAUNCHER_DRAG_THRESHOLD = 5;

function clampViewportPos(x: number, y: number, width: number, height: number): { x: number; y: number } {
  const maxX = Math.max(8, window.innerWidth - width - 8);
  const maxY = Math.max(8, window.innerHeight - height - 8);
  return {
    x: Math.min(Math.max(8, x), maxX),
    y: Math.min(Math.max(8, y), maxY),
  };
}

function loadLauncherPos(): { x: number; y: number } | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const raw = window.localStorage.getItem(LAUNCHER_POS_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { x?: unknown; y?: unknown } | null;
    if (!parsed || typeof parsed.x !== 'number' || typeof parsed.y !== 'number') return null;
    if (!Number.isFinite(parsed.x) || !Number.isFinite(parsed.y)) return null;
    return { x: parsed.x, y: parsed.y };
  } catch {
    return null;
  }
}

function saveLauncherPos(pos: { x: number; y: number }): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(LAUNCHER_POS_STORAGE_KEY, JSON.stringify(pos));
    }
  } catch {
    // 忽略存储限制
  }
}

function readTheme(): ScratchTheme {
  if (typeof document === 'undefined') return 'dark';
  return document.documentElement.dataset.theme === 'light' ? 'light' : 'dark';
}

/** 全站默认收起为右下角精巧悬浮唤醒按钮（Alt+D / 顶栏 / 做题页一键展开），避免初次进站或爬塔时遮挡主画面。 */
function defaultOpenForViewport(): boolean {
  return false;
}

function loadSnapshot(): ScratchSnapshot {
  let raw: string | null = null;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      raw = window.localStorage.getItem(SCRATCHPAD_STORAGE_KEY);
    }
  } catch {
    raw = null;
  }
  return parseScratchpadSnapshot(raw, defaultOpenForViewport());
}

/**
 * 全站悬浮草稿板（Scratchpad）。
 * - 触屏 / 鼠标 / 手写笔统一走 Pointer Events，合并采样点后用中点二次贝塞尔平滑重放。
 * - 三种形态：悬浮（可拖动）、停靠（贴边）、透明叠层（整页批注）。
 * - 调色 / 笔刷大小 / 橡皮 / 撤销 / 重做 / 清屏；Alt+D 全局开合。
 * - 双主题：墨色随 data-theme 切换，画布重绘；设置与笔迹持久化到 localStorage。
 */
export function Scratchpad({ hasTopBar = false }: ScratchpadProps) {
  const [boot] = useState<ScratchSnapshot>(() => loadSnapshot());
  const [open, setOpen] = useState(boot.open);
  const [settings, setSettings] = useState<ScratchSettings>(boot.settings);
  const [doc, setDoc] = useState<ScratchDoc>(() => createScratchDoc(boot.strokes));
  const [theme, setTheme] = useState<ScratchTheme>(() => readTheme());
  const [drawing, setDrawing] = useState(false);
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);
  const [launcherPos, setLauncherPos] = useState<{ x: number; y: number } | null>(() => loadLauncherPos());
  const [launcherDragging, setLauncherDragging] = useState(false);

  const sizeInputId = useId();
  const rootRef = useRef<HTMLElement | null>(null);
  const launcherRef = useRef<HTMLButtonElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const metricsRef = useRef({ width: 0, height: 0, dpr: 1 });
  const liveRef = useRef<LiveStroke | null>(null);
  const dragRef = useRef<DragState | null>(null);
  const launcherDragRef = useRef<LauncherDragState | null>(null);
  const suppressLauncherClickRef = useRef(false);
  const launcherPosRef = useRef(launcherPos);
  launcherPosRef.current = launcherPos;

  const openRef = useRef(open);
  openRef.current = open;
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const themeRef = useRef(theme);
  themeRef.current = theme;
  const docRef = useRef(doc);
  docRef.current = doc;

  /* ------------------------------ 主题跟随 ------------------------------ */

  useEffect(() => {
    const el = document.documentElement;
    const sync = () => setTheme(el.dataset.theme === 'light' ? 'light' : 'dark');
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(el, { attributes: true, attributeFilter: ['data-theme'] });
    return () => observer.disconnect();
  }, []);

  /* ------------------------------ 画布渲染 ------------------------------ */

  const paint = useCallback((strokes: ScratchStroke[]) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const { width, height, dpr } = metricsRef.current;
    if (width <= 0 || height <= 0) return;
    redrawScratchpad(ctx, strokes, { width, height, dpr, theme: themeRef.current });
    // 书写中途发生尺寸变化（旋转 / 切形态）时，把进行中的笔迹补画回去。
    const live = liveRef.current;
    if (live) drawScratchStroke(ctx, live.stroke, { width, height, dpr, theme: themeRef.current });
  }, []);

  const paintLive = useCallback((stroke: ScratchStroke) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const { width, height, dpr } = metricsRef.current;
    if (width <= 0 || height <= 0) return;
    drawScratchStroke(ctx, stroke, { width, height, dpr, theme: themeRef.current });
  }, []);

  const syncCanvasSize = useCallback(() => {
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    if (!canvas || !wrap) return;
    const rect = wrap.getBoundingClientRect();
    const width = Math.max(1, Math.round(rect.width));
    const height = Math.max(1, Math.round(rect.height));
    const dpr = Math.min(2, Math.max(1, window.devicePixelRatio || 1));
    metricsRef.current = { width, height, dpr };
    const pixelWidth = Math.round(width * dpr);
    const pixelHeight = Math.round(height * dpr);
    if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
      canvas.width = pixelWidth;
      canvas.height = pixelHeight;
    }
    paint(docRef.current.strokes);
  }, [paint]);

  useEffect(() => {
    if (!open) return;
    const wrap = wrapRef.current;
    if (!wrap) return;
    syncCanvasSize();
    const observer = new ResizeObserver(() => syncCanvasSize());
    observer.observe(wrap);
    return () => observer.disconnect();
  }, [open, settings.mode, syncCanvasSize]);

  useEffect(() => {
    if (!open) return;
    paint(doc.strokes);
  }, [doc.strokes, theme, open, settings.mode, paint]);

  /* ------------------------------ 开合与持久化 ------------------------------ */

  const closePanel = useCallback(() => {
    liveRef.current = null;
    dragRef.current = null;
    setDrawing(false);
    setOpen(false);
  }, []);

  const toggleOpen = useCallback(() => {
    if (openRef.current) closePanel();
    else setOpen(true);
  }, [closePanel]);

  useEffect(() => {
    const snapshot: ScratchSnapshot = { open, settings, strokes: doc.strokes };
    const timer = window.setTimeout(() => {
      try {
        window.localStorage.setItem(SCRATCHPAD_STORAGE_KEY, serializeScratchpadSnapshot(snapshot));
      } catch {
        // 存储已满或被禁用时静默降级：草稿板仍可在本次会话内正常使用。
      }
    }, 220);
    return () => window.clearTimeout(timer);
  }, [open, settings, doc.strokes]);

  /* ------------------------------ 全局开合：Alt+D 快捷键 + zx:toggle-scratchpad 事件 ------------------------------ */

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!event.altKey || event.ctrlKey || event.metaKey) return;
      if (event.code !== 'KeyD' && event.key.toLowerCase() !== 'd') return;
      event.preventDefault();
      event.stopPropagation();
      toggleOpen();
    };
    // Session 等页面顶部的「草稿板 (Alt+D)」按钮派发该事件，与快捷键等价。
    const onToggleEvent = () => toggleOpen();
    // 「打开草稿板」入口只展开不切换，已展开时保持不动。
    const onOpenEvent = () => setOpen(true);
    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener(SCRATCHPAD_TOGGLE_EVENT, onToggleEvent);
    window.addEventListener(SCRATCHPAD_OPEN_EVENT, onOpenEvent);
    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener(SCRATCHPAD_TOGGLE_EVENT, onToggleEvent);
      window.removeEventListener(SCRATCHPAD_OPEN_EVENT, onOpenEvent);
    };
  }, [toggleOpen]);

  /* ------------------------------ 书写（Pointer Events） ------------------------------ */

  const onPointerDown = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    if (liveRef.current) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const point = normalizeScratchPoint(event.clientX, event.clientY, rect);
    event.preventDefault();
    try {
      canvas.setPointerCapture(event.pointerId);
    } catch {
      // 个别浏览器 / 模拟器不支持指针捕获，退化为普通事件冒泡。
    }
    const { tool, color, size } = settingsRef.current;
    const stroke: ScratchStroke = {
      id: nextScratchStrokeId(),
      tool,
      color,
      size,
      points: [point.x, point.y],
    };
    liveRef.current = { pointerId: event.pointerId, stroke };
    setDrawing(true);
    paintLive(stroke);
  };

  const onPointerMove = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const live = liveRef.current;
    if (!live || live.pointerId !== event.pointerId) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const native = event.nativeEvent;
    const coalesced = typeof native.getCoalescedEvents === 'function' ? native.getCoalescedEvents() : [];
    const samples = coalesced.length > 0 ? coalesced : [native];
    let appended = false;
    for (const sample of samples) {
      const point = normalizeScratchPoint(sample.clientX, sample.clientY, rect);
      if (appendScratchPoint(live.stroke.points, point.x, point.y)) appended = true;
    }
    if (appended) paintLive(live.stroke);
  };

  const finishStroke = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const live = liveRef.current;
    if (!live || live.pointerId !== event.pointerId) return;
    liveRef.current = null;
    setDrawing(false);
    try {
      event.currentTarget.releasePointerCapture(event.pointerId);
    } catch {
      // 捕获已释放时忽略。
    }
    const stroke: ScratchStroke = { ...live.stroke, points: live.stroke.points.slice() };
    if (stroke.points.length < 2) return;
    setDoc((current) => commitScratchStroke(current, stroke));
  };

  const runAction = useCallback((action: (current: ScratchDoc) => ScratchDoc) => {
    if (liveRef.current) return;
    setDoc((current) => action(current));
  }, []);

  /* ------------------------------ 形态 / 设置 ------------------------------ */

  const updateSettings = useCallback((patch: Partial<ScratchSettings>) => {
    setSettings((current) => ({ ...current, ...patch }));
  }, []);

  const setMode = useCallback(
    (mode: ScratchMode) => {
      if (liveRef.current) return;
      if (settingsRef.current.mode === mode) return;
      setPos(null);
      updateSettings({ mode });
    },
    [updateSettings],
  );

  /* ------------------------------ 启动胶囊拖动 ------------------------------ */

  const onLauncherPointerDown = (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    const btn = launcherRef.current;
    if (!btn) return;
    const rect = btn.getBoundingClientRect();
    launcherDragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      originX: rect.left,
      originY: rect.top,
      width: rect.width,
      height: rect.height,
      moved: false,
    };
    suppressLauncherClickRef.current = false;
    try {
      btn.setPointerCapture(event.pointerId);
    } catch {
      // 不支持指针捕获时退化为普通事件。
    }
  };

  const onLauncherPointerMove = (event: ReactPointerEvent<HTMLButtonElement>) => {
    const drag = launcherDragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const dx = event.clientX - drag.startX;
    const dy = event.clientY - drag.startY;
    if (!drag.moved && Math.hypot(dx, dy) < LAUNCHER_DRAG_THRESHOLD) return;
    if (!drag.moved) {
      drag.moved = true;
      setLauncherDragging(true);
    }
    const next = clampViewportPos(drag.originX + dx, drag.originY + dy, drag.width, drag.height);
    launcherPosRef.current = next;
    setLauncherPos(next);
  };

  const onLauncherPointerUp = (event: ReactPointerEvent<HTMLButtonElement>) => {
    const drag = launcherDragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    launcherDragRef.current = null;
    try {
      event.currentTarget.releasePointerCapture(event.pointerId);
    } catch {
      // 忽略已释放的捕获。
    }
    if (drag.moved) {
      suppressLauncherClickRef.current = true;
      setLauncherDragging(false);
      if (launcherPosRef.current) saveLauncherPos(launcherPosRef.current);
    }
  };

  const onLauncherClick = () => {
    if (suppressLauncherClickRef.current) {
      suppressLauncherClickRef.current = false;
      return;
    }
    setOpen(true);
  };

  /* ------------------------------ 悬浮窗拖动 ------------------------------ */

  const onHeadPointerDown = (event: ReactPointerEvent<HTMLElement>) => {
    if (settingsRef.current.mode !== 'float') return;
    if ((event.target as HTMLElement).closest('button, input, [data-no-drag]')) return;
    const panel = panelRef.current;
    if (!panel) return;
    const rect = panel.getBoundingClientRect();
    dragRef.current = {
      pointerId: event.pointerId,
      dx: event.clientX - rect.left,
      dy: event.clientY - rect.top,
    };
    setPos({ x: rect.left, y: rect.top });
    event.preventDefault();
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // 不支持捕获时仍可拖动，只是移出标题栏后断触。
    }
  };

  const onHeadPointerMove = (event: ReactPointerEvent<HTMLElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const panel = panelRef.current;
    if (!panel) return;
    const rect = panel.getBoundingClientRect();
    const maxX = Math.max(8, window.innerWidth - rect.width - 8);
    const maxY = Math.max(8, window.innerHeight - rect.height - 8);
    setPos({
      x: Math.min(Math.max(8, event.clientX - drag.dx), maxX),
      y: Math.min(Math.max(8, event.clientY - drag.dy), maxY),
    });
  };

  const onHeadPointerUp = (event: ReactPointerEvent<HTMLElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    dragRef.current = null;
    try {
      event.currentTarget.releasePointerCapture(event.pointerId);
    } catch {
      // 忽略已释放的捕获。
    }
  };

  useEffect(() => {
    const clampLauncher = () => {
      const btn = launcherRef.current;
      if (!btn) return;
      const rect = btn.getBoundingClientRect();
      setLauncherPos((current) => {
        if (!current) return current;
        const clamped = clampViewportPos(current.x, current.y, rect.width, rect.height);
        return clamped.x === current.x && clamped.y === current.y ? current : clamped;
      });
    };
    if (!open) clampLauncher();
    const onResize = () => {
      const panel = panelRef.current;
      if (panel) {
        const rect = panel.getBoundingClientRect();
        setPos((current) => {
          if (!current) return current;
          const clamped = clampViewportPos(current.x, current.y, rect.width, rect.height);
          return clamped.x === current.x && clamped.y === current.y ? current : clamped;
        });
      }
      clampLauncher();
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [open]);

  /* ------------------------------ 面板内键盘：Esc 收起 / Ctrl+Z 撤销 ------------------------------ */

  const onRootKeyDown = (event: ReactKeyboardEvent<HTMLElement>) => {
    if (event.key === 'Escape') {
      event.stopPropagation();
      closePanel();
      return;
    }
    if (!(event.ctrlKey || event.metaKey) || event.altKey) return;
    const key = event.key.toLowerCase();
    if (key === 'z') {
      event.preventDefault();
      runAction(event.shiftKey ? redoScratch : undoScratch);
    } else if (key === 'y') {
      event.preventDefault();
      runAction(redoScratch);
    }
  };

  /* ------------------------------ 派生值 ------------------------------ */

  const inkColor = resolveInkColor(settings.color, theme);
  const activeColorLabel = paletteLabel(settings.color);
  const undoable = canUndoScratch(doc);
  const redoable = canRedoScratch(doc);
  const hasStrokes = doc.strokes.length > 0;
  const previewDot = Math.min(22, Math.max(4, settings.size));

  const panelStyle: CSSProperties | undefined = useMemo(() => {
    if (settings.mode !== 'float' || !pos) return undefined;
    return { left: pos.x, top: pos.y, right: 'auto', bottom: 'auto' };
  }, [settings.mode, pos]);

  const launcherStyle: CSSProperties | undefined = useMemo(() => {
    if (!launcherPos) return undefined;
    return { left: launcherPos.x, top: launcherPos.y, right: 'auto', bottom: 'auto' };
  }, [launcherPos]);

  const rootClass = [
    'scratch',
    `scratch--${settings.mode}`,
    open ? 'is-open' : 'is-closed',
    drawing ? 'is-drawing' : '',
    hasTopBar ? 'scratch--topbar' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <section
      ref={rootRef}
      className={rootClass}
      data-no-swipe=""
      aria-label="草稿板"
      aria-keyshortcuts="Alt+D"
      onKeyDown={onRootKeyDown}
    >
      {!open && (
        <button
          ref={launcherRef}
          type="button"
          className={`scratch__launcher${launcherDragging ? ' is-dragging' : ''}`}
          style={launcherStyle}
          onPointerDown={onLauncherPointerDown}
          onPointerMove={onLauncherPointerMove}
          onPointerUp={onLauncherPointerUp}
          onPointerCancel={onLauncherPointerUp}
          onLostPointerCapture={onLauncherPointerUp}
          onClick={onLauncherClick}
          aria-label="打开草稿板（Alt+D，可拖动移动位置）"
          aria-keyshortcuts="Alt+D"
          title="草稿板 · Alt+D（拖动可移动）"
        >
          <span className="scratch__launcher-grip" aria-hidden="true">
            <ScratchIcon name="grip" size={12} />
          </span>
          <ScratchIcon name="pen" size={18} />
          <span className="scratch__launcher-label">草稿板</span>
          <kbd className="scratch__kbd">Alt+D</kbd>
          {hasStrokes && (
            <span className="scratch__launcher-count mono" aria-label={`已有 ${doc.strokes.length} 笔`}>
              {doc.strokes.length}
            </span>
          )}
        </button>
      )}

      {open && (
        <div
          ref={panelRef}
          className="scratch__panel"
          style={panelStyle}
          role="dialog"
          aria-label="悬浮草稿板"
          aria-modal="false"
        >
          <header
            className="scratch__head"
            onPointerDown={onHeadPointerDown}
            onPointerMove={onHeadPointerMove}
            onPointerUp={onHeadPointerUp}
            onPointerCancel={onHeadPointerUp}
          >
            <span className="scratch__grip" aria-hidden="true">
              <ScratchIcon name="grip" size={14} />
            </span>
            <span className="scratch__title">
              <b>草稿板</b>
              <small className="mono">SCRATCHPAD</small>
            </span>
            <div className="scratch__modes" role="group" aria-label="草稿板形态">
              {MODES.map((mode) => {
                const active = settings.mode === mode.id;
                return (
                  <button
                    key={mode.id}
                    type="button"
                    className={`scratch__mode${active ? ' is-on' : ''}`}
                    data-mode={mode.id}
                    aria-pressed={active}
                    title={mode.hint}
                    onClick={() => setMode(mode.id)}
                  >
                    <ScratchIcon name={mode.icon} size={13} />
                    <span>{mode.label}</span>
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              className="scratch__close"
              onClick={closePanel}
              aria-label="收起草稿板（Alt+D）"
              title="收起（Alt+D）"
            >
              <ScratchIcon name="close" size={16} />
            </button>
          </header>

          <div className="scratch__stage" ref={wrapRef}>
            <canvas
              ref={canvasRef}
              className="scratch__canvas"
              data-tool={settings.tool}
              aria-label="草稿板画布：按住拖动即可书写，支持触屏与鼠标"
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={finishStroke}
              onPointerCancel={finishStroke}
              onLostPointerCapture={finishStroke}
              onContextMenu={(event) => event.preventDefault()}
            />
            {!hasStrokes && !drawing && (
              <p className="scratch__empty" aria-hidden="true">
                按住书写 · 支持触屏与鼠标
              </p>
            )}
            {settings.mode === 'overlay' && (
              <p className="scratch__overlay-hint" aria-hidden="true">
                叠层批注中 · Alt+D 收起后可操作页面
              </p>
            )}
          </div>

          <div className="scratch__tools">
            <div className="scratch__row scratch__row--tools" role="group" aria-label="画笔工具">
              <div className="scratch__seg">
                <button
                  type="button"
                  className={`scratch__btn${settings.tool === 'pen' ? ' is-on' : ''}`}
                  aria-pressed={settings.tool === 'pen'}
                  title="画笔"
                  onClick={() => updateSettings({ tool: 'pen' })}
                >
                  <ScratchIcon name="pen" size={15} />
                  <span>画笔</span>
                </button>
                <button
                  type="button"
                  className={`scratch__btn${settings.tool === 'eraser' ? ' is-on' : ''}`}
                  aria-pressed={settings.tool === 'eraser'}
                  title="橡皮"
                  onClick={() => updateSettings({ tool: 'eraser' })}
                >
                  <ScratchIcon name="eraser" size={15} />
                  <span>橡皮</span>
                </button>
              </div>
              <span className="scratch__divider" aria-hidden="true" />
              <button
                type="button"
                className="scratch__btn scratch__btn--icon"
                onClick={() => runAction(undoScratch)}
                disabled={!undoable}
                aria-label="撤销"
                title="撤销（Ctrl+Z）"
              >
                <ScratchIcon name="undo" size={16} />
              </button>
              <button
                type="button"
                className="scratch__btn scratch__btn--icon"
                onClick={() => runAction(redoScratch)}
                disabled={!redoable}
                aria-label="重做"
                title="重做（Ctrl+Shift+Z）"
              >
                <ScratchIcon name="redo" size={16} />
              </button>
              <button
                type="button"
                className="scratch__btn scratch__btn--icon scratch__btn--danger"
                onClick={() => runAction(clearScratch)}
                disabled={!hasStrokes}
                aria-label="清屏"
                title="清屏（可撤销）"
              >
                <ScratchIcon name="trash" size={16} />
              </button>
            </div>

            <div className="scratch__row scratch__row--palette" role="group" aria-label="墨色调色板">
              {SCRATCH_PALETTE.map((entry) => {
                const active = settings.color === entry.id;
                return (
                  <button
                    key={entry.id}
                    type="button"
                    className={`scratch__swatch${active ? ' is-on' : ''}`}
                    style={{ '--swatch': resolveInkColor(entry.id, theme) } as CSSProperties}
                    aria-label={`墨色：${entry.label}`}
                    aria-pressed={active}
                    title={entry.label}
                    onClick={() => updateSettings({ color: entry.id })}
                  />
                );
              })}
              <span className="scratch__color-name">{activeColorLabel}</span>
            </div>

            <div className="scratch__row scratch__row--size">
              <label className="scratch__size-label" htmlFor={sizeInputId}>
                笔刷
              </label>
              <input
                id={sizeInputId}
                className="scratch__range"
                type="range"
                min={SCRATCH_MIN_SIZE}
                max={SCRATCH_MAX_SIZE}
                step={1}
                value={settings.size}
                aria-label="笔刷大小"
                aria-valuetext={`${settings.size} 像素`}
                onChange={(event) => updateSettings({ size: clampBrushSize(Number(event.target.value)) })}
              />
              <span className="scratch__size-value mono">{settings.size}px</span>
              <span
                className={`scratch__dot${settings.tool === 'eraser' ? ' is-eraser' : ''}`}
                style={{
                  width: previewDot,
                  height: previewDot,
                  borderColor: inkColor,
                  background: settings.tool === 'eraser' ? 'transparent' : inkColor,
                }}
                aria-hidden="true"
              />
            </div>
          </div>

          <footer className="scratch__foot">
            <span>
              <kbd className="scratch__kbd">Alt+D</kbd> 开合
            </span>
            <span className="scratch__foot-dot" aria-hidden="true" />
            <span className="mono">{doc.strokes.length} 笔</span>
            <span className="scratch__foot-dot" aria-hidden="true" />
            <span>
              {settings.mode === 'float'
                ? '拖动标题栏可移动'
                : settings.mode === 'dock'
                  ? '已停靠屏幕边缘'
                  : '整页透明叠层'}
            </span>
          </footer>
        </div>
      )}
    </section>
  );
}
