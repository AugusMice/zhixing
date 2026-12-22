import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { useApp } from '../state/AppState';
import { updateSettings } from '../engine/store';
import { navigate } from '../lib/router';
import {
  AUDIO_PACK_META,
  TACTILE_STYLES,
  TACTILE_STYLE_META,
  VISIBLE_AUDIO_PACKS,
  playAudioCue,
  playWarpSlipCue,
  type AudioPackId,
  type ExtendedAudioCue,
  type TactileStyleId,
} from '../engine/audio';
import {
  DEFAULT_DARK_TOKENS,
  DEFAULT_LIGHT_TOKENS,
  THEME_PRESETS,
  applySeparationPreset,
  contrastRatio,
  normalizeCustomTheme,
  normalizeHexColor,
  surfaceSeparationInfo,
  wcagGrade,
} from '../lib/themeStudio';
import {
  buildDiagnosticsSummary,
  clearActionTraces,
  clearAudioTraces,
  getActionTraces,
  getAudioTraces,
  getPageInspectProfile,
  inspectDomElement,
  recordActionTrace,
  subscribeDebugTrace,
  type DebugActionEvent,
  type DebugAudioEvent,
  type DebugTokenHint,
  type PageSettingControlId,
  type PickedElementInfo,
} from '../lib/debugTrace';
import { OBSERVATORY_SCENES } from '../data/crew';
import { Icon } from './Icon';
import type {
  CustomThemeSettings,
  Settings,
  ThemeFontStyle,
  ThemeModeTokens,
  ThemePaperTone,
} from '../types';

export interface DebugInspectorProps {
  path: string;
  segments: string[];
  hasTopBar?: boolean;
}

type DebugTabId = 'context' | 'picker' | 'audio' | 'trace';
type AudioFilterMode = 'all' | 'issues';

interface PersistedPanelState {
  open: boolean;
  tab: DebugTabId;
  x: number;
  y: number;
}

interface HoverInspectState {
  rect: { top: number; left: number; width: number; height: number };
  info: PickedElementInfo;
}

interface SliderSpec {
  min: number;
  max: number;
  step: number;
  format: (v: number) => string;
}

const STORAGE_KEY = 'zhixing.debug.panel';
const DRAG_THRESHOLD_PX = 5;
const DEFAULT_PANEL_WIDTH = 372;
const DEFAULT_PANEL_HEIGHT = 500;
const DEFAULT_PILL_WIDTH = 224;
const DEFAULT_PILL_HEIGHT = 40;

const SLIDER_SPECS: Record<string, SliderSpec> = {
  surfaceAlpha: {
    min: 0.45,
    max: 1.0,
    step: 0.01,
    format: (v) => `${Math.round(v * 100)}%`,
  },
  glassBlur: {
    min: 0,
    max: 36,
    step: 1,
    format: (v) => `${Math.round(v)}px`,
  },
  borderStrength: {
    min: 0.4,
    max: 2.0,
    step: 0.05,
    format: (v) => `${v.toFixed(2)}×`,
  },
  shadowStrength: {
    min: 0,
    max: 2.0,
    step: 0.05,
    format: (v) => `${v.toFixed(2)}×`,
  },
  radiusScale: {
    min: 0.5,
    max: 1.5,
    step: 0.05,
    format: (v) => `${v.toFixed(2)}×`,
  },
  auraIntensity: {
    min: 0,
    max: 2.0,
    step: 0.05,
    format: (v) => `${v.toFixed(2)}×`,
  },
};

const COLOR_TOKEN_KEYS = new Set<string>([
  'bg',
  'bgSoft',
  'surface',
  'surfaceElevated',
  'border',
  'text',
  'text2',
  'text3',
  'accent',
  'accent2',
  'btnPrimaryBg',
  'btnPrimaryInk',
  'ok',
  'warn',
  'bad',
  'mastered',
  'untouched',
  'auraColor1',
  'auraColor2',
]);

const THEME_LABELS: Record<Settings['theme'], string> = {
  auto: '自动',
  light: '晨曦',
  dark: '空夜',
};

const FONT_SIZE_LABELS: Record<Settings['fontSize'], string> = {
  sm: '小',
  md: '中',
  lg: '大',
};

const FONT_STYLE_LABELS: Record<ThemeFontStyle, string> = {
  sans: '无衬线',
  serif: '衬线',
  editorial: '混排',
};

const PAPER_TONE_LABELS: Record<ThemePaperTone, string> = {
  auto: '跟随',
  ivory: '宣白',
  warm: '暖纸',
  dark: '暗夜',
};

const SEPARATION_LABELS: Record<'soft' | 'clear' | 'solid', string> = {
  soft: '柔和磨砂',
  clear: '清晰分层',
  solid: '纯色高对比',
};

function getViewport(): { w: number; h: number } {
  if (typeof window === 'undefined') return { w: 1280, h: 800 };
  return { w: window.innerWidth, h: window.innerHeight };
}

function clampCoord(
  x: number,
  y: number,
  width: number,
  height: number,
  minTop: number,
  vp: { w: number; h: number },
): { x: number; y: number } {
  const maxX = Math.max(8, vp.w - width - 8);
  const maxY = Math.max(minTop, vp.h - height - 8);
  return {
    x: Math.round(Math.min(Math.max(8, Number.isFinite(x) ? x : 16), maxX)),
    y: Math.round(Math.min(Math.max(minTop, Number.isFinite(y) ? y : minTop), maxY)),
  };
}

function loadPersistedState(hasTopBar: boolean): PersistedPanelState {
  const vp = getViewport();
  const minTop = hasTopBar ? 60 : 12;
  const fallback: PersistedPanelState = {
    open: false,
    tab: 'context',
    x: 16,
    y: Math.max(minTop, vp.h - 128),
  };
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<PersistedPanelState>;
    const tab: DebugTabId =
      parsed.tab === 'context' ||
      parsed.tab === 'picker' ||
      parsed.tab === 'audio' ||
      parsed.tab === 'trace'
        ? parsed.tab
        : 'context';
    const clamped = clampCoord(
      typeof parsed.x === 'number' ? parsed.x : fallback.x,
      typeof parsed.y === 'number' ? parsed.y : fallback.y,
      DEFAULT_PILL_WIDTH,
      DEFAULT_PILL_HEIGHT,
      8,
      vp,
    );
    return {
      open: typeof parsed.open === 'boolean' ? parsed.open : false,
      tab,
      x: clamped.x,
      y: clamped.y,
    };
  } catch {
    return fallback;
  }
}

function savePersistedState(state: PersistedPanelState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore quota or storage restriction errors.
  }
}

function formatClockMs(ts: number): string {
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return '--:--:--.-';
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const ss = String(d.getSeconds()).padStart(2, '0');
  const tenth = Math.floor(d.getMilliseconds() / 100);
  return `${hh}:${mm}:${ss}.${tenth}`;
}

function formatClock(ts: number): string {
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return '--:--:--';
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const ss = String(d.getSeconds()).padStart(2, '0');
  return `${hh}:${mm}:${ss}`;
}

function extractColorFromCssValue(value: string): string {
  const match = value.match(/rgba?\([^)]+\)|hsla?\([^)]+\)|#[0-9a-fA-F]{3,8}/);
  return match ? match[0] : 'transparent';
}

function copyText(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    return navigator.clipboard
      .writeText(text)
      .then(() => true)
      .catch(() => copyTextFallback(text));
  }
  return Promise.resolve(copyTextFallback(text));
}

function copyTextFallback(text: string): boolean {
  if (typeof document === 'undefined') return false;
  try {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand('copy');
    area.remove();
    return ok;
  } catch {
    return false;
  }
}

function getSepBadgeTone(level: 'flat' | 'soft' | 'clear' | 'crisp'): 'ok' | 'warn' | 'bad' {
  if (level === 'crisp' || level === 'clear') return 'ok';
  if (level === 'soft') return 'warn';
  return 'bad';
}

function getAudioDotClass(status: DebugAudioEvent['status']): string {
  if (status === 'played') return 'dbg-dot--played';
  if (status === 'fallback_synth') return 'dbg-dot--fallback';
  if (status === 'blocked') return 'dbg-dot--blocked';
  return 'dbg-dot--muted';
}

function getAudioSourceLabel(ev: DebugAudioEvent): { text: string; isClip: boolean } {
  if (ev.source === 'local_clip') {
    return { text: `🎵 ${ev.clipName || '本地音频'}`, isClip: true };
  }
  if (ev.source === 'warp_synth' || ev.kind === 'warp') {
    return { text: '合成 · 空间跃迁', isClip: false };
  }
  if (ev.pack === 'tactile' && ev.tactileStyle && ev.tactileStyle in TACTILE_STYLE_META) {
    const meta = TACTILE_STYLE_META[ev.tactileStyle as TactileStyleId];
    return { text: `合成 · ${meta.label}`, isClip: false };
  }
  const packMeta = AUDIO_PACK_META[ev.pack as AudioPackId];
  return { text: `合成 · ${packMeta?.label ?? ev.pack}`, isClip: false };
}

