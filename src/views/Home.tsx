import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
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
import {
  OBS_FULLSCREEN_TOGGLE_EVENT,
  OBS_SCENE_CHANGE_EVENT,
  OBS_WARP_AIM_EVENT,
  OBS_WARP_PREVIEW_EVENT,
  consumeHomeFullscreen,
  dispatchFullscreenState,
  dispatchTransitionState,
} from '../lib/observatoryEvents';
import { Icon, type IconName } from '../components/Icon';
import { MasteryBadge, Meter } from '../components/ui';
import { ObservatoryViewport } from '../components/ObservatoryViewport';
import {
  CREW,
  CREW_BY_ID,
  OBSERVATORY_SCENES,
  STAR,
  crewAsset,
  resolveWarpOrigin,
  type CrewMember,
  type ObservatoryScene,
} from '../data/crew';
import '../styles-lobby-v3.css';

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
      label: '每日练习',
      count: 0,
      reveal: 'immediate',
    });
    if (!ok) toast('今日暂无待练题目，可前往学科页自由选择');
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
  const resolvedWarp = useMemo(
    () => resolveWarpOrigin(data.settings.observatoryWarp, scene),
    [data.settings.observatoryWarp, scene],
  );
  const warpCenter = useMemo<[number, number]>(
    () => [resolvedWarp.x, resolvedWarp.y],
    [resolvedWarp.x, resolvedWarp.y],
  );

  const activeCrewId = data.settings.activeCrewId ?? 'math';
  const activeCrew: CrewMember | null = CREW_BY_ID.get(activeCrewId) ?? null;
  const [showCrewPicker, setShowCrewPicker] = useState(false);
  const [uiHidden, setUiHidden] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [transitSeq, setTransitSeq] = useState(0);
  const [shaking, setShaking] = useState(false);
  const [isSceneTransitioning, setIsSceneTransitioning] = useState(false);
  const [isWarpReceding, setIsWarpReceding] = useState(false);
  const [isPreviewingWarp, setIsPreviewingWarp] = useState(false);
  const [lockedWarpCenter, setLockedWarpCenter] = useState<[number, number] | null>(null);
  const [aimingWarp, setAimingWarp] = useState(false);
  const [isNodding, setIsNodding] = useState(false);
  const [warpNotice, setWarpNotice] = useState<{ label: string; hint: string; index: string } | null>(
    null,
  );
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
    dispatchFullscreenState(uiHidden);
    window.dispatchEvent(new Event('obs:porthole-resize'));
    if (!uiHidden) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSceneTransitioningRef.current) setUiHidden(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.body.classList.remove('obs-ui-hidden');
      dispatchFullscreenState(false);
      window.dispatchEvent(new Event('obs:porthole-resize'));
    };
  }, [uiHidden]);

  useEffect(() => {
    dispatchTransitionState(isSceneTransitioning, isPreviewingWarp);
  }, [isSceneTransitioning, isPreviewingWarp]);

  // 切离首页时收起抽屉、下拉与提示，返回时如从其他页点击「全屏模式」则立即进入全屏
  useEffect(() => {
    if (!active) {
      setDrawerOpen(false);
      setShowCrewPicker(false);
      setAimingWarp(false);
      setIsPreviewingWarp(false);
      setUiHidden(false);
      if (noticeShowTimerRef.current) clearTimeout(noticeShowTimerRef.current);
      if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
      setWarpNotice(null);
      return;
    }
    if (consumeHomeFullscreen()) {
      setDrawerOpen(false);
      setShowCrewPicker(false);
      setUiHidden(true);
    }
  }, [active]);

  // 抽屉 ESC 收拢
  useEffect(() => {
    if (!drawerOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDrawerOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [drawerOpen]);

  // 点击外部收起角色切换下拉
  useEffect(() => {
    if (!showCrewPicker) return;
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;
      if (!target.closest('.lobby-crew-switch')) setShowCrewPicker(false);
    };
    window.addEventListener('pointerdown', onPointerDown);
    return () => window.removeEventListener('pointerdown', onPointerDown);
  }, [showCrewPicker]);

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

  const toggleUiHidden = (forced?: boolean) => {
    if (isSceneTransitioningRef.current) return;
    setShowCrewPicker(false);
    setDrawerOpen(false);
    setUiHidden((prev) => (typeof forced === 'boolean' ? forced : !prev));
  };

  const toggleDrawer = () => {
    setShowCrewPicker(false);
    setDrawerOpen((v) => !v);
  };

  const changeScene = (s: ObservatoryScene) => {
    setAimingWarp(false);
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

    const currentOrigin = resolveWarpOrigin(data.settings.observatoryWarp, scene);
    setLockedWarpCenter([currentOrigin.x, currentOrigin.y]);
    isSceneTransitioningRef.current = true;
    setIsSceneTransitioning(true);
    setIsWarpReceding(true);
    setTransitSeq((n) => n + 1);
    void playWarpSlipCue({ muted: data.settings.muted === true });

    recedeTimerRef.current = setTimeout(() => {
      setIsWarpReceding(false);
    }, 900);

    transitionTimerRef.current = setTimeout(() => {
      update((d) => updateSettings(d, { observatoryScene: s }));
    }, 380);

    shakeDelayTimerRef.current = setTimeout(() => {
      setShaking(true);
      shakeTimerRef.current = setTimeout(() => setShaking(false), 280);
    }, 520);

    if (nextNotice) {
      noticeShowTimerRef.current = setTimeout(() => {
        setWarpNotice(nextNotice);
        noticeTimerRef.current = setTimeout(() => setWarpNotice(null), 1900);
      }, 620);
    }

    unlockTimerRef.current = setTimeout(() => {
      isSceneTransitioningRef.current = false;
      setIsSceneTransitioning(false);
      setLockedWarpCenter(null);
    }, 1580);
  };

  const previewWarp = () => {
    if (isSceneTransitioningRef.current) return;
    setAimingWarp(false);
    setLockedWarpCenter(null);
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      void playWarpSlipCue({ muted: data.settings.muted === true });
      toast('已开启减弱动态效果，当前动效参数已保存');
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
  const previewWarpRef = useRef(previewWarp);
  previewWarpRef.current = previewWarp;
  const toggleUiHiddenRef = useRef(toggleUiHidden);
  toggleUiHiddenRef.current = toggleUiHidden;

  // 响应统一顶栏的场景切换、动效预览、焦点瞄准与全屏模式事件
  useEffect(() => {
    if (!active) return;
    const onSceneChange = (e: Event) => {
      const nextScene = (e as CustomEvent<{ scene?: ObservatoryScene }>).detail?.scene;
      if (nextScene) changeSceneRef.current(nextScene);
    };
    const onWarpPreview = () => {
      previewWarpRef.current();
    };
    const onWarpAim = (e: Event) => {
      const aiming = Boolean((e as CustomEvent<{ aiming?: boolean }>).detail?.aiming);
      setAimingWarp(aiming);
    };
    const onFullscreenToggle = (e: Event) => {
      const value = (e as CustomEvent<{ value?: boolean }>).detail?.value;
      toggleUiHiddenRef.current(value);
    };
    window.addEventListener(OBS_SCENE_CHANGE_EVENT, onSceneChange);
    window.addEventListener(OBS_WARP_PREVIEW_EVENT, onWarpPreview);
    window.addEventListener(OBS_WARP_AIM_EVENT, onWarpAim);
    window.addEventListener(OBS_FULLSCREEN_TOGGLE_EVENT, onFullscreenToggle);
    return () => {
      window.removeEventListener(OBS_SCENE_CHANGE_EVENT, onSceneChange);
      window.removeEventListener(OBS_WARP_PREVIEW_EVENT, onWarpPreview);
      window.removeEventListener(OBS_WARP_AIM_EVENT, onWarpAim);
      window.removeEventListener(OBS_FULLSCREEN_TOGGLE_EVENT, onFullscreenToggle);
    };
  }, [active]);

  // 首页键盘快捷键：[ / ] 切换背景场景，H 切换全屏模式，ESC 收起弹层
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
      if (e.key === 'Escape' && showCrewPicker) {
        setShowCrewPicker(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [active, drawerOpen, scene, showCrewPicker]);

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

  const openCountdownSettings = () => {
    navigate('/settings?tab=overview&focus=examCountdown');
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
    { label: '备考分析', path: '/advisor', icon: 'target' },
    { label: '知识图谱', path: '/star', icon: 'star' },
    { label: '错题本', path: '/wrong', icon: 'bookmark', badge: wrongCount > 0 ? wrongCount : undefined },
    { label: '全部学科', path: '/subjects', icon: 'grid' },
    { label: '古诗文库', path: '/texts', icon: 'book' },
    { label: '学习记录', path: '/stats', icon: 'chart' },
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

      {/* 全屏模式下的轻提示、场景快捷切换与退出按钮 */}
      {uiHidden && (
        <div
          className={`obs-ui-hidden-bar${isSceneTransitioning ? ' is-locked' : ''}`}
          role="region"
          aria-label="全屏模式控制栏"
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
          <span className="obs-ui-hidden-hint mono">ESC 退出</span>
          <button
            type="button"
            className="obs-ui-hidden-exit"
            disabled={isSceneTransitioning}
            onClick={() => {
              if (!isSceneTransitioning) setUiHidden(false);
            }}
          >
            退出全屏
          </button>
        </div>
      )}

      {/* 场景切换提示 */}
      {warpNotice && (
        <div
          key={`${warpNotice.index}-${warpNotice.label}`}
          className="hl-coord-lock"
          role="status"
          aria-live="polite"
        >
          <span className="hl-coord-rule" aria-hidden="true" />
          <span className="hl-coord-tag mono">SCENE · {warpNotice.index}</span>
          <strong className="hl-coord-title">{warpNotice.label}</strong>
          <span className="hl-coord-hint">{warpNotice.hint}</span>
        </div>
      )}

      {/* ═══ MAIN STAGE — Status Strip, Character & Right Command Column ═══ */}
      <main className="hl-stage">
        {/* Top-left airy status strip (unified TopBar sits consistently above) */}
        <div className="hl-subbar" aria-label="今日学习状态">
          <span className="hl-date">
            {shortDate} 周{weekdayCN(now)} · {greeting(now)}
          </span>

          {data.settings.showCountdown !== false && (
            <button
              type="button"
              className="hl-countdown"
              title="前往设置考试倒计时"
              onClick={openCountdownSettings}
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
        </div>

        {/* ZONE 2A — Character Stage */}
        {activeCrew && (
          <section
            className="hl-character-stage"
            aria-label="主页角色展示"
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

        {/* Prominent floating dialogue bubble beside character */}
        <button
          type="button"
          className="hl-speech-bubble"
          onClick={interactCrew}
          style={activeCrew ? { ['--crew-color' as string]: activeCrew.color } : undefined}
          aria-live="polite"
          aria-label={
            activeCrew
              ? `${activeCrew.name}：${speechLine || whisper}（点击继续对话）`
              : `${speechLine || whisper}`
          }
          title="点击继续对话"
        >
          <span className="hl-speech-bubble-head">
            <span className="hl-speech-bubble-dot" aria-hidden="true" />
            <span className="hl-speech-bubble-speaker">{activeCrew?.name ?? 'STAR'}</span>
            <span className="hl-speech-bubble-hint mono" aria-hidden="true">
              点击对话 ↻
            </span>
          </span>
          <span key={speechLine || whisper} className="hl-speech-bubble-text">
            {speechLine || whisper}
          </span>
        </button>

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
                      onClick={() => setShowCrewPicker((v) => !v)}
                      aria-expanded={showCrewPicker}
                      title="切换主页角色"
                    >
                      <span>切换角色</span>
                      <span className="hl-seat-pill-icon" aria-hidden="true">
                        ⇄
                      </span>
                    </button>
                    {showCrewPicker && (
                      <div className="obs-crew-picker" role="menu" aria-label="选择角色">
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
                    对话
                  </button>
                </div>
              </div>
            </>
          )}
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
                  <span className="hl-stat-label">已掌握知识点</span>
                  <span className="hl-stat-value">
                    <b>{kpProgress.mastered}</b>
                    <span>/ {kpProgress.total}</span>
                  </span>
                  <span className="hl-stat-sub">
                    {kpProgress.weakAll > 0 ? `薄弱待加强 ${kpProgress.weakAll}` : '点击查看进度'}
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
              aria-label={hasPlan ? `每日练习，待练 ${dailyDueTotal} 题` : '每日练习，今日已完成'}
            >
              <span className="hl-tile-icon" aria-hidden="true">
                <Icon name="sparkles" size={16} />
              </span>
              <span className="hl-tile-body">
                <span className="hl-tile-label">每日练习</span>
                <span className="hl-tile-status">
                  {hasPlan ? `待练 ${dailyDueTotal} 题` : '今日已完成'}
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
                <span className="hl-tile-label">勘探演练</span>
                <span className="hl-tile-status">
                  {data.expeditionRun ? '进行中' : '卡牌刷题'}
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
            <span className="hl-drawer-trigger-title">学习总览与更多</span>
            <span className="hl-drawer-trigger-hint">分析 · 图谱 · 错题 · 记录</span>
            <span className="hl-drawer-trigger-chevron" aria-hidden="true">
              <Icon name={drawerOpen ? 'chevron-down' : 'chevron-up'} size={14} />
            </span>
          </button>
        </aside>
      </main>

      {/* ═══ FULL FROSTED OVERVIEW & NAVIGATION DRAWER ═══ */}
      <div
        id="lobby-spectrum-drawer"
        className={`hl-drawer ${drawerOpen ? 'is-open' : ''}`}
        aria-hidden={!drawerOpen}
        role="dialog"
        aria-label="学习总览抽屉"
      >
        <button
          type="button"
          className="hl-drawer-backdrop"
          tabIndex={-1}
          aria-label="收起学习总览"
          onClick={() => setDrawerOpen(false)}
        />
        <div className="hl-drawer-panel">
          <header className="hl-drawer-head">
            <div className="hl-drawer-head-left">
              <span className="obs-dot obs-dot--white" aria-hidden="true" />
              <span className="hl-drawer-head-title">全科进度与功能导航</span>
              <span className="hl-drawer-head-lv mono">
                LV.{String(civ.level).padStart(2, '0')}
              </span>
            </div>
            <button
              type="button"
              className="hl-drawer-close"
              onClick={() => setDrawerOpen(false)}
              aria-label="收起学习总览"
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
                  <span>综合学习进度</span>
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
                    <span>已掌握学科</span>
                    <strong className="mono">
                      {civ.litSystems} / {civ.totalSystems}
                    </strong>
                  </div>
                  <div className="obs-prism-row">
                    <span>累计答题</span>
                    <strong className="mono">
                      {civ.totalAnswered} 题 · {pct(civ.accuracy)}
                    </strong>
                  </div>
                  <div className="obs-prism-row">
                    <span>当前经验</span>
                    <strong className="mono">
                      {civ.levelInto} / {civ.levelNeed} XP
                    </strong>
                  </div>
                  <Meter
                    value={civ.levelNeed === 0 ? 0 : civ.levelInto / civ.levelNeed}
                    height={3}
                  />
                  <p className="obs-prism-note">
                    各学科独立追踪掌握度，汇总呈现整体备考水平。
                  </p>
                </div>
              </div>
            </aside>

            {/* Subject Matrix */}
            <section className="obs-section lobby-sectors">
              <div className="obs-section-head">
                <div>
                  <span className="obs-section-code">学习进度</span>
                  <h2>各科掌握情况</h2>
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
                          {due > 0 ? `${due} 题待复习` : '稳定'}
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
                    <span>薄弱知识点</span>
                  </div>
                  <button
                    type="button"
                    className="obs-link-btn"
                    onClick={() => navigateFromDrawer('/star')}
                  >
                    图谱查看 <Icon name="chevron-right" size={13} />
                  </button>
                </div>

                {weak.length === 0 ? (
                  <div className="obs-empty-inline">
                    <p>尚无薄弱记录。完成第一组练习后，此处将自动排出最需补强的知识点。</p>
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
                                  记忆率 {Math.round(mem.retention * 100)}%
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
                  <span>柱高为每日答题量，高亮段为正确占比</span>
                  <button
                    type="button"
                    className="obs-link-btn"
                    onClick={() => navigateFromDrawer('/stats')}
                  >
                    完整学习记录 <Icon name="chevron-right" size={13} />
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
