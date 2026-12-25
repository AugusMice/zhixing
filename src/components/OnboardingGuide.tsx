import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from 'react';
import { useApp } from '../state/AppState';
import { updateSettings } from '../engine/store';
import { CREW, CREW_BY_ID, crewAsset } from '../data/crew';
import { navigate } from '../lib/router';
import {
  ONBOARDING_EXAM_PRESETS,
  ONBOARDING_MILESTONES,
  ONBOARDING_OPEN_EVENT,
  ONBOARDING_PACE_OPTIONS,
  ONBOARDING_PAGE_GUIDES,
  ONBOARDING_SHORTCUTS,
  ONBOARDING_VERSION,
  createInitialOnboarding,
  getOnboardingProgress,
  markMilestoneCompleted,
  markPageDismissed,
  normalizeOnboarding,
  resolveOnboardingPageKey,
  shouldAutoShowWelcome,
  shouldShowPageHint,
  type OnboardingOpenAction,
  type OnboardingSpotlightStep,
} from '../lib/onboarding';
import type { ExamPresetId, OnboardingPageKey } from '../types';
import { Icon } from './Icon';

interface SpotlightRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

type GuideMode = 'idle' | 'welcome' | 'hub' | 'tour';

function isElementVisible(el: Element | null): el is HTMLElement {
  if (!(el instanceof HTMLElement)) return false;
  const style = window.getComputedStyle(el);
  if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') {
    return false;
  }
  const rect = el.getBoundingClientRect();
  return rect.width >= 12 && rect.height >= 12;
}

function findSpotlightTarget(step: OnboardingSpotlightStep): HTMLElement | null {
  const candidates = [step.selector, ...(step.fallbackSelectors ?? [])];
  for (const sel of candidates) {
    try {
      const nodes = document.querySelectorAll(sel);
      for (const node of nodes) {
        if (isElementVisible(node)) return node;
      }
    } catch {
      // ignore invalid selector
    }
  }
  return null;
}

function computePopoverStyle(
  rect: SpotlightRect | null,
  placement: OnboardingSpotlightStep['placement'],
  cardWidth: number,
  cardHeight: number,
): CSSProperties {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const margin = 14;
  const topSafe = 68;
  const w = Math.min(cardWidth, vw - margin * 2);

  if (!rect || placement === 'center') {
    return {
      width: `${w}px`,
      left: `${Math.round((vw - w) / 2)}px`,
      top: `${Math.max(topSafe, Math.round((vh - cardHeight) / 2))}px`,
    };
  }

  // Mobile / narrow screens: anchor cleanly away from target vertically
  if (vw < 720) {
    const targetCenterY = rect.top + rect.height / 2;
    const placeTop = targetCenterY > vh * 0.54;
    return {
      width: `${w}px`,
      left: `${Math.round((vw - w) / 2)}px`,
      ...(placeTop
        ? { top: `${topSafe}px` }
        : { bottom: `${Math.max(margin, 18)}px` }),
    };
  }

  const gap = 16;
  const clampX = (x: number) => Math.max(margin, Math.min(vw - w - margin, x));
  const clampY = (y: number) => Math.max(topSafe, Math.min(vh - cardHeight - margin, y));

  const tryPlace = (dir: 'top' | 'bottom' | 'left' | 'right'): { left: number; top: number; fits: boolean } => {
    if (dir === 'left') {
      const left = rect.left - gap - w;
      const top = clampY(rect.top + rect.height / 2 - cardHeight / 2);
      return { left: clampX(left), top, fits: left >= margin };
    }
    if (dir === 'right') {
      const left = rect.left + rect.width + gap;
      const top = clampY(rect.top + rect.height / 2 - cardHeight / 2);
      return { left: clampX(left), top, fits: left + w <= vw - margin };
    }
    if (dir === 'top') {
      const top = rect.top - gap - cardHeight;
      const left = clampX(rect.left + rect.width / 2 - w / 2);
      return { left, top: clampY(top), fits: top >= topSafe };
    }
    const top = rect.top + rect.height + gap;
    const left = clampX(rect.left + rect.width / 2 - w / 2);
    return { left, top: clampY(top), fits: top + cardHeight <= vh - margin };
  };

  const preferred = placement ?? 'bottom';
  const order: Array<'top' | 'bottom' | 'left' | 'right'> =
    preferred === 'left'
      ? ['left', 'bottom', 'top', 'right']
      : preferred === 'right'
        ? ['right', 'bottom', 'top', 'left']
        : preferred === 'top'
          ? ['top', 'bottom', 'left', 'right']
          : ['bottom', 'top', 'right', 'left'];

  for (const dir of order) {
    const res = tryPlace(dir);
    if (res.fits) {
      return { width: `${w}px`, left: `${Math.round(res.left)}px`, top: `${Math.round(res.top)}px` };
    }
  }

  const fallback = tryPlace(order[0]);
  return {
    width: `${w}px`,
    left: `${Math.round(fallback.left)}px`,
    top: `${Math.round(fallback.top)}px`,
  };
}