function getAudioTitle(ev: DebugAudioEvent): string {
  if (ev.resolvedSlot === 'warp_slip' || ev.kind === 'warp') {
    return '空间跃迁 (warp_slip)';
  }
  if (ev.cue === ev.resolvedSlot) {
    return `${ev.cueLabel} (${ev.resolvedSlot})`;
  }
  return `${ev.cueLabel} → ${ev.resolvedSlotLabel} (${ev.resolvedSlot})`;
}

function getKindBadge(kind: DebugActionEvent['kind']): { label: string; cls: string } {
  if (kind === 'theme') return { label: '主题', cls: 'dbg-kind-tag--theme' };
  if (kind === 'setting') return { label: '设置', cls: 'dbg-kind-tag--setting' };
  return { label: '路由', cls: 'dbg-kind-tag--route' };
}

function isInspectorNode(node: EventTarget | null): boolean {
  if (!node || !(node instanceof Element)) return false;
  return Boolean(node.closest('[data-debug-inspector="true"]'));
}

export function DebugInspector(props: DebugInspectorProps) {
  const { data } = useApp();
  if (!data.settings.debugInspector) return null;
  return <DebugInspectorActive {...props} />;
}

function DebugInspectorActive({ path, segments, hasTopBar = false }: DebugInspectorProps) {
  const { data, resolvedTheme, content, update, toast } = useApp();

  const [panel, setPanel] = useState<PersistedPanelState>(() => loadPersistedState(hasTopBar));
  const [viewport, setViewport] = useState<{ w: number; h: number }>(getViewport);
  const [isDragging, setIsDragging] = useState(false);

  const [picking, setPicking] = useState(false);
  const [hoverInspect, setHoverInspect] = useState<HoverInspectState | null>(null);
  const [picked, setPicked] = useState<PickedElementInfo | null>(null);

  const [audioTraces, setAudioTraces] = useState<readonly DebugAudioEvent[]>(() => getAudioTraces());
  const [actionTraces, setActionTraces] = useState<readonly DebugActionEvent[]>(() => getActionTraces());
  const [audioFilter, setAudioFilter] = useState<AudioFilterMode>('all');

  const [audioFlash, setAudioFlash] = useState<{ label: string; count: number } | null>(null);
  const flashTimerRef = useRef<number | undefined>(undefined);
  const lastAudioIdRef = useRef<string | null>(getAudioTraces()[0]?.id ?? null);
  const flashCountRef = useRef(0);

  const pillRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{
    target: 'pill' | 'panel';
    pointerId: number;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
    moved: boolean;
  } | null>(null);

  // Debounced trace commit for continuous color/slider drags so undo restores the exact pre-drag state.
  const tokenDraftRef = useRef<{
    tokenKey: string;
    label: string;
    beforeCustomTheme: CustomThemeSettings | undefined;
    lastValueText: string;
    timer?: number;
  } | null>(null);

  const profile = useMemo(() => getPageInspectProfile(path, segments), [path, segments]);

  const normalizedTheme = useMemo(
    () => normalizeCustomTheme(data.settings.customTheme),
    [data.settings.customTheme],
  );
  const activeTokens: ThemeModeTokens =
    resolvedTheme === 'light' ? normalizedTheme.light : normalizedTheme.dark;
  const defaultTokens: ThemeModeTokens =
    resolvedTheme === 'light' ? DEFAULT_LIGHT_TOKENS : DEFAULT_DARK_TOKENS;

  const sepInfo = useMemo(
    () => surfaceSeparationInfo(activeTokens.bg, activeTokens.surface),
    [activeTokens.bg, activeTokens.surface],
  );
  const textContrast = useMemo(
    () => contrastRatio(activeTokens.text, activeTokens.surface),
    [activeTokens.text, activeTokens.surface],
  );
  const textWcag = useMemo(() => wcagGrade(textContrast), [textContrast]);

  const activePack: AudioPackId = data.settings.audioPack ?? 'quiet';
  const activePackMeta = AUDIO_PACK_META[activePack] ?? AUDIO_PACK_META.quiet;
  const tactileStyle: TactileStyleId = data.settings.tactileStyle ?? 'valorant';
  const muted = data.settings.muted === true;
  const audioFadeIn = data.settings.audioFadeIn === true;
  const audioFadeOut = data.settings.audioFadeOut === true;
  const workspaceMode = data.settings.workspaceMode ?? 'joint';
  const activeSceneId = data.settings.observatoryScene ?? 'planet_orbit';
  const activeSceneMeta =
    OBSERVATORY_SCENES.find((s) => s.id === activeSceneId) ?? OBSERVATORY_SCENES[0];
  const autoNextDelaySec = Math.max(0.5, Math.min(10, data.settings.autoNextDelaySec ?? 1));
  const selectedSubjects = data.settings.selectedSubjects ?? [];

  const activePresetName = useMemo(() => {
    if (!normalizedTheme.enabled) return '观测站原生';
    if (normalizedTheme.activePresetId) {
      const found = THEME_PRESETS.find((p) => p.id === normalizedTheme.activePresetId);
      if (found) return found.name;
    }
    return '自定义调色';
  }, [normalizedTheme.enabled, normalizedTheme.activePresetId]);

  // Persist panel state to localStorage.
  useEffect(() => {
    savePersistedState(panel);
  }, [panel]);

  // Keep viewport measurements updated on resize and safely clamp persisted coords.
  useEffect(() => {
    const onResize = () => {
      const nextVp = getViewport();
      setViewport(nextVp);
      setPanel((prev) => {
        const boxW = prev.open
          ? panelRef.current?.offsetWidth || DEFAULT_PANEL_WIDTH
          : pillRef.current?.offsetWidth || DEFAULT_PILL_WIDTH;
        const boxH = prev.open
          ? panelRef.current?.offsetHeight || DEFAULT_PANEL_HEIGHT
          : pillRef.current?.offsetHeight || DEFAULT_PILL_HEIGHT;
        const clamped = clampCoord(prev.x, prev.y, boxW, boxH, 8, nextVp);
        if (clamped.x === prev.x && clamped.y === prev.y) return prev;
        return { ...prev, x: clamped.x, y: clamped.y };
      });
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // Subscribe to debugTrace audio & action streams + trigger 2.5s pill pulse on new audio cues.
  useEffect(() => {
    const sync = () => {
      const nextAudio = getAudioTraces();
      const nextActions = getActionTraces();
      setAudioTraces(nextAudio);
      setActionTraces(nextActions);

      const latest = nextAudio[0];
      if (latest && latest.id !== lastAudioIdRef.current) {
        lastAudioIdRef.current = latest.id;
        flashCountRef.current += 1;
        const label =
          latest.resolvedSlot === 'warp_slip' || latest.kind === 'warp'
            ? '空间跃迁'
            : latest.resolvedSlotLabel || latest.cueLabel;
        setAudioFlash({ label, count: flashCountRef.current });
        window.clearTimeout(flashTimerRef.current);
        flashTimerRef.current = window.setTimeout(() => {
          flashCountRef.current = 0;
          setAudioFlash(null);
        }, 2500);
      }
    };
    const unsubscribe = subscribeDebugTrace(sync);
    return () => {
      unsubscribe();
      window.clearTimeout(flashTimerRef.current);
    };
  }, []);

  // Record route changes cleanly (skip initial mount noise).
  const lastRouteRef = useRef<string>(path);
  useEffect(() => {
    if (lastRouteRef.current === path) return;
    lastRouteRef.current = path;
    setPicking(false);
    setHoverInspect(null);
    recordActionTrace({
      kind: 'route',
      label: '页面切换',
      detail: `${profile.title} (${path})`,
      route: path,
    });
  }, [path, profile.title]);

  // Clear pending token drag timer on unmount (AppState traces settings diffs centrally).
  const flushTokenDraft = useCallback(() => {
    const draft = tokenDraftRef.current;
    if (!draft) return;
    window.clearTimeout(draft.timer);
    tokenDraftRef.current = null;
  }, []);

  useEffect(() => () => flushTokenDraft(), [flushTokenDraft]);

  // Global keyboard shortcuts: Alt+I toggles open/collapsed; Esc exits picker first, else minimizes panel.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.altKey && !e.ctrlKey && !e.metaKey && e.code === 'KeyI') {
        e.preventDefault();
        setPanel((prev) => ({ ...prev, open: !prev.open }));
        return;
      }
      if (e.key === 'Escape') {
        if (picking) {
          e.preventDefault();
          setPicking(false);
          setHoverInspect(null);
        } else if (panel.open) {
          e.preventDefault();
          setPanel((prev) => ({ ...prev, open: false }));
        }
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [picking, panel.open]);

  // Interactive DOM Element Picker Mode (capture phase to prevent accidental side-effects).
  useEffect(() => {
    if (!picking) {
      setHoverInspect(null);
      return;
    }

    const prevCursor = document.body.style.cursor;
    document.body.style.cursor = 'crosshair';

    const updateHover = (clientX: number, clientY: number) => {
      const target = document.elementFromPoint(clientX, clientY);
      if (!target || isInspectorNode(target)) {
        setHoverInspect(null);
        return;
      }
      const rect = target.getBoundingClientRect();
      if (rect.width <= 0 && rect.height <= 0) {
        setHoverInspect(null);
        return;
      }
      setHoverInspect({
        rect: {
          top: rect.top,
          left: rect.left,
          width: rect.width,
          height: rect.height,
        },
        info: inspectDomElement(target),
      });
    };

    const onPointerMove = (e: PointerEvent) => {
      updateHover(e.clientX, e.clientY);
    };

    const onPointerDownCapture = (e: PointerEvent) => {
      if (isInspectorNode(e.target)) return;
      e.preventDefault();
      e.stopPropagation();
    };

    const onClickCapture = (e: MouseEvent) => {
      if (isInspectorNode(e.target)) return;
      e.preventDefault();
      e.stopPropagation();
      const target =
        document.elementFromPoint(e.clientX, e.clientY) ??
        (e.target instanceof Element ? e.target : null);
      if (!target || isInspectorNode(target)) return;
      const info = inspectDomElement(target);
      setPicked(info);
      setPicking(false);
      setHoverInspect(null);
      setPanel((prev) => ({ ...prev, open: true, tab: 'picker' }));
      toast(`已锁定：${info.label}`);
    };

    const onScrollOrResize = () => {
      setHoverInspect(null);
    };

    window.addEventListener('pointermove', onPointerMove, true);
    window.addEventListener('pointerdown', onPointerDownCapture, true);
    window.addEventListener('click', onClickCapture, true);
    window.addEventListener('scroll', onScrollOrResize, true);
    window.addEventListener('resize', onScrollOrResize);

    return () => {
      document.body.style.cursor = prevCursor;
      window.removeEventListener('pointermove', onPointerMove, true);
      window.removeEventListener('pointerdown', onPointerDownCapture, true);
      window.removeEventListener('click', onClickCapture, true);
      window.removeEventListener('scroll', onScrollOrResize, true);
      window.removeEventListener('resize', onScrollOrResize);
    };
  }, [picking, toast]);

  // Unified pointer dragging for collapsed pill & expanded panel header (5px threshold).
  const startDrag = useCallback(
    (target: 'pill' | 'panel', e: ReactPointerEvent<HTMLElement>) => {
      if (e.button !== 0) return;
      const el = e.target as HTMLElement | null;
      if (el?.closest('[data-no-drag="true"]')) return;
      // On mobile < 640px, expanded panel is a bottom sheet and not freely dragged.
      if (target === 'panel' && viewport.w < 640) return;

      const minTop = target === 'pill' && hasTopBar ? 8 : 8;
      const boxW =
        target === 'panel'
          ? panelRef.current?.offsetWidth || DEFAULT_PANEL_WIDTH
          : pillRef.current?.offsetWidth || DEFAULT_PILL_WIDTH;
      const boxH =
        target === 'panel'
          ? panelRef.current?.offsetHeight || DEFAULT_PANEL_HEIGHT
          : pillRef.current?.offsetHeight || DEFAULT_PILL_HEIGHT;

      const currentPos = clampCoord(panel.x, panel.y, boxW, boxH, minTop, viewport);

      dragRef.current = {
        target,
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        originX: currentPos.x,
        originY: currentPos.y,
        moved: false,
      };

      const onMove = (ev: PointerEvent) => {
        const drag = dragRef.current;
        if (!drag || ev.pointerId !== drag.pointerId) return;
        const dx = ev.clientX - drag.startX;
        const dy = ev.clientY - drag.startY;
        if (!drag.moved && Math.hypot(dx, dy) < DRAG_THRESHOLD_PX) return;
        if (!drag.moved) {
          drag.moved = true;
          setIsDragging(true);
        }
        const vp = getViewport();
        const curW =
          drag.target === 'panel'
            ? panelRef.current?.offsetWidth || DEFAULT_PANEL_WIDTH
            : pillRef.current?.offsetWidth || DEFAULT_PILL_WIDTH;
        const curH =
          drag.target === 'panel'
            ? panelRef.current?.offsetHeight || DEFAULT_PANEL_HEIGHT
            : pillRef.current?.offsetHeight || DEFAULT_PILL_HEIGHT;
        const next = clampCoord(drag.originX + dx, drag.originY + dy, curW, curH, 8, vp);
        setPanel((prev) => (prev.x === next.x && prev.y === next.y ? prev : { ...prev, x: next.x, y: next.y }));
      };

      const finish = (ev: PointerEvent) => {
        const drag = dragRef.current;
        if (!drag || ev.pointerId !== drag.pointerId) return;
        dragRef.current = null;
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', finish);
        window.removeEventListener('pointercancel', finish);
        setIsDragging(false);
        if (!drag.moved && drag.target === 'pill') {
          setPanel((prev) => ({ ...prev, open: true }));
        }
      };

      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', finish);
      window.addEventListener('pointercancel', finish);
    },
    [panel.x, panel.y, viewport, hasTopBar],
  );

  /* -------------------- Settings & Theme Mutation Helpers -------------------- */

  const applySetting = useCallback(
    (
      _label: string,
      _detail: string,
      nextPatch: Partial<Settings>,
      _undoPatch: Partial<Settings>,
      _kind: DebugActionEvent['kind'] = 'setting',
      _settingKey?: string,
    ) => {
      // AppState.update centrally records a single localized diff trace with undoPatch.
      update((d) => updateSettings(d, nextPatch));
    },
    [update],
  );

  const applyCustomThemePatch = useCallback(
    (
      _label: string,
      _detail: string,
      builder: (base: CustomThemeSettings) => CustomThemeSettings,
      _settingKey?: string,
    ) => {
      const nextTheme = builder(normalizeCustomTheme(data.settings.customTheme));
      // AppState.update centrally records the customTheme diff trace with undoPatch.
      update((d) => updateSettings(d, { customTheme: nextTheme }));
    },
    [data.settings.customTheme, update],
  );

  const handleTokenLiveChange = useCallback(
    (token: DebugTokenHint, rawValue: string | number) => {
      const key = token.key as keyof ThemeModeTokens;
      const isLight = resolvedTheme === 'light';
      const fallback = defaultTokens[key];

      const normalizedVal =
        token.kind === 'color'
          ? normalizeHexColor(String(rawValue), String(fallback ?? '#888888'))
          : Number(rawValue);

      const valueText =
        token.kind === 'color'
          ? String(normalizedVal).toUpperCase()
          : SLIDER_SPECS[token.key]?.format(Number(normalizedVal)) ?? String(normalizedVal);

      if (tokenDraftRef.current && tokenDraftRef.current.tokenKey !== token.key) {
        flushTokenDraft();
      }
      if (!tokenDraftRef.current) {
        tokenDraftRef.current = {
          tokenKey: token.key,
          label: token.label,
          beforeCustomTheme: data.settings.customTheme,
          lastValueText: valueText,
        };
      } else {
        tokenDraftRef.current.lastValueText = valueText;
      }

      window.clearTimeout(tokenDraftRef.current.timer);
      tokenDraftRef.current.timer = window.setTimeout(() => {
        flushTokenDraft();
      }, 450);

      update((d) => {
        const cur = normalizeCustomTheme(d.settings.customTheme);
        const modeTokens = isLight ? cur.light : cur.dark;
        const nextModeTokens: ThemeModeTokens = {
          ...modeTokens,
          [key]: normalizedVal,
        };
        const nextCustomTheme: CustomThemeSettings = {
          ...cur,
          enabled: true,
          activePresetId: undefined,
          ...(isLight ? { light: nextModeTokens } : { dark: nextModeTokens }),
        };
        return updateSettings(d, { customTheme: nextCustomTheme });
      });
    },
    [data.settings.customTheme, defaultTokens, flushTokenDraft, resolvedTheme, update],
  );

  const handleSeparationPreset = useCallback(
    (level: 'soft' | 'clear' | 'solid') => {
      flushTokenDraft();
      const isLight = resolvedTheme === 'light';
      applyCustomThemePatch(
        '层级区分度速调',
        `${SEPARATION_LABELS[level]} (${isLight ? '晨曦' : '空夜'})`,
        (cur) => {
          const modeTokens = isLight ? cur.light : cur.dark;
          const nextMode = applySeparationPreset(modeTokens, resolvedTheme, level);
          return {
            ...cur,
            enabled: true,
            activePresetId: undefined,
            ...(isLight ? { light: nextMode } : { dark: nextMode }),
          };
        },
        'customTheme.separation',
      );
      toast(`已应用「${SEPARATION_LABELS[level]}」`);
    },
    [applyCustomThemePatch, flushTokenDraft, resolvedTheme, toast],
  );

  const handleToggleMute = useCallback(() => {
    const nextMuted = !muted;
    applySetting(
      '切换静音',
      nextMuted ? '已开启全局静音' : '已取消静音',
      { muted: nextMuted },
      { muted },
      'setting',
      'muted',
    );
  }, [applySetting, muted]);

  const handleReplayAudio = useCallback((ev: DebugAudioEvent) => {
    if (ev.resolvedSlot === 'warp_slip' || ev.kind === 'warp') {
      void playWarpSlipCue({ muted: false, volume: ev.volume > 0 ? ev.volume : 0.24 });
      return;
    }
    void playAudioCue(ev.resolvedSlot as ExtendedAudioCue, {
      pack: ev.pack as AudioPackId,
      tactileStyle: ev.tactileStyle as TactileStyleId | undefined,
      fadeIn: ev.fadeIn,
      fadeOut: ev.fadeOut,
      muted: false,
      volume: ev.volume > 0 ? ev.volume : 0.6,
    });
  }, []);

  const handleJumpAudioSlot = useCallback((slot: string) => {
    navigate(`/settings?tab=audio&slot=${encodeURIComponent(slot)}&n=${Date.now()}`);
  }, []);

  const handleJumpThemeToken = useCallback((token: DebugTokenHint) => {
    navigate(
      `/settings?tab=appearance&sub=${encodeURIComponent(token.tab)}&focus=${encodeURIComponent(token.key)}&n=${Date.now()}`,
    );
  }, []);

  const handleCopyDiagnostics = useCallback(async () => {
    const text = buildDiagnosticsSummary({
      route: path,
      theme: data.settings.theme,
      resolvedTheme,
      fontSize: data.settings.fontSize,
      customThemeEnabled: normalizedTheme.enabled,
      customThemePreset: activePresetName,
      applyToHomeHud: normalizedTheme.applyToHomeHud,
      audioPack: activePack,
      tactileStyle,
      muted,
      audioFadeIn,
      audioFadeOut,
      observatoryScene: activeSceneId,
      workspaceMode,
      pickedElement: picked,
    });
    const ok = await copyText(text);
    toast(ok ? '已复制诊断摘要到剪贴板' : '复制失败，请检查剪贴板权限');
  }, [
    activePack,
    activePresetName,
    activeSceneId,
    audioFadeIn,
    audioFadeOut,
    data.settings.fontSize,
    data.settings.theme,
    muted,
    normalizedTheme.applyToHomeHud,
    normalizedTheme.enabled,
    path,
    picked,
    resolvedTheme,
    tactileStyle,
    toast,
    workspaceMode,
  ]);

  const handleUndoAction = useCallback(
    (ev: DebugActionEvent) => {
      if (!ev.undoPatch) return;
      flushTokenDraft();
      update((d) => updateSettings(d, ev.undoPatch as Partial<Settings>));
      toast(`已撤回：${ev.label}`);
    },
    [flushTokenDraft, toast, update],
  );

  /* -------------------- Filtered Audio Stream -------------------- */

  const showMutedAudio = data.settings.debugShowMutedAudio !== false;
  const filteredAudioTraces = useMemo(() => {
    return audioTraces.filter((ev) => {
      if (audioFilter === 'issues') {
        return ev.status !== 'played';
      }
      if (!showMutedAudio && ev.status === 'muted') return false;
      return true;
    });
  }, [audioFilter, audioTraces, showMutedAudio]);

  /* -------------------- Clamped Render Coordinates -------------------- */

  const pillPos = useMemo(() => {
    const w = pillRef.current?.offsetWidth || DEFAULT_PILL_WIDTH;
    const h = pillRef.current?.offsetHeight || DEFAULT_PILL_HEIGHT;
    return clampCoord(panel.x, panel.y, w, h, 8, viewport);
  }, [panel.x, panel.y, viewport]);

  const panelPos = useMemo(() => {
    const w = Math.min(DEFAULT_PANEL_WIDTH, viewport.w - 16);
    const h = Math.min(panelRef.current?.offsetHeight || DEFAULT_PANEL_HEIGHT, viewport.h * 0.76, 660);
    return clampCoord(panel.x, panel.y, w, h, 8, viewport);
  }, [panel.x, panel.y, viewport]);

  /* -------------------- Inline Setting Control Renderer -------------------- */

  const renderSettingControl = (controlId: PageSettingControlId) => {
    switch (controlId) {
      case 'theme':
        return (
          <div className="dbg-ctrl-row" key={controlId}>
            <div className="dbg-ctrl-label">
              <strong>主题模式</strong>
              <span>当前：{resolvedTheme === 'light' ? '晨曦' : '空夜'}</span>
            </div>
            <div className="dbg-seg">
              {(['auto', 'light', 'dark'] as const).map((opt) => (
                <button
                  key={opt}
                  type="button"
                  className={`dbg-seg__btn ${data.settings.theme === opt ? 'is-on' : ''}`}
                  onClick={() =>
                    applySetting(
                      '切换主题模式',
                      `${THEME_LABELS[data.settings.theme]} → ${THEME_LABELS[opt]}`,
                      { theme: opt },
                      { theme: data.settings.theme },
                      'theme',
                      'theme',
                    )
                  }
                >
                  {THEME_LABELS[opt]}
                </button>
              ))}
            </div>
          </div>
        );

      case 'fontSize':
        return (
          <div className="dbg-ctrl-row" key={controlId}>
            <div className="dbg-ctrl-label">
              <strong>全局字号</strong>
              <span>即时调整正文与题干缩放</span>
            </div>
            <div className="dbg-seg">
              {(['sm', 'md', 'lg'] as const).map((opt) => (
                <button
                  key={opt}
                  type="button"
                  className={`dbg-seg__btn ${data.settings.fontSize === opt ? 'is-on' : ''}`}
                  onClick={() =>
                    applySetting(
                      '调整字号',
                      `${FONT_SIZE_LABELS[data.settings.fontSize]} → ${FONT_SIZE_LABELS[opt]}`,
                      { fontSize: opt },
                      { fontSize: data.settings.fontSize },
                      'setting',
                      'fontSize',
                    )
                  }
                >
                  {FONT_SIZE_LABELS[opt]}
                </button>
              ))}
            </div>
          </div>
        );

      case 'fontStyle':
        return (
          <div className="dbg-ctrl-row" key={controlId}>
            <div className="dbg-ctrl-label">
              <strong>排版风格</strong>
              <span>{normalizedTheme.enabled ? 'DIY 排版生效中' : '调整将启用 DIY 主题'}</span>
            </div>
            <div className="dbg-seg">
              {(['sans', 'serif', 'editorial'] as const).map((opt) => (
                <button
                  key={opt}
                  type="button"
                  className={`dbg-seg__btn ${normalizedTheme.fontStyle === opt ? 'is-on' : ''}`}
                  onClick={() =>
                    applyCustomThemePatch(
                      '切换排版风格',
                      `${FONT_STYLE_LABELS[normalizedTheme.fontStyle]} → ${FONT_STYLE_LABELS[opt]}`,
                      (cur) => ({ ...cur, enabled: true, fontStyle: opt }),
                      'customTheme.fontStyle',
                    )
                  }
                >
                  {FONT_STYLE_LABELS[opt]}
                </button>
              ))}
            </div>
          </div>
        );

      case 'paperTone':
        return (
          <div className="dbg-ctrl-row dbg-ctrl-row--stack" key={controlId}>
            <div className="dbg-ctrl-label">
              <strong>试卷与诗文纸面色调</strong>
              <span>护眼宣白 / 暖纸 / 暗夜低眩光</span>
            </div>
            <div className="dbg-seg dbg-seg--full">
              {(['auto', 'ivory', 'warm', 'dark'] as const).map((opt) => (
                <button
                  key={opt}
                  type="button"
                  className={`dbg-seg__btn ${normalizedTheme.paperTone === opt ? 'is-on' : ''}`}
                  onClick={() =>
                    applyCustomThemePatch(
                      '切换纸面色调',
                      `${PAPER_TONE_LABELS[normalizedTheme.paperTone]} → ${PAPER_TONE_LABELS[opt]}`,
                      (cur) => ({ ...cur, enabled: true, paperTone: opt }),
                      'customTheme.paperTone',
                    )
                  }
                >
                  {PAPER_TONE_LABELS[opt]}
                </button>
              ))}
            </div>
          </div>
        );

      case 'customThemeEnabled':
        return (
          <div className="dbg-ctrl-row" key={controlId}>
            <div className="dbg-ctrl-label">
              <strong>DIY 自定义主题</strong>
              <span>{normalizedTheme.enabled ? `当前：${activePresetName}` : '使用观测站原生配色'}</span>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={normalizedTheme.enabled}
              aria-label="DIY 自定义主题"
              className={`dbg-switch ${normalizedTheme.enabled ? 'is-on' : ''}`}
              onClick={() =>
                applyCustomThemePatch(
                  '切换 DIY 主题',
                  normalizedTheme.enabled ? '关闭自定义主题' : '开启自定义主题',
                  (cur) => ({ ...cur, enabled: !cur.enabled }),
                  'customTheme.enabled',
                )
              }
            />
          </div>
        );

      case 'applyToHomeHud':
        return (
          <div className="dbg-ctrl-row" key={controlId}>
            <div className="dbg-ctrl-label">
              <strong>同步观测大厅 HUD 配色</strong>
              <span>将 DIY 面板与强调色同步至首页舷窗</span>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={normalizedTheme.applyToHomeHud}
              aria-label="同步观测大厅 HUD 配色"
              className={`dbg-switch ${normalizedTheme.applyToHomeHud ? 'is-on' : ''}`}
              onClick={() =>
                applyCustomThemePatch(
                  '切换首页 HUD 同步',
                  normalizedTheme.applyToHomeHud ? '关闭 HUD 同步' : '开启 HUD 同步',
                  (cur) => ({ ...cur, enabled: true, applyToHomeHud: !cur.applyToHomeHud }),
                  'customTheme.applyToHomeHud',
                )
              }
            />
          </div>
        );

      case 'observatoryScene':
        return (
          <div className="dbg-ctrl-row dbg-ctrl-row--stack" key={controlId}>
            <div className="dbg-ctrl-label">
              <strong>天体舷窗场景</strong>
              <span>{activeSceneMeta.label} · {activeSceneMeta.hint}</span>
            </div>
            <div className="dbg-seg">
              {OBSERVATORY_SCENES.map((scene) => (
                <button
                  key={scene.id}
                  type="button"
                  className={`dbg-seg__btn ${activeSceneId === scene.id ? 'is-on' : ''}`}
                  onClick={() =>
                    applySetting(
                      '切换天体场景',
                      `${activeSceneMeta.label} → ${scene.label}`,
                      { observatoryScene: scene.id },
                      { observatoryScene: activeSceneId },
                      'setting',
                      'observatoryScene',
                    )
                  }
                >
                  <span className="dbg-swatch-dot" style={{ background: scene.swatch }} />
                  {scene.label}
                </button>
              ))}
            </div>
          </div>
        );

      case 'workspaceMode':
        return (
          <div className="dbg-ctrl-row" key={controlId}>
            <div className="dbg-ctrl-label">
              <strong>工作台模式</strong>
              <span>星伴陪跑或低干扰常规测算</span>
            </div>
            <div className="dbg-seg">
              {(
                [
                  { value: 'routine', label: '常规测算' },
                  { value: 'joint', label: '联合观测' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  className={`dbg-seg__btn ${workspaceMode === opt.value ? 'is-on' : ''}`}
                  onClick={() =>
                    applySetting(
                      '切换工作台模式',
                      `${workspaceMode === 'routine' ? '常规测算' : '联合观测'} → ${opt.label}`,
                      { workspaceMode: opt.value },
                      { workspaceMode },
                      'setting',
                      'workspaceMode',
                    )
                  }
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        );

      case 'audioPack':
        return (
          <div className="dbg-ctrl-row dbg-ctrl-row--stack" key={controlId}>
            <div className="dbg-ctrl-label">
              <strong>声学音效包</strong>
              <span>{activePackMeta.description}</span>
            </div>
            <div className="dbg-seg">
              {VISIBLE_AUDIO_PACKS.map((packId) => {
                const meta = AUDIO_PACK_META[packId];
                const isOn = activePack === packId || (activePack === 'meme' && packId === 'meme_cn');
                return (
                  <button
                    key={packId}
                    type="button"
                    className={`dbg-seg__btn ${isOn ? 'is-on' : ''}`}
                    onClick={() =>
                      applySetting(
                        '切换音效包',
                        `${activePackMeta.label} → ${meta.label}`,
                        { audioPack: packId },
                        { audioPack: activePack },
                        'setting',
                        'audioPack',
                      )
                    }
                  >
                    {meta.shortLabel}
                  </button>
                );
              })}
            </div>
          </div>
        );

      case 'tactileStyle':
        return (
          <div className="dbg-ctrl-row dbg-ctrl-row--stack" key={controlId}>
            <div className="dbg-ctrl-label">
              <strong>FPS 手感风格</strong>
              <span>
                {activePack === 'tactile'
                  ? TACTILE_STYLE_META[tactileStyle].description
                  : '切至「手感」音效包时生效'}
              </span>
            </div>
            <div className="dbg-seg dbg-seg--full">
              {TACTILE_STYLES.map((styleId) => (
                <button
                  key={styleId}
                  type="button"
                  className={`dbg-seg__btn ${tactileStyle === styleId ? 'is-on' : ''}`}
                  onClick={() =>
                    applySetting(
                      '切换手感风格',
                      `${TACTILE_STYLE_META[tactileStyle].label} → ${TACTILE_STYLE_META[styleId].label}`,
                      { tactileStyle: styleId },
                      { tactileStyle },
                      'setting',
                      'tactileStyle',
                    )
                  }
                >
                  {TACTILE_STYLE_META[styleId].label}
                </button>
              ))}
            </div>
          </div>
        );

      case 'muted':
        return (
          <div className="dbg-ctrl-row" key={controlId}>
            <div className="dbg-ctrl-label">
              <strong>全局静音</strong>
              <span>静音全部作答与跃迁音效</span>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={muted}
              aria-label="全局静音"
              className={`dbg-switch ${muted ? 'is-on' : ''}`}
              onClick={handleToggleMute}
            />
          </div>
        );

      case 'audioFadeIn':
        return (
          <div className="dbg-ctrl-row" key={controlId}>
            <div className="dbg-ctrl-label">
              <strong>音效渐入</strong>
              <span>柔和起音，减少突兀瞬态</span>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={audioFadeIn}
              aria-label="音效渐入"
              className={`dbg-switch ${audioFadeIn ? 'is-on' : ''}`}
              onClick={() =>
                applySetting(
                  '切换音效渐入',
                  audioFadeIn ? '关闭渐入' : '开启渐入',
                  { audioFadeIn: !audioFadeIn },
                  { audioFadeIn },
                  'setting',
                  'audioFadeIn',
                )
              }
            />
          </div>
        );

      case 'audioFadeOut':
        return (
          <div className="dbg-ctrl-row" key={controlId}>
            <div className="dbg-ctrl-label">
              <strong>音效渐出</strong>
              <span>自然淡出收尾与切题柔和打断</span>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={audioFadeOut}
              aria-label="音效渐出"
              className={`dbg-switch ${audioFadeOut ? 'is-on' : ''}`}
              onClick={() =>
                applySetting(
                  '切换音效渐出',
                  audioFadeOut ? '关闭渐出' : '开启渐出',
                  { audioFadeOut: !audioFadeOut },
                  { audioFadeOut },
                  'setting',
                  'audioFadeOut',
                )
              }
            />
          </div>
        );

      case 'showTimer':
        return (
          <div className="dbg-ctrl-row" key={controlId}>
            <div className="dbg-ctrl-label">
              <strong>答题计时</strong>
              <span>记录每题耗时并参与记忆评分</span>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={data.settings.showTimer}
              aria-label="答题计时"
              className={`dbg-switch ${data.settings.showTimer ? 'is-on' : ''}`}
              onClick={() =>
                applySetting(
                  '切换答题计时',
                  data.settings.showTimer ? '隐藏计时器' : '显示计时器',
                  { showTimer: !data.settings.showTimer },
                  { showTimer: data.settings.showTimer },
                  'setting',
                  'showTimer',
                )
              }
            />
          </div>
        );

      case 'autoNext':
        return (
          <div className="dbg-ctrl-row" key={controlId}>
            <div className="dbg-ctrl-label">
              <strong>答对自动下一题</strong>
              <span>即时反馈答对后等待 {autoNextDelaySec.toFixed(1)}s 自动切题</span>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={data.settings.autoNext}
              aria-label="答对自动下一题"
              className={`dbg-switch ${data.settings.autoNext ? 'is-on' : ''}`}
              onClick={() =>
                applySetting(
                  '切换自动下一题',
                  data.settings.autoNext ? '关闭自动切题' : '开启自动切题',
                  { autoNext: !data.settings.autoNext },
                  { autoNext: data.settings.autoNext },
                  'setting',
                  'autoNext',
                )
              }
            />
          </div>
        );

      case 'autoNextDelaySec':
        return (
          <div className="dbg-ctrl-row" key={controlId}>
            <div className="dbg-ctrl-label">
              <strong>自动切题等待</strong>
              <span>0.5 ~ 10.0 秒（步进 0.5s）</span>
            </div>
            <div className="dbg-stepper">
              <button
                type="button"
                className="dbg-stepper__btn"
                aria-label="减少等待秒数"
                disabled={autoNextDelaySec <= 0.5}
                onClick={() => {
                  const next = Math.max(0.5, Math.round((autoNextDelaySec - 0.5) * 10) / 10);
                  applySetting(
                    '调整切题等待',
                    `${autoNextDelaySec.toFixed(1)}s → ${next.toFixed(1)}s`,
                    { autoNextDelaySec: next },
                    { autoNextDelaySec },
                    'setting',
                    'autoNextDelaySec',
                  );
                }}
              >
                −
              </button>
              <span className="dbg-stepper__val">{autoNextDelaySec.toFixed(1)}s</span>
              <button
                type="button"
                className="dbg-stepper__btn"
                aria-label="增加等待秒数"
                disabled={autoNextDelaySec >= 10}
                onClick={() => {
                  const next = Math.min(10, Math.round((autoNextDelaySec + 0.5) * 10) / 10);
                  applySetting(
                    '调整切题等待',
                    `${autoNextDelaySec.toFixed(1)}s → ${next.toFixed(1)}s`,
                    { autoNextDelaySec: next },
                    { autoNextDelaySec },
                    'setting',
                    'autoNextDelaySec',
                  );
                }}
              >
                +
              </button>
            </div>
          </div>
        );

      case 'dailyNew':
        return (
          <div className="dbg-ctrl-row" key={controlId}>
            <div className="dbg-ctrl-label">
              <strong>每日新题上限</strong>
              <span>范围 5 ~ 50 题</span>
            </div>
            <div className="dbg-stepper">
              <button
                type="button"
                className="dbg-stepper__btn"
                aria-label="减少每日新题"
                disabled={data.settings.dailyNew <= 5}
                onClick={() => {
                  const next = Math.max(5, data.settings.dailyNew - 5);
                  applySetting(
                    '调整每日新题',
                    `${data.settings.dailyNew} → ${next} 题`,
                    { dailyNew: next },
                    { dailyNew: data.settings.dailyNew },
                    'setting',
                    'dailyNew',
                  );
                }}
              >
                −
              </button>
              <span className="dbg-stepper__val">{data.settings.dailyNew}</span>
              <button
                type="button"
                className="dbg-stepper__btn"
                aria-label="增加每日新题"
                disabled={data.settings.dailyNew >= 50}
                onClick={() => {
                  const next = Math.min(50, data.settings.dailyNew + 5);
                  applySetting(
                    '调整每日新题',
                    `${data.settings.dailyNew} → ${next} 题`,
                    { dailyNew: next },
                    { dailyNew: data.settings.dailyNew },
                    'setting',
                    'dailyNew',
                  );
                }}
              >
                +
              </button>
            </div>
          </div>
        );

      case 'dailyReview':
        return (
          <div className="dbg-ctrl-row" key={controlId}>
            <div className="dbg-ctrl-label">
              <strong>每日复习上限</strong>
              <span>范围 10 ~ 120 题</span>
            </div>
            <div className="dbg-stepper">
              <button
                type="button"
                className="dbg-stepper__btn"
                aria-label="减少每日复习"
                disabled={data.settings.dailyReview <= 10}
                onClick={() => {
                  const next = Math.max(10, data.settings.dailyReview - 10);
                  applySetting(
                    '调整每日复习',
                    `${data.settings.dailyReview} → ${next} 题`,
                    { dailyReview: next },
                    { dailyReview: data.settings.dailyReview },
                    'setting',
                    'dailyReview',
                  );
                }}
              >
                −
              </button>
              <span className="dbg-stepper__val">{data.settings.dailyReview}</span>
              <button
                type="button"
                className="dbg-stepper__btn"
                aria-label="增加每日复习"
                disabled={data.settings.dailyReview >= 120}
                onClick={() => {
                  const next = Math.min(120, data.settings.dailyReview + 10);
                  applySetting(
                    '调整每日复习',
                    `${data.settings.dailyReview} → ${next} 题`,
                    { dailyReview: next },
                    { dailyReview: data.settings.dailyReview },
                    'setting',
                    'dailyReview',
                  );
                }}
              >
                +
              </button>
            </div>
          </div>
        );

      case 'selectedSubjects':
        return (
          <div className="dbg-ctrl-row dbg-ctrl-row--stack" key={controlId}>
            <div className="dbg-ctrl-label">
              <strong>选科筛选</strong>
              <span>
                {selectedSubjects.length > 0
                  ? `已选 ${selectedSubjects.length} 科（点选增减）`
                  : '当前未限制（显示全科）'}
              </span>
            </div>
            <div className="dbg-chips">
              {content.subjects.map((sub) => {
                const isOn = selectedSubjects.includes(sub.id);
                return (
                  <button
                    key={sub.id}
                    type="button"
                    className={`dbg-chip ${isOn ? 'is-on' : ''}`}
                    style={{ ['--dbg-chip-accent' as string]: sub.color }}
                    onClick={() => {
                      const next = isOn
                        ? selectedSubjects.filter((id) => id !== sub.id)
                        : [...selectedSubjects, sub.id];
                      applySetting(
                        '更新选科筛选',
                        `${isOn ? '取消' : '选中'} ${sub.name}（共 ${next.length || '全'} 科）`,
                        { selectedSubjects: next },
                        { selectedSubjects },
                        'setting',
                        'selectedSubjects',
                      );
                    }}
                  >
                    <span className="dbg-swatch-dot" style={{ background: sub.color }} />
                    {sub.name}
                  </button>
                );
              })}
            </div>
          </div>
        );

      default:
        return null;
    }
  };

  /* -------------------- Inline Theme Token Editor Renderer -------------------- */

  const renderTokenEditor = (token: DebugTokenHint) => {
    const key = token.key as keyof ThemeModeTokens;
    const isColor = token.kind === 'color' || COLOR_TOKEN_KEYS.has(token.key);

    if (isColor) {
      const fallback = typeof defaultTokens[key] === 'string' ? String(defaultTokens[key]) : '#888888';
      const rawVal = typeof activeTokens[key] === 'string' ? String(activeTokens[key]) : fallback;
      const hex = normalizeHexColor(rawVal, fallback);
      return (
        <div className="dbg-token-row" key={`${token.key}-${token.tab}`}>
          <div className="dbg-token-row__top">
            <div className="dbg-token-row__left">
              <label className="dbg-color-well" style={{ backgroundColor: hex }} title={`调整 ${token.label}`}>
                <input
                  type="color"
                  value={hex}
                  aria-label={token.label}
                  onChange={(e) => handleTokenLiveChange(token, e.target.value)}
                />
              </label>
              <div className="dbg-token-row__meta">
                <span className="dbg-token-row__name">{token.label}</span>
                <code className="dbg-token-row__hex">{hex.toUpperCase()}</code>
              </div>
            </div>
            <button
              type="button"
              className="dbg-mini-btn"
              title="在 DIY 主题工坊中定位此项"
              onClick={() => handleJumpThemeToken(token)}
            >
              <Icon name="palette" size={11} />
              工坊定位
            </button>
          </div>
          {token.why && <div className="dbg-token-row__why">{token.why}</div>}
        </div>
      );
    }

    const spec = SLIDER_SPECS[token.key];
    if (!spec) return null;
    const numVal =
      typeof activeTokens[key] === 'number' && Number.isFinite(activeTokens[key] as number)
        ? (activeTokens[key] as number)
        : (defaultTokens[key] as number);

    return (
      <div className="dbg-token-row" key={`${token.key}-${token.tab}`}>
        <div className="dbg-token-row__top">
          <div className="dbg-token-row__meta">
            <span className="dbg-token-row__name">{token.label}</span>
            <code className="dbg-token-row__hex">{spec.format(numVal)}</code>
          </div>
          <button
            type="button"
            className="dbg-mini-btn"
            title="在 DIY 主题工坊中定位此项"
            onClick={() => handleJumpThemeToken(token)}
          >
            <Icon name="sliders" size={11} />
            工坊定位
          </button>
        </div>
        <input
          type="range"
          className="dbg-token-slider"
          min={spec.min}
          max={spec.max}
          step={spec.step}
          value={numVal}
          aria-label={token.label}
          onChange={(e) => handleTokenLiveChange(token, Number(e.target.value))}
        />
        {token.why && <div className="dbg-token-row__why">{token.why}</div>}
      </div>
    );
  };

  /* -------------------- Render -------------------- */

  const pillStyle: CSSProperties = {
    left: `${pillPos.x}px`,
    top: `${pillPos.y}px`,
  };

  const panelStyle: CSSProperties =
    viewport.w >= 640
      ? {
          left: `${panelPos.x}px`,
          top: `${panelPos.y}px`,
        }
      : {};

  return (
    <div
      className={`dbg-root ${hasTopBar ? 'dbg-root--topbar' : ''} ${picking ? 'dbg-root--picking' : ''}`}
      data-debug-inspector="true"
      data-no-swipe="true"
    >
      {/* DOM Element Picker Floating Banner & Live Highlight Box */}
      {picking && (
        <>
          <div className="dbg-picker-banner" role="status" aria-live="polite">
            <span className="dbg-picker-banner__dot" aria-hidden="true" />
            <span>移动悬停查看元素 · 单击锁定并调色 · Esc 取消</span>
            <button
              type="button"
              className="dbg-mini-btn"
              onClick={() => {
                setPicking(false);
                setHoverInspect(null);
              }}
            >
              取消
            </button>
          </div>
          {hoverInspect && (
            <div
              className="dbg-picker-highlight"
              style={{
                top: `${hoverInspect.rect.top}px`,
                left: `${hoverInspect.rect.left}px`,
                width: `${hoverInspect.rect.width}px`,
                height: `${hoverInspect.rect.height}px`,
              }}
            >
              <div
                className={`dbg-picker-tag ${hoverInspect.rect.top < 40 ? 'is-below' : ''}`}
              >
                {hoverInspect.info.label}
                <code>{hoverInspect.info.selector}</code>
              </div>
            </div>
          )}
        </>
      )}

      {/* Collapsed Floating Telemetry Capsule */}
      {!panel.open && (
        <div
          ref={pillRef}
          className={`dbg-pill ${isDragging ? 'is-dragging' : ''} ${audioFlash ? 'is-pulsing' : ''}`}
          style={pillStyle}
          onPointerDown={(e) => startDrag('pill', e)}
        >
          <div
            className="dbg-pill__main"
            role="button"
            tabIndex={0}
            aria-label="展开星站调试仪 (Alt+I)"
            aria-keyshortcuts="Alt+I"
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                setPanel((prev) => ({ ...prev, open: true }));
              }
            }}
          >
            <span className="dbg-pill__icon">
              <Icon name="bug" size={14} />
              {audioFlash && <span className="dbg-pill__pulse" aria-hidden="true" />}
            </span>
            <span className="dbg-pill__label">调试仪</span>
            {audioFlash ? (
              <>
                <span className="dbg-pill__audio-flash" title={`刚触发音效：${audioFlash.label}`}>
                  🔊 {audioFlash.label}
                </span>
                {audioFlash.count > 1 && (
                  <span className="dbg-pill__audio-count">{audioFlash.count}</span>
                )}
              </>
            ) : (
              <span className="dbg-pill__route" title={`${profile.title} (${path})`}>
                {profile.title}
              </span>
            )}
          </div>
          <span className="dbg-pill__sep" aria-hidden="true" />
          <button
            type="button"
            data-no-drag="true"
            className={`dbg-pill__pick ${picking ? 'is-active' : ''}`}
            title={picking ? '退出元素拾取 (Esc)' : '一键拾取页面元素并溯源配色'}
            aria-label="拾取页面元素"
            aria-pressed={picking}
            onClick={(e) => {
              e.stopPropagation();
              setPicking((prev) => !prev);
            }}
          >
            <Icon name="crosshair" size={14} />
          </button>
        </div>
      )}

      {/* Expanded Floating Instrument Panel */}
      {panel.open && (
        <section
          ref={panelRef}
          className={`dbg-panel ${isDragging ? 'is-dragging' : ''}`}
          style={panelStyle}
          aria-label="星站调试仪"
        >
          {/* Draggable Header */}
          <header className="dbg-head" onPointerDown={(e) => startDrag('panel', e)}>
            <div className="dbg-head__meta">
              <span
                className={`dbg-live-dot ${audioFlash ? 'is-hot' : ''}`}
                aria-hidden="true"
              />
              <div className="dbg-head__titles">
                <span className="dbg-head__title">星站调试仪</span>
                <span className="dbg-head__route" title={`${profile.title} · ${path}`}>
                  {profile.title} · {path}
                </span>
              </div>
            </div>
            <div className="dbg-head__actions" data-no-drag="true">
              <button
                type="button"
                data-no-drag="true"
                className={`dbg-icon-btn ${picking ? 'is-active' : ''}`}
                title={picking ? '取消元素拾取 (Esc)' : '拾取页面任意元素溯源配色'}
                aria-label="拾取元素"
                aria-pressed={picking}
                onClick={() => setPicking((prev) => !prev)}
              >
                <Icon name="crosshair" size={14} />
              </button>
              <button
                type="button"
                data-no-drag="true"
                className={`dbg-icon-btn ${muted ? 'is-muted' : ''}`}
                title={muted ? '当前已静音，点击恢复声音' : '点击一键静音'}
                aria-label={muted ? '取消静音' : '静音'}
                aria-pressed={muted}
                onClick={handleToggleMute}
              >
                <Icon name="volume" size={14} />
              </button>
              <button
                type="button"
                data-no-drag="true"
                className="dbg-icon-btn dbg-icon-btn--text"
                title="最小化为悬浮胶囊 (Alt+I)"
                aria-label="最小化"
                onClick={() => setPanel((prev) => ({ ...prev, open: false }))}
              >
                −
              </button>
              <button
                type="button"
                data-no-drag="true"
                className="dbg-icon-btn"
                title="收起调试仪（按 Alt+I 可再次展开）"
                aria-label="收起调试仪"
                onClick={() => {
                  setPicking(false);
                  setPanel((prev) => ({ ...prev, open: false }));
                  toast('已收起调试仪，按 Alt+I 可再次展开');
                }}
              >
                <Icon name="close" size={13} />
              </button>
            </div>
          </header>

          {/* 4 Navigation Tabs */}
          <nav className="dbg-tabs" role="tablist" aria-label="调试面板分页">
            <button
              type="button"
              role="tab"
              aria-selected={panel.tab === 'context'}
              className={`dbg-tab ${panel.tab === 'context' ? 'is-active' : ''}`}
              onClick={() => setPanel((prev) => ({ ...prev, tab: 'context' }))}
            >
              <Icon name="sliders" size={12} />
              <span>本页设置</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={panel.tab === 'picker'}
              className={`dbg-tab ${panel.tab === 'picker' ? 'is-active' : ''}`}
              onClick={() => setPanel((prev) => ({ ...prev, tab: 'picker' }))}
            >
              <Icon name="palette" size={12} />
              <span>元素配色</span>
              {picked && <span className="dbg-tab__dot" aria-hidden="true" />}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={panel.tab === 'audio'}
              className={`dbg-tab ${panel.tab === 'audio' ? 'is-active' : ''}`}
              onClick={() => setPanel((prev) => ({ ...prev, tab: 'audio' }))}
            >
              <Icon name="volume" size={12} />
              <span>音效追踪</span>
              {audioTraces.length > 0 && (
                <span className="dbg-tab__badge">{audioTraces.length}</span>
              )}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={panel.tab === 'trace'}
              className={`dbg-tab ${panel.tab === 'trace' ? 'is-active' : ''}`}
              onClick={() => setPanel((prev) => ({ ...prev, tab: 'trace' }))}
            >
              <Icon name="activity" size={12} />
              <span>变更追溯</span>
              {actionTraces.length > 0 && (
                <span className="dbg-tab__badge">{actionTraces.length}</span>
              )}
            </button>
          </nav>

          {/* Scrollable Body */}
          <div className="dbg-body">
            {/* ==================== TAB 1: 本页设置 ==================== */}
            {panel.tab === 'context' && (
              <>
                <div className="dbg-note">
                  <Icon name="compass" size={14} />
                  <span>
                    当前位于「<strong>{profile.title}</strong>」· 直接影响本页的配置
                    {profile.subtitle ? `（${profile.subtitle}）` : ''}
                  </span>
                </div>

                <div className="dbg-card">
                  <div className="dbg-ctrl-list">
                    {profile.settings.map((ctrl) => renderSettingControl(ctrl))}
                  </div>
                </div>

                {profile.quickLinks.length > 0 && (
                  <div className="dbg-quick-links">
                    {profile.quickLinks.map((link) => (
                      <button
                        key={`${link.to}-${link.label}`}
                        type="button"
                        className="dbg-link-chip"
                        onClick={() => navigate(link.to)}
                      >
                        <span>{link.label}</span>
                        <Icon name="chevron-right" size={12} />
                      </button>
                    ))}
                  </div>
                )}
              </>
            )}

            {/* ==================== TAB 2: 元素配色 ==================== */}
            {panel.tab === 'picker' && (
              <>
                <button
                  type="button"
                  className={`dbg-pick-cta ${picking ? 'is-active' : ''}`}
                  onClick={() => setPicking((prev) => !prev)}
                >
                  <Icon name="crosshair" size={15} />
                  <span>
                    {picking ? '正在拾取中 · 点击页面元素或按 Esc 取消' : '点击页面任意元素溯源'}
                  </span>
                </button>

                {!normalizedTheme.enabled && (
                  <div className="dbg-note dbg-note--warn">
                    <Icon name="sparkles" size={14} />
                    <span>当前未开启自定义 DIY 主题；调整任意一项将自动开启并实时生效</span>
                  </div>
                )}

                {picked ? (
                  <div className="dbg-card">
                    <div className="dbg-card__head">
                      <span className="dbg-card__title">
                        <Icon name="eye" size={13} />
                        {picked.label}
                      </span>
                      <button
                        type="button"
                        className="dbg-mini-btn"
                        onClick={() => setPicked(null)}
                      >
                        清除锁定
                      </button>
                    </div>
                    <code className="dbg-selector-code">{picked.selector}</code>

                    <div className="dbg-computed-grid">
                      <div className="dbg-computed-item">
                        <span className="dbg-computed-swatch">
                          <span style={{ background: picked.computed.bg }} />
                        </span>
                        <div className="dbg-computed-kv">
                          <small>背景</small>
                          <code title={picked.computed.bg}>{picked.computed.bg}</code>
                        </div>
                      </div>
                      <div className="dbg-computed-item">
                        <span className="dbg-computed-swatch">
                          <span style={{ background: picked.computed.color }} />
                        </span>
                        <div className="dbg-computed-kv">
                          <small>文字</small>
                          <code title={picked.computed.color}>{picked.computed.color}</code>
                        </div>
                      </div>
                      <div className="dbg-computed-item">
                        <span className="dbg-computed-swatch">
                          <span style={{ background: extractColorFromCssValue(picked.computed.border) }} />
                        </span>
                        <div className="dbg-computed-kv">
                          <small>边框</small>
                          <code title={picked.computed.border}>{picked.computed.border}</code>
                        </div>
                      </div>
                      <div className="dbg-computed-item">
                        <div className="dbg-computed-kv">
                          <small>圆角</small>
                          <code title={picked.computed.radius}>{picked.computed.radius}</code>
                        </div>
                      </div>
                      <div className="dbg-computed-item" style={{ gridColumn: '1 / -1' }}>
                        <div className="dbg-computed-kv">
                          <small>磨砂</small>
                          <code title={picked.computed.backdrop}>{picked.computed.backdrop}</code>
                        </div>
                      </div>
                    </div>

                    <div className="dbg-token-list">
                      {picked.suggestedTokens.map((t) => renderTokenEditor(t))}
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="dbg-card">
                      <div className="dbg-card__head">
                        <span className="dbg-card__title">
                          <Icon name="layers" size={13} />
                          层级区分度速调
                        </span>
                        <span className="dbg-card__sub">
                          {resolvedTheme === 'light' ? '晨曦' : '空夜'}
                        </span>
                      </div>
                      <div className="dbg-badges">
                        <span className={`dbg-badge dbg-badge--${getSepBadgeTone(sepInfo.level)}`}>
                          底卡 ΔL {sepInfo.deltaL} · {sepInfo.label}
                        </span>
                        <span className={`dbg-badge dbg-badge--${textWcag.ok ? 'ok' : textContrast >= 3 ? 'warn' : 'bad'}`}>
                          文字 {textContrast.toFixed(1)}:1 · {textWcag.label}
                        </span>
                      </div>
                      <div className="dbg-seg dbg-seg--full">
                        {(['soft', 'clear', 'solid'] as const).map((level) => (
                          <button
                            key={level}
                            type="button"
                            className="dbg-seg__btn"
                            onClick={() => handleSeparationPreset(level)}
                          >
                            {SEPARATION_LABELS[level]}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="dbg-card">
                      <div className="dbg-card__head">
                        <span className="dbg-card__title">
                          <Icon name="palette" size={13} />
                          本页核心配色令牌
                        </span>
                        <span className="dbg-card__sub">{profile.title}</span>
                      </div>
                      <div className="dbg-token-list">
                        {profile.themeTokens.map((t) => renderTokenEditor(t))}
                      </div>
                    </div>
                  </>
                )}
              </>
            )}

            {/* ==================== TAB 3: 音效追踪 ==================== */}
            {panel.tab === 'audio' && (
              <>
                <div className="dbg-audio-bar">
                  <div className="dbg-badges">
                    <span className="dbg-badge dbg-badge--brass">
                      {activePackMeta.label}
                      {activePack === 'tactile' ? ` · ${TACTILE_STYLE_META[tactileStyle].label}` : ''}
                    </span>
                    {muted && <span className="dbg-badge dbg-badge--bad">已静音</span>}
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                    <div className="dbg-seg">
                      <button
                        type="button"
                        className={`dbg-seg__btn ${audioFilter === 'all' ? 'is-on' : ''}`}
                        onClick={() => setAudioFilter('all')}
                      >
                        全部
                      </button>
                      <button
                        type="button"
                        className={`dbg-seg__btn ${audioFilter === 'issues' ? 'is-on' : ''}`}
                        onClick={() => setAudioFilter('issues')}
                      >
                        静音与异常
                      </button>
                    </div>
                    <button
                      type="button"
                      className="dbg-mini-btn"
                      disabled={audioTraces.length === 0}
                      onClick={() => clearAudioTraces()}
                    >
                      清空
                    </button>
                  </div>
                </div>

                {filteredAudioTraces.length === 0 ? (
                  <div className="dbg-empty">
                    <Icon name="volume" size={20} />
                    <span>
                      {audioTraces.length === 0
                        ? '操作答题、切换场景或点击音效后，这里会实时列出触发的槽位、音频文件名与播放状态。'
                        : '当前筛选条件下暂无音效记录。'}
                    </span>
                  </div>
                ) : (
                  <div className="dbg-audio-list">
                    {filteredAudioTraces.map((ev) => {
                      const src = getAudioSourceLabel(ev);
                      const isWarp = ev.resolvedSlot === 'warp_slip' || ev.kind === 'warp';
                      return (
                        <div className="dbg-audio-card" key={ev.id}>
                          <div className="dbg-audio-card__top">
                            <div className="dbg-audio-card__title" title={getAudioTitle(ev)}>
                              <span className={`dbg-dot ${getAudioDotClass(ev.status)}`} aria-hidden="true" />
                              <span>{getAudioTitle(ev)}</span>
                            </div>
                            <span className="dbg-audio-card__time">{formatClockMs(ev.ts)}</span>
                          </div>

                          <div className="dbg-audio-card__meta">
                            <span className={`dbg-meta-pill ${src.isClip ? 'dbg-meta-pill--clip' : ''}`}>
                              {src.text}
                            </span>
                            <span className="dbg-meta-pill">音量 {Math.round(ev.volume * 100)}%</span>
                            {ev.fadeIn && <span className="dbg-meta-pill">渐入</span>}
                            {ev.fadeOut && <span className="dbg-meta-pill">渐出</span>}
                            {typeof ev.streak === 'number' && ev.streak > 0 && (
                              <span className="dbg-meta-pill">连击 ×{ev.streak}</span>
                            )}
                            {typeof ev.difficulty === 'number' && ev.difficulty > 0 && (
                              <span className="dbg-meta-pill">难度 ★{ev.difficulty}</span>
                            )}
                          </div>

                          {ev.reason && <div className="dbg-audio-reason">{ev.reason}</div>}

                          <div className="dbg-audio-card__actions">
                            <button
                              type="button"
                              className="dbg-mini-btn"
                              onClick={() => handleReplayAudio(ev)}
                            >
                              <Icon name="play" size={10} filled />
                              重听
                            </button>
                            {!isWarp && (
                              <button
                                type="button"
                                className="dbg-mini-btn"
                                onClick={() => handleJumpAudioSlot(ev.resolvedSlot)}
                              >
                                改此音效
                                <Icon name="chevron-right" size={11} />
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </>
            )}

            {/* ==================== TAB 4: 变更追溯 ==================== */}
            {panel.tab === 'trace' && (
              <>
                <div className="dbg-card">
                  <div className="dbg-card__head">
                    <span className="dbg-card__title">
                      <Icon name="activity" size={13} />
                      实时系统快照
                    </span>
                    <span className="dbg-card__sub">LIVE</span>
                  </div>
                  <div className="dbg-snap-grid">
                    <div className="dbg-snap-cell">
                      <small>当前路由</small>
                      <strong title={`${profile.title} (${path})`}>
                        {profile.title} · {path}
                      </strong>
                    </div>
                    <div className="dbg-snap-cell">
                      <small>解析主题 &amp; 方案</small>
                      <strong title={`${resolvedTheme === 'light' ? '晨曦' : '空夜'} · ${activePresetName}`}>
                        {resolvedTheme === 'light' ? '晨曦' : '空夜'} · {activePresetName}
                      </strong>
                    </div>
                    <div className="dbg-snap-cell">
                      <small>天体场景</small>
                      <strong>{activeSceneMeta.label}</strong>
                    </div>
                    <div className="dbg-snap-cell">
                      <small>声学包</small>
                      <strong>
                        {activePackMeta.label}
                        {muted ? ' (静音)' : ''}
                      </strong>
                    </div>
                    <div className="dbg-snap-cell">
                      <small>卡片区分度 ΔL</small>
                      <strong>
                        {sepInfo.deltaL} · {sepInfo.label}
                      </strong>
                    </div>
                    <div className="dbg-snap-cell">
                      <small>文字对比度 WCAG</small>
                      <strong>
                        {textContrast.toFixed(1)}:1 · {textWcag.level}
                      </strong>
                    </div>
                  </div>
                </div>

                <div className="dbg-trace-actions">
                  <button
                    type="button"
                    className="dbg-mini-btn"
                    onClick={() => void handleCopyDiagnostics()}
                  >
                    <Icon name="copy" size={11} />
                    复制诊断摘要
                  </button>
                  <button
                    type="button"
                    className="dbg-mini-btn"
                    disabled={actionTraces.length === 0}
                    onClick={() => clearActionTraces()}
                  >
                    <Icon name="refresh" size={11} />
                    清空流水
                  </button>
                  <button
                    type="button"
                    className="dbg-mini-btn dbg-mini-btn--danger"
                    onClick={() => {
                      flushTokenDraft();
                      setPicking(false);
                      update((d) => updateSettings(d, { debugInspector: false }));
                      toast('已关闭调试悬浮窗，可在设置中重新开启');
                    }}
                  >
                    <Icon name="close" size={11} />
                    关闭调试悬浮窗
                  </button>
                </div>

                {actionTraces.length === 0 ? (
                  <div className="dbg-empty">
                    <Icon name="activity" size={20} />
                    <span>切换页面、调整设置或配色后，这里会记录每一步变更并支持一键撤回。</span>
                  </div>
                ) : (
                  <div className="dbg-trace-list">
                    {actionTraces.map((ev) => {
                      const badge = getKindBadge(ev.kind);
                      return (
                        <div className="dbg-trace-row" key={ev.id}>
                          <div className="dbg-trace-row__main">
                            <div className="dbg-trace-row__head">
                              <span className="dbg-trace-row__time">{formatClock(ev.ts)}</span>
                              <span className={`dbg-kind-tag ${badge.cls}`}>{badge.label}</span>
                              <span className="dbg-trace-row__label">{ev.label}</span>
                            </div>
                            <span className="dbg-trace-row__detail">{ev.detail}</span>
                          </div>
                          {ev.undoPatch && (
                            <button
                              type="button"
                              className="dbg-mini-btn"
                              title={`撤回：${ev.label}`}
                              onClick={() => handleUndoAction(ev)}
                            >
                              <Icon name="undo" size={11} />
                              撤回
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
