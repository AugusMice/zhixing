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
  DrillFilterMeta,
  KpStat,
  Question,
  SessionConfig,
  SessionMode,
} from '../types';
import { navigate } from '../lib/router';
import { msUntilNextThemeSwitch, resolveTheme, type ResolvedTheme } from '../lib/theme';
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
    <div className="splash">
      <div className="splash-mark">
        <span className="splash-star" />
        <span className="splash-ring" />
      </div>
      <h1>知星</h1>
      <p>正在展开星图…</p>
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
      document
        .querySelector('meta[name="theme-color"]')
        ?.setAttribute('content', resolved === 'light' ? '#F6F4EE' : '#0A0D14');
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
          {toastMsg}
        </div>
      )}
    </AppContext.Provider>
  );
}
