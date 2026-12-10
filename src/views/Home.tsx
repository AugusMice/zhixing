import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../state/AppState';
import { computeSubjectMastery, weakKps } from '../engine/mastery';
import { computeKpMemoryStats } from '../engine/kpMemory';
import { computeStreak, history } from '../engine/stats';
import { computeCivilization } from '../engine/game';
import { planDaily } from '../engine/planner';
import { progressOf } from '../engine/session';
import { updateSettings } from '../engine/store';
import {
  dateKey,
  formatDate,
  greeting,
  pct,
  percent,
  weekdayCN,
} from '../lib/format';
import { navigate } from '../lib/router';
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
  const [pose, setPose] = useState<'base' | 'pose_praise' | 'pose_guide' | 'pose_focus'>('base');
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
  const activeCrewId = data.settings.activeCrewId ?? 'math';
  const activeCrew: CrewMember | null = CREW_BY_ID.get(activeCrewId) ?? null;
  const [showScenePicker, setShowScenePicker] = useState(false);
  const [showCrewPicker, setShowCrewPicker] = useState(false);
  const [uiHidden, setUiHidden] = useState(false);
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

  // Cleanup timers on unmount to prevent memory leaks
  useEffect(() => {
    return () => {
      if (transitionTimerRef.current) clearTimeout(transitionTimerRef.current);
      if (shakeTimerRef.current) clearTimeout(shakeTimerRef.current);
      if (unlockTimerRef.current) clearTimeout(unlockTimerRef.current);
    };
  }, []);

  const { line: speechLine, pose: speechPose, speak } = useSpeech(activeCrew);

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
    setUiHidden((prev) => !prev);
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
    setShowCrewPicker(false);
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

  return (
    <div className={`obs-view obs-home ${uiHidden ? 'is-ui-hidden' : ''}`}>
      {/* ═══ 全屏落地舷窗背景（程序化宇宙动效） ═══ */}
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

      {/* ═══ 顶部观测站仪眉 ═══ */}
      <header className="obs-topbar">
        <div className="obs-topbar-left">
          <div className="obs-kicker">
            <span className="obs-kicker-code">OBS-HALL // 01</span>
            <span className="obs-kicker-sep">/</span>
            <span>
              {greeting(now)} · {formatDate(now)} 周{weekdayCN(now)}
            </span>
          </div>
          <h1 className="obs-page-h1">观测大厅</h1>
        </div>

        <div className="obs-topbar-telemetry">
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
          {/* 场景切换器 */}
          <div className="obs-scene-switcher">
            <button
              type="button"
              className="obs-scene-btn mono"
              aria-expanded={showScenePicker}
              disabled={isSceneTransitioning}
              onClick={() => {
                if (!isSceneTransitioning) setShowScenePicker((v) => !v);
              }}
              title="切换观测站天体场景"
            >
              {OBSERVATORY_SCENES.find((s) => s.id === scene)?.label ?? '场景'}
            </button>
            {showScenePicker && (
              <div className="obs-scene-picker">
                {OBSERVATORY_SCENES.map((s) => (
                  <button
                    type="button"
                    key={s.id}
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
        </div>
      </header>

      {/* ═══ 未完成会话条 ═══ */}
      {activeSession && (
        <button type="button" className="obs-banner-resume" onClick={() => navigate('/session')}>
          <span className="obs-live-dot" />
          <div className="obs-banner-copy">
            <strong>测算序列中断中 · {activeSession.config.label}</strong>
            <span className="mono">
              {Object.keys(activeSession.answers).length} / {activeSession.queue.length} 题已完成
            </span>
          </div>
          <div className="obs-banner-bar">
            <Meter
              value={
                progressOf(activeSession).total === 0
                  ? 0
                  : progressOf(activeSession).answered / progressOf(activeSession).total
              }
              height={3}
            />
          </div>
          <span className="obs-banner-go">
            继续测算 <Icon name="chevron-right" size={14} />
          </span>
        </button>
      )}

      {/* ═══ 主观测台：左常务测算 / 中学科娘值守 / 右光谱合束 ═══ */}
      <section className="obs-bridge-grid">

        {/* 左：常务测算台 */}
        <div className="obs-panel obs-console">
          <div className="obs-panel-head">
            <div className="obs-panel-tag">
              <span className="obs-dot obs-dot--brass" />
              <span>ROUTINE COMPUTATION · 常务测算</span>
            </div>
            <span className="obs-panel-meta mono">
              {todayAcc != null ? `ACC ${percent(todayAcc)}` : 'STANDBY'}
            </span>
          </div>

          <div className="obs-console-body">
            <div className="obs-console-metrics">
              <div className="obs-metric">
                <span className="obs-metric-label">待回流复习</span>
                <b className="obs-metric-val mono">{plan.dueTotal}</b>
                <span className="obs-metric-sub">到期 SRS 队列</span>
              </div>
              <div className="obs-metric">
                <span className="obs-metric-label">今日新坐标</span>
                <b className="obs-metric-val mono">{plan.fresh.length}</b>
                <span className="obs-metric-sub">按前置解锁配额</span>
              </div>
              <div className="obs-metric">
                <span className="obs-metric-label">预计耗时</span>
                <b className="obs-metric-val mono">
                  {estimatedMin}
                  <small>min</small>
                </b>
                <span className="obs-metric-sub">建议单次专注完成</span>
              </div>
            </div>

            <div className="obs-console-actions">
              <button
                type="button"
                className="obs-btn obs-btn--primary"
                onClick={startDaily}
                disabled={!hasPlan}
              >
                <Icon name="play" size={15} filled />
                <span>{hasPlan ? '启动今日常务测算' : '今日序列已清空'}</span>
                <span className="obs-btn-code mono">ENTER</span>
              </button>

              <button
                type="button"
                className="obs-btn obs-btn--ghost"
                onClick={() => navigate('/star')}
              >
                <Icon name="star" size={15} />
                <span>展开全科星图</span>
              </button>

              <button
                type="button"
                className="obs-btn obs-btn--ghost"
                onClick={() => navigate('/wrong')}
              >
                <Icon name="bookmark" size={15} />
                <span>偏差档案</span>
                {wrongCount > 0 && <em className="mono">{wrongCount}</em>}
              </button>
            </div>
          </div>

          <div className="obs-console-foot">
            <span className="obs-whisper-dot" aria-hidden="true" />
            <p className="obs-whisper">{whisper}</p>
            <span className="obs-whisper-sig mono">
              {activeCrew ? `${activeCrew.code} // ${activeCrew.name}` : 'ZS-00 // 星'}
            </span>
          </div>
        </div>

        {/* 中：学科娘值守区（透明穿透落地大舷窗） */}
        <div className="obs-crew-stage" aria-label="值守席位">
          {/* 席位切换 */}
          <div className="obs-crew-switcher">
            <button
              type="button"
              className="obs-crew-pick-btn mono"
              onClick={() => setShowCrewPicker((v) => !v)}
              title="切换值守席位"
            >
              {activeCrew ? `${activeCrew.code} ${activeCrew.name}` : 'ZS-00 星'}
              <span className="obs-crew-switch-icon">⇄</span>
            </button>
            {showCrewPicker && (
              <div className="obs-crew-picker">
                {CREW.map((c) => (
                  <button
                    type="button"
                    key={c.id}
                    className={`obs-crew-pick-option ${c.id === activeCrewId ? 'is-active' : ''}`}
                    style={{ ['--crew-color' as string]: c.color }}
                    onClick={() => changeCrew(c.id)}
                  >
                    <span className="obs-crew-pick-code mono">{c.code}</span>
                    <span>{c.name}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* 立绘主体 */}
          {activeCrew && (
            <button
              type="button"
              className="obs-crew-portrait-wrap"
              onClick={handleCrewClick}
              aria-label={`${activeCrew.name} · 点击互动`}
            >
              <img
                src={crewAsset(activeCrew, speechPose === 'base' ? 'base' : speechPose)}
                alt={activeCrew.name}
                className="obs-crew-portrait"
                draggable={false}
              />
            </button>
          )}

          {/* 对话气泡：悬浮在底部席位标牌上方，避免遮挡人物头部与右上切换器 */}
          {activeCrew && speechLine && (
            <div className="obs-crew-bubble" key={speechLine}>
              <span>{speechLine}</span>
            </div>
          )}

          {/* 底部席位标牌 */}
          {activeCrew && (
            <div className="obs-crew-nameplate" style={{ ['--crew-color' as string]: activeCrew.color }}>
              <span className="mono">{activeCrew.code}</span>
              <strong>{activeCrew.name}</strong>
              <span>{activeCrew.title}</span>
            </div>
          )}
        </div>

        {/* 右：九科光谱收束仪 */}
        <aside className="obs-panel obs-prism">
          <div className="obs-panel-head">
            <div className="obs-panel-tag">
              <span className="obs-dot obs-dot--white" />
              <span>SPECTRUM CONVERGENCE · 光谱合束</span>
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
      </section>

      {/* ═══ 学科矩阵 ═══ */}
      <section className="obs-section">
        <div className="obs-section-head">
          <div>
            <span className="obs-section-code mono">SECTORS // 01–07</span>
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

      {/* ═══ 下半双栏 ═══ */}
      <section className="obs-lower-grid">
        <div className="obs-panel obs-weak-panel">
          <div className="obs-panel-head">
            <div className="obs-panel-tag">
              <span className="obs-dot obs-dot--warn" />
              <span>PRIORITY CALIBRATION · 薄弱节点修补</span>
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
              <span>7-DAY TELEMETRY · 近期观测节律</span>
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
  );
}
