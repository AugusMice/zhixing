import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { loadContent, type ContentBundle } from '../content';
import { computeKpStats } from '../engine/mastery';
import { computeKpMemoryStats } from '../engine/kpMemory';
import { buildQuestionPool, type QuestionPool } from '../engine/questionPool';
import {
  buildAllTaxonomyTrees,
  buildTaxonomyIndex,
  type TaxonomyIndex,
  type TaxonomyNode,
} from '../engine/taxonomy';
import { buildSession, type PlanContext } from '../engine/planner';
import { createSession } from '../engine/session';
import { loadData, saveData, setSession } from '../engine/store';
import {
  getSyncState,
  initSync,
  logoutAndClearSync,
  subscribeSyncState,
  syncNow,
  trackAppDataChange,
  type SyncRunResult,
  type SyncState,
} from '../engine/syncClient';
import type {
  AppData,
  CustomThemeSettings,
  DrillFilterMeta,
  KpStat,
  Question,
  SessionConfig,
  SessionMode,
  Settings,
} from '../types';
import { recordActionTrace } from '../lib/debugTrace';
import { navigate } from '../lib/router';
import { msUntilNextThemeSwitch, resolveTheme, type ResolvedTheme } from '../lib/theme';
import { applyCustomThemeToDocument } from '../lib/themeStudio';
import { PAPER_QUESTIONS } from '../papers/adapt';

interface AppContextValue {
  data: AppData;
  resolvedTheme: ResolvedTheme;
  content: ContentBundle;
  questions: Question[];
  questionsById: Map<string, Question>;
  questionPool: QuestionPool;
  taxonomyIndex: TaxonomyIndex;
  taxonomyTrees: TaxonomyNode[];
  kpStats: Map<string, KpStat>;
  planCtx: PlanContext;
  update: (updater: (data: AppData) => AppData) => void;
  startSession: (mode: SessionMode, config: SessionConfig) => boolean;
  startQueue: (label: string, qids: string[], mode?: SessionMode) => boolean;
  startDrillQueue: (label: string, qids: string[], drillMeta?: DrillFilterMeta) => boolean;
  toast: (message: string) => void;
  sync: SyncState;
  syncNow: () => Promise<SyncRunResult>;
  logout: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp 必须在 AppProvider 内使用');
  return ctx;
}

function Splash() {
  return (
    <div className="splash" role="status" aria-live="polite">
      <div className="splash-mark" aria-hidden="true">
        <svg
          className="splash-aperture"
          width="80"
          height="80"
          viewBox="0 0 80 80"
          fill="none"
        >
          <circle className="splash-aperture-halo" cx="40" cy="40" r="36" />
          <g className="splash-aperture-outer">
            <circle cx="40" cy="40" r="35" strokeWidth="0.8" />
            <line x1="40" y1="2.5" x2="40" y2="7.5" strokeWidth="1" />
            <line x1="40" y1="72.5" x2="40" y2="77.5" strokeWidth="1" />
            <line x1="2.5" y1="40" x2="7.5" y2="40" strokeWidth="1" />
            <line x1="72.5" y1="40" x2="77.5" y2="40" strokeWidth="1" />
          </g>
          <g className="splash-aperture-inner">
            <circle
              cx="40"
              cy="40"
              r="24"
              strokeWidth="1"
              strokeDasharray="30 16 6 16"
              strokeLinecap="round"
            />
          </g>
          <g className="splash-aperture-cross">
            <line x1="40" y1="26" x2="40" y2="33" strokeWidth="0.75" />
            <line x1="40" y1="47" x2="40" y2="54" strokeWidth="0.75" />
            <line x1="26" y1="40" x2="33" y2="40" strokeWidth="0.75" />
            <line x1="47" y1="40" x2="54" y2="40" strokeWidth="0.75" />
          </g>
          <g className="splash-aperture-core">
            <path d="M40 35.5L41.3 38.7L44.5 40L41.3 41.3L40 44.5L38.7 41.3L35.5 40L38.7 38.7Z" />
            <circle cx="40" cy="40" r="1.5" />
          </g>
        </svg>
      </div>
      <h1>知星</h1>
      <p className="mono">OBSERVATORY · 正在展开星图</p>
    </div>
  );
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [boot, setBoot] = useState<{ data: AppData; content: ContentBundle } | null>(null);

  useEffect(() => {
    let alive = true;
    // 本地进度与题库并行加载，避免串行等待
    void Promise.all([loadData(), loadContent()]).then(([data, content]) => {
      if (alive) setBoot({ data, content });
    });
    return () => {
      alive = false;
    };
  }, []);

  if (!boot) return <Splash />;
  return (
    <ProviderInner initial={boot.data} content={boot.content}>
      {children}
    </ProviderInner>
  );
}

