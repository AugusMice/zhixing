import { useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../state/AppState';
import {
  advance,
  currentQid,
  finishNow,
  recordAnswer as recordSessionAnswer,
  summarize,
} from '../engine/session';
import { applyAnswer, setSession as persistSession, updateSettings } from '../engine/store';
import { computeAttemptKpDeltas, computeSessionKpDeltas } from '../engine/mastery';
import { sampleDrillQueue } from '../engine/questionPool';
import { playAudioCue, stopActiveDirectClips, type AudioCue } from '../engine/audio';
import { isOldRecheckQuestion } from '../engine/planner';
import { CompanionBar, type CompanionMood } from '../components/CompanionBar';
import { KpDeltaBadges } from '../components/KpDeltaBadges';
import { emitGameEvent } from '../engine/game';
import {
  evaluateAnswer,
  isAnswerComplete,
  correctAnswerMarkdown,
  userAnswerMarkdown,
  typeLabel,
  type AnswerPayload,
} from '../lib/answers';
import { plainText } from '../lib/text';
import { formatClock, formatDuration, pct } from '../lib/format';
import { navigate } from '../lib/router';
import type { KpMasteryDelta, Question, SessionAnswer, SessionState } from '../types';
import { Markdown } from '../components/Markdown';
import { StudyCardView } from '../components/StudyCardView';
import { pickStudyIntroKp } from '../lib/studyCard';
import { PaperImage } from './PaperPreview';
import { AnswerInput } from '../components/AnswerInput';
import { Icon } from '../components/Icon';
import { crewForSubject, crewAsset, type PoseKey } from '../data/crew';
import {
  DifficultyDots,
  EmptyState,
  MasteryBadge,
  PageHeader,
  Ring,
  SectionHead,
  Sheet,
  StatTile,
  SubjectTag,
} from '../components/ui';

function emptyPayload(q: Question): AnswerPayload {
  switch (q.type) {
    case 'single':
      return { type: 'single', selected: [] };
    case 'multiple':
      return { type: 'multiple', selected: [] };
    case 'judge':
      // 故意取反，保证「不会」按答错处理
      return { type: 'judge', value: !q.answer };
    case 'fill':
      return { type: 'fill', values: q.blanks.map(() => '') };
    case 'short':
      return { type: 'short', checked: [] };
  }
}

export function SessionView() {
  const { data, content, questions, questionsById, planCtx, update, startSession, toast } = useApp();
  const session = data.session;
  const qid = session ? currentQid(session) : undefined;
  const question = qid ? questionsById.get(qid) : undefined;

  const [payload, setPayload] = useState<AnswerPayload | null>(null);
  const [feedback, setFeedback] = useState<SessionAnswer | null>(null);
  const [lastKpDeltas, setLastKpDeltas] = useState<KpMasteryDelta[]>([]);
  const [theoryKpId, setTheoryKpId] = useState<string | null>(null);
  const [introKpId, setIntroKpId] = useState<string | null>(null);
  const [introExpanded, setIntroExpanded] = useState(false);
  const [errorCause, setErrorCause] = useState<SessionAnswer['errorCause']>();
  const [zoomSrc, setZoomSrc] = useState<string | null>(null);
  const [tick, setTick] = useState(() => Date.now());
  const startedAtRef = useRef(Date.now());
  const emittedRef = useRef<string | null>(null);
  const lastKeyRef = useRef<string | null>(null);
  const enterRef = useRef<(() => void) | null>(null);
  const feedbackRef = useRef(false);

  // ---- v0.9 陪伴 / 声学 ----
  const settings = data.settings;
  const workspaceMode = settings.workspaceMode ?? 'joint';
  const audioPack = settings.audioPack ?? 'quiet';
  const tactileStyle = settings.tactileStyle ?? 'valorant';
  const audioFadeIn = settings.audioFadeIn === true;
  const audioFadeOut = settings.audioFadeOut === true;
  const autoNextDelaySec = Math.max(0.5, Math.min(10, settings.autoNextDelaySec ?? 1));
  const muted = settings.muted === true;
  const audioRef = useRef({
    pack: audioPack,
    muted,
    tactileStyle,
    fadeIn: audioFadeIn,
    fadeOut: audioFadeOut,
  });
  audioRef.current = {
    pack: audioPack,
    muted,
    tactileStyle,
    fadeIn: audioFadeIn,
    fadeOut: audioFadeOut,
  };
  const cue = useRef((kind: AudioCue, extra?: { streak?: number; difficulty?: number }) => {
    void playAudioCue(kind, {
      pack: audioRef.current.pack,
      muted: audioRef.current.muted,
      tactileStyle: audioRef.current.tactileStyle,
      fadeIn: audioRef.current.fadeIn,
      fadeOut: audioRef.current.fadeOut,
      streak: extra?.streak,
      difficulty: extra?.difficulty,
    });
  }).current;

  useEffect(() => () => stopActiveDirectClips(0.03), []);

  /** v0.9: 模型轨旧题防背答案复核开关（命中时写入 recalledByMemory） */
  const [reviewGuard, setReviewGuard] = useState(true);
  const comboFiredRef = useRef(false);
  const entropyAlertedRef = useRef<string | null>(null);

  // 切题时重置；刷新页面时若当前题已作答，则恢复作答与反馈，避免重复记录
  useEffect(() => {
    const key = `${session?.id ?? ''}:${qid ?? ''}`;
    if (lastKeyRef.current === null) {
      lastKeyRef.current = key;
      const answered = session && qid ? session.answers[qid] : undefined;
      if (answered && session) {
        const sid = session.id;
        setPayload((answered.answer as AnswerPayload | undefined) ?? null);
        setFeedback(answered);
        setErrorCause(answered.errorCause);
        const restoredAttempt = [...data.attempts]
          .reverse()
          .find((a) => a.sessionId === sid && a.qid === qid);
        setLastKpDeltas(
          restoredAttempt
            ? computeAttemptKpDeltas(data.attempts, questions, content.kps, restoredAttempt.id)
            : [],
        );
        startedAtRef.current = Date.now() - answered.elapsedMs;
        return;
      }
    } else if (lastKeyRef.current === key) {
      return;
    } else {
      lastKeyRef.current = key;
    }
    setPayload(null);
    setFeedback(null);
    setLastKpDeltas([]);
    setTheoryKpId(null);
    setErrorCause(undefined);
    startedAtRef.current = Date.now();
  }, [qid, session, session?.id]);

  useEffect(() => {
    if (!session || session.finishedAt) return;
    const timer = window.setInterval(() => setTick(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [session?.id, session?.finishedAt]);

  // v2 微讲义：新知识点先学 30 秒 —— 每道题首次出现时判定一次，本场同一知识点只讲一次；
  // 已练过且答过的旧题不打断；刷新后若当前题已作答也不弹。
  const shownIntroRef = useRef<{ sessionId: string; kpIds: Set<string> }>({ sessionId: '', kpIds: new Set() });
  const introKeyRef = useRef<string | null>(null);
  useEffect(() => {
    if (!question || !session) {
      setIntroKpId(null);
      return;
    }
    const key = `${session.id}:${question.id}`;
    if (shownIntroRef.current.sessionId !== session.id) {
      shownIntroRef.current = { sessionId: session.id, kpIds: new Set() };
    }
    if (introKeyRef.current === key) return;
    introKeyRef.current = key;
    if (session.answers[question.id]) {
      setIntroKpId(null);
      return;
    }
    const kps = question.kpIds
      .map((id) => content.kpsById.get(id))
      .filter((kp): kp is NonNullable<typeof kp> => kp != null);
    const next = pickStudyIntroKp({
      kps,
      kpStats: planCtx.kpStats,
      cards: data.cards,
      questionId: question.id,
      shownKpIds: shownIntroRef.current.kpIds,
    });
    if (next) shownIntroRef.current.kpIds.add(next.id);
    setIntroKpId(next?.id ?? null);
  }, [question, session, content, planCtx.kpStats, data.cards]);

  // 切题或切换前置微讲义知识点时，默认回到折叠态，避免遮挡题干
  useEffect(() => {
    setIntroExpanded(false);
  }, [qid, introKpId]);

  // v0.9 声学槽位 1/9：切题提示音 next_question
  useEffect(() => {
    if (!qid) return;
    cue('next_question');
  }, [qid, cue]);

  const limitMs = session?.config.timeLimitMin
    ? session.config.timeLimitMin * 60_000
    : null;
  const remaining = limitMs != null && session ? session.startedAt + limitMs - tick : null;

  // 限时到点自动交卷
  useEffect(() => {
    if (!session || session.finishedAt || remaining == null || remaining > 0) return;
    update((d) => {
      if (!d.session || d.session.id !== session.id || d.session.finishedAt) return d;
      return persistSession(d, finishNow(d.session));
    });
    toast('时间到，已自动交卷');
  }, [remaining, session, update, toast]);

  // v0.9 声学槽位 9/9：限时剩余不足 60 秒的熵增告警 entropy_alert（每场只响一次）
  useEffect(() => {
    if (!session || session.finishedAt || remaining == null || remaining > 60_000) return;
    if (entropyAlertedRef.current === session.id) return;
    entropyAlertedRef.current = session.id;
    cue('entropy_alert');
  }, [remaining, session, cue]);

  // 会话结束事件（游戏层接口）
  useEffect(() => {
    if (!session?.finishedAt || emittedRef.current === session.id) return;
    emittedRef.current = session.id;
    const sum = summarize(session);
    emitGameEvent('session:complete', {
      sessionId: session.id,
      mode: session.mode,
      answered: sum.answered,
      correct: sum.correct,
      accuracy: sum.accuracy,
    });
    // v0.9 声学槽位 8/9：本组完成 session_complete
    cue('session_complete');
  }, [session, cue]);

  // 自动下一题（仅即时反馈且答对时，延迟秒数由设置决定）
  useEffect(() => {
    if (!data.settings.autoNext || !feedback?.correct || !session || session.finishedAt) return;
    const delayMs = Math.round(autoNextDelaySec * 1000);
    const timer = window.setTimeout(() => {
      update((d) => {
        if (!d.session || d.session.id !== session.id || d.session.finishedAt) return d;
        return persistSession(d, advance(d.session));
      });
    }, delayMs);
    return () => window.clearTimeout(timer);
  }, [feedback, data.settings.autoNext, autoNextDelaySec, session, update]);

  // Enter 快捷提交；进入反馈后交给「下一题」按钮，避免重复前进
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Enter' || e.isComposing || e.metaKey || e.ctrlKey || e.altKey) return;
      if (feedbackRef.current) return;
      if (e.target instanceof HTMLTextAreaElement) return;
      const action = enterRef.current;
      if (!action) return;
      e.preventDefault();
      action();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  enterRef.current = null;

  if (!session) {
    return (
      <div className="view">
        <PageHeader title="学习" subtitle="还没有进行中的学习" back={() => navigate('/')} />
        <EmptyState
          icon="play"
          title="现在开始一组"
          desc="今日任务会自动混合到期复习和新题。"
          action={
            <button
              className="btn btn--primary"
              onClick={() => {
                const ok = startSession('daily', {
                  label: '今日学习',
                  count: 20,
                  reveal: 'immediate',
                });
                if (!ok) toast('题库为空，先去添加内容吧');
              }}
            >
              开始今日学习
            </button>
          }
        />
      </div>
    );
  }

  if (session.finishedAt) return <SessionSummary session={session} />;

  const total = session.queue.length;
  const position = Math.min(session.index + 1, total);
  const elapsed = Math.max(0, tick - startedAtRef.current);

  if (!question) {
    return (
      <div className="view">
        <PageHeader title={session.config.label} back={() => navigate('/')} />
        <EmptyState
          title="题目不存在"
          desc="可能是内容更新后题目被移除了。"
          action={
            <button
              className="btn btn--primary"
              onClick={() =>
                update((d) => {
                  if (!d.session) return d;
                  return persistSession(d, advance(d.session));
                })
              }
            >
              跳过这题
            </button>
          }
        />
      </div>
    );
  }

  const immediate = session.config.reveal === 'immediate';
  const canSubmit = isAnswerComplete(question, payload);

  // v0.9: 本场此前的连续答对数（在写入本次作答前计算），用于连击声学触发
  const streakBefore = data.attempts.reduce(
    (streak, attempt) => (attempt.sessionId === session.id ? (attempt.correct ? streak + 1 : 0) : streak),
    0,
  );
  const oldRecheck = isOldRecheckQuestion(question, data.cards);
  const isRevenge = (data.wrong[question.id]?.count ?? 0) > 0;

  const commit = (forcedPayload?: AnswerPayload) => {
    if (!session || !question || feedback) return;
    const finalPayload = forcedPayload ?? payload;
    if (!finalPayload) return;
    if (!forcedPayload && !isAnswerComplete(question, finalPayload)) return;

    const evaluation = evaluateAnswer(question, finalPayload);

    // v0.9: 简答题漏采采分点 → 勾选未命中的 rubric，写入 missedRubricTexts 词库
    let missedRubrics: number[] | undefined;
    let missedRubricTexts: string[] | undefined;
    if (question.type === 'short' && finalPayload.type === 'short' && question.rubric.length > 0) {
      const missedIdx: number[] = [];
      const missedTxt: string[] = [];
      question.rubric.forEach((rubric, idx) => {
        if (!finalPayload.checked.includes(idx)) {
          missedIdx.push(idx);
          missedTxt.push(rubric.text);
        }
      });
      if (missedIdx.length > 0) {
        missedRubrics = missedIdx;
        missedRubricTexts = missedTxt;
      }
    }

    // v0.9: 模型轨旧题防背答案复核 —— 开关开启、题目为旧档重测且答对时，
    // 标记 recalledByMemory，让 applyAnswer 不虚涨间隔、只轻推 1 天重测。
    const recalledByMemory =
      reviewGuard && evaluation.correct && oldRecheck ? true : undefined;

    const answer: SessionAnswer = {
      ...evaluation,
      elapsedMs: Math.max(1000, Date.now() - startedAtRef.current),
      answer: finalPayload,
      missedRubrics,
      missedRubricTexts,
      recalledByMemory,
    };
    const outcome = applyAnswer(data, question, answer, {
      mode: session.mode,
      sessionId: session.id,
    });
    const latestAttemptId = outcome.data.attempts[outcome.data.attempts.length - 1]?.id;
    const kpDeltas = latestAttemptId
      ? computeAttemptKpDeltas(outcome.data.attempts, questions, content.kps, latestAttemptId)
      : [];
    let next = recordSessionAnswer(session, answer);
    if (!immediate) next = advance(next);
    update(() => persistSession(outcome.data, next));

    emitGameEvent('answer', {
      qid: question.id,
      correct: answer.correct,
      grade: outcome.grade,
      xp: outcome.xp,
      coins: outcome.coins,
    });

    // v0.9 声学槽位：答错 error_lag / 答对 correct / 错题回炉 emergent_revenge /
    // 难题终推 ult_3cost / 三连 combo_3
    if (!evaluation.correct) {
      cue('error_lag');
    } else {
      cue('correct', { streak: streakBefore + 1, difficulty: question.difficulty });
      if (isRevenge) cue('emergent_revenge');
      if (question.difficulty >= 3) cue('ult_3cost');
      if (streakBefore + 1 >= 3 && !comboFiredRef.current) {
        comboFiredRef.current = true;
        cue('combo_3', { streak: streakBefore + 1, difficulty: question.difficulty });
      }
    }

    if (immediate) {
      setLastKpDeltas(kpDeltas);
      setFeedback(answer);
    }
  };

  const giveUp = () => {
    if (!immediate) return;
    commit(emptyPayload(question));
  };

  const goNext = () => {
    update((d) => {
      if (!d.session || d.session.id !== session.id) return d;
      return persistSession(d, advance(d.session));
    });
  };

  feedbackRef.current = feedback != null;
  enterRef.current = feedback ? goNext : canSubmit ? commit : null;

  const kpList = question.kpIds
    .map((id) => content.kpsById.get(id))
    .filter((kp): kp is NonNullable<typeof kp> => kp != null);
  const theoryKp = theoryKpId ? content.kpsById.get(theoryKpId) : undefined;
  const introKp = introKpId ? content.kpsById.get(introKpId) : undefined;
  const studyKp = introKp ?? kpList.find((kp) => kp.studyCard);
  const subject = content.subjectsById.get(question.subjectId);
  const seatMap: Record<string, { code: string; name: string }> = {
    chinese: { code: 'ZS-01', name: '沈砚' },
    math: { code: 'ZS-02', name: '陆微' },
    english: { code: 'ZS-03', name: '林语' },
    physics: { code: 'ZS-04', name: '秦弦' },
    chemistry: { code: 'ZS-05', name: '苏璃' },
    politics: { code: 'ZS-06', name: '周衡' },
    geography: { code: 'ZS-07', name: '江岚' },
    biology: { code: 'ZS-08', name: '生物席' },
    history: { code: 'ZS-09', name: '历史席' },
  };
  const seat = subject ? seatMap[subject.id] : undefined;
  const crewMember = subject ? crewForSubject(subject.id) : undefined;
  const asidePose: PoseKey = feedback
    ? feedback.correct
      ? 'pose_praise'
      : 'pose_focus'
    : 'pose_guide';
  const asideLine = (() => {
    if (!crewMember) {
      return feedback
        ? feedback.correct
          ? '频率稳定，记录已写入星图。'
          : '偏差已锚定。看清缘由，比匆忙跳题更重要。'
        : '静心读题。每一道独立演算，终将汇向同一束光。';
    }
    const pool = feedback
      ? feedback.correct
        ? crewMember.praiseLines
        : crewMember.warningLines
      : crewMember.guideLines;
    const idx = Math.abs(
      question.id.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), session.index),
    ) % pool.length;
    return pool[idx];
  })();
  const isFav = data.favorites.includes(question.id);
  const companionMood: CompanionMood = feedback
    ? feedback.correct
      ? isRevenge
        ? 'revenge'
        : 'praise'
      : 'focus'
    : 'idle';
  const companionStreak = streakBefore;
  const toggleFav = () => {
    update((d) => {
      const has = d.favorites.includes(question.id);
      const favorites = has
        ? d.favorites.filter((id) => id !== question.id)
        : [...d.favorites, question.id];
      return { ...d, favorites };
    });
  };
  const score =
    feedback?.score != null && feedback.maxScore != null
      ? `${feedback.score} / ${feedback.maxScore}`
      : null;

  return (
    <div
      className="session-view obs-session"
      style={{ ['--subject' as string]: subject?.color ?? 'var(--accent)' }}
    >
      <header className="session-head obs-session-head">
        <button className="obs-icon-btn" onClick={() => navigate('/')} aria-label="返回首页">
          <Icon name="arrow-left" size={16} />
        </button>

        <div className="session-progress obs-session-progress">
          <div className="session-progress-top">
            <span className="session-label">
              {seat && <em className="mono obs-seat-tag">{seat.code}</em>}
              {session.config.label}
            </span>
            <span className="quiet small mono">
              {String(position).padStart(2, '0')} / {String(total).padStart(2, '0')}
            </span>
          </div>
          <div className="session-bar">
            <span style={{ width: `${((session.index + (feedback ? 1 : 0)) / Math.max(1, total)) * 100}%` }} />
          </div>
        </div>

        <div className="obs-session-right">
          <button
            type="button"
            className="obs-scratch-trigger"
            onClick={() => window.dispatchEvent(new CustomEvent('zx:toggle-scratchpad'))}
            aria-label="打开草稿板"
            title="草稿板 (Alt+D)"
          >
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M4 20h4L19 9l-4-4L4 16v4z" />
              <path d="M13.5 6.5l4 4" />
            </svg>
            <span className="obs-scratch-label">草稿板</span>
            <kbd className="obs-scratch-kbd mono">Alt+D</kbd>
          </button>
          <div className={`session-clock mono ${remaining != null && remaining < 60_000 ? 'is-urgent' : ''}`}>
            <Icon name="timer" size={14} />
            {remaining != null ? formatClock(remaining) : formatClock(elapsed)}
          </div>
          <button
            type="button"
            className={`obs-icon-btn ${isFav ? 'is-fav' : ''}`}
            onClick={toggleFav}
            aria-label={isFav ? '取消收藏' : '收藏本题'}
            title={isFav ? '已收藏' : '收藏本题'}
          >
            <Icon name="star" size={15} filled={isFav} />
          </button>
        </div>
      </header>

      {/* v0.9 星伴通讯栏：工作台感官模式（常规测算 / 联合观测）+ 声学音效包 + 静音 */}
      <CompanionBar
        subjectId={question.subjectId}
        activeCrewId={data.settings.activeCrewId}
        workspaceMode={workspaceMode}
        onToggleWorkspaceMode={() =>
          update((d) =>
            updateSettings(d, {
              workspaceMode: d.settings.workspaceMode === 'routine' ? 'joint' : 'routine',
            }),
          )
        }
        audioPack={audioPack}
        muted={muted}
        onToggleMute={() => update((d) => updateSettings(d, { muted: !d.settings.muted }))}
        mood={companionMood}
        streak={companionStreak}
        isRevenge={isRevenge}
        answering={feedback == null && canSubmit}
        customLine={feedback ? undefined : asideLine}
      />

      <div className="obs-session-layout">
        <main className="session-main obs-session-main">
          {!feedback && introKp?.studyCard && (
            <section
              className={`study-intro ${introExpanded ? 'is-expanded' : 'is-collapsed'}`}
              aria-label="前置微讲义"
            >
              <div className="study-intro-head">
                <button
                  type="button"
                  className="study-intro-toggle"
                  aria-expanded={introExpanded}
                  aria-controls="study-intro-panel"
                  onClick={() => setIntroExpanded((v) => !v)}
                >
                  <span className="study-intro-eyebrow">
                    <Icon name="sparkles" size={13} />
                    <span>前置微讲义 · 30 秒速览</span>
                  </span>
                  <span className="study-intro-kp-pill">【{introKp.name}】</span>
                  <span className="study-intro-hint">
                    {introExpanded ? '收起' : '点击展开速览'}
                  </span>
                  <Icon name="chevron-down" size={14} className="study-intro-caret" />
                </button>
                {introExpanded && (
                  <button
                    type="button"
                    className="study-intro-dismiss"
                    onClick={() => {
                      setIntroExpanded(false);
                      setIntroKpId(null);
                    }}
                  >
                    记住了，开始作答
                    <Icon name="check" size={13} />
                  </button>
                )}
              </div>
              <div
                id="study-intro-panel"
                className="study-intro-panel"
                aria-hidden={!introExpanded}
              >
                <div className="study-intro-panel-inner">
                  <div className="study-intro-body">
                    <StudyCardView card={introKp.studyCard} kpName={introKp.name} mode="compact" />
                  </div>
                </div>
              </div>
            </section>
          )}
          <form
            key={question.id}
            className="q-card card obs-q-card"
            onSubmit={(e) => {
              e.preventDefault();
              if (feedback) goNext();
              else commit();
            }}
          >
            <div className="q-card-head">
              <div className="q-card-tags">
                <SubjectTag subject={subject} size="sm" />
                <span className="q-type">{typeLabel(question.type)}</span>
                <DifficultyDots value={question.difficulty} />
                {question.source && <span className="q-source">{question.source}</span>}
              </div>
              <span className="q-index mono">
                NO.{String(position).padStart(2, '0')}
              </span>
            </div>

            {/* v0.9 模型轨旧题防背答案复核开关：命中后写入 recalledByMemory */}
            {oldRecheck && !feedback && (
              <div className="review-guard">
                <button
                  type="button"
                  role="switch"
                  aria-checked={reviewGuard}
                  aria-label="旧题防背答案复核"
                  className={`switch ${reviewGuard ? 'is-on' : ''}`}
                  onClick={() => setReviewGuard((value) => !value)}
                >
                  <i />
                </button>
                <span className="review-guard__copy">
                  <b>旧题防背答案复核</b>
                  <small>
                    {reviewGuard
                      ? '模型轨旧题答对只轻推 1 天重测，不虚涨间隔与熟练度'
                      : '已关闭：答对按正常遗忘曲线推进'}
                  </small>
                </span>
              </div>
            )}

            {kpList.length > 0 && (
              <div className="kp-chip-row">
                <span className="kp-chip-label mono">KP</span>
                {kpList.map((kp) => (
                  <button
                    type="button"
                    key={kp.id}
                    className="chip chip--kp"
                    style={{ ['--subject' as string]: subject?.color }}
                    onClick={() => setTheoryKpId(kp.id)}
                  >
                    <Icon name="book" size={12} /> {kp.name}
                  </button>
                ))}
              </div>
            )}

            <div
              className="q-stem"
              onClick={(event) => {
                const target = event.target as HTMLElement;
                if (target.tagName === 'IMG') {
                  setZoomSrc((target as HTMLImageElement).src);
                }
              }}
            >
              <Markdown source={question.stem} />
            </div>

            <AnswerInput
              question={question}
              payload={payload}
              onChange={setPayload}
              revealed={feedback != null}
            />

            {feedback && (
              <div className={`feedback ${feedback.correct ? 'is-ok' : 'is-bad'}`}>
                {!feedback.correct && (
                  <section className="error-cause" aria-label="错因归因">
                    <div className="error-cause-title">
                      <b>战损归因 · 这次主要卡在哪里？</b>
                      <span>可选 · 用于精确调整遗忘回流与处方</span>
                    </div>
                    <div className="error-cause-options">
                      {([
                        ['signal', '信号漏读', '看漏条件 / 关键词'],
                        ['core', '核心缺损', '概念或公式不牢'],
                        ['compute', '算力错载', '计算 / 推演出错'],
                        ['model', '建模滑移', '思路方向或模型选错'],
                        ['sampling', '采样失真', '记混、误判或偶然失误'],
                      ] as const).map(([key, title, hint]) => (
                        <button
                          key={key}
                          type="button"
                          className={`error-cause-option ${errorCause === key ? 'is-on' : ''}`}
                          onClick={() => {
                            setErrorCause(key);
                            if (errorCause !== key) cue('cause_tagged');
                            const targetAttempt = [...data.attempts]
                              .reverse()
                              .find((a) => a.qid === question.id && a.sessionId === session.id);
                            if (targetAttempt && !targetAttempt.correct) {
                              const nextAttempts = data.attempts.map((a) =>
                                a.id === targetAttempt.id ? { ...a, errorCause: key } : a,
                              );
                              setLastKpDeltas(
                                computeAttemptKpDeltas(
                                  nextAttempts,
                                  questions,
                                  content.kps,
                                  targetAttempt.id,
                                ),
                              );
                            }
                            update((d) => {
                              const attempt = [...d.attempts].reverse().find((a) => a.qid === question.id && a.sessionId === session.id);
                              if (!attempt || attempt.correct) return d;
                              const attempts = d.attempts.map((a) => a.id === attempt.id ? { ...a, errorCause: key } : a);
                              const updatedSession = d.session?.id === session.id
                                ? { ...d.session, answers: { ...d.session.answers, [question.id]: { ...d.session.answers[question.id], errorCause: key } } }
                                : d.session;
                              return { ...d, attempts, session: updatedSession };
                            });
                          }}
                        >
                          <b>{title}</b><small>{hint}</small>
                        </button>
                      ))}
                    </div>
                  </section>
                )}
                <div className="feedback-head">
                  <span className="feedback-icon">
                    <Icon name={feedback.correct ? 'check' : 'x'} size={18} />
                  </span>
                  <div>
                    <strong>{feedback.correct ? '回答正确' : '回答错误，已加入错题本'}</strong>
                    <p>
                      {question.type === 'short' && score
                        ? `自评 ${score} 分 · ${feedback.correct ? '达到及格线' : '未达到 60%'}`
                        : feedback.correct
                          ? `用时 ${formatDuration(feedback.elapsedMs)}`
                          : immediate
                            ? '稍后将安排再次复习；连续答对两次即可移出错题本。'
                            : `用时 ${formatDuration(feedback.elapsedMs)}`}
                    </p>
                  </div>
                </div>

                {lastKpDeltas.length > 0 && (
                  <KpDeltaBadges
                    deltas={lastKpDeltas}
                    variant="inline"
                    onOpenKp={(id) => setTheoryKpId(id)}
                  />
                )}

                {question.type !== 'short' && (
                  <div className="feedback-block">
                    <span className="feedback-label">标准答案</span>
                    <div className="feedback-answer">
                      <Markdown source={correctAnswerMarkdown(question)} />
                    </div>
                  </div>
                )}

                {question.type === 'short' && (
                  <div className="feedback-block">
                    <span className="feedback-label">采分点</span>
                    <ul className="rubric-review">
                      {question.rubric.map((r, i) => (
                        <li key={i} className={payload?.type === 'short' && payload.checked.includes(i) ? 'is-on' : ''}>
                          <Markdown source={r.text} inline />
                          <em>{r.score} 分</em>
                        </li>
                      ))}
                    </ul>
                    {feedback.missedRubricTexts && feedback.missedRubricTexts.length > 0 ? (
                      <p className="rubric-missed-hint quiet small">
                        漏采 {feedback.missedRubricTexts.length} 项采分点，已勾选写入漏采词库，同类题复盘时会优先提醒。
                      </p>
                    ) : (
                      <p className="rubric-missed-hint tone-ok small">采分点全部命中，本次没有新增漏采词。</p>
                    )}
                    {question.reference && (
                      <details className="reference">
                        <summary>参考答案</summary>
                        <Markdown source={question.reference} />
                      </details>
                    )}
                  </div>
                )}

                {question.explanation && (
                  <details className="explain" open={!feedback.correct}>
                    <summary>解析</summary>
                    <Markdown source={question.explanation} />
                  </details>
                )}

                {studyKp?.studyCard && (
                  <details className="study-compare">
                    <summary>
                      <Icon name="book" size={13} />
                      <span>对照本题微讲义</span>
                      <span className="study-compare-hint">30 秒复盘 · 本质 / 易错 / 口诀</span>
                      <Icon name="chevron-right" size={13} className="study-compare-caret" />
                    </summary>
                    <div className="study-compare-body">
                      <StudyCardView card={studyKp.studyCard} kpName={studyKp.name} mode="compact" />
                    </div>
                  </details>
                )}

                {kpList.length > 0 && (
                  <div className="feedback-kps">
                    <span className="feedback-label">回到理论</span>
                    {kpList.map((kp) => (
                      <button
                        type="button"
                        key={kp.id}
                        className="chip"
                        onClick={() => setTheoryKpId(kp.id)}
                      >
                        {kp.name} <Icon name="chevron-right" size={12} />
                      </button>
                    ))}
                  </div>
                )}

                {question.textId && (
                  <div className="feedback-kps">
                    <span className="feedback-label">古诗文</span>
                    <button
                      type="button"
                      className="chip"
                      onClick={() => navigate(`/text/${question.textId}`)}
                    >
                      查看原文与赏析 <Icon name="chevron-right" size={12} />
                    </button>
                  </div>
                )}
              </div>
            )}

            <div className="q-card-foot">
              <span className="q-foot-hint mono">
                {feedback
                  ? feedback.correct
                    ? 'ENTER // 下一题'
                    : '查看解析后继续'
                  : canSubmit
                    ? 'ENTER // 提交答案'
                    : '作答后提交'}
              </span>
              <div className="q-foot-actions">
                {!feedback && immediate && (
                  <button type="button" className="text-btn quiet" onClick={giveUp}>
                    不会，看答案
                  </button>
                )}
                {feedback ? (
                  <button type="submit" className="btn btn--primary">
                    {session.index + 1 >= total ? '查看练习总结' : '下一题'}
                    <Icon name="chevron-right" size={16} />
                  </button>
                ) : (
                  <button type="submit" className="btn btn--primary" disabled={!canSubmit}>
                    提交
                    <Icon name="check" size={16} />
                  </button>
                )}
              </div>
            </div>
          </form>
        </main>

        {/* PC 端极简伴随观测侧栏：队列刻度 + 关联理论 + 席位/「星」通讯预留槽 */}
        <aside className="obs-session-aside" aria-label="练习侧栏">
          <div className="obs-aside-block">
            <div className="obs-aside-head">
              <span className="mono">SEQUENCE</span>
              <span className="mono">
                {Object.keys(session.answers).length}/{total}
              </span>
            </div>
            <div className="obs-seq-dots">
              {session.queue.map((id, idx) => {
                const ans = session.answers[id];
                const isCurr = idx === session.index;
                const cls = isCurr
                  ? 'is-curr'
                  : ans
                    ? ans.correct
                      ? 'is-ok'
                      : 'is-bad'
                    : '';
                return (
                  <span
                    key={`${id}-${idx}`}
                    className={`obs-seq-dot ${cls}`}
                    title={`第 ${idx + 1} 题`}
                  />
                );
              })}
            </div>
          </div>

          {kpList.length > 0 && (
            <div className="obs-aside-block">
              <div className="obs-aside-head">
                <span className="mono">COORDINATES</span>
                <span>理论定位</span>
              </div>
              <div className="obs-aside-kps">
                {kpList.map((kp) => {
                  const st = planCtx.kpStats.get(kp.id);
                  return (
                    <button
                      type="button"
                      key={kp.id}
                      className="obs-aside-kp"
                      onClick={() => setTheoryKpId(kp.id)}
                    >
                      <span className="obs-aside-kp-name">{kp.name}</span>
                      <span className="mono obs-aside-kp-val">
                        {st?.mastery != null ? pct(st.mastery) : 'NEW'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* 学科娘伴随观测通讯位：答题中/答对/答错自动切换立绘姿态与台词 */}
          <div
            className="obs-aside-block obs-aside-seat"
            style={
              crewMember
                ? ({ ['--crew-color' as string]: crewMember.color } as React.CSSProperties)
                : undefined
            }
          >
            <div className="obs-aside-head">
              <span className="mono">{seat ? `${seat.code} // ${seat.name}` : 'ZS-00 // 星'}</span>
              <span className="obs-aside-pulse" />
            </div>
            {crewMember && (
              <div className="obs-aside-portrait-wrap">
                <img
                  src={crewAsset(crewMember, asidePose)}
                  alt={`${crewMember.name} · ${asidePose}`}
                  className="obs-aside-portrait"
                  draggable={false}
                />
              </div>
            )}
            <p className="obs-aside-line">{asideLine}</p>
          </div>
        </aside>
      </div>

      <Sheet
        open={theoryKp != null}
        onClose={() => setTheoryKpId(null)}
        title={theoryKp ? theoryKp.name : '理论知识'}
        footer={
          theoryKp && (
            <div className="sheet-actions">
              <button
                className="btn btn--primary"
                onClick={() => {
                  const id = theoryKp.id;
                  setTheoryKpId(null);
                  navigate(`/kp/${id}`);
                }}
              >
                打开知识点
              </button>
            </div>
          )
        }
      >
        {theoryKp ? (
          <div className="prose">
            <div className="theory-meta">
              <MasteryBadge mastery={planCtx.kpStats.get(theoryKp.id)?.mastery ?? null} />
              <span className="quiet small">
                {planCtx.questionCountByKp.get(theoryKp.id) ?? 0} 道相关题
              </span>
            </div>
            {theoryKp.studyCard && (
              <StudyCardView
                card={theoryKp.studyCard}
                kpName={theoryKp.name}
                mode="full"
                className="theory-studycard"
              />
            )}
            {theoryKp.description ? (
              theoryKp.studyCard ? (
                <details className="theory-desc-details">
                  <summary>文字版理论补充</summary>
                  <Markdown source={theoryKp.description} />
                </details>
              ) : (
                <Markdown source={theoryKp.description} />
              )
            ) : !theoryKp.studyCard ? (
              <p className="quiet">这个知识点还没有补充理论说明。</p>
            ) : null}
            {theoryKp.parents.length > 0 && (
              <div className="theory-links">
                <span className="feedback-label">前置</span>
                {theoryKp.parents.map((id) => {
                  const kp = content.kpsById.get(id);
                  return kp ? (
                    <button key={id} className="chip" onClick={() => setTheoryKpId(kp.id)}>
                      {kp.name}
                    </button>
                  ) : null;
                })}
              </div>
            )}
          </div>
        ) : null}
      </Sheet>

      <Sheet open={zoomSrc != null} onClose={() => setZoomSrc(null)} title="题目大图">
        {zoomSrc && <PaperImage src={zoomSrc} alt="题目大图" />}
        <p className="quiet small">双指缩放或拖动查看细节，点右上角关闭。</p>
      </Sheet>
    </div>
  );
}

function SessionSummary({ session }: { session: SessionState }) {
  const {
    data,
    content,
    questions,
    questionsById,
    questionPool,
    taxonomyIndex,
    kpStats,
    startSession,
    startDrillQueue,
    toast,
  } = useApp();
  const sum = summarize(session);
  const uniqueIds = useMemo(() => Array.from(new Set(session.queue)), [session.queue]);
  const sessionDeltas = useMemo(
    () => computeSessionKpDeltas(data.attempts, questions, content.kps, session.id),
    [data.attempts, questions, content.kps, session.id],
  );
  const answered = uniqueIds.filter((id) => session.answers[id]).length;
  const accuracy = answered === 0 ? 0 : sum.correct / answered;
  const wrongCount = uniqueIds.filter((id) => session.answers[id] && !session.answers[id].correct).length;
  const causeLabels: Record<string, string> = {
    signal: '信号漏读', core: '核心缺损', compute: '算力错载', model: '建模滑移', sampling: '采样失真',
  };
  const causeCounts = uniqueIds.reduce<Record<string, number>>((acc, id) => {
    const cause = session.answers[id]?.errorCause;
    if (cause) acc[cause] = (acc[cause] ?? 0) + 1;
    return acc;
  }, {});
  const topCause = Object.entries(causeCounts).sort((a, b) => b[1] - a[1])[0]?.[0];
  const causeAdvice: Record<string, string> = {
    signal: '先圈出题干的限制词、转折词和单位，再开始运算。',
    core: '回到对应理论卡片，用自己的话复述定义后再做一道变式题。',
    compute: '把中间步骤写全，逐步核对符号、单位与数量级。',
    model: '先写“已知—求什么—适用模型”，确认方向后再代入。',
    sampling: '放慢最后一次检查：重读设问，并用选项/结果反向验证。',
  };

  const [reviewId, setReviewId] = useState<string | null>(null);
  const reviewQ = reviewId ? questionsById.get(reviewId) : undefined;
  const reviewAnswer = reviewId ? session.answers[reviewId] : undefined;
  const reviewSubject = reviewQ ? content.subjectsById.get(reviewQ.subjectId) : undefined;

  const review = () =>
    startSession('wrong', {
      label: '错题重练',
      count: 10,
      reveal: 'immediate',
    }) || toast('错题本是空的');

  const handleDrillWeak = (kpIds: string[]) => {
    if (kpIds.length === 0) return;
    const sampled = sampleDrillQueue(questionPool, {
      kpIds,
      count: Math.min(15, Math.max(5, kpIds.length * 3)),
      weakFirst: true,
      kpStats,
      preferRecent: true,
      preferChongqing: true,
      taxonomyIndex,
    });
    if (sampled.queue.length === 0) {
      navigate(`/drill?kp=${encodeURIComponent(kpIds[0])}`);
      return;
    }
    const ok = startDrillQueue(`补漏快刷 · ${kpIds.length} 个下降知识点`, sampled.queue, {
      kpIds,
      weakFirst: true,
      preferRecent: true,
      preferChongqing: true,
    });
    if (!ok) toast('当前知识点暂无可刷题目');
  };

  return (
    <div className="view session-summary">
      <PageHeader
        title="本组完成"
        subtitle={session.config.label}
        back={() => navigate('/')}
        right={<span className="quiet small">{formatDuration(sum.elapsedMs)}</span>}
      />

      <section className="card summary-hero">
        <Ring
          value={accuracy}
          size={96}
          stroke={8}
          label={pct(accuracy)}
          sub="正确率"
          color={accuracy >= 0.8 ? 'var(--ok)' : accuracy >= 0.5 ? 'var(--warn)' : 'var(--bad)'}
        />
        <div className="summary-copy">
          <h2>
            {accuracy >= 0.8
              ? '这一组很稳'
              : accuracy >= 0.5
                ? '有进展，也有漏洞'
                : '先把薄弱点捞出来'}
          </h2>
          <p>
            答对 {sum.correct} / {answered} 题
            {wrongCount > 0 ? `，${wrongCount} 道题已进错题本。` : '，没有新增错题。'}
          </p>
          <div className="summary-actions">
            <button className="btn btn--primary" onClick={() => navigate('/')}>
              返回首页
            </button>
            {session.mode === 'drill' && (
              <button className="btn btn--ghost" onClick={() => navigate('/drill')}>
                返回专项快刷
              </button>
            )}
            {wrongCount > 0 && (
              <button className="btn btn--ghost" onClick={review}>
                重练错题
              </button>
            )}
          </div>
        </div>
      </section>

      <KpDeltaBadges
        deltas={sessionDeltas}
        variant="summary"
        onDrillWeakKps={handleDrillWeak}
      />

      {topCause && (
        <section className="card cause-summary">
          <div><span className="cause-summary-kicker">复习处方 · {causeLabels[topCause]}</span><h3>下一步这样练</h3><p>{causeAdvice[topCause]}</p></div>
          <button className="btn btn--ghost btn--sm" onClick={() => {
            const qid = session.queue.find((id) => session.answers[id]?.errorCause === topCause);
            const kpId = qid ? questionsById.get(qid)?.kpIds[0] : undefined;
            if (kpId) navigate(`/kp/${kpId}`);
          }}>查看相关知识点</button>
        </section>
      )}
      {wrongCount > 0 && Object.keys(causeCounts).length === 0 && (
        <p className="quiet small cause-nudge">错题尚未归因；下次即时反馈时可选填错因，帮助生成针对性复习处方。</p>
      )}

      <div className="overview-strip">
        <StatTile label="作答" value={answered} sub={`共 ${uniqueIds.length} 题`} />
        <StatTile label="答对" value={sum.correct} tone="ok" />
        <StatTile label="用时" value={formatDuration(sum.elapsedMs)} />
      </div>

      <section className="block">
        <SectionHead title="逐题回顾" hint="点「回顾」看答案与解析" />
        <div className="q-list">
          {uniqueIds.map((id, i) => {
            const q = questionsById.get(id);
            if (!q) return null;
            const a = session.answers[id];
            const state = !a ? 'skip' : a.correct ? 'ok' : 'bad';
            return (
              <div key={id} className="q-row">
                <span className={`review-index tone-${state}`}>{i + 1}</span>
                <div className="q-row-main">
                  <div className="q-row-meta">
                    <span className="q-type">{typeLabel(q.type)}</span>
                    <span className={`q-stage tone-${state}`}>
                      {state === 'ok' ? '正确' : state === 'bad' ? '错误' : '未作答'}
                    </span>
                    {a?.score != null && a.maxScore != null && (
                      <span className="quiet small">
                        {a.score}/{a.maxScore} 分
                      </span>
                    )}
                  </div>
                  <p className="q-row-stem">{plainText(q.stem, 82)}</p>
                </div>
                <button
                  className="btn btn--ghost btn--sm"
                  onClick={() => setReviewId(q.id)}
                >
                  回顾
                </button>
              </div>
            );
          })}
        </div>
      </section>

      <Sheet
        open={!!reviewQ}
        onClose={() => setReviewId(null)}
        title="题目回顾"
        footer={
          <div className="sheet-actions">
            {reviewQ && reviewQ.kpIds[0] && (
              <button
                className="btn btn--ghost"
                onClick={() => navigate(`/kp/${reviewQ.kpIds[0]}`)}
              >
                查看理论
              </button>
            )}
            <button className="btn btn--primary" onClick={() => setReviewId(null)}>
              关闭
            </button>
          </div>
        }
      >
        {reviewQ && (
          <div className="review-sheet">
            <div className="review-meta">
              {reviewSubject && <SubjectTag subject={reviewSubject} size="sm" />}
              <span className="q-type">{typeLabel(reviewQ.type)}</span>
              {reviewAnswer && (
                <span className={reviewAnswer.correct ? 'tone-ok' : 'tone-bad'}>
                  {reviewAnswer.correct ? '答对' : '答错'}
                </span>
              )}
            </div>
            <Markdown source={reviewQ.stem} />
            {reviewAnswer?.answer != null && (
              <div className="review-block">
                <span className="feedback-label">你的作答</span>
                <Markdown
                  source={userAnswerMarkdown(reviewQ, reviewAnswer.answer as AnswerPayload)}
                />
              </div>
            )}
            <div className="review-block">
              <span className="feedback-label">正确答案</span>
              <Markdown source={correctAnswerMarkdown(reviewQ)} />
            </div>
            {reviewQ.type === 'short' && (
              <div className="review-block">
                <span className="feedback-label">采分点</span>
                <ul className="rubric-review">
                  {reviewQ.rubric.map((r, i) => (
                    <li key={i}>
                      <Markdown source={r.text} inline />
                      <em>{r.score} 分</em>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {reviewQ.explanation && (
              <div className="review-block">
                <span className="feedback-label">解析</span>
                <Markdown source={reviewQ.explanation} />
              </div>
            )}
          </div>
        )}
      </Sheet>

      <p className="summary-foot quiet small">
        数据只存在这台设备的浏览器里。想换设备，去设置页导出存档。
      </p>
    </div>
  );
}
