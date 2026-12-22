import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { useApp } from '../state/AppState';
import { computeSubjectMastery, weakKps } from '../engine/mastery';
import { computeKpMemoryStats } from '../engine/kpMemory';
import { computeStreak, history } from '../engine/stats';
import { computeCivilization } from '../engine/game';
import { planDaily } from '../engine/planner';
import { progressOf } from '../engine/session';
import { updateSettings } from '../engine/store';
import { topUpgrades } from '../engine/advisor';
import { playAudioCue, playWarpSlipCue } from '../engine/audio';
import { PAPERS } from '../papers/index';
import {
  dateKey,
  greeting,
  pad2,
  pct,
  percent,
  weekdayCN,
} from '../lib/format';
import { navigate } from '../lib/router';
import { isDaytime } from '../lib/theme';
import { Icon, type IconName } from '../components/Icon';
import { MasteryBadge, Meter } from '../components/ui';
import { ObservatoryViewport } from '../components/ObservatoryViewport';
import {
  CREW,
  CREW_BY_ID,
  DEFAULT_WARP_ORIGIN,
  OBSERVATORY_SCENES,
  STAR,
  crewAsset,
  resolveWarpOrigin,
  type CrewMember,
  type ObservatoryScene,
  type WarpPresetId,
} from '../data/crew';
import type { ObservatoryWarpConfig } from '../types';
import '../styles-lobby-v3.css';

const WARP_PRESET_ITEMS: Array<{ id: Exclude<WarpPresetId, 'custom'>; label: string }> = [
  { id: 'screen_center', label: '屏幕中心' },
  { id: 'behind_crew', label: '角色身后' },
  { id: 'sky_center', label: '天穹中心' },
  { id: 'celestial_focus', label: '天体焦点' },
];

const WARP_SPIN_ITEMS: Array<{ key: string; label: string; value: number }> = [
  { key: 'ccw', label: '逆旋 ↺', value: -0.75 },
  { key: 'straight', label: '直跃', value: 0 },
  { key: 'cw', label: '顺旋 ↻', value: 0.75 },
];

function pickRandom<T>(arr: T[], seed: number): T {
  return arr[Math.floor(seed % arr.length)];
}