const SETTING_LABELS: Record<string, string> = {
  theme: '主题模式',
  fontSize: '字号大小',
  dailyNew: '每日新题上限',
  dailyReview: '每日复习上限',
  showTimer: '题目计时器',
  autoNext: '答对自动下一题',
  autoNextDelaySec: '自动切题等待',
  observatoryScene: '天体场景',
  observatoryWarp: '跃迁参数校准',
  activeCrewId: '值守角色',
  workspaceMode: '工作台模式',
  audioPack: '音效包',
  tactileStyle: '手感风格',
  muted: '全局静音',
  audioFadeIn: '音效渐入',
  audioFadeOut: '音效渐出',
  selectedSubjects: '选科组合',
  examSubjects: '备考科目',
  examPreset: '选科预设',
  disabledTexts: '古诗文复习范围',
  entropyAlertThreshold: '熵增提醒阈值',
  examTargetLabel: '倒计时名称',
  examTargetDate: '目标日期',
  showCountdown: '考试倒计时',
  debugInspector: '调试悬浮窗',
  debugShowMutedAudio: '记录静音音效',
  customTheme: 'DIY 配色方案',
  onboarding: '新手启航进度',
};

const VALUE_LABELS: Record<string, Record<string, string>> = {
  theme: { dark: '空夜', light: '晨曦', auto: '自动时段' },
  fontSize: { sm: '偏小', md: '标准', lg: '偏大' },
  observatoryScene: {
    planet_orbit: '行星轨道',
    stellar_corona: '恒星日冕',
    asteroid_belt: '小行星带',
    nebula_core: '星云核心',
    event_horizon: '事件视界',
  },
  workspaceMode: { routine: '日常专注', joint: '联席陪伴' },
  audioPack: {
    quiet: '静谧',
    tactical: '仪表',
    tactile: '手感',
    meme_cn: '中文梗',
    meme_global: '外网梗',
    meme: '中文梗',
    custom: '自定义',
  },
  tactileStyle: {
    valorant: '瓦罗兰特',
    cs2: 'CS2',
    battlefield: '战地',
    cod: 'COD',
  },
  fontStyle: { sans: '无衬线', serif: '文学衬线', editorial: '混排典藏' },
  paperTone: { auto: '跟随主题', ivory: '洁净宣白', warm: '暖黄护眼纸', dark: '暗夜低眩光' },
};

function settingsValueEqual(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a !== typeof b || a == null || b == null) return false;
  if (typeof a !== 'object') return false;
  try {
    return JSON.stringify(a) === JSON.stringify(b);
  } catch {
    return false;
  }
}

function formatSettingVal(key: string, value: unknown): string {
  if (value === undefined || value === null || value === '') return '默认';
  if (typeof value === 'boolean') return value ? '开启' : '关闭';
  if (key === 'autoNextDelaySec' && typeof value === 'number') return `${value}s`;
  if ((key === 'dailyNew' || key === 'dailyReview') && typeof value === 'number') return `${value} 题`;
  if (typeof value === 'string') {
    return VALUE_LABELS[key]?.[value] ?? value;
  }
  if (Array.isArray(value)) {
    return value.length === 0 ? '无' : `${value.length} 项`;
  }
  if (key === 'observatoryWarp' && typeof value === 'object') {
    const w = value as { preset?: string; x?: number; y?: number };
    return w.preset ? `${w.preset}` : `(${w.x ?? 0.5}, ${w.y ?? 0.5})`;
  }
  return String(value);
}