export function OnboardingGuide({
  path,
  ready,
}: {
  path: string;
  ready: boolean;
}) {
  const { data, update, toast } = useApp();
  const [mode, setMode] = useState<GuideMode>('idle');
  const [tourPageKey, setTourPageKey] = useState<OnboardingPageKey | null>(null);
  const [stepIndex, setStepIndex] = useState(0);
  const [spotlightRect, setSpotlightRect] = useState<SpotlightRect | null>(null);
  const [pendingTourPage, setPendingTourPage] = useState<OnboardingPageKey | null>(null);
  const [showShortcuts, setShowShortcuts] = useState(false);

  // Welcome setup local draft state
  const [draftPreset, setDraftPreset] = useState<ExamPresetId>(
    data.settings.examPreset ?? 'phys_chem_pol',
  );
  const [draftExamLabel, setDraftExamLabel] = useState(
    data.settings.examTargetLabel ?? '一诊',
  );
  const [draftExamDate, setDraftExamDate] = useState(
    data.settings.examTargetDate ?? '',
  );
  const [draftPace, setDraftPace] = useState<'light' | 'standard' | 'sprint'>(() => {
    if (data.settings.dailyNew <= 6) return 'light';
    if (data.settings.dailyNew >= 18) return 'sprint';
    return 'standard';
  });
  const [draftCrewId, setDraftCrewId] = useState(
    data.settings.activeCrewId ?? 'math',
  );

  const autoWelcomeCheckedRef = useRef(false);
  const cardRef = useRef<HTMLDivElement | null>(null);
  const [cardSize, setCardSize] = useState({ width: 348, height: 220 });

  const currentPageKey = useMemo(() => resolveOnboardingPageKey(path), [path]);
  const currentPageGuide = currentPageKey ? ONBOARDING_PAGE_GUIDES[currentPageKey] : null;
  const progress = useMemo(() => getOnboardingProgress(data), [data]);
  const activeCrew = useMemo(
    () => CREW_BY_ID.get(data.settings.activeCrewId ?? 'math') ?? CREW[0],
    [data.settings.activeCrewId],
  );
  const draftCrew = useMemo(
    () => CREW_BY_ID.get(draftCrewId) ?? CREW[0],
    [draftCrewId],
  );

  const syncDraftFromSettings = useCallback(() => {
    setDraftPreset(data.settings.examPreset ?? 'phys_chem_pol');
    setDraftExamLabel(data.settings.examTargetLabel ?? '一诊');
    setDraftExamDate(data.settings.examTargetDate ?? '');
    setDraftPace(
      data.settings.dailyNew <= 6
        ? 'light'
        : data.settings.dailyNew >= 18
          ? 'sprint'
          : 'standard',
    );
    setDraftCrewId(data.settings.activeCrewId ?? 'math');
  }, [data.settings]);

  // 首次进入首页且无学习记录时，等启动遮罩收起后自动展示 20 秒极轻建档卡
  useEffect(() => {
    if (!ready || path !== '/' || autoWelcomeCheckedRef.current) return;
    autoWelcomeCheckedRef.current = true;
    if (shouldAutoShowWelcome(data)) {
      syncDraftFromSettings();
      const timer = window.setTimeout(() => {
        setMode((curr) => (curr === 'idle' ? 'welcome' : curr));
      }, 260);
      return () => window.clearTimeout(timer);
    }
  }, [ready, path, data, syncDraftFromSettings]);

  // 全部里程碑完成时自动落盘 completedAt（便于角标自动收起并同步）
  useEffect(() => {
    if (!progress.allDone) return;
    if (data.settings.onboarding?.completedAt) return;
    if (!data.settings.onboarding) return;
    update((d) =>
      updateSettings(d, {
        onboarding: {
          ...normalizeOnboarding(d.settings.onboarding),
          completedAt: Date.now(),
        },
      }),
    );
  }, [progress.allDone, data.settings.onboarding, update]);

  const startTourForPage = useCallback(
    (pageKey: OnboardingPageKey) => {
      const guide = ONBOARDING_PAGE_GUIDES[pageKey];
      if (!guide || guide.steps.length === 0) return;
      if (path !== guide.route) {
        setMode('idle');
        setPendingTourPage(pageKey);
        navigate(guide.route);
        return;
      }
      setPendingTourPage(null);
      setTourPageKey(pageKey);
      setStepIndex(0);
      setSpotlightRect(null);
      setMode('tour');
    },
    [path],
  );

  // 跨页跳转完成后自动启动目标页的聚光灯微导览
  useEffect(() => {
    if (!pendingTourPage) return;
    const targetGuide = ONBOARDING_PAGE_GUIDES[pendingTourPage];
    if (!targetGuide || path !== targetGuide.route) return;
    const timer = window.setTimeout(() => {
      setTourPageKey(pendingTourPage);
      setStepIndex(0);
      setSpotlightRect(null);
      setMode('tour');
      setPendingTourPage(null);
    }, 240);
    return () => window.clearTimeout(timer);
  }, [pendingTourPage, path]);

  // 监听全局唤起事件（顶栏「?」按钮、设置页重播入口等）
  useEffect(() => {
    const onOpen = (e: Event) => {
      const action = (e as CustomEvent<OnboardingOpenAction>).detail;
      if (!action) return;
      if (action.type === 'hub') {
        setMode((curr) => (curr === 'hub' ? 'idle' : 'hub'));
        return;
      }
      if (action.type === 'welcome') {
        syncDraftFromSettings();
        setMode('welcome');
        return;
      }
      if (action.type === 'page-tour') {
        const key = action.pageKey ?? resolveOnboardingPageKey(path) ?? 'home';
        startTourForPage(key);
        return;
      }
      if (action.type === 'reset') {
        update((d) =>
          updateSettings(d, {
            onboarding: createInitialOnboarding(),
          }),
        );
        syncDraftFromSettings();
        if (path !== '/') navigate('/');
        setMode('welcome');
        toast('已重置新手启航进度与分页提示');
      }
    };
    window.addEventListener(ONBOARDING_OPEN_EVENT, onOpen);
    return () => window.removeEventListener(ONBOARDING_OPEN_EVENT, onOpen);
  }, [path, startTourForPage, syncDraftFromSettings, toast, update]);

  const activeTourGuide = tourPageKey ? ONBOARDING_PAGE_GUIDES[tourPageKey] : null;
  const activeStep = activeTourGuide?.steps[stepIndex] ?? null;

  // 若用户手动切走路由，自动收起当前聚光灯避免元素错位
  useEffect(() => {
    if (mode !== 'tour' || !activeTourGuide) return;
    if (path !== activeTourGuide.route) {
      setMode('idle');
      setTourPageKey(null);
      setSpotlightRect(null);
    }
  }, [mode, activeTourGuide, path]);

  // 测量并持续追踪聚光灯目标区域
  useEffect(() => {
    if (mode !== 'tour' || !activeStep) {
      setSpotlightRect(null);
      return;
    }

    let alive = true;
    let scrolled = false;
    let pollCount = 0;
    let rafId = 0;
    let settleTimer: number | undefined;
    let pollTimer: number | undefined;

    const pad = 8;
    const measure = () => {
      if (!alive) return false;
      const target = findSpotlightTarget(activeStep);
      if (!target) {
        setSpotlightRect(null);
        return false;
      }
      if (!scrolled) {
        scrolled = true;
        const r = target.getBoundingClientRect();
        const inView = r.top >= 74 && r.bottom <= window.innerHeight - 24;
        if (!inView) {
          target.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });
        }
      }
      const r = target.getBoundingClientRect();
      setSpotlightRect({
        left: Math.max(4, r.left - pad),
        top: Math.max(4, r.top - pad),
        width: Math.min(window.innerWidth - 8, r.width + pad * 2),
        height: Math.min(window.innerHeight - 8, r.height + pad * 2),
      });
      return true;
    };

    const scheduleMeasure = () => {
      cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        measure();
      });
    };

    const poll = () => {
      if (!alive) return;
      const found = measure();
      pollCount += 1;
      if (!found && pollCount < 14) {
        pollTimer = window.setTimeout(poll, 110);
      } else if (found) {
        // 等待 smooth scroll 与懒加载排版稳定
        settleTimer = window.setTimeout(() => {
          measure();
        }, 360);
      }
    };

    poll();
    window.addEventListener('resize', scheduleMeasure);
    window.addEventListener('scroll', scheduleMeasure, true);
    return () => {
      alive = false;
      cancelAnimationFrame(rafId);
      window.clearTimeout(pollTimer);
      window.clearTimeout(settleTimer);
      window.removeEventListener('resize', scheduleMeasure);
      window.removeEventListener('scroll', scheduleMeasure, true);
    };
  }, [mode, activeStep]);

  // 记录引导卡实际尺寸以精确防越界
  useEffect(() => {
    if (mode !== 'tour' || !cardRef.current) return;
    const rect = cardRef.current.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      setCardSize({ width: rect.width, height: rect.height });
    }
  }, [mode, stepIndex, tourPageKey]);

  const dismissPageHint = useCallback(
    (pageKey: OnboardingPageKey, silent = false) => {
      const guide = ONBOARDING_PAGE_GUIDES[pageKey];
      const beforeDone = progress.completedSet;
      update((d) =>
        updateSettings(d, {
          onboarding: markPageDismissed(d.settings.onboarding, pageKey),
        }),
      );
      if (!silent && guide?.milestoneId && !beforeDone.has(guide.milestoneId)) {
        const m = ONBOARDING_MILESTONES.find((item) => item.id === guide.milestoneId);
        if (m) toast(`启航里程碑已完成：${m.title}`);
      }
    },
    [progress.completedSet, toast, update],
  );

  const finishTour = useCallback(() => {
    if (tourPageKey) {
      dismissPageHint(tourPageKey, false);
    }
    setMode('idle');
    setTourPageKey(null);
    setSpotlightRect(null);
  }, [dismissPageHint, tourPageKey]);

  // 键盘操作支持
  useEffect(() => {
    if (mode === 'idle') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        if (mode === 'welcome') {
          update((d) =>
            updateSettings(d, {
              onboarding: {
                ...normalizeOnboarding(d.settings.onboarding),
                welcomeDone: true,
              },
            }),
          );
        }
        setMode('idle');
        setTourPageKey(null);
        return;
      }
      if (mode === 'tour' && activeTourGuide) {
        if (e.key === 'ArrowRight') {
          e.preventDefault();
          if (stepIndex + 1 < activeTourGuide.steps.length) {
            setStepIndex((i) => i + 1);
          } else {
            finishTour();
          }
        } else if (e.key === 'ArrowLeft' && stepIndex > 0) {
          e.preventDefault();
          setStepIndex((i) => i - 1);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mode, activeTourGuide, stepIndex, finishTour, update]);

  const handleSaveWelcome = () => {
    const presetObj =
      ONBOARDING_EXAM_PRESETS.find((p) => p.id === draftPreset) ?? ONBOARDING_EXAM_PRESETS[0];
    const paceObj =
      ONBOARDING_PACE_OPTIONS.find((p) => p.id === draftPace) ?? ONBOARDING_PACE_OPTIONS[1];
    const cleanLabel = draftExamLabel.trim() || '一诊';

    update((d) => {
      const nextOb = markMilestoneCompleted(
        {
          ...normalizeOnboarding(d.settings.onboarding),
          version: ONBOARDING_VERSION,
          welcomeDone: true,
        },
        'profile',
      );
      return updateSettings(d, {
        examPreset: presetObj.id,
        selectedSubjects: [...presetObj.selectedSubjects],
        examSubjects: [...presetObj.examSubjects],
        examTargetLabel: cleanLabel,
        examTargetDate: draftExamDate,
        showCountdown: true,
        dailyNew: paceObj.dailyNew,
        dailyReview: paceObj.dailyReview,
        activeCrewId: draftCrewId,
        onboarding: nextOb,
      });
    });

    setMode('idle');
    toast('备考档案已就绪！随时可点右上角「?」打开启航清单或本页导览');
  };

  const handleSkipWelcome = () => {
    update((d) =>
      updateSettings(d, {
        onboarding: {
          ...normalizeOnboarding(d.settings.onboarding),
          version: ONBOARDING_VERSION,
          welcomeDone: true,
        },
      }),
    );
    setMode('idle');
    toast('已跳过建档，随时可点右上角「?」查看新手启航清单');
  };

  const handleResetPageHints = () => {
    update((d) => {
      const cur = normalizeOnboarding(d.settings.onboarding);
      return updateSettings(d, {
        onboarding: {
          ...cur,
          dismissedPages: [],
        },
      });
    });
    toast('已重置各页面首次微提示，再次进入时将重新提醒');
  };

  const showContextualBanner =
    ready && mode === 'idle' && shouldShowPageHint(data, path) && currentPageGuide != null;

  const popoverStyle = useMemo(
    () =>
      mode === 'tour' && activeStep
        ? computePopoverStyle(spotlightRect, activeStep.placement, cardSize.width, cardSize.height)
        : undefined,
    [mode, activeStep, spotlightRect, cardSize.width, cardSize.height],
  );

  return (
    <>
      {/* 1. 首次进入 20 秒极轻建档卡 */}
      {mode === 'welcome' && (
        <div
          className="ob-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="ob-welcome-title"
        >
          <div className="ob-welcome">
            <div className="ob-welcome-head">
              <div className="ob-welcome-avatar" style={{ ['--crew-color' as string]: draftCrew.color }}>
                <img src={crewAsset(draftCrew, 'chibi_idle')} alt={draftCrew.name} draggable={false} />
              </div>
              <div className="ob-welcome-copy">
                <span className="ob-eyebrow mono">ZHISTAR · 首次启航</span>
                <h2 id="ob-welcome-title">欢迎来到知星</h2>
                <p>
                  花 20 秒设好你的备考参数即可开刷；其余功能会在你用到对应页面时轻巧提示，绝不一口气灌输。
                </p>
              </div>
              <button
                type="button"
                className="ob-icon-close"
                onClick={handleSkipWelcome}
                aria-label="关闭欢迎建档"
              >
                <Icon name="close" size={16} />
              </button>
            </div>

            <div className="ob-welcome-body">
              {/* 选科组合 */}
              <div className="ob-field">
                <div className="ob-field-head">
                  <span className="ob-field-label">1. 选择备考选科</span>
                  <span className="ob-field-hint">后续可在设置里细调单科</span>
                </div>
                <div className="ob-choice-grid ob-choice-grid--3">
                  {ONBOARDING_EXAM_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      className={`ob-choice-card ${draftPreset === preset.id ? 'is-active' : ''}`}
                      onClick={() => setDraftPreset(preset.id)}
                    >
                      <strong>{preset.label}</strong>
                      <span>{preset.desc}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* 倒计时 */}
              <div className="ob-field">
                <div className="ob-field-head">
                  <span className="ob-field-label">2. 目标考试倒计时（可选）</span>
                  <span className="ob-field-hint">显示在首页左上角提醒进度</span>
                </div>
                <div className="ob-inline-inputs">
                  <input
                    type="text"
                    className="ob-input ob-input--label"
                    value={draftExamLabel}
                    maxLength={14}
                    placeholder="如：一诊 / 高考"
                    aria-label="目标考试名称"
                    onChange={(e) => setDraftExamLabel(e.target.value)}
                  />
                  <input
                    type="date"
                    className="ob-input ob-input--date"
                    value={draftExamDate}
                    aria-label="目标考试日期"
                    onChange={(e) => setDraftExamDate(e.target.value)}
                  />
                </div>
              </div>

              {/* 每日节奏 */}
              <div className="ob-field">
                <div className="ob-field-head">
                  <span className="ob-field-label">3. 每日刷题节奏</span>
                  <span className="ob-field-hint">系统每天按记忆曲线自动配题</span>
                </div>
                <div className="ob-choice-grid ob-choice-grid--3">
                  {ONBOARDING_PACE_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      className={`ob-choice-card ${draftPace === opt.id ? 'is-active' : ''}`}
                      onClick={() => setDraftPace(opt.id)}
                    >
                      <strong>{opt.label}</strong>
                      <span>{opt.desc}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* 陪伴测算官 */}
              <div className="ob-field">
                <div className="ob-field-head">
                  <span className="ob-field-label">4. 选择主页值守测算官</span>
                  <span className="ob-field-hint">{draftCrew.title} · {draftCrew.trait}</span>
                </div>
                <div className="ob-crew-row" role="radiogroup" aria-label="选择值守角色">
                  {CREW.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      role="radio"
                      aria-checked={draftCrewId === c.id}
                      className={`ob-crew-chip ${draftCrewId === c.id ? 'is-active' : ''}`}
                      style={{ ['--crew-color' as string]: c.color }}
                      onClick={() => setDraftCrewId(c.id)}
                    >
                      <span className="ob-crew-dot" aria-hidden="true" />
                      <span>{c.name}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <footer className="ob-welcome-foot">
              <button type="button" className="ob-btn ob-btn--ghost" onClick={handleSkipWelcome}>
                先逛逛，稍后再设
              </button>
              <button type="button" className="ob-btn ob-btn--primary" onClick={handleSaveWelcome}>
                <Icon name="sparkles" size={14} filled />
                <span>保存并开启备考</span>
              </button>
            </footer>
          </div>
        </div>
      )}

      {/* 2. 持久教程中心 & 备考启航清单抽屉 */}
      {mode === 'hub' && (
        <div
          className="ob-hub-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="ob-hub-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setMode('idle');
          }}
        >
          <aside className="ob-hub">
            <header className="ob-hub-head">
              <div className="ob-hub-title-wrap">
                <span className="ob-eyebrow mono">PERSISTENT GUIDE · 随时可查</span>
                <h2 id="ob-hub-title">知星备考启航手册</h2>
              </div>
              <button
                type="button"
                className="ob-icon-close"
                onClick={() => setMode('idle')}
                aria-label="收起启航手册"
              >
                <Icon name="close" size={16} />
              </button>
            </header>

            <div className="ob-hub-body">
              {/* 当前页面速览 & 一键聚光灯重播 */}
              {currentPageGuide && (
                <section className="ob-hub-current" aria-label="当前页面导览">
                  <div className="ob-hub-current-head">
                    <span className="ob-page-pill mono">{currentPageGuide.badge}</span>
                    <strong>当前页：{currentPageGuide.title}</strong>
                  </div>
                  <p>{currentPageGuide.bannerTip}</p>
                  <button
                    type="button"
                    className="ob-btn ob-btn--primary ob-btn--sm"
                    onClick={() => startTourForPage(currentPageGuide.pageKey)}
                  >
                    <Icon name="compass" size={14} />
                    <span>聚光灯带我看本页（{currentPageGuide.steps.length} 步）</span>
                  </button>
                </section>
              )}

              {/* 持久备考启航清单 */}
              <section className="ob-hub-checklist" aria-label="备考启航清单">
                <div className="ob-hub-sec-head">
                  <div>
                    <h3>备考启航清单</h3>
                    <span className="ob-hub-sec-sub">
                      按自己的节奏分几天完成，真实学习行为会自动打勾
                    </span>
                  </div>
                  <span className="ob-progress-pill mono">
                    {progress.completed} / {progress.total}
                  </span>
                </div>

                <div
                  className="ob-progress-track"
                  role="progressbar"
                  aria-valuenow={progress.percent}
                  aria-valuemin={0}
                  aria-valuemax={100}
                >
                  <i style={{ width: `${progress.percent}%` }} />
                </div>

                <div className="ob-milestone-list">
                  {ONBOARDING_MILESTONES.map((item) => {
                    const done = progress.completedSet.has(item.id);
                    return (
                      <div
                        key={item.id}
                        className={`ob-milestone ${done ? 'is-done' : ''}`}
                      >
                        <span className="ob-milestone-check" aria-hidden="true">
                          {done ? <Icon name="check" size={13} /> : <span className="mono">{item.order}</span>}
                        </span>
                        <div className="ob-milestone-copy">
                          <div className="ob-milestone-title-row">
                            <strong>{item.title}</strong>
                            {done && <span className="ob-done-tag">已完成</span>}
                          </div>
                          <p>{item.desc}</p>
                          <span className="ob-milestone-hint">{item.autoRuleHint}</span>
                        </div>
                        <button
                          type="button"
                          className="ob-milestone-go"
                          onClick={() => {
                            if (item.id === 'profile') {
                              syncDraftFromSettings();
                              setMode('welcome');
                              return;
                            }
                            startTourForPage(item.pageKey);
                          }}
                        >
                          <span>{done ? '重看' : item.actionLabel}</span>
                          <Icon name="chevron-right" size={13} />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </section>

              {/* 快捷操作速查 */}
              <section className="ob-hub-shortcuts" aria-label="常用快捷键">
                <button
                  type="button"
                  className="ob-shortcuts-toggle"
                  aria-expanded={showShortcuts}
                  onClick={() => setShowShortcuts((v) => !v)}
                >
                  <span>常用快捷键速查</span>
                  <Icon name={showShortcuts ? 'chevron-up' : 'chevron-down'} size={14} />
                </button>
                {showShortcuts && (
                  <div className="ob-shortcuts-grid">
                    {ONBOARDING_SHORTCUTS.map((sc) => (
                      <div key={sc.keys} className="ob-shortcut-row">
                        <kbd className="mono">{sc.keys}</kbd>
                        <span className="ob-shortcut-label">{sc.label}</span>
                        <small>{sc.scope}</small>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>

            <footer className="ob-hub-foot">
              <button
                type="button"
                className="ob-link-action"
                onClick={() => {
                  syncDraftFromSettings();
                  setMode('welcome');
                }}
              >
                修改备考建档
              </button>
              <button
                type="button"
                className="ob-link-action"
                onClick={handleResetPageHints}
              >
                重新启用各页首次提示
              </button>
            </footer>
          </aside>
        </div>
      )}

      {/* 3. 分页首次微提示（非阻塞轻胶囊：仅首次进入各核心页时浮出） */}
      {showContextualBanner && currentPageGuide && (
        <div
          className={`ob-page-hint-wrap ${path === '/session' ? 'is-session' : ''}`}
          role="region"
          aria-label={`${currentPageGuide.title}新手微提示`}
        >
          <div
            className="ob-page-hint"
            style={{ ['--crew-color' as string]: activeCrew.color }}
          >
            <div className="ob-page-hint-main">
              <div className="ob-page-hint-head">
                <span className="ob-page-hint-dot" aria-hidden="true" />
                <span className="ob-page-pill mono">{currentPageGuide.badge}</span>
                <strong>{currentPageGuide.title} · 首次来访</strong>
              </div>
              <p className="ob-page-hint-text">{currentPageGuide.bannerTip}</p>
            </div>
            <div className="ob-page-hint-actions">
              <button
                type="button"
                className="ob-btn ob-btn--primary ob-btn--xs"
                onClick={() => startTourForPage(currentPageGuide.pageKey)}
              >
                带我看一眼
              </button>
              <button
                type="button"
                className="ob-btn ob-btn--ghost ob-btn--xs"
                onClick={() => dismissPageHint(currentPageGuide.pageKey, false)}
              >
                知道了
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 4. 单页精简聚光灯导览（每次仅 1–3 步，不信息过载） */}
      {mode === 'tour' && activeTourGuide && activeStep && (
        <div
          className="ob-tour-layer"
          role="dialog"
          aria-modal="true"
          aria-labelledby="ob-tour-title"
        >
          {/* SVG 镂空遮罩 */}
          <svg className="ob-tour-mask" aria-hidden="true">
            <defs>
              <mask id="ob-spotlight-mask">
                <rect x="0" y="0" width="100%" height="100%" fill="white" />
                {spotlightRect && (
                  <rect
                    x={spotlightRect.left}
                    y={spotlightRect.top}
                    width={spotlightRect.width}
                    height={spotlightRect.height}
                    rx={14}
                    ry={14}
                    fill="black"
                  />
                )}
              </mask>
            </defs>
            <rect
              x="0"
              y="0"
              width="100%"
              height="100%"
              className="ob-tour-scrim"
              mask="url(#ob-spotlight-mask)"
              onClick={finishTour}
            />
          </svg>

          {/* 聚光灯外框 */}
          {spotlightRect && (
            <div
              className="ob-tour-ring"
              aria-hidden="true"
              style={{
                left: `${spotlightRect.left}px`,
                top: `${spotlightRect.top}px`,
                width: `${spotlightRect.width}px`,
                height: `${spotlightRect.height}px`,
                ['--crew-color' as string]: activeCrew.color,
              }}
            />
          )}

          {/* 磨砂微立体说明气泡 */}
          <div
            ref={cardRef}
            className="ob-tour-card"
            style={{
              ...popoverStyle,
              ['--crew-color' as string]: activeCrew.color,
            }}
          >
            <div className="ob-tour-card-head">
              <span className="ob-page-pill mono">
                {activeTourGuide.badge} · {stepIndex + 1}/{activeTourGuide.steps.length}
              </span>
              <span className="ob-tour-speaker">{activeCrew.name} 导览</span>
              <button
                type="button"
                className="ob-icon-close ob-icon-close--sm"
                onClick={finishTour}
                aria-label="结束导览"
              >
                <Icon name="close" size={14} />
              </button>
            </div>

            <h3 id="ob-tour-title" className="ob-tour-title">
              {activeStep.title}
            </h3>
            <p className="ob-tour-body">{activeStep.body}</p>
            {activeStep.tip && (
              <p className="ob-tour-tip">
                <Icon name="sparkles" size={12} />
                <span>{activeStep.tip}</span>
              </p>
            )}

            <div className="ob-tour-foot">
              <div className="ob-tour-dots" aria-hidden="true">
                {activeTourGuide.steps.map((s, idx) => (
                  <i key={s.id} className={idx === stepIndex ? 'is-on' : ''} />
                ))}
              </div>
              <div className="ob-tour-btns">
                {stepIndex > 0 ? (
                  <button
                    type="button"
                    className="ob-btn ob-btn--ghost ob-btn--xs"
                    onClick={() => setStepIndex((i) => Math.max(0, i - 1))}
                  >
                    上一步
                  </button>
                ) : (
                  <button
                    type="button"
                    className="ob-btn ob-btn--ghost ob-btn--xs"
                    onClick={() => {
                      setMode('hub');
                      setTourPageKey(null);
                    }}
                  >
                    启航清单
                  </button>
                )}

                {stepIndex + 1 < activeTourGuide.steps.length ? (
                  <button
                    type="button"
                    className="ob-btn ob-btn--primary ob-btn--xs"
                    onClick={() => setStepIndex((i) => i + 1)}
                  >
                    下一步
                  </button>
                ) : (
                  <button
                    type="button"
                    className="ob-btn ob-btn--primary ob-btn--xs"
                    onClick={finishTour}
                  >
                    知道了
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
