import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../state/AppState';
import { computeSubjectMastery, weakKps } from '../engine/mastery';
import { computeKpMemoryStats } from '../engine/kpMemory';
import { computeStreak, history } from '../engine/stats';
import { computeCivilization } from '../engine/game';
import { planDaily } from '../engine/planner';
import { progressOf } from '../engine/session';
import { updateSettings } from '../engine/store';
import { topUpgrades } from '../engine/advisor';
import { playAudioCue } from '../engine/audio';
import {
  dateKey,
  formatDate,
  greeting,
  pct,
  percent,
  weekdayCN,
} from '../lib/format';
import { navigate } from '../lib/router';
import { isDaytime } from '../lib/theme';
import { Icon } from '../components/Icon';
import { MasteryBadge, Meter } from '../components/ui';
import { ObservatoryViewport } from '../components/ObservatoryViewport';
import {
  CREW,
  CREW_BY_ID,
  OBSERVATORY_SCENES,
  STAR,
  crewAsset,
  type CrewMember,
  type ObservatoryScene,
} from '../data/crew';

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
  const { data, resolvedTheme, content, questions, kpStats, planCtx, startSession, toast, update } = useApp();
  const now = Date.now();
  const plan = planDaily(planCtx);
  const today = data.dailyLog[dateKey(now)];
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

  const hasPlan = plan.dueTotal > 0 || plan.fresh.length > 0;
  const estimatedMin = hasPlan
    ? Math.max(1, Math.round(plan.dueTotal * 0.8 + plan.fresh.length * 1.7))
    : 0;
  const todayAcc = today && today.count > 0 ? today.correct / today.count : null;
  const wrongCount = Object.keys(data.wrong).length;
  const activeSession = data.session && !data.session.finishedAt ? data.session : null;
  const dailyGoal = Math.max(1, data.settings.dailyNew + data.settings.dailyReview);
  const dailyProgress = Math.min(1, (today?.count ?? 0) / dailyGoal);
  const examDays = data.settings.examTargetDate
    ? Math.ceil((new Date(`${data.settings.examTargetDate}T00:00:00`).getTime() - new Date(new Date(now).toDateString()).getTime()) / 86400000)
    : null;
  const priority = useMemo(
    () => topUpgrades(content.kps, kpStats, kpMemories, content.questionCountByKp, { limit: 1 })[0],
    [content.kps, content.questionCountByKp, kpStats, kpMemories],
  );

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

  const hour = new Date(now).getHours();

  // — Observatory state —
  const scene: ObservatoryScene = data.settings.observatoryScene ?? 'planet_orbit';
  const sceneLabel = OBSERVATORY_SCENES.find((s) => s.id === scene)?.label ?? '场景';
  const activeCrewId = data.settings.activeCrewId ?? 'math';
  const activeCrew: CrewMember | null = CREW_BY_ID.get(activeCrewId) ?? null;
  const [showScenePicker, setShowScenePicker] = useState(false);
  const [showCrewPicker, setShowCrewPicker] = useState(false);
  const [uiHidden, setUiHidden] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [transitSeq, setTransitSeq] = useState(0);
  const [shaking, setShaking] = useState(false);
  const [isSceneTransitioning, setIsSceneTransitioning] = useState(false);
  const isSceneTransitioningRef = useRef(false);
  const transitionTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const shakeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const unlockTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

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

  // 切离大厅时收起抽屉与下拉，返回时保持干净首屏（组件常驻挂载，状态不会自动重置）
  useEffect(() => {
    if (active) return;
    setDrawerOpen(false);
    setShowScenePicker(false);
    setShowCrewPicker(false);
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
      if (shakeTimerRef.current) clearTimeout(shakeTimerRef.current);
      if (unlockTimerRef.current) clearTimeout(unlockTimerRef.current);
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
      speak([today?.count ? `已经完成了 ${today.count} 题，收尾后早点休息。` : '夜已深，只需落下一题，确认坐标仍在。'], 'pose_rest');
    } else if (entropyWarningCount > 0 && activeCrew.warningLines.length) {
      speak(activeCrew.warningLines, 'pose_guide');
    } else if ((today?.count ?? 0) >= data.settings.dailyNew + data.settings.dailyReview || streak >= 7) {
      speak([`连续观测第 ${streak} 天，今日 ${today?.count ?? 0} 题已入轨。`, ...activeCrew.praiseLines], 'pose_praise');
    } else if (activeSession || (today?.count ?? 0) > 0) {
      speak([`今日已完成 ${today?.count ?? 0} 题，节奏保持得很好。`, ...activeCrew.idleLines], 'pose_focus');
    }
  // Speech responds only when the companion or real learning state changes.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeCrewId, entropyWarningCount, today?.count, activeSession?.id]);

  useEffect(() => {
    const root = document.querySelector<HTMLElement>('.obs-lobby');
    if (!root || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let frame = 0;
    const move = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse') return;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        root.style.setProperty('--px', `${(event.clientX / window.innerWidth - .5) * 2}`);
        root.style.setProperty('--py', `${(event.clientY / window.innerHeight - .5) * 2}`);
      });
    };
    const reset = () => { root.style.setProperty('--px', '0'); root.style.setProperty('--py', '0'); };
    root.addEventListener('pointermove', move);
    root.addEventListener('pointerleave', reset);
    return () => { cancelAnimationFrame(frame); root.removeEventListener('pointermove', move); root.removeEventListener('pointerleave', reset); };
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

  const changeScene = (s: ObservatoryScene) => {
    setShowScenePicker(false);
    if (isSceneTransitioningRef.current || s === scene) return;
    if (transitionTimerRef.current) clearTimeout(transitionTimerRef.current);
    if (shakeTimerRef.current) clearTimeout(shakeTimerRef.current);
    if (unlockTimerRef.current) clearTimeout(unlockTimerRef.current);

    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      update((d) => updateSettings(d, { observatoryScene: s }));
      return;
    }

    // 动画播放期间锁定切换与退出控件，防止连点打断过场
    isSceneTransitioningRef.current = true;
    setIsSceneTransitioning(true);

    // 1. 落地窗整体磨砂变黑 -> 2. 地板缝隙氛围灯亮起 -> 3. 同步复明消失
    setTransitSeq((n) => n + 1);

    // 玻璃变黑后（~450ms）切换天体场景并附带微幅震动
    transitionTimerRef.current = setTimeout(() => {
      update((d) => updateSettings(d, { observatoryScene: s }));
      setShaking(true);
      shakeTimerRef.current = setTimeout(() => setShaking(false), 420);
    }, 450);

    // 1.70s 动画完成后解锁交互
    unlockTimerRef.current = setTimeout(() => {
      isSceneTransitioningRef.current = false;
      setIsSceneTransitioning(false);
    }, 1720);
  };

  const changeCrew = (id: string) => {
    update((d) => updateSettings(d, { activeCrewId: id }));
    void playAudioCue('cause_tagged', { pack: data.settings.audioPack ?? 'quiet', muted: data.settings.muted, volume: 0.32 });
    setShowCrewPicker(false);
  };

  const interactCrew = () => {
    handleCrewClick();
    void playAudioCue('next_question', { pack: data.settings.audioPack ?? 'quiet', muted: data.settings.muted, volume: 0.28 });
  };

  const isLight = resolvedTheme === 'light';
  const toggleTheme = () => {
    const nextResolved = isLight ? 'dark' : 'light';
    const natural = isDaytime() ? 'light' : 'dark';
    const next = nextResolved === natural ? 'auto' : nextResolved;
    update((d) => updateSettings(d, { theme: next }));
  };

  // Whisper from STAR or current crew warning
  const whisper = useMemo(() => {
    if (entropyWarningCount > 0 && activeCrew && activeCrew.warningLines.length > 0) {
      return pickRandom(activeCrew.warningLines, now % activeCrew.warningLines.length);
    }
    return STAR.whisperLines(hour, today?.count ?? 0, civ.litSystems);
  }, [activeCrew, entropyWarningCount, hour, today?.count, civ.litSystems, now]);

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

  return (
    <div
      data-scene={scene}
      className={`obs-view obs-home obs-lobby ${uiHidden ? 'is-ui-hidden' : ''} ${
        drawerOpen ? 'is-drawer-open' : ''
      }`}
    >
      {/* ═══ 全屏落地舷窗背景（程序化宇宙动效，铺满整个视口） ═══ */}
      <div className={`obs-porthole-bg${shaking ? ' is-shaking' : ''}`} aria-hidden="true">
        {/* Static star fallback: visible when WebGL hasn't rendered yet */}
        <div className="obs-porthole-static" aria-hidden="true" />
        <ObservatoryViewport
          scene={scene}
          theme={resolvedTheme}
          opacity={uiHidden ? 1 : 0.94}
          className="obs-porthole-canvas"
          onReady={handleCanvasReady}
          transitSeq={transitSeq}
          active={active}
        />
        <div className="obs-porthole-frame" />
      </div>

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

      {/* ═══ 顶部轻 HUD：身份 / 等级整合 / 遥测 / 场景与环境 ═══ */}
      <header className="lobby-hud">
        <div className="lobby-hud-id">
          <span className="lobby-mark" aria-hidden="true">
            <Icon name="sparkles" size={15} filled />
          </span>
          <span className="lobby-id-text">
            <span className="lobby-kicker">知星观测站</span>
            <span className="lobby-id-line">
              <h1 className="lobby-h1">观测大厅</h1>
              <span className="lobby-date mono">
                {greeting(now)} · {formatDate(now)} 周{weekdayCN(now)}
              </span>
            </span>
          </span>
        </div>

        {data.settings.showCountdown !== false && <button type="button" className="lobby-countdown" title="设置备考目标日" onClick={() => {
          const label = window.prompt('目标名称', data.settings.examTargetLabel ?? '一诊');
          if (label == null) return;
          const date = window.prompt('目标日期（YYYY-MM-DD）', data.settings.examTargetDate ?? '');
          if (date == null) return;
          if (date && !/^\d{4}-\d{2}-\d{2}$/.test(date)) { toast('日期格式请使用 YYYY-MM-DD'); return; }
          update((d) => updateSettings(d, { examTargetLabel: label.trim() || '目标考试', examTargetDate: date }));
        }}><span>{data.settings.examTargetLabel ?? '一诊'}</span><b>{examDays == null ? '设定目标日' : examDays < 0 ? '已过期' : `还有 ${examDays} 天`}</b></button>}

        <div className="lobby-hud-telemetry">
          <div className="obs-tele-cell">
            <span>连续观测</span>
            <strong className="mono">{streak} d</strong>
          </div>
          <div className="obs-tele-cell">
            <span>今日校准</span>
            <strong className="mono">{today?.count ?? 0}</strong>
          </div>
          <div className="obs-tele-cell">
            <span>熵增预警</span>
            <strong className={`mono ${entropyWarningCount > 0 ? 'is-warn' : ''}`}>
              {entropyWarningCount}
            </strong>
          </div>
        </div>

        <div className="lobby-hud-tools">
          {/* 场景切换器 */}
          <div className="obs-scene-switcher">
            <button
              type="button"
              className={`obs-scene-btn mono ${showScenePicker ? 'is-active' : ''}`}
              aria-expanded={showScenePicker}
              disabled={isSceneTransitioning}
              onClick={() => {
                if (!isSceneTransitioning) {
                  setShowCrewPicker(false);
                  setShowScenePicker((v) => !v);
                }
              }}
              title="切换观测站天体场景"
            >
              <span>{sceneLabel}</span>
              <Icon name="chevron-down" size={12} />
            </button>
            {showScenePicker && (
              <div className="obs-scene-picker" role="menu" aria-label="天体场景选择">
                {OBSERVATORY_SCENES.map((s) => (
                  <button
                    type="button"
                    key={s.id}
                    role="menuitemradio"
                    aria-checked={s.id === scene}
                    className={`obs-scene-option ${s.id === scene ? 'is-active' : ''}`}
                    disabled={isSceneTransitioning}
                    onClick={() => changeScene(s.id)}
                  >
                    <strong>{s.label}</strong>
                    <span className="mono">{s.hint}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
          <button
            type="button"
            className={`obs-scene-btn obs-hide-ui-btn mono ${uiHidden ? 'is-active' : ''}`}
            aria-pressed={uiHidden}
            disabled={isSceneTransitioning}
            onClick={toggleUiHidden}
            title={uiHidden ? '恢复观测台界面 (ESC)' : '隐藏前端界面以纯享/检视舷窗背景'}
          >
            {uiHidden ? '显示界面' : '隐藏界面'}
          </button>
          <button
            type="button"
            className="lobby-hud-icon-btn"
            onClick={toggleTheme}
            aria-label={isLight ? '切换到夜幕主题' : '切换到晨曦主题'}
            title={isLight ? '切换到夜幕主题' : '切换到晨曦主题'}
          >
            <Icon name="sun" size={15} />
          </button>
          <button
            type="button"
            className="lobby-hud-icon-btn"
            onClick={() => navigate('/settings')}
            aria-label="系统校准"
            title="系统校准"
          >
            <Icon name="sliders" size={15} />
          </button>
        </div>
      </header>

      {/* ═══ 大厅主舞台：视口天文景框 + 左下电影感角色席位 + 右侧主战巨卡/双翼/码头 ═══ */}
      <main className="lobby-stage lobby-stage--arch">
        {/* 视口天文景框：四角准星 / 方位刻度 / 场景读数（纯装饰，不拦截指针） */}
        <div className="lobby-viewframe" aria-hidden="true">
          <span className="lobby-viewframe-corner lobby-viewframe-corner--tl" />
          <span className="lobby-viewframe-corner lobby-viewframe-corner--tr" />
          <span className="lobby-viewframe-corner lobby-viewframe-corner--bl" />
          <span className="lobby-viewframe-corner lobby-viewframe-corner--br" />
          <span className="lobby-viewframe-scale lobby-viewframe-scale--top" />
          <span className="lobby-viewframe-scale lobby-viewframe-scale--bottom" />
        </div>

        {/* 左下电影感角色席位：立绘站在舷窗前，铭牌 / 换班 / 星语收敛为底部字幕席 */}
        <section className="lobby-figure lobby-seat" aria-label="值守席位">
          {activeCrew && (
            <button
              type="button"
              className="lobby-portrait-wrap"
              onClick={interactCrew}
              aria-label={`${activeCrew.name} · 点击互动`}
            >
              <span
                className="lobby-portrait-glow"
                style={{ ['--crew-color' as string]: activeCrew.color }}
                aria-hidden="true"
              />
              <img
                src={crewAsset(activeCrew, speechPose === 'base' ? 'base' : speechPose)}
                alt={activeCrew.name}
                className="lobby-portrait"
                draggable={false}
              />
              {previousPose && previousPose !== speechPose && <img
                src={crewAsset(activeCrew, previousPose === 'base' ? 'base' : previousPose)}
                alt=""
                className="lobby-portrait lobby-portrait--leaving"
                aria-hidden="true"
                draggable={false}
              />}
            </button>
          )}

          <div
            className="lobby-anchor lobby-seat-plate"
            style={activeCrew ? { ['--crew-color' as string]: activeCrew.color } : undefined}
          >
            {activeCrew && (
              <div className="lobby-nameplate-row">
                <div className="lobby-nameplate">
                  <span className="lobby-nameplate-bar" aria-hidden="true" />
                  <span className="mono lobby-nameplate-code">{activeCrew.code}</span>
                  <strong>{activeCrew.name}</strong>
                  <span className="lobby-nameplate-title">{activeCrew.title}</span>
                </div>
                <div className="lobby-crew-switch">
                  <button
                    type="button"
                    className={`obs-crew-pick-btn mono ${showCrewPicker ? 'is-active' : ''}`}
                    onClick={() => {
                      setShowScenePicker(false);
                      setShowCrewPicker((v) => !v);
                    }}
                    aria-expanded={showCrewPicker}
                    title="切换值守席位"
                  >
                    <span>换班</span>
                    <span className="obs-crew-switch-icon">⇄</span>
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
                          <span className="obs-crew-pick-subj">{c.title.replace(/星域.*/, '')}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                <button type="button" className="lobby-listen-btn" onClick={interactCrew}>✦ 倾听</button>
              </div>
            )}

            <div className="lobby-whisper">
              <span className="obs-whisper-dot" aria-hidden="true" />
              <p className="obs-whisper">{speechLine || whisper}</p>
            </div>
          </div>
        </section>

        <aside className="lobby-telemetry-wing" aria-label="学习态势">
          <section className="lobby-wing-card lobby-cadence-card">
            <div className="lobby-wing-title"><strong>今日节律</strong><span className="mono">{today?.count ?? 0} / {dailyGoal}</span></div>
            <div className="lobby-progress-track"><i style={{ width: `${dailyProgress * 100}%` }} /></div>
            <div className="lobby-week-dots" aria-label="近七日练习趋势">
              {week.map((day) => <span key={day.key} title={`${day.key} · ${day.entry?.count ?? 0} 题`} style={{ opacity: Math.max(.25, Math.min(1, (day.entry?.count ?? 0) / weekMax)) }} />)}
              <small>近七日 · {weekTotal} 题</small>
            </div>
          </section>
          <section className="lobby-wing-card lobby-subject-card">
            <div className="lobby-wing-title"><strong>学科掌握态势</strong><button type="button" onClick={() => navigate('/star')}>全科星图 ↗</button></div>
            {(data.settings.examSubjects ?? data.settings.selectedSubjects ?? []).map((id) => content.subjectsById.get(id)).filter((s): s is NonNullable<typeof s> => Boolean(s)).slice(0, 4).map((subject) => {
              const mastery = computeSubjectMastery(subject.id, content.kps, kpStats);
              const pctValue = mastery == null ? 0 : Math.round(mastery * 100);
              return (
                <button
                  type="button"
                  className="lobby-subject-row"
                  key={subject.id}
                  onClick={() => {
                    const crew = CREW.find((c) => c.id === subject.id);
                    if (crew) changeCrew(crew.id);
                    else navigate(`/subject/${subject.id}`);
                  }}
                >
                  <i className="lobby-subject-dot" style={{ background: subject.color }} aria-hidden="true" />
                  <b>{subject.name}</b>
                  <span className="lobby-subject-track">
                    <i style={{ width: `${pctValue}%`, background: subject.color }} />
                  </span>
                  <span className="mono">{mastery == null ? '—' : `${pctValue}%`}</span>
                </button>
              );
            })}
          </section>
          <button type="button" className="lobby-priority-card" onClick={() => priority ? practiceKp(priority.kpIds[0], priority.block) : navigate('/subjects')}>
            <span>优先突破</span><strong>{priority?.block ?? (weak[0]?.name ?? '开始首轮诊断')}</strong><small>打开定向练习 →</small>
          </button>
        </aside>

        {/* 右侧指挥区：主战巨卡（今日常务） + 双战术翼卡 + 精密功能码头 */}
        <aside className="lobby-command" aria-label="出击引导">
          <section className="lobby-sortie lobby-mega obs-panel" aria-label="今日常务测算">
            <div className="obs-panel-head lobby-mega-head">
              <div className="obs-panel-tag">
                <span className="obs-dot obs-dot--brass" />
                <span>今日常务测算</span>
              </div>
              <span className="obs-panel-meta mono">
                {todayAcc != null ? `今日正确率 ${percent(todayAcc)}` : '待启航'}
              </span>
            </div>

            <div className="lobby-sortie-body lobby-mega-body">
              {activeSession && resumeProgress && (
                <button
                  type="button"
                  className="lobby-resume"
                  onClick={() => navigate('/session')}
                >
                  <span className="obs-live-dot" />
                  <span className="lobby-resume-copy">
                    <strong className="lobby-resume-title">{activeSession.config.label}</strong>
                    <span className="mono">
                      {resumeProgress.answered} / {resumeProgress.total} 题已完成
                    </span>
                  </span>
                  <span className="lobby-resume-go">
                    继续 <Icon name="chevron-right" size={14} />
                  </span>
                  <span className="lobby-resume-bar" aria-hidden="true">
                    <Meter
                      value={
                        resumeProgress.total === 0
                          ? 0
                          : resumeProgress.answered / resumeProgress.total
                      }
                      height={2}
                    />
                  </span>
                </button>
              )}

              <div className="lobby-sortie-metrics">
                <div className="lobby-metric">
                  <span className="lobby-metric-label">待回流复习</span>
                  <b className="lobby-metric-val mono">{plan.dueTotal}</b>
                  <span className="lobby-metric-sub">到期 SRS 队列</span>
                </div>
                <div className="lobby-metric">
                  <span className="lobby-metric-label">今日新坐标</span>
                  <b className="lobby-metric-val mono">{plan.fresh.length}</b>
                  <span className="lobby-metric-sub">前置解锁配额</span>
                </div>
                <div className="lobby-metric">
                  <span className="lobby-metric-label">预计耗时</span>
                  <b className="lobby-metric-val mono">
                    {estimatedMin}
                    <small>min</small>
                  </b>
                  <span className="lobby-metric-sub">单次专注完成</span>
                </div>
              </div>

              <button
                type="button"
                className="lobby-cta"
                onClick={startDaily}
                disabled={!hasPlan}
              >
                <span className="lobby-cta-main">
                  <Icon name="play" size={16} filled />
                  <span>{hasPlan ? '启动今日常务测算' : '今日序列已清空'}</span>
                </span>
                <span className="lobby-cta-sub mono">
                  {hasPlan ? `预计 ${estimatedMin} 分钟` : '前往自由探索'}
                </span>
              </button>
            </div>
          </section>

          {/* 双战术翼卡：远星勘探 / 一诊参谋 */}
          <div className="lobby-wings" aria-label="战术翼卡">
            <button
              type="button"
              className="lobby-wing lobby-wing--expedition"
              onClick={() => navigate('/battle')}
            >
              <span className="lobby-wing-icon" aria-hidden="true">
                <Icon name="compass" size={17} />
              </span>
              <span className="lobby-wing-copy">
                <b>远星勘探</b>
                <small>{data.expeditionRun ? '航次进行中' : '探索星海，积累测算'}</small>
              </span>
              <Icon name="chevron-right" size={14} className="lobby-wing-arrow" />
            </button>
            <button
              type="button"
              className="lobby-wing lobby-wing--advisor"
              onClick={() => navigate('/advisor')}
            >
              <span className="lobby-wing-icon" aria-hidden="true">
                <Icon name="target" size={17} />
              </span>
              <span className="lobby-wing-copy">
                <b>一诊参谋</b>
                <small>估分与提分建议</small>
              </span>
              <Icon name="chevron-right" size={14} className="lobby-wing-arrow" />
            </button>
          </div>

          {/* 精密功能码头：四格功能单元 + 光谱解析抽屉手柄 */}
          <nav className="lobby-dock" aria-label="精密功能码头">
            <div className="lobby-dock-rail">
              <button type="button" className="lobby-dock-cell" onClick={() => navigate('/papers')}>
                <Icon name="book" size={14} />
                <span>真题套卷</span>
              </button>
              <button type="button" className="lobby-dock-cell" onClick={() => navigate('/star')}>
                <Icon name="star" size={14} />
                <span>全科星图</span>
              </button>
              <button type="button" className="lobby-dock-cell" onClick={() => navigate('/wrong')}>
                <Icon name="bookmark" size={14} />
                <span>偏差档案</span>
                {wrongCount > 0 && <em className="mono">{wrongCount}</em>}
              </button>
              <button type="button" className="lobby-dock-cell" onClick={() => navigate('/subjects')}>
                <Icon name="grid" size={14} />
                <span>学科星域</span>
              </button>
              <button type="button" className="lobby-dock-cell" onClick={() => navigate('/stats')}>
                <Icon name="chart" size={14} />
                <span>观测记录</span>
              </button>
            </div>
            <button
              type="button"
              className="lobby-drawer-handle lobby-dock-handle"
              onClick={toggleDrawer}
              aria-expanded={drawerOpen}
              aria-controls="lobby-spectrum-drawer"
            >
              <span className="lobby-drawer-spectrum" aria-hidden="true">
                {CREW.map((c) => (
                  <i key={c.id} style={{ background: c.color }} />
                ))}
              </span>
              <span className="lobby-drawer-handle-text">
                <b>光谱解析</b>
                <small>全科学情与成长档案</small>
              </span>
              <span className="lobby-drawer-chevron" aria-hidden="true">
                <Icon name={drawerOpen ? 'chevron-down' : 'chevron-up'} size={15} />
              </span>
            </button>
          </nav>
        </aside>

        {/* ═══ 可展开光谱抽屉：光谱合束 / 学科矩阵 / 薄弱节点 / 7 日节律 ═══ */}
        <div
          id="lobby-spectrum-drawer"
          className={`lobby-drawer ${drawerOpen ? 'is-open' : ''}`}
          aria-hidden={!drawerOpen}
          role="dialog"
          aria-label="光谱解析抽屉"
        >
          <button
            type="button"
            className="lobby-drawer-backdrop"
            tabIndex={-1}
            aria-label="收拢光谱解析"
            onClick={() => setDrawerOpen(false)}
          />
          <div className="lobby-drawer-panel">
            <header className="lobby-drawer-head">
              <div className="obs-panel-tag">
                <span className="obs-dot obs-dot--white" />
                <span>全科光谱观测</span>
              </div>
              <button
                type="button"
                className="lobby-drawer-close"
                onClick={() => setDrawerOpen(false)}
                aria-label="收拢光谱解析"
              >
                <Icon name="close" size={17} />
              </button>
            </header>

            <div className="lobby-drawer-body">
              <aside className="obs-panel obs-prism">
                <div className="obs-panel-head">
                  <div className="obs-panel-tag">
                    <span className="obs-dot obs-dot--white" />
                    <span>观测者档案 · 光谱合束</span>
                  </div>
                  <span className="obs-panel-meta mono">LV.{String(civ.level).padStart(2, '0')}</span>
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

              <section className="obs-section lobby-sectors">
                <div className="obs-section-head">
                  <div>
                      <span className="obs-section-code">学习态势</span>
                    <h2>学科星域矩阵</h2>
                  </div>
                  <div className="obs-section-actions">
                    <button type="button" className="obs-link-btn" onClick={() => navigate('/texts')}>
                      古诗文库
                    </button>
                    <button type="button" className="obs-link-btn" onClick={() => navigate('/subjects')}>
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
                        onClick={() => navigate(`/subject/${subject.id}`)}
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

              <section className="obs-lower-grid lobby-lower">
                <div className="obs-panel obs-weak-panel">
                  <div className="obs-panel-head">
                    <div className="obs-panel-tag">
                      <span className="obs-dot obs-dot--warn" />
                      <span>薄弱节点修补</span>
                    </div>
                    <button type="button" className="obs-link-btn" onClick={() => navigate('/star')}>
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
                            onClick={() => navigate(`/kp/${kp.id}`)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') navigate(`/kp/${kp.id}`);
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
                    <button type="button" className="obs-link-btn" onClick={() => navigate('/stats')}>
                      完整测算记录 <Icon name="chevron-right" size={13} />
                    </button>
                  </div>
                </div>
              </section>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