function useSpeech(member: CrewMember | null) {
  const [line, setLine] = useState<string>('');
  const [pose, setPose] = useState<'base' | 'pose_praise' | 'pose_guide' | 'pose_focus' | 'pose_rest'>('base');
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const seedRef = useRef(Math.floor(Math.random() * 1000));

  const speak = useCallback(
    (pool: string[], newPose: typeof pose) => {
      if (!member) return;
      const seed = ++seedRef.current;
      setLine(pickRandom(pool, seed));
      setPose(newPose);
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => {
        setPose('base');
        setLine('');
      }, 6000);
    },
    [member],
  );

  // Idle speech every 20–40 seconds
  useEffect(() => {
    if (!member) return;
    const interval = setInterval(
      () => {
        const seed = ++seedRef.current;
        setLine(pickRandom(member.idleLines, seed));
        setPose('base');
        if (timerRef.current) clearTimeout(timerRef.current);
        timerRef.current = setTimeout(() => setLine(''), 7000);
      },
      20000 + Math.random() * 20000,
    );
    return () => {
      clearInterval(interval);
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [member]);

  return { line, pose, speak };
}

export function Home({ active = true }: { active?: boolean }) {
  const {
    data,
    resolvedTheme,
    content,
    questions,
    questionPool,
    kpStats,
    planCtx,
    startSession,
    toast,
    update,
  } = useApp();

  const now = Date.now();
  const plan = planDaily(planCtx);
  const today = data.dailyLog[dateKey(now)];
  const todayCount = today?.count ?? 0;
  const streak = computeStreak(data.dailyLog, now);
  const civ = computeCivilization(data, questions, kpStats);
  const weak = weakKps(content.kps, kpStats, 5);
  const week = history(data, 7, now);
  const weekMax = Math.max(1, ...week.map((d) => d.entry?.count ?? 0));
  const weekTotal = week.reduce((s, d) => s + (d.entry?.count ?? 0), 0);

  const kpMemories = useMemo(
    () => computeKpMemoryStats(content.kps, questions, data.attempts, now),
    [content.kps, questions, data.attempts, now],
  );

  const entropyWarningCount = useMemo(() => {
    let count = 0;
    for (const mem of kpMemories.values()) {
      if (mem.evidenceCount > 0 && mem.retention != null && mem.retention < 0.6) count += 1;
    }
    return count;
  }, [kpMemories]);

  const kpProgress = useMemo(() => {
    let mastered = 0;
    let weakAll = 0;
    for (const kp of content.kps) {
      const m = kpStats.get(kp.id)?.mastery;
      if (m == null) continue;
      if (m >= 0.75) mastered += 1;
      else if (m < 0.65) weakAll += 1;
    }
    return {
      mastered,
      weakAll,
      total: content.kps.length,
    };
  }, [content.kps, kpStats]);

  const playablePoolCount = useMemo(() => {
    const playable = questionPool.items.filter((i) => i.playability !== 'skeleton-locked').length;
    return playable > 0 ? playable : questions.length;
  }, [questionPool.items, questions.length]);

  const dueBySubject = useMemo(() => {
    const map = new Map<string, number>();
    for (const card of Object.values(data.cards)) {
      if (card.due > now) continue;
      const q = content.questionsById.get(card.qid);
      if (!q) continue;
      map.set(q.subjectId, (map.get(q.subjectId) ?? 0) + 1);
    }
    return map;
  }, [data.cards, content.questionsById, now]);

  const activeSubjects = useMemo(
    () => content.subjects.filter((s) => (content.kpsBySubject.get(s.id)?.length ?? 0) > 0),
    [content.subjects, content.kpsBySubject],
  );

  const dailyDueTotal = plan.dueTotal + plan.fresh.length;
  const hasPlan = dailyDueTotal > 0;
  const wrongCount = Object.keys(data.wrong).length;
  const activeSession = data.session && !data.session.finishedAt ? data.session : null;
  const dailyGoal = Math.max(1, data.settings.dailyNew + data.settings.dailyReview);
  const dailyProgress = Math.min(1, todayCount / dailyGoal);
  const examDays = data.settings.examTargetDate
    ? Math.ceil(
        (new Date(`${data.settings.examTargetDate}T00:00:00`).getTime() -
          new Date(new Date(now).toDateString()).getTime()) /
          86400000,
      )
    : null;
  const priority = useMemo(
    () => topUpgrades(content.kps, kpStats, kpMemories, content.questionCountByKp, { limit: 1 })[0],
    [content.kps, content.questionCountByKp, kpStats, kpMemories],
  );

  const nowDate = new Date(now);
  const shortDate = `${pad2(nowDate.getMonth() + 1)}.${pad2(nowDate.getDate())}`;

  const startDaily = () => {
    const ok = startSession('daily', {
      label: '常务测算 · 今日序列',
      count: 0,
      reveal: 'immediate',
    });
    if (!ok) toast('今日暂无待测算序列，可前往学科星域自由校准');
  };

  const practiceKp = (kpId: string, name: string) => {
    const ok = startSession('kp', {
      label: name,
      kpId,
      count: 5,
      reveal: 'immediate',
    });
    if (!ok) toast('该知识点尚无录入题目');
  };

  const hour = nowDate.getHours();

  // — Observatory state —
  const scene: ObservatoryScene = data.settings.observatoryScene ?? 'planet_orbit';
  const currentSceneMeta = useMemo(
    () => OBSERVATORY_SCENES.find((s) => s.id === scene) ?? OBSERVATORY_SCENES[0],
    [scene],
  );
  const sceneLabel = currentSceneMeta.label;
  const resolvedWarp = useMemo(
    () => resolveWarpOrigin(data.settings.observatoryWarp, scene),
    [data.settings.observatoryWarp, scene],
  );
  const warpCenter = useMemo<[number, number]>(
    () => [resolvedWarp.x, resolvedWarp.y],
    [resolvedWarp.x, resolvedWarp.y],
  );
  const isDefaultWarp =
    resolvedWarp.preset === DEFAULT_WARP_ORIGIN.preset &&
    Math.abs(resolvedWarp.x - DEFAULT_WARP_ORIGIN.x) < 0.001 &&
    Math.abs(resolvedWarp.y - DEFAULT_WARP_ORIGIN.y) < 0.001 &&
    Math.abs(resolvedWarp.angle - DEFAULT_WARP_ORIGIN.angle) < 0.01 &&
    Math.abs(resolvedWarp.spin - DEFAULT_WARP_ORIGIN.spin) < 0.01;

  const activeCrewId = data.settings.activeCrewId ?? 'math';
  const activeCrew: CrewMember | null = CREW_BY_ID.get(activeCrewId) ?? null;
  const [showScenePicker, setShowScenePicker] = useState(false);
  const [showCrewPicker, setShowCrewPicker] = useState(false);
  const [uiHidden, setUiHidden] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [transitSeq, setTransitSeq] = useState(0);
  const [shaking, setShaking] = useState(false);
  const [isSceneTransitioning, setIsSceneTransitioning] = useState(false);
  const [isWarpReceding, setIsWarpReceding] = useState(false);
  const [isPreviewingWarp, setIsPreviewingWarp] = useState(false);
  const [lockedWarpCenter, setLockedWarpCenter] = useState<[number, number] | null>(null);
  const [isDraggingPad, setIsDraggingPad] = useState(false);
  const [isAdjustingAngle, setIsAdjustingAngle] = useState(false);
  const [isNodding, setIsNodding] = useState(false);
  const [warpNotice, setWarpNotice] = useState<{ label: string; hint: string; index: string } | null>(
    null,
  );
  const aimingWarp = showScenePicker && !isPreviewingWarp && (isDraggingPad || isAdjustingAngle);
  const warpPadRef = useRef<HTMLDivElement | null>(null);
  const isSceneTransitioningRef = useRef(false);
  const transitionTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const shakeDelayTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const shakeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const noticeShowTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const noticeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const recedeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const unlockTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const nodTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useLayoutEffect(() => {
    document.body.classList.toggle('obs-ui-hidden', uiHidden);
    window.dispatchEvent(new Event('obs:porthole-resize'));
    if (!uiHidden) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSceneTransitioningRef.current) setUiHidden(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.body.classList.remove('obs-ui-hidden');
      window.dispatchEvent(new Event('obs:porthole-resize'));
    };
  }, [uiHidden]);

  // 切离大厅时收起抽屉、下拉与跃迁读数，返回时保持干净首屏（组件常驻挂载，状态不会自动重置）
  useEffect(() => {
    if (active) return;
    setDrawerOpen(false);
    setShowScenePicker(false);
    setShowCrewPicker(false);
    setIsDraggingPad(false);
    setIsAdjustingAngle(false);
    setIsPreviewingWarp(false);
    if (noticeShowTimerRef.current) clearTimeout(noticeShowTimerRef.current);
    if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
    setWarpNotice(null);
  }, [active]);

  useEffect(() => {
    if (showScenePicker) return;
    setIsDraggingPad(false);
    setIsAdjustingAngle(false);
  }, [showScenePicker]);

  // 倾角滑块拖动时兜底监听全局指针释放，确保准星立即消隐
  useEffect(() => {
    if (!isAdjustingAngle) return;
    const release = () => setIsAdjustingAngle(false);
    window.addEventListener('pointerup', release);
    window.addEventListener('pointercancel', release);
    return () => {
      window.removeEventListener('pointerup', release);
      window.removeEventListener('pointercancel', release);
    };
  }, [isAdjustingAngle]);

  // 抽屉 ESC 收拢
  useEffect(() => {
    if (!drawerOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDrawerOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [drawerOpen]);

  // 点击外部收起场景 / 席位下拉
  useEffect(() => {
    if (!showScenePicker && !showCrewPicker) return;
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;
      if (!target.closest('.obs-scene-switcher')) setShowScenePicker(false);
      if (!target.closest('.lobby-crew-switch')) setShowCrewPicker(false);
    };
    window.addEventListener('pointerdown', onPointerDown);
    return () => window.removeEventListener('pointerdown', onPointerDown);
  }, [showScenePicker, showCrewPicker]);

  // Cleanup timers on unmount to prevent memory leaks
  useEffect(() => {
    return () => {
      if (transitionTimerRef.current) clearTimeout(transitionTimerRef.current);
      if (shakeDelayTimerRef.current) clearTimeout(shakeDelayTimerRef.current);
      if (shakeTimerRef.current) clearTimeout(shakeTimerRef.current);
      if (noticeShowTimerRef.current) clearTimeout(noticeShowTimerRef.current);
      if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
      if (recedeTimerRef.current) clearTimeout(recedeTimerRef.current);
      if (unlockTimerRef.current) clearTimeout(unlockTimerRef.current);
      if (nodTimerRef.current) clearTimeout(nodTimerRef.current);
    };
  }, []);

  const { line: speechLine, pose: speechPose, speak } = useSpeech(activeCrew);
  const [previousPose, setPreviousPose] = useState<typeof speechPose | null>(null);
  const poseRef = useRef(speechPose);
  useEffect(() => {
    setPreviousPose(poseRef.current);
    poseRef.current = speechPose;
    const timer = window.setTimeout(() => setPreviousPose(null), 280);
    return () => window.clearTimeout(timer);
  }, [speechPose]);

  useEffect(() => {
    if (!activeCrew) return;
    if (hour >= 23 || hour < 5) {
      speak(
        [
          today?.count
            ? `已经完成了 ${today.count} 题，收尾后早点休息。`
            : '夜已深，只需落下一题，确认坐标仍在。',
        ],
        'pose_rest',
      );
    } else if (entropyWarningCount > 0 && activeCrew.warningLines.length) {
      speak(activeCrew.warningLines, 'pose_guide');
    } else if ((today?.count ?? 0) >= data.settings.dailyNew + data.settings.dailyReview || streak >= 7) {
      speak(
        [`连续观测第 ${streak} 天，今日 ${today?.count ?? 0} 题已入轨。`, ...activeCrew.praiseLines],
        'pose_praise',
      );
    } else if (activeSession || (today?.count ?? 0) > 0) {
      speak(
        [`今日已完成 ${today?.count ?? 0} 题，节奏保持得很好。`, ...activeCrew.idleLines],
        'pose_focus',
      );
    }
    // Speech responds only when the companion or real learning state changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeCrewId, entropyWarningCount, today?.count, activeSession?.id]);

  // Pointer parallax (--px, --py) on .obs-lobby
  useEffect(() => {
    const root = document.querySelector<HTMLElement>('.obs-lobby');
    if (!root || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let frame = 0;
    const move = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse') return;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        root.style.setProperty('--px', `${(event.clientX / window.innerWidth - 0.5) * 2}`);
        root.style.setProperty('--py', `${(event.clientY / window.innerHeight - 0.5) * 2}`);
      });
    };
    const reset = () => {
      root.style.setProperty('--px', '0');
      root.style.setProperty('--py', '0');
    };
    root.addEventListener('pointermove', move);
    root.addEventListener('pointerleave', reset);
    return () => {
      cancelAnimationFrame(frame);
      root.removeEventListener('pointermove', move);
      root.removeEventListener('pointerleave', reset);
    };
  }, []);

  const handleCanvasReady = useCallback(() => {
    window.dispatchEvent(new CustomEvent('obs:canvas-ready'));
  }, []);

  const handleCrewClick = () => {
    if (!activeCrew) return;
    speak(activeCrew.clickLines, 'pose_guide');
  };

  const toggleUiHidden = () => {
    if (isSceneTransitioningRef.current) return;
    setShowScenePicker(false);
    setShowCrewPicker(false);
    setDrawerOpen(false);
    setUiHidden((prev) => !prev);
  };

  const toggleDrawer = () => {
    setShowScenePicker(false);
    setShowCrewPicker(false);
    setDrawerOpen((v) => !v);
  };

  const commitWarpConfig = useCallback(
    (next: ObservatoryWarpConfig) => {
      update((d) => updateSettings(d, { observatoryWarp: next }));
    },
    [update],
  );

  const applyWarpPreset = (preset: Exclude<WarpPresetId, 'custom'>) => {
    const nextResolved = resolveWarpOrigin(
      {
        preset,
        angle: resolvedWarp.angle,
        spin: resolvedWarp.spin,
      },
      scene,
    );
    commitWarpConfig({
      preset,
      x: Math.round(nextResolved.x * 1000) / 1000,
      y: Math.round(nextResolved.y * 1000) / 1000,
      angle: nextResolved.angle,
      spin: nextResolved.spin,
    });
  };

  const updateWarpAngle = (angle: number) => {
    const clamped = Math.max(-90, Math.min(90, Math.round(angle)));
    commitWarpConfig({
      preset: resolvedWarp.preset,
      x: Math.round(resolvedWarp.x * 1000) / 1000,
      y: Math.round(resolvedWarp.y * 1000) / 1000,
      angle: clamped,
      spin: resolvedWarp.spin,
    });
  };

  const updateWarpSpin = (spin: number) => {
    commitWarpConfig({
      preset: resolvedWarp.preset,
      x: Math.round(resolvedWarp.x * 1000) / 1000,
      y: Math.round(resolvedWarp.y * 1000) / 1000,
      angle: resolvedWarp.angle,
      spin,
    });
  };

  const resetWarpConfig = () => {
    commitWarpConfig({ ...DEFAULT_WARP_ORIGIN });
  };

  const updateWarpFromPointer = useCallback(
    (clientX: number, clientY: number) => {
      const el = warpPadRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const rawX = (clientX - rect.left) / rect.width;
      const rawY = (clientY - rect.top) / rect.height;
      const x = Math.round(Math.max(0.08, Math.min(0.92, rawX)) * 1000) / 1000;
      const y = Math.round(Math.max(0.08, Math.min(0.88, rawY)) * 1000) / 1000;
      commitWarpConfig({
        preset: 'custom',
        x,
        y,
        angle: resolvedWarp.angle,
        spin: resolvedWarp.spin,
      });
    },
    [commitWarpConfig, resolvedWarp.angle, resolvedWarp.spin],
  );

  const handleWarpPadPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (isSceneTransitioningRef.current) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsDraggingPad(true);
    updateWarpFromPointer(e.clientX, e.clientY);
  };

  const handleWarpPadPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!isDraggingPad) return;
    updateWarpFromPointer(e.clientX, e.clientY);
  };

  const handleWarpPadPointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    setIsDraggingPad(false);
  };

  const handleWarpPadKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (isSceneTransitioningRef.current) return;
    const step = e.shiftKey ? 0.05 : 0.02;
    let dx = 0;
    let dy = 0;
    if (e.key === 'ArrowLeft') dx = -step;
    else if (e.key === 'ArrowRight') dx = step;
    else if (e.key === 'ArrowUp') dy = -step;
    else if (e.key === 'ArrowDown') dy = step;
    else return;
    e.preventDefault();
    const x = Math.round(Math.max(0.08, Math.min(0.92, resolvedWarp.x + dx)) * 1000) / 1000;
    const y = Math.round(Math.max(0.08, Math.min(0.88, resolvedWarp.y + dy)) * 1000) / 1000;
    commitWarpConfig({
      preset: 'custom',
      x,
      y,
      angle: resolvedWarp.angle,
      spin: resolvedWarp.spin,
    });
  };

  const changeScene = (s: ObservatoryScene) => {
    setShowScenePicker(false);
    setIsDraggingPad(false);
    setIsAdjustingAngle(false);
    if (isSceneTransitioningRef.current || s === scene) return;
    if (transitionTimerRef.current) clearTimeout(transitionTimerRef.current);
    if (shakeDelayTimerRef.current) clearTimeout(shakeDelayTimerRef.current);
    if (shakeTimerRef.current) clearTimeout(shakeTimerRef.current);
    if (noticeShowTimerRef.current) clearTimeout(noticeShowTimerRef.current);
    if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
    if (recedeTimerRef.current) clearTimeout(recedeTimerRef.current);
    if (unlockTimerRef.current) clearTimeout(unlockTimerRef.current);
    setWarpNotice(null);
    setIsPreviewingWarp(false);
    setIsWarpReceding(false);

    const idx = OBSERVATORY_SCENES.findIndex((x) => x.id === s);
    const sceneMeta = idx >= 0 ? OBSERVATORY_SCENES[idx] : undefined;
    const nextNotice = sceneMeta
      ? {
          label: sceneMeta.label,
          hint: sceneMeta.hint,
          index: sceneMeta.index,
        }
      : null;

    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      update((d) => updateSettings(d, { observatoryScene: s }));
      if (nextNotice) {
        setWarpNotice(nextNotice);
        noticeTimerRef.current = setTimeout(() => setWarpNotice(null), 1600);
      }
      return;
    }

    // t = 0ms：锁定切换并固定当前出发场景焦点，1.55s 跃迁全程绝不移动焦点
    const currentOrigin = resolveWarpOrigin(data.settings.observatoryWarp, scene);
    setLockedWarpCenter([currentOrigin.x, currentOrigin.y]);
    isSceneTransitioningRef.current = true;
    setIsSceneTransitioning(true);
    setIsWarpReceding(true);
    setTransitSeq((n) => n + 1);
    void playWarpSlipCue({ muted: data.settings.muted === true });

    // t = 900ms：新星域凝焦同时柔和恢复指令列与字幕清晰度
    recedeTimerRef.current = setTimeout(() => {
      setIsWarpReceding(false);
    }, 900);

    // t = 380ms：切换目标星域，驱动 Dual-FBO 380ms -> 800ms 曲率引力波前形变
    transitionTimerRef.current = setTimeout(() => {
      update((d) => updateSettings(d, { observatoryScene: s }));
    }, 380);

    // t = 520ms：波前峰值处 280ms 阻尼引擎震颤
    shakeDelayTimerRef.current = setTimeout(() => {
      setShaking(true);
      shakeTimerRef.current = setTimeout(() => setShaking(false), 280);
    }, 520);

    // t = 620ms：与轨道锁定晶铃声同步浮现 COORD LOCKED 遥测读数，1900ms 后轻柔消散
    if (nextNotice) {
      noticeShowTimerRef.current = setTimeout(() => {
        setWarpNotice(nextNotice);
        noticeTimerRef.current = setTimeout(() => setWarpNotice(null), 1900);
      }, 620);
    }

    // t = 1580ms：跃迁滑移完成，解锁交互并释放静态焦点锁（下一轮再切入新场景焦点）
    unlockTimerRef.current = setTimeout(() => {
      isSceneTransitioningRef.current = false;
      setIsSceneTransitioning(false);
      setLockedWarpCenter(null);
    }, 1580);
  };

  const previewWarp = () => {
    if (isSceneTransitioningRef.current) return;
    setIsDraggingPad(false);
    setIsAdjustingAngle(false);
    setLockedWarpCenter(null);
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      void playWarpSlipCue({ muted: data.settings.muted === true });
      toast('已开启减弱动态效果，当前跃迁参数已保存');
      return;
    }

    if (transitionTimerRef.current) clearTimeout(transitionTimerRef.current);
    if (shakeDelayTimerRef.current) clearTimeout(shakeDelayTimerRef.current);
    if (shakeTimerRef.current) clearTimeout(shakeTimerRef.current);
    if (recedeTimerRef.current) clearTimeout(recedeTimerRef.current);
    if (unlockTimerRef.current) clearTimeout(unlockTimerRef.current);

    isSceneTransitioningRef.current = true;
    setIsSceneTransitioning(true);
    setIsWarpReceding(true);
    setIsPreviewingWarp(true);
    setTransitSeq((n) => n + 1);
    void playWarpSlipCue({ muted: data.settings.muted === true });

    recedeTimerRef.current = setTimeout(() => {
      setIsWarpReceding(false);
    }, 900);

    shakeDelayTimerRef.current = setTimeout(() => {
      setShaking(true);
      shakeTimerRef.current = setTimeout(() => setShaking(false), 280);
    }, 520);

    unlockTimerRef.current = setTimeout(() => {
      isSceneTransitioningRef.current = false;
      setIsSceneTransitioning(false);
      setIsPreviewingWarp(false);
    }, 1580);
  };

  const changeSceneRef = useRef(changeScene);
  changeSceneRef.current = changeScene;
  const toggleUiHiddenRef = useRef(toggleUiHidden);
  toggleUiHiddenRef.current = toggleUiHidden;

  // 大厅键盘快捷键：[ / ] 切星域，H 切换纯享，ESC 收拢弹层
  useEffect(() => {
    if (!active || drawerOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (isSceneTransitioningRef.current) return;
      if (e.ctrlKey || e.altKey || e.metaKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.key === '[' || e.key === ']') {
        e.preventDefault();
        const curIdx = OBSERVATORY_SCENES.findIndex((s) => s.id === scene);
        const delta = e.key === ']' ? 1 : -1;
        const nextIdx =
          (curIdx + delta + OBSERVATORY_SCENES.length) % OBSERVATORY_SCENES.length;
        changeSceneRef.current(OBSERVATORY_SCENES[nextIdx].id);
        return;
      }
      if (e.key === 'h' || e.key === 'H') {
        e.preventDefault();
        toggleUiHiddenRef.current();
        return;
      }
      if (e.key === 'Escape' && (showScenePicker || showCrewPicker)) {
        setShowScenePicker(false);
        setShowCrewPicker(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [active, drawerOpen, scene, showScenePicker, showCrewPicker]);

  const changeCrew = (id: string) => {
    update((d) => updateSettings(d, { activeCrewId: id }));
    void playAudioCue('cause_tagged', {
      pack: data.settings.audioPack ?? 'quiet',
      muted: data.settings.muted,
      tactileStyle: data.settings.tactileStyle,
      fadeIn: data.settings.audioFadeIn === true,
      fadeOut: data.settings.audioFadeOut === true,
      volume: 0.32,
    });
    setShowCrewPicker(false);
  };

  const interactCrew = () => {
    handleCrewClick();
    if (nodTimerRef.current) clearTimeout(nodTimerRef.current);
    setIsNodding(false);
    requestAnimationFrame(() => {
      setIsNodding(true);
      nodTimerRef.current = setTimeout(() => setIsNodding(false), 230);
    });
    void playAudioCue('next_question', {
      pack: data.settings.audioPack ?? 'quiet',
      muted: data.settings.muted,
      tactileStyle: data.settings.tactileStyle,
      fadeIn: data.settings.audioFadeIn === true,
      fadeOut: data.settings.audioFadeOut === true,
      volume: 0.28,
    });
  };

  const isLight = resolvedTheme === 'light';
  const toggleTheme = () => {
    const nextResolved = isLight ? 'dark' : 'light';
    const natural = isDaytime() ? 'light' : 'dark';
    const next = nextResolved === natural ? 'auto' : nextResolved;
    update((d) => updateSettings(d, { theme: next }));
  };

  const promptCountdown = () => {
    const label = window.prompt('目标名称', data.settings.examTargetLabel ?? '一诊');
    if (label == null) return;
    const date = window.prompt('目标日期（YYYY-MM-DD）', data.settings.examTargetDate ?? '');
    if (date == null) return;
    if (date && !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      toast('日期格式请使用 YYYY-MM-DD');
      return;
    }
    update((d) =>
      updateSettings(d, {
        examTargetLabel: label.trim() || '目标考试',
        examTargetDate: date,
      }),
    );
  };

  // Whisper from STAR or current crew warning
  const whisper = useMemo(() => {
    if (entropyWarningCount > 0 && activeCrew && activeCrew.warningLines.length > 0) {
      return pickRandom(activeCrew.warningLines, now % activeCrew.warningLines.length);
    }
    return STAR.whisperLines(hour, todayCount, civ.litSystems);
  }, [activeCrew, entropyWarningCount, hour, todayCount, civ.litSystems, now]);

  // 九科光谱仪圆环角度
  const spectrumPoints = useMemo(() => {
    const total = content.subjects.length;
    return content.subjects.map((subject, idx) => {
      const angle = (-90 + (idx / total) * 360) * (Math.PI / 180);
      const mastery = computeSubjectMastery(subject.id, content.kps, kpStats);
      const hasContent = (content.kpsBySubject.get(subject.id)?.length ?? 0) > 0;
      const rOuter = 68;
      const rInner = hasContent ? Math.max(18, rOuter - (mastery ?? 0) * 44) : rOuter;
      return {
        subject,
        mastery,
        hasContent,
        xOuter: 90 + Math.cos(angle) * rOuter,
        yOuter: 90 + Math.sin(angle) * rOuter,
        xCurr: 90 + Math.cos(angle) * rInner,
        yCurr: 90 + Math.sin(angle) * rInner,
      };
    });
  }, [content.subjects, content.kps, content.kpsBySubject, kpStats]);

  const resumeProgress = activeSession ? progressOf(activeSession) : null;
  const resumeRatio =
    resumeProgress && resumeProgress.total > 0
      ? resumeProgress.answered / resumeProgress.total
      : 0;

  const priorityTarget = priority?.block ?? weak[0]?.name ?? null;
  const handlePriorityClick = () => {
    if (priority && priority.kpIds[0]) {
      practiceKp(priority.kpIds[0], priority.block);
    } else {
      navigate('/drill?tab=progress');
    }
  };

  const navigateFromDrawer = (path: string) => {
    setDrawerOpen(false);
    navigate(path);
  };

  const drawerNavItems: Array<{ label: string; path: string; icon: IconName; badge?: number }> = [
    { label: '一诊参谋', path: '/advisor', icon: 'target' },
    { label: '全科星图', path: '/star', icon: 'star' },
    { label: '偏差档案', path: '/wrong', icon: 'bookmark', badge: wrongCount > 0 ? wrongCount : undefined },
    { label: '学科星域', path: '/subjects', icon: 'grid' },
    { label: '古诗文库', path: '/texts', icon: 'book' },
    { label: '观测记录', path: '/stats', icon: 'chart' },
    { label: '系统设置', path: '/settings', icon: 'sliders' },
  ];

  return (
    <div
      data-scene={scene}
      className={`obs-view obs-home obs-lobby obs-lobby--v3 ${uiHidden ? 'is-ui-hidden' : ''} ${
        drawerOpen ? 'is-drawer-open' : ''
      } ${isSceneTransitioning ? 'is-warping' : ''} ${isWarpReceding ? 'is-warp-receding' : ''}`}
    >
      {/* ═══ 全屏落地舷窗背景（程序化宇宙动效，铺满整个视口） ═══ */}
      <div className={`obs-porthole-bg${shaking ? ' is-shaking' : ''}`} aria-hidden="true">
        <div className="obs-porthole-static" aria-hidden="true" />
        <ObservatoryViewport
          scene={scene}
          theme={resolvedTheme}
          opacity={uiHidden ? 1 : 0.94}
          className="obs-porthole-canvas"
          onReady={handleCanvasReady}
          transitSeq={transitSeq}
          active={active}
          warpCenter={lockedWarpCenter ?? warpCenter}
          warpAngle={resolvedWarp.angle}
          warpSpin={resolvedWarp.spin}
        />
        <div className="obs-porthole-frame" />
      </div>

      {/* 跃迁中心实时全屏微调准星（仅在拖动二维微调板或调节倾角滑块时浮现） */}
      {aimingWarp && (
        <div className="hl-warp-reticle" aria-hidden="true">
          <div
            className="hl-warp-reticle-origin"
            style={{
              left: `${resolvedWarp.x * 100}%`,
              top: `${resolvedWarp.y * 100}%`,
              ['--warp-angle' as string]: `${resolvedWarp.angle}deg`,
              ['--scene-swatch' as string]: currentSceneMeta.swatch,
            }}
          >
            <span className="hl-warp-reticle-axis" />
            <span className="hl-warp-reticle-ring">
              {Math.abs(resolvedWarp.spin) > 0.05 && (
                <svg
                  className={`hl-warp-reticle-spin ${resolvedWarp.spin < 0 ? 'is-ccw' : 'is-cw'}`}
                  viewBox="0 0 64 64"
                  width="64"
                  height="64"
                >
                  <path
                    d={
                      resolvedWarp.spin > 0
                        ? 'M32 7 A25 25 0 0 1 57 32'
                        : 'M32 7 A25 25 0 0 0 7 32'
                    }
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.2"
                    strokeDasharray="3 3"
                  />
                  <path
                    d={
                      resolvedWarp.spin > 0
                        ? 'M32 57 A25 25 0 0 1 7 32'
                        : 'M32 57 A25 25 0 0 0 57 32'
                    }
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.2"
                    strokeDasharray="3 3"
                  />
                </svg>
              )}
            </span>
            <span className="hl-warp-reticle-dot" />
            <div
              className={`hl-warp-reticle-readout mono${resolvedWarp.x > 0.72 ? ' is-flip-x' : ''}${
                resolvedWarp.y > 0.74 ? ' is-flip-y' : ''
              }`}
            >
              <span>
                X {Math.round(resolvedWarp.x * 100)}% · Y {Math.round(resolvedWarp.y * 100)}% ·{' '}
                {resolvedWarp.angle > 0 ? '+' : ''}
                {resolvedWarp.angle}°
              </span>
              {Math.abs(resolvedWarp.spin) > 0.05 && (
                <span className="hl-warp-reticle-spin-tag">
                  {resolvedWarp.spin < 0 ? '↺ 逆旋' : '↻ 顺旋'}
                </span>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 隐藏界面后的轻提示、场景快捷切换与退出按钮 */}
      {uiHidden && (
        <div
          className={`obs-ui-hidden-bar${isSceneTransitioning ? ' is-locked' : ''}`}
          role="region"
          aria-label="纯享舷窗模式控制栏"
        >
          <div className="obs-ui-hidden-scenes">
            {OBSERVATORY_SCENES.map((s) => (
              <button
                type="button"
                key={s.id}
                className={`obs-ui-hidden-scene ${s.id === scene ? 'is-active' : ''}`}
                disabled={isSceneTransitioning}
                onClick={() => changeScene(s.id)}
              >
                {s.label}
              </button>
            ))}
          </div>
          <span className="obs-ui-hidden-hint mono">ESC 返回</span>
          <button
            type="button"
            className="obs-ui-hidden-exit"
            disabled={isSceneTransitioning}
            onClick={() => {
              if (!isSceneTransitioning) setUiHidden(false);
            }}
          >
            退出隐藏
          </button>
        </div>
      )}

      {/* 星舰跃迁坐标锁定极简建筑级遥测读数（常规与纯享视图共用） */}
      {warpNotice && (
        <div
          key={`${warpNotice.index}-${warpNotice.label}`}
          className="hl-coord-lock"
          role="status"
          aria-live="polite"
        >
          <span className="hl-coord-rule" aria-hidden="true" />
          <span className="hl-coord-tag mono">COORD LOCKED · {warpNotice.index}</span>
          <strong className="hl-coord-title">{warpNotice.label}</strong>
          <span className="hl-coord-hint">{warpNotice.hint}</span>
        </div>
      )}

      {/* ═══ ZONE 1 — Ultra-Light Borderless Top HUD ═══ */}
      <header className="hl-hud">
        <div className="hl-hud-left">
          <div className="hl-brand">
            <span className="hl-mark" aria-hidden="true">
              <Icon name="sparkles" size={14} filled />
            </span>
            <span className="hl-brand-copy">
              <h1 className="hl-brand-title">知星</h1>
              <span className="hl-brand-tag mono">ZHISTAR</span>
            </span>
          </div>

          <span className="hl-hud-sep" aria-hidden="true" />

          <span className="hl-date">
            {shortDate} 周{weekdayCN(now)} · {greeting(now)}
          </span>

          {data.settings.showCountdown !== false && (
            <button
              type="button"
              className="hl-countdown"
              title="设置备考目标日"
              onClick={promptCountdown}
            >
              <span className="hl-countdown-dot" aria-hidden="true" />
              <span className="hl-countdown-label">{data.settings.examTargetLabel ?? '一诊'}</span>
              <span className="hl-countdown-sep" aria-hidden="true">
                ·
              </span>
              <span className="hl-countdown-days">
                {examDays == null ? '设定目标日' : examDays < 0 ? '已过期' : `还有 ${examDays} 天`}
              </span>
            </button>
          )}
        </div>

        <div className="hl-hud-right">
          <div className="hl-micro-stats" aria-label="今日概览">
            <span>
              连续 <b>{streak}</b> 天
            </span>
            <span className="hl-micro-dot" aria-hidden="true">
              ·
            </span>
            <span>
              今日 <b>{todayCount}</b> 题
            </span>
          </div>

          <span className="hl-hud-sep" aria-hidden="true" />

          {/* 场景切换器（双栏工作室弹层：左星域坐标 + 右可扩展场景微调） */}
          <div className="obs-scene-switcher">
            <button
              type="button"
              className={`hl-hud-btn ${showScenePicker ? 'is-active' : ''}`}
              aria-expanded={showScenePicker}
              disabled={isSceneTransitioning}
              onClick={() => {
                if (!isSceneTransitioning) {
                  setShowCrewPicker(false);
                  setShowScenePicker((v) => !v);
                }
              }}
              title="切换观测站天体场景与跃迁微调 ([ / ])"
            >
              <span>{sceneLabel}</span>
              <Icon name="chevron-down" size={12} />
            </button>
            {showScenePicker && (
              <div
                className={`obs-scene-picker obs-scene-picker--studio${
                  isPreviewingWarp ? ' is-previewing-warp' : ''
                }`}
                role="dialog"
                aria-label="天体场景与跃迁微调"
              >
                {/* Left Pane — Astrometric Star-Chart Scene Cards */}
                <div className="obs-scene-list" role="radiogroup" aria-label="星域坐标">
                  <div className="obs-scene-pane-head">
                    <span className="obs-scene-pane-title mono">星域坐标 · SECTORS</span>
                    <kbd className="obs-scene-kbd mono" title="使用 [ / ] 键切换星域">
                      [ / ]
                    </kbd>
                  </div>
                  <div className="obs-scene-options">
                    {OBSERVATORY_SCENES.map((s) => (
                      <button
                        type="button"
                        key={s.id}
                        role="radio"
                        aria-checked={s.id === scene}
                        className={`obs-scene-option ${s.id === scene ? 'is-active' : ''}`}
                        style={{ ['--scene-swatch' as string]: s.swatch }}
                        disabled={isSceneTransitioning}
                        onClick={() => changeScene(s.id)}
                      >
                        <span className="obs-scene-opt-meta">
                          <span className="obs-scene-swatch" aria-hidden="true" />
                          <span className="obs-scene-idx mono">{s.index}</span>
                          <span className="obs-scene-sector mono">{s.sector}</span>
                        </span>
                        <strong>{s.label}</strong>
                        <span className="obs-scene-hint">{s.hint}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <span className="obs-scene-studio-divider" aria-hidden="true" />

                {/* Right Pane — Extensible Scene Micro-Tuning Panel */}
                <div className="obs-scene-diy" aria-label="场景微调">
                  <div className="obs-scene-pane-head">
                    <span className="obs-scene-pane-title">
                      场景微调 <span className="obs-scene-pane-sub mono">SCENE DIY</span>
                    </span>
                    <button
                      type="button"
                      className="hl-diy-reset"
                      disabled={isDefaultWarp || isSceneTransitioning}
                      onClick={resetWarpConfig}
                      title="重置跃迁中心与旋转为默认值"
                    >
                      重置
                    </button>
                  </div>

                  {/* Module 1: Warp Origin & Rotation */}
                  <section className="hl-diy-section" aria-label="跃迁中心与旋转">
                    <div className="hl-diy-section-head">
                      <span className="hl-diy-section-title">跃迁中心与旋转</span>
                      <span className="hl-diy-section-tag mono">
                        {resolvedWarp.preset === 'custom'
                          ? 'CUSTOM'
                          : resolvedWarp.preset === 'celestial_focus'
                            ? 'TRACK'
                            : 'PRESET'}
                      </span>
                    </div>

                    {/* 1. Interactive 2D Mini-Viewport Pad (16:10) */}
                    <div
                      ref={warpPadRef}
                      className={`hl-warp-pad${isDraggingPad ? ' is-dragging' : ''}`}
                      role="slider"
                      tabIndex={0}
                      aria-label="跃迁中心二维微调板，拖动或使用方向键调整坐标"
                      aria-valuemin={8}
                      aria-valuemax={92}
                      aria-valuenow={Math.round(resolvedWarp.x * 100)}
                      aria-valuetext={`X ${Math.round(resolvedWarp.x * 100)}%，Y ${Math.round(
                        resolvedWarp.y * 100,
                      )}%`}
                      style={{
                        ['--scene-swatch' as string]: currentSceneMeta.swatch,
                        ['--warp-x' as string]: `${resolvedWarp.x * 100}%`,
                        ['--warp-y' as string]: `${resolvedWarp.y * 100}%`,
                        ['--warp-angle' as string]: `${resolvedWarp.angle}deg`,
                        ['--celestial-x' as string]: `${currentSceneMeta.celestialCenter[0] * 100}%`,
                        ['--celestial-y' as string]: `${currentSceneMeta.celestialCenter[1] * 100}%`,
                      }}
                      onPointerDown={handleWarpPadPointerDown}
                      onPointerMove={handleWarpPadPointerMove}
                      onPointerUp={handleWarpPadPointerUp}
                      onPointerCancel={() => setIsDraggingPad(false)}
                      onLostPointerCapture={() => setIsDraggingPad(false)}
                      onKeyDown={handleWarpPadKeyDown}
                    >
                      <span className="hl-warp-pad-sky" aria-hidden="true" />
                      <span className="hl-warp-pad-grid-h" aria-hidden="true" />
                      <span className="hl-warp-pad-grid-v" aria-hidden="true" />
                      <span className="hl-warp-pad-floor" aria-hidden="true" />
                      <span className="hl-warp-pad-crew" aria-hidden="true" />
                      <span className="hl-warp-pad-celestial" aria-hidden="true" />
                      <span className="hl-warp-pad-axis" aria-hidden="true" />
                      {Math.abs(resolvedWarp.spin) > 0.05 && (
                        <span
                          className={`hl-warp-pad-spin ${
                            resolvedWarp.spin < 0 ? 'is-ccw' : 'is-cw'
                          }`}
                          aria-hidden="true"
                        >
                          <svg viewBox="0 0 36 36" width="32" height="32">
                            <path
                              d={
                                resolvedWarp.spin > 0
                                  ? 'M18 5 A13 13 0 0 1 31 18'
                                  : 'M18 5 A13 13 0 0 0 5 18'
                              }
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="1.4"
                              strokeLinecap="round"
                              strokeDasharray="2.5 2.5"
                            />
                            <path
                              d={
                                resolvedWarp.spin > 0
                                  ? 'M18 31 A13 13 0 0 1 5 18'
                                  : 'M18 31 A13 13 0 0 0 31 18'
                              }
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="1.4"
                              strokeLinecap="round"
                              strokeDasharray="2.5 2.5"
                            />
                          </svg>
                        </span>
                      )}
                      <span className="hl-warp-pad-handle" aria-hidden="true" />
                    </div>

                    <div className="hl-warp-readout mono">
                      <span>
                        X {Math.round(resolvedWarp.x * 100)}% · Y {Math.round(resolvedWarp.y * 100)}%
                      </span>
                      <span>
                        倾角 {resolvedWarp.angle > 0 ? '+' : ''}
                        {resolvedWarp.angle}°
                      </span>
                    </div>

                    {/* 2. 4 Quick Presets (2×2 compact grid) */}
                    <div className="hl-diy-presets" role="group" aria-label="跃迁中心快捷预设">
                      {WARP_PRESET_ITEMS.map((item) => {
                        const isActive = resolvedWarp.preset === item.id;
                        return (
                          <button
                            type="button"
                            key={item.id}
                            className={`hl-diy-preset-btn${isActive ? ' is-active' : ''}`}
                            aria-pressed={isActive}
                            disabled={isSceneTransitioning}
                            onClick={() => applyWarpPreset(item.id)}
                          >
                            {item.label}
                          </button>
                        );
                      })}
                    </div>

                    {/* 3. Rotation & Vortex Controls */}
                    <div className="hl-diy-controls">
                      <div className="hl-diy-slider-row">
                        <div className="hl-diy-row-head">
                          <label htmlFor="hl-warp-angle-slider" className="hl-diy-label">
                            倾角
                          </label>
                          <button
                            type="button"
                            className={`hl-diy-val-btn mono${resolvedWarp.angle === 0 ? ' is-zero' : ''}`}
                            disabled={isSceneTransitioning}
                            onClick={() => updateWarpAngle(0)}
                            title="点击重置倾角为 0°"
                          >
                            {resolvedWarp.angle > 0 ? '+' : ''}
                            {resolvedWarp.angle}°
                          </button>
                        </div>
                        <div className="hl-diy-range-wrap">
                          <span className="hl-diy-range-zero" aria-hidden="true" />
                          <input
                            id="hl-warp-angle-slider"
                            type="range"
                            className="hl-diy-range"
                            min={-90}
                            max={90}
                            step={5}
                            value={resolvedWarp.angle}
                            disabled={isSceneTransitioning}
                            onPointerDown={() => setIsAdjustingAngle(true)}
                            onPointerUp={() => setIsAdjustingAngle(false)}
                            onPointerCancel={() => setIsAdjustingAngle(false)}
                            onBlur={() => setIsAdjustingAngle(false)}
                            onChange={(e) => updateWarpAngle(Number(e.target.value))}
                          />
                        </div>
                      </div>

                      <div className="hl-diy-spin-row">
                        <span className="hl-diy-label">涡流</span>
                        <div className="hl-diy-segmented" role="group" aria-label="涡流旋转方向">
                          {WARP_SPIN_ITEMS.map((opt) => {
                            const isActive =
                              opt.value === 0
                                ? Math.abs(resolvedWarp.spin) <= 0.1
                                : opt.value < 0
                                  ? resolvedWarp.spin < -0.1
                                  : resolvedWarp.spin > 0.1;
                            return (
                              <button
                                type="button"
                                key={opt.key}
                                className={`hl-diy-seg-btn${isActive ? ' is-active' : ''}`}
                                aria-pressed={isActive}
                                disabled={isSceneTransitioning}
                                onClick={() => updateWarpSpin(opt.value)}
                              >
                                {opt.label}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>

                    {/* 4. Preview Action Button */}
                    <button
                      type="button"
                      className="hl-diy-preview-btn"
                      disabled={isSceneTransitioning}
                      onClick={previewWarp}
                    >
                      <Icon name="sparkles" size={13} />
                      <span>试看跃迁</span>
                    </button>
                  </section>
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            className={`hl-hud-btn hl-pure-view-btn ${uiHidden ? 'is-active' : ''}`}
            aria-pressed={uiHidden}
            disabled={isSceneTransitioning}
            onClick={toggleUiHidden}
            title={uiHidden ? '恢复界面 (ESC / H)' : '纯享舷窗背景 (H 切换 · ESC 返回)'}
          >
            纯享
          </button>

          <button
            type="button"
            className="hl-hud-icon"
            onClick={toggleTheme}
            aria-label={isLight ? '切换到夜幕主题' : '切换到晨曦主题'}
            title={isLight ? '切换到夜幕主题' : '切换到晨曦主题'}
          >
            <Icon name={isLight ? 'sun' : 'moon'} size={15} />
          </button>

          <button
            type="button"
            className="hl-hud-icon"
            onClick={() => navigate('/settings')}
            aria-label="系统设置"
            title="系统设置"
          >
            <Icon name="sliders" size={15} />
          </button>
        </div>
      </header>

      {/* ═══ MAIN STAGE — Zone 2 (Character + Film Subtitle) & Zone 3 (Command) ═══ */}
      <main className="hl-stage">
        {/* ZONE 2A — Cinematic Character Stage */}
        {activeCrew && (
          <section
            className="hl-character-stage"
            aria-label="值守角色舞台"
            style={{ ['--crew-color' as string]: activeCrew.color }}
          >
            <div className="hl-portrait-parallax">
              <span className="hl-portrait-glow" aria-hidden="true" />
              <div className="hl-floor-reflection" aria-hidden="true">
                <img
                  src={crewAsset(activeCrew, speechPose === 'base' ? 'base' : speechPose)}
                  alt=""
                  className="hl-floor-reflection-img"
                  draggable={false}
                />
              </div>
              <span className="hl-floor-shadow" aria-hidden="true" />
              <button
                type="button"
                className={`hl-portrait-btn${isNodding ? ' is-nodding' : ''}`}
                onClick={interactCrew}
                aria-label={`${activeCrew.name} · 点击互动`}
              >
                <img
                  src={crewAsset(activeCrew, speechPose === 'base' ? 'base' : speechPose)}
                  alt={activeCrew.name}
                  className="hl-portrait-img"
                  draggable={false}
                />
                {previousPose && previousPose !== speechPose && (
                  <img
                    src={crewAsset(activeCrew, previousPose === 'base' ? 'base' : previousPose)}
                    alt=""
                    className="hl-portrait-img hl-portrait-img--leaving"
                    aria-hidden="true"
                    draggable={false}
                  />
                )}
              </button>
            </div>
          </section>
        )}

        {/* ZONE 2B — Bottom-Left Borderless Film-Subtitle Anchor */}
        <section
          className="hl-seat"
          aria-label="值守字幕席"
          style={activeCrew ? { ['--crew-color' as string]: activeCrew.color } : undefined}
        >
          {activeCrew && (
            <>
              <div className="hl-seat-eyebrow">
                <span className="hl-seat-hairline" aria-hidden="true" />
                <span className="hl-seat-code mono">{activeCrew.code}</span>
                <span className="hl-seat-role">{activeCrew.title}</span>
              </div>

              <div className="hl-seat-main">
                <h2 className="hl-seat-name">{activeCrew.name}</h2>

                <div className="hl-seat-actions">
                  <div className="lobby-crew-switch">
                    <button
                      type="button"
                      className={`hl-seat-pill ${showCrewPicker ? 'is-active' : ''}`}
                      onClick={() => {
                        setShowScenePicker(false);
                        setShowCrewPicker((v) => !v);
                      }}
                      aria-expanded={showCrewPicker}
                      title="切换值守席位"
                    >
                      <span>换班</span>
                      <span className="hl-seat-pill-icon" aria-hidden="true">
                        ⇄
                      </span>
                    </button>
                    {showCrewPicker && (
                      <div className="obs-crew-picker" role="menu" aria-label="值守席位选择">
                        {CREW.map((c) => (
                          <button
                            type="button"
                            key={c.id}
                            role="menuitemradio"
                            aria-checked={c.id === activeCrewId}
                            className={`obs-crew-pick-option ${c.id === activeCrewId ? 'is-active' : ''}`}
                            style={{ ['--crew-color' as string]: c.color }}
                            onClick={() => changeCrew(c.id)}
                          >
                            <span className="obs-crew-pick-dot" aria-hidden="true" />
                            <span className="obs-crew-pick-code mono">{c.code}</span>
                            <span className="obs-crew-pick-name">{c.name}</span>
                            <span className="obs-crew-pick-subj">
                              {c.title.replace(/星域.*/, '')}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  <button type="button" className="hl-seat-pill" onClick={interactCrew}>
                    倾听
                  </button>
                </div>
              </div>
            </>
          )}

          <p key={speechLine || whisper} className="hl-seat-speech">
            {speechLine || whisper}
          </p>
        </section>

        {/* ZONE 3 — Single Cohesive Floating Right Command Column */}
        <aside className="hl-command" aria-label="快速出击与行动指挥">
          {/* 0. Optional Resume Strip */}
          {activeSession && resumeProgress && (
            <button
              type="button"
              className="hl-resume"
              onClick={() => navigate('/session')}
            >
              <span className="hl-live-dot" aria-hidden="true" />
              <span className="hl-resume-label">继续 · {activeSession.config.label}</span>
              <span className="hl-resume-meta mono">
                {resumeProgress.answered}/{resumeProgress.total}
                <Icon name="chevron-right" size={13} />
              </span>
              <span className="hl-resume-bar" aria-hidden="true">
                <i style={{ width: `${Math.round(resumeRatio * 100)}%` }} />
              </span>
            </button>
          )}

          {/* 1. THE SOLE HERO CARD — 「专项快刷 · 理论进度」 */}
          <section className="hl-hero" aria-label="专项快刷与理论进度">
            <div className="hl-hero-top">
              <span className="hl-hero-index mono">01 · QUICK DRILL</span>
              <button
                type="button"
                className="hl-hero-progress-link"
                onClick={() => navigate('/drill?tab=progress')}
              >
                理论进度 ↗
              </button>
            </div>

            <div className="hl-hero-heading">
              <h2 className="hl-hero-title">专项快刷</h2>
              <p className="hl-hero-sub">按科目 · 题型 · 教材目录自由组题，实时追踪掌握度</p>
            </div>

            <div className="hl-hero-telemetry">
              <div className="hl-hero-stats">
                <button
                  type="button"
                  className="hl-stat hl-stat--link"
                  onClick={() => navigate('/drill?tab=progress')}
                  title="查看理论进度与知识点掌握度"
                >
                  <span className="hl-stat-label">已点亮坐标</span>
                  <span className="hl-stat-value">
                    <b>{kpProgress.mastered}</b>
                    <span>/ {kpProgress.total}</span>
                  </span>
                  <span className="hl-stat-sub">
                    {kpProgress.weakAll > 0 ? `薄弱待突破 ${kpProgress.weakAll}` : '点击查进度'}
                  </span>
                </button>

                <span className="hl-hero-divider" aria-hidden="true" />

                <div className="hl-stat">
                  <span className="hl-stat-label">今日刷题</span>
                  <span className="hl-stat-value">
                    <b>{todayCount}</b>
                    <span>/ {dailyGoal}</span>
                  </span>
                  <span className="hl-stat-sub">题库 {playablePoolCount} 题</span>
                </div>
              </div>

              <div
                className="hl-cadence-bar"
                role="progressbar"
                aria-label="今日刷题进度"
                aria-valuenow={Math.round(dailyProgress * 100)}
                aria-valuemin={0}
                aria-valuemax={100}
              >
                <i style={{ width: `${Math.round(dailyProgress * 100)}%` }} />
              </div>
            </div>

            <button type="button" className="hl-cta" onClick={() => navigate('/drill')}>
              <Icon name="play" size={14} filled />
              <span>进入专项快刷</span>
              <span className="hl-cta-arrow" aria-hidden="true">
                →
              </span>
            </button>

            {priorityTarget && (
              <div className="hl-hero-foot">
                <button
                  type="button"
                  className="hl-hero-priority"
                  onClick={handlePriorityClick}
                >
                  <span className="hl-hero-priority-dot" aria-hidden="true" />
                  <span className="hl-hero-priority-text">
                    优先突破 · <b>{priorityTarget}</b>
                  </span>
                  <span className="hl-hero-priority-arrow" aria-hidden="true">
                    →
                  </span>
                </button>
              </div>
            )}
          </section>

          {/* 2. 3 Compact Core Entry Tiles */}
          <div className="hl-triad" aria-label="核心入口">
            <button
              type="button"
              className={`hl-tile ${hasPlan ? '' : 'is-clear'}`}
              onClick={startDaily}
              aria-label={hasPlan ? `常务测算，待测 ${dailyDueTotal} 题` : '常务测算，今日已清'}
            >
              <span className="hl-tile-icon" aria-hidden="true">
                <Icon name="sparkles" size={16} />
              </span>
              <span className="hl-tile-body">
                <span className="hl-tile-label">常务测算</span>
                <span className="hl-tile-status">
                  {hasPlan ? `待测 ${dailyDueTotal} 题` : '今日已清'}
                </span>
              </span>
            </button>

            <button
              type="button"
              className={`hl-tile ${data.expeditionRun ? 'is-active-run' : ''}`}
              onClick={() => navigate('/battle')}
            >
              <span className="hl-tile-icon" aria-hidden="true">
                <Icon name="compass" size={16} />
              </span>
              <span className="hl-tile-body">
                <span className="hl-tile-label">远星勘探</span>
                <span className="hl-tile-status">
                  {data.expeditionRun ? '航次进行中' : '卡牌演练'}
                </span>
              </span>
            </button>

            <button
              type="button"
              className="hl-tile"
              onClick={() => navigate('/papers')}
            >
              <span className="hl-tile-icon" aria-hidden="true">
                <Icon name="book" size={16} />
              </span>
              <span className="hl-tile-body">
                <span className="hl-tile-label">真题中心</span>
                <span className="hl-tile-status">{PAPERS.length} 套真题</span>
              </span>
            </button>
          </div>

          {/* 3. Single Whisper-Thin Drawer Trigger Bar */}
          <button
            type="button"
            className="hl-drawer-trigger"
            onClick={toggleDrawer}
            aria-expanded={drawerOpen}
            aria-controls="lobby-spectrum-drawer"
          >
            <span className="hl-spectrum-dots" aria-hidden="true">
              {CREW.map((c) => (
                <i key={c.id} style={{ background: c.color }} />
              ))}
            </span>
            <span className="hl-drawer-trigger-title">态势总览与更多</span>
            <span className="hl-drawer-trigger-hint">参谋 · 星图 · 错题 · 档案</span>
            <span className="hl-drawer-trigger-chevron" aria-hidden="true">
              <Icon name={drawerOpen ? 'chevron-down' : 'chevron-up'} size={14} />
            </span>
          </button>
        </aside>
      </main>

      {/* ═══ FULL FROSTED SPECTRUM & NAVIGATION DRAWER ═══ */}
      <div
        id="lobby-spectrum-drawer"
        className={`hl-drawer ${drawerOpen ? 'is-open' : ''}`}
        aria-hidden={!drawerOpen}
        role="dialog"
        aria-label="态势总览与光谱解析抽屉"
      >
        <button
          type="button"
          className="hl-drawer-backdrop"
          tabIndex={-1}
          aria-label="收拢态势总览"
          onClick={() => setDrawerOpen(false)}
        />
        <div className="hl-drawer-panel">
          <header className="hl-drawer-head">
            <div className="hl-drawer-head-left">
              <span className="obs-dot obs-dot--white" aria-hidden="true" />
              <span className="hl-drawer-head-title">全科态势与星图导航</span>
              <span className="hl-drawer-head-lv mono">
                LV.{String(civ.level).padStart(2, '0')}
              </span>
            </div>
            <button
              type="button"
              className="hl-drawer-close"
              onClick={() => setDrawerOpen(false)}
              aria-label="收拢态势总览"
            >
              <Icon name="close" size={16} />
            </button>
          </header>

          <div className="hl-drawer-body">
            {/* Quick Navigation Bar covering ALL secondary views */}
            <nav className="hl-drawer-nav" aria-label="全部功能导航">
              {drawerNavItems.map((item) => (
                <button
                  type="button"
                  key={item.path}
                  className="hl-nav-chip"
                  onClick={() => navigateFromDrawer(item.path)}
                >
                  <Icon name={item.icon} size={14} />
                  <span>{item.label}</span>
                  {item.badge != null && <em className="hl-nav-badge mono">{item.badge}</em>}
                </button>
              ))}
            </nav>

            {/* Spectrum Prism */}
            <aside className="obs-panel obs-prism">
              <div className="obs-panel-head">
                <div className="obs-panel-tag">
                  <span className="obs-dot obs-dot--white" />
                  <span>观测者档案 · 光谱合束</span>
                </div>
                <span className="obs-panel-meta mono">
                  LV.{String(civ.level).padStart(2, '0')}
                </span>
              </div>

              <div className="obs-prism-stage">
                <svg
                  className="obs-prism-svg"
                  viewBox="0 0 180 180"
                  role="img"
                  aria-label="九科光谱向原点「星」收敛示意图"
                >
                  <defs>
                    <radialGradient id="zs00-core" cx="50%" cy="50%" r="50%">
                      <stop offset="0%" stopColor="var(--star-core)" stopOpacity="0.95" />
                      <stop offset="35%" stopColor="var(--accent)" stopOpacity="0.32" />
                      <stop offset="100%" stopColor="var(--accent)" stopOpacity="0" />
                    </radialGradient>
                  </defs>
                  <circle cx="90" cy="90" r="68" className="obs-prism-ring" />
                  <circle cx="90" cy="90" r="44" className="obs-prism-ring obs-prism-ring--dash" />
                  <circle cx="90" cy="90" r="20" className="obs-prism-ring" />
                  <line x1="90" y1="12" x2="90" y2="168" className="obs-prism-axis" />
                  <line x1="12" y1="90" x2="168" y2="90" className="obs-prism-axis" />

                  {spectrumPoints.map((pt) => (
                    <g key={pt.subject.id}>
                      <line
                        x1={pt.xOuter}
                        y1={pt.yOuter}
                        x2={pt.xCurr}
                        y2={pt.yCurr}
                        stroke={pt.subject.color}
                        strokeWidth={pt.hasContent ? 1.5 : 0.8}
                        strokeOpacity={pt.hasContent ? 0.72 : 0.22}
                      />
                      <circle
                        cx={pt.xOuter}
                        cy={pt.yOuter}
                        r={pt.hasContent ? 2.8 : 1.8}
                        fill={pt.subject.color}
                        fillOpacity={pt.hasContent ? 0.92 : 0.3}
                      />
                    </g>
                  ))}

                  <circle cx="90" cy="90" r="24" fill="url(#zs00-core)" />
                  <path
                    d="M90 79.5 L91.8 88.2 L100.5 90 L91.8 91.8 L90 100.5 L88.2 91.8 L79.5 90 L88.2 88.2 Z"
                    className="obs-prism-star"
                  />
                </svg>

                <div className="obs-prism-readout">
                  <div className="obs-prism-row">
                    <span>已点亮星域</span>
                    <strong className="mono">
                      {civ.litSystems} / {civ.totalSystems}
                    </strong>
                  </div>
                  <div className="obs-prism-row">
                    <span>累计测算</span>
                    <strong className="mono">
                      {civ.totalAnswered} 题 · {pct(civ.accuracy)}
                    </strong>
                  </div>
                  <div className="obs-prism-row">
                    <span>演进经验</span>
                    <strong className="mono">
                      {civ.levelInto} / {civ.levelNeed} XP
                    </strong>
                  </div>
                  <Meter
                    value={civ.levelNeed === 0 ? 0 : civ.levelInto / civ.levelNeed}
                    height={3}
                  />
                  <p className="obs-prism-note">
                    九道光谱各自独立校准，终归于中心原点「星」。
                  </p>
                </div>
              </div>
            </aside>

            {/* Subject Matrix */}
            <section className="obs-section lobby-sectors">
              <div className="obs-section-head">
                <div>
                  <span className="obs-section-code">学习态势</span>
                  <h2>学科星域矩阵</h2>
                </div>
                <div className="obs-section-actions">
                  <button
                    type="button"
                    className="obs-link-btn"
                    onClick={() => navigateFromDrawer('/texts')}
                  >
                    古诗文库
                  </button>
                  <button
                    type="button"
                    className="obs-link-btn"
                    onClick={() => navigateFromDrawer('/subjects')}
                  >
                    全部学科与真题 <Icon name="chevron-right" size={14} />
                  </button>
                </div>
              </div>

              <div className="obs-subject-grid">
                {activeSubjects.map((subject) => {
                  const mastery = computeSubjectMastery(subject.id, content.kps, kpStats);
                  const kpCount = content.kpsBySubject.get(subject.id)?.length ?? 0;
                  const qCount = content.questionsBySubject.get(subject.id)?.length ?? 0;
                  const due = dueBySubject.get(subject.id) ?? 0;
                  const crew = CREW_BY_ID.get(subject.id);
                  const seat = crew?.code ?? 'ZS-XX';
                  const spec = crew ? `${crew.name} · ${subject.name.charAt(0)}` : '';
                  return (
                    <button
                      type="button"
                      key={subject.id}
                      className="obs-subject-card"
                      style={{ ['--subject' as string]: subject.color }}
                      onClick={() => navigateFromDrawer(`/subject/${subject.id}`)}
                    >
                      <div className="obs-subject-top">
                        <span className="obs-subject-seat mono">{seat}</span>
                        <span className="obs-subject-spec">{spec}</span>
                      </div>
                      <div className="obs-subject-mid">
                        <strong>{subject.name}</strong>
                        <span className="obs-subject-pct mono">{pct(mastery)}</span>
                      </div>
                      <div className="obs-subject-bar">
                        <span
                          style={{
                            width: `${mastery == null ? 0 : Math.max(4, Math.round(mastery * 100))}%`,
                          }}
                        />
                      </div>
                      <div className="obs-subject-foot mono">
                        <span>
                          {kpCount} KP · {qCount} Q
                        </span>
                        <span className={due > 0 ? 'is-due' : ''}>
                          {due > 0 ? `${due} 待回流` : '稳定'}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Weak KPs & 7-Day Cadence */}
            <section className="obs-lower-grid lobby-lower">
              <div className="obs-panel obs-weak-panel">
                <div className="obs-panel-head">
                  <div className="obs-panel-tag">
                    <span className="obs-dot obs-dot--warn" />
                    <span>薄弱节点修补</span>
                  </div>
                  <button
                    type="button"
                    className="obs-link-btn"
                    onClick={() => navigateFromDrawer('/star')}
                  >
                    星图定位 <Icon name="chevron-right" size={13} />
                  </button>
                </div>

                {weak.length === 0 ? (
                  <div className="obs-empty-inline">
                    <p>尚无薄弱记录。完成第一组测算后，此处将自动排出最需补强的知识点坐标。</p>
                  </div>
                ) : (
                  <div className="obs-table">
                    {weak.map((kp) => {
                      const stat = kpStats.get(kp.id);
                      const mem = kpMemories.get(kp.id);
                      const subj = content.subjectsById.get(kp.subjectId);
                      return (
                        <div
                          key={kp.id}
                          className="obs-table-row"
                          role="button"
                          tabIndex={0}
                          onClick={() => navigateFromDrawer(`/kp/${kp.id}`)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') navigateFromDrawer(`/kp/${kp.id}`);
                          }}
                        >
                          <span
                            className="obs-row-stripe"
                            style={{ background: subj?.color ?? 'var(--accent)' }}
                          />
                          <div className="obs-row-main">
                            <div className="obs-row-title">
                              <strong>{kp.name}</strong>
                              <span className="obs-row-subj">{subj?.name}</span>
                            </div>
                            <div className="obs-row-sub">
                              <MasteryBadge mastery={stat?.mastery ?? null} />
                              {mem && mem.evidenceCount > 0 && mem.retention != null && (
                                <span className="mono obs-row-neg">
                                  负熵 {Math.round(mem.retention * 100)}%
                                </span>
                              )}
                            </div>
                          </div>
                          <button
                            type="button"
                            className="obs-mini-btn"
                            onClick={(e) => {
                              e.stopPropagation();
                              setDrawerOpen(false);
                              practiceKp(kp.id, kp.name);
                            }}
                          >
                            定向 5 题
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="obs-panel obs-cadence-panel">
                <div className="obs-panel-head">
                  <div className="obs-panel-tag">
                    <span className="obs-dot obs-dot--brass" />
                    <span>近七日练习节律</span>
                  </div>
                  <span className="obs-panel-meta mono">{weekTotal} 题 / 7D</span>
                </div>

                <div className="obs-cadence-bars">
                  {week.map((day) => {
                    const count = day.entry?.count ?? 0;
                    const acc = count > 0 ? (day.entry?.correct ?? 0) / count : 0;
                    const h = count === 0 ? 4 : Math.max(12, Math.round((count / weekMax) * 100));
                    const isToday = day.key === dateKey(now);
                    return (
                      <div className={`obs-bar-col ${isToday ? 'is-today' : ''}`} key={day.key}>
                        <span className="obs-bar-num mono">{count > 0 ? count : ''}</span>
                        <div className="obs-bar-track">
                          <div
                            className={`obs-bar-fill ${count === 0 ? 'is-empty' : ''}`}
                            style={{ height: `${h}%` }}
                            title={`${day.key} · ${count} 题 · 正确率 ${percent(acc)}`}
                          >
                            {count > 0 && (
                              <span
                                className="obs-bar-ok"
                                style={{ height: `${Math.round(acc * 100)}%` }}
                              />
                            )}
                          </div>
                        </div>
                        <span className="obs-bar-day mono">
                          {weekdayCN(new Date(`${day.key}T00:00:00`).getTime())}
                        </span>
                      </div>
                    );
                  })}
                </div>

                <div className="obs-cadence-foot">
                  <span>柱高为每日测算题量，亮铜段为正确占比</span>
                  <button
                    type="button"
                    className="obs-link-btn"
                    onClick={() => navigateFromDrawer('/stats')}
                  >
                    完整测算记录 <Icon name="chevron-right" size={13} />
                  </button>
                </div>
              </div>
            </section>
          </div>
        </div>
      </div>
    </div>
  );
}