function traceCustomThemeDiff(
  prevTheme: CustomThemeSettings | undefined,
  nextTheme: CustomThemeSettings | undefined,
): void {
  const undoPatch = { customTheme: prevTheme };
  const prevEnabled = prevTheme?.enabled === true;
  const nextEnabled = nextTheme?.enabled === true;
  if (prevEnabled !== nextEnabled) {
    recordActionTrace({
      kind: 'theme',
      label: 'DIY 主题开关',
      detail: `${prevEnabled ? '开启' : '关闭'} → ${nextEnabled ? '开启' : '关闭'}`,
      settingKey: 'customTheme',
      undoPatch,
    });
    return;
  }
  if (prevTheme?.applyToHomeHud !== nextTheme?.applyToHomeHud) {
    recordActionTrace({
      kind: 'theme',
      label: '主界面 HUD 同步',
      detail: `${prevTheme?.applyToHomeHud ? '开启' : '关闭'} → ${nextTheme?.applyToHomeHud ? '开启' : '关闭'}`,
      settingKey: 'customTheme',
      undoPatch,
    });
    return;
  }
  if (prevTheme?.fontStyle !== nextTheme?.fontStyle) {
    recordActionTrace({
      kind: 'theme',
      label: '全站字体气质',
      detail: `${formatSettingVal('fontStyle', prevTheme?.fontStyle)} → ${formatSettingVal('fontStyle', nextTheme?.fontStyle)}`,
      settingKey: 'customTheme',
      undoPatch,
    });
    return;
  }
  if (prevTheme?.paperTone !== nextTheme?.paperTone) {
    recordActionTrace({
      kind: 'theme',
      label: '纸面护眼色调',
      detail: `${formatSettingVal('paperTone', prevTheme?.paperTone)} → ${formatSettingVal('paperTone', nextTheme?.paperTone)}`,
      settingKey: 'customTheme',
      undoPatch,
    });
    return;
  }
  if (prevTheme?.activePresetId !== nextTheme?.activePresetId && nextTheme?.activePresetId) {
    recordActionTrace({
      kind: 'theme',
      label: 'DIY 主题预设',
      detail: `${prevTheme?.activePresetId ?? '自定义'} → ${nextTheme.activePresetId}`,
      settingKey: 'customTheme',
      undoPatch,
    });
    return;
  }

  const changedTokens: string[] = [];
  for (const mode of ['dark', 'light'] as const) {
    const pTokens = (prevTheme?.[mode] ?? {}) as unknown as Record<string, unknown>;
    const nTokens = (nextTheme?.[mode] ?? {}) as unknown as Record<string, unknown>;
    const modeTag = mode === 'dark' ? '空夜' : '晨曦';
    const tokenKeys = new Set([...Object.keys(pTokens), ...Object.keys(nTokens)]);
    for (const tk of tokenKeys) {
      if (!settingsValueEqual(pTokens[tk], nTokens[tk])) {
        changedTokens.push(`${modeTag}.${tk}: ${String(pTokens[tk] ?? '默认')} → ${String(nTokens[tk] ?? '默认')}`);
      }
    }
  }

  const detail =
    changedTokens.length === 0
      ? '方案库或配色配置已更新'
      : changedTokens.length <= 2
        ? changedTokens.join('；')
        : `${changedTokens.slice(0, 2).join('；')} 等 ${changedTokens.length} 项`;
  recordActionTrace({
    kind: 'theme',
    label: 'DIY 配色方案',
    detail,
    settingKey: 'customTheme',
    undoPatch,
  });
}

function recordSettingsDiff(prev: Settings, next: Settings): void {
  const keys = new Set([...Object.keys(prev), ...Object.keys(next)]) as Set<keyof Settings>;
  for (const key of keys) {
    const prevVal = prev[key];
    const nextVal = next[key];
    if (settingsValueEqual(prevVal, nextVal)) continue;

    if (key === 'customTheme') {
      traceCustomThemeDiff(prev.customTheme, next.customTheme);
      continue;
    }

    const label = SETTING_LABELS[key] ?? String(key);
    recordActionTrace({
      kind: 'setting',
      label,
      detail: `${formatSettingVal(key, prevVal)} → ${formatSettingVal(key, nextVal)}`,
      settingKey: key,
      undoPatch: { [key]: prevVal },
    });
  }
}

function ProviderInner({
  initial,
  content,
  children,
}: {
  initial: AppData;
  content: ContentBundle;
  children: ReactNode;
}) {
  const [data, setData] = useState<AppData>(initial);
  const dataRef = useRef<AppData>(data);
  dataRef.current = data;
  const pendingSettingsDiffRef = useRef<{ prev: Settings; next: Settings } | null>(null);
  const [sync, setSync] = useState<SyncState>(() => getSyncState());
  const [resolvedTheme, setResolvedTheme] = useState<ResolvedTheme>(() =>
    resolveTheme(initial.settings.theme),
  );
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const toastTimer = useRef<number | undefined>(undefined);

  const update = useCallback((updater: (current: AppData) => AppData) => {
    setData((current) => {
      const next = updater(current);
      if (next !== current) {
        void saveData(next);
        trackAppDataChange(current, next);
        if (next.settings !== current.settings) {
          const prevSettings = pendingSettingsDiffRef.current?.prev ?? current.settings;
          const shouldSchedule = pendingSettingsDiffRef.current === null;
          pendingSettingsDiffRef.current = { prev: prevSettings, next: next.settings };
          if (shouldSchedule) {
            queueMicrotask(() => {
              const pending = pendingSettingsDiffRef.current;
              pendingSettingsDiffRef.current = null;
              if (pending) recordSettingsDiff(pending.prev, pending.next);
            });
          }
        }
      }
      return next;
    });
  }, []);

  useEffect(() => subscribeSyncState(setSync), []);

  useEffect(
    () =>
      initSync({
        getAppData: () => dataRef.current,
        applyMergedAppData: (merged) => setData(merged),
      }),
    [],
  );

  const toast = useCallback((message: string) => {
    setToastMsg(message);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToastMsg(null), 2400);
  }, []);

  useEffect(() => () => window.clearTimeout(toastTimer.current), []);

  const extraUserQuestions = useMemo(
    () =>
      data.userQuestions.filter(
        (q) =>
          content.subjectsById.has(q.subjectId) &&
          q.kpIds.length > 0 &&
          q.kpIds.every((kp) => content.kpsById.has(kp)),
      ),
    [content, data.userQuestions],
  );

  const questions = useMemo(
    () => [...content.questions, ...PAPER_QUESTIONS, ...extraUserQuestions],
    [content, extraUserQuestions],
  );

  const questionsById = useMemo(
    () => new Map(questions.map((q) => [q.id, q])),
    [questions],
  );

  const questionCountByKp = useMemo(() => {
    if (questions === content.questions) return content.questionCountByKp;
    const map = new Map<string, number>();
    for (const q of questions) {
      for (const kpId of q.kpIds) map.set(kpId, (map.get(kpId) ?? 0) + 1);
    }
    return map;
  }, [content, questions]);

  const kpStats = useMemo(
    () => computeKpStats(content.kps, questions, data.attempts, Date.now()),
    [content, questions, data.attempts],
  );

  const memoryStats = useMemo(
    () => computeKpMemoryStats(content.kps, questions, data.attempts, Date.now()),
    [content, questions, data.attempts],
  );

  const questionPool = useMemo(
    () => buildQuestionPool(content.questions.concat(extraUserQuestions)),
    [content.questions, extraUserQuestions],
  );

  const taxonomyIndex = useMemo(
    () => buildTaxonomyIndex(content.kps),
    [content.kps],
  );

  const taxonomyTrees = useMemo(() => {
    const activeSubjects = content.subjects.filter(
      (s) => (content.kpsBySubject.get(s.id)?.length ?? 0) > 0,
    );
    return buildAllTaxonomyTrees(activeSubjects, content.kps, kpStats, questionPool);
  }, [content.subjects, content.kpsBySubject, content.kps, kpStats, questionPool]);

  const planCtx = useMemo<PlanContext>(
    () => ({
      questions,
      questionsById,
      kps: content.kps,
      kpsById: content.kpsById,
      questionCountByKp,
      cards: data.cards,
      kpStats,
      memoryStats,
      settings: data.settings,
      now: Date.now(),
    }),
    [
      questions,
      questionsById,
      questionCountByKp,
      data.cards,
      kpStats,
      memoryStats,
      data.settings,
      content,
    ],
  );

  const startSession = useCallback(
    (mode: SessionMode, config: SessionConfig): boolean => {
      const built = buildSession(mode, config, planCtx, data);
      if (!built) return false;
      const session = createSession(
        mode,
        built.config,
        built.questions.map((q) => q.id),
      );
      update((current) => setSession(current, session));
      navigate('/session');
      return true;
    },
    [planCtx, data, update],
  );

  const startQueue = useCallback(
    (label: string, qids: string[], mode: SessionMode = 'random'): boolean => {
      const valid = qids.filter((id) => questionsById.has(id));
      if (valid.length === 0) return false;
      const session = createSession(
        mode,
        { label, count: valid.length, reveal: 'immediate' },
        valid,
      );
      update((current) => setSession(current, session));
      navigate('/session');
      return true;
    },
    [questionsById, update],
  );

  const startDrillQueue = useCallback(
    (label: string, qids: string[], drillMeta?: DrillFilterMeta): boolean => {
      const valid = qids.filter((id) => questionsById.has(id));
      if (valid.length === 0) return false;
      const session = createSession(
        'drill',
        { label, count: valid.length, reveal: 'immediate', drillMeta },
        valid,
      );
      update((current) => setSession(current, session));
      navigate('/session');
      return true;
    },
    [questionsById, update],
  );

  useEffect(() => {
    const theme = data.settings.theme;
    let timer: number | undefined;

    const apply = () => {
      const resolved = resolveTheme(theme);
      setResolvedTheme(resolved);
      document.documentElement.dataset.theme = resolved;
      document.documentElement.style.backgroundColor = '';
      if (!dataRef.current.settings.customTheme?.enabled) {
        document
          .querySelector('meta[name="theme-color"]')
          ?.setAttribute('content', resolved === 'light' ? '#F6F4EE' : '#0A0D14');
      }
    };

    const scheduleNext = () => {
      window.clearTimeout(timer);
      if (theme !== 'auto') return;
      timer = window.setTimeout(() => {
        apply();
        scheduleNext();
      }, msUntilNextThemeSwitch());
    };

    apply();
    scheduleNext();

    if (theme === 'auto') {
      const onResume = () => {
        if (document.visibilityState === 'hidden') return;
        apply();
        scheduleNext();
      };
      document.addEventListener('visibilitychange', onResume);
      window.addEventListener('focus', onResume);
      return () => {
        window.clearTimeout(timer);
        document.removeEventListener('visibilitychange', onResume);
        window.removeEventListener('focus', onResume);
      };
    }
    return () => window.clearTimeout(timer);
  }, [data.settings.theme]);

  useEffect(() => {
    document.documentElement.dataset.font = data.settings.fontSize;
  }, [data.settings.fontSize]);

  useEffect(() => {
    document.documentElement.dataset.scene = data.settings.observatoryScene || 'planet_orbit';
  }, [data.settings.observatoryScene]);

  useEffect(() => {
    applyCustomThemeToDocument(resolvedTheme, data.settings.customTheme);
  }, [resolvedTheme, data.settings.customTheme]);

  const value: AppContextValue = {
    data,
    resolvedTheme,
    content,
    questions,
    questionsById,
    questionPool,
    taxonomyIndex,
    taxonomyTrees,
    kpStats,
    planCtx,
    update,
    startSession,
    startQueue,
    startDrillQueue,
    toast,
    sync,
    syncNow,
    logout: logoutAndClearSync,
  };

  return (
    <AppContext.Provider value={value}>
      {children}
      {toastMsg && (
        <div className="toast" role="status">
          <span className="toast-dot" aria-hidden="true" />
          <span>{toastMsg}</span>
        </div>
      )}
    </AppContext.Provider>
  );
}
