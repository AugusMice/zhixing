import { useEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import { useApp } from '../../state/AppState.tsx';
import { AnswerInput } from '../../components/AnswerInput.tsx';
import { Markdown } from '../../components/Markdown.tsx';
import { Icon } from '../../components/Icon.tsx';
import {
  correctAnswerMarkdown,
  evaluateAnswer,
  isAnswerComplete,
  typeLabel,
  type AnswerPayload,
} from '../../lib/answers.ts';
import { applyAnswer, prescribeDamage } from '../../engine/store.ts';
import { playAudioCue, type AudioCue } from '../../engine/audio.ts';
import {
  cueForExpeditionEvent,
  cuesForResolution,
  expeditionAudioOptions,
  playExpeditionFoley,
} from './audio.ts';
import { crewAsset, crewForSubject } from '../../data/crew.ts';
import type { ErrorCause, Question, SessionAnswer } from '../../types.ts';
import { ExpeditionMap } from './ExpeditionMap.tsx';
import { RelicIcon, SUBJECT_PALETTE } from './CardArtwork.tsx';
import {
  AimArrowLayer,
  BeamLayer,
  EnergyOrb,
  EnemyEntity,
  ExpeditionCardFace,
  FloatLayer,
  IntentBadge,
  TurnBanner,
  prefersReducedMotion,
  useExpeditionFx,
  type AimArrowState,
} from './ExpeditionFX.tsx';
import {
  ACT_NAMES,
  ALL_EXPEDITION_SUBJECTS,
  ARTIFACTS,
  ERROR_CAUSE_OPTIONS,
  EXPEDITION_EVENTS,
  FLOW_SPECS,
  NODE_TYPE_LABELS,
  SQUAD_PRESETS,
  SUBJECT_LABELS,
} from './cards.ts';
import {
  applyErrorCauseInBattle,
  beginCardQuestion,
  createExpeditionRun,
  endEncounterTurn,
  playOperatorCard,
  resolveAlgorithmAnswer,
  resolveEventNode,
  resolveRestNode,
  resolveShopNode,
  startNodeEncounter,
} from './engine.ts';
import type {
  AlgorithmCard,
  AlgorithmResolution,
  EncounterState,
  ExpeditionMode,
  ExpeditionRun,
  ExpeditionSubject,
} from './types.ts';
import './expedition.css';

export interface ExpeditionViewProps {
  onSwitchLegacy?: () => void;
  onExit?: () => void;
}

function isValidExpeditionRun(raw: unknown): raw is ExpeditionRun {
  if (!raw || typeof raw !== 'object') return false;
  const candidate = raw as Partial<ExpeditionRun>;
  return (
    typeof candidate.runId === 'string' &&
    Array.isArray(candidate.nodes) &&
    Array.isArray(candidate.deck) &&
    typeof candidate.hull === 'number'
  );
}

function initialAnswerPayload(q: Question): AnswerPayload | null {
  if (q.type === 'fill') {
    return { type: 'fill', values: q.blanks.map(() => '') };
  }
  if (q.type === 'short') {
    return {
      type: 'short',
      checked: [],
      score: q.rubric.length === 0 ? Math.round((q.maxScore ?? 10) * 0.5) : undefined,
    };
  }
  return null;
}

export function ExpeditionView({ onSwitchLegacy, onExit }: ExpeditionViewProps) {
  const { data, content, questions, questionsById, kpStats, update, toast } = useApp();

  const savedRun = useMemo(
    () => (isValidExpeditionRun(data.expeditionRun) ? data.expeditionRun : null),
    [data.expeditionRun],
  );

  const [mode, setMode] = useState<ExpeditionMode>('patrol');
  const [selectedPresetId, setSelectedPresetId] = useState<string>('phys_chem_pol');
  const [customSquad, setCustomSquad] = useState<ExpeditionSubject[]>(() => {
    const fromSettings = (data.settings.selectedSubjects ?? []).filter((s): s is ExpeditionSubject =>
      ALL_EXPEDITION_SUBJECTS.includes(s as ExpeditionSubject),
    );
    return fromSettings.length > 0 ? fromSettings : ['physics', 'chemistry', 'politics'];
  });
  const [showHangar, setShowHangar] = useState<boolean>(() => !savedRun);
  const [showDeckDrawer, setShowDeckDrawer] = useState<boolean>(false);
  const [mapOpen, setMapOpen] = useState<boolean>(false);
  const [pilePreview, setPilePreview] = useState<'draw' | 'discard' | null>(null);
  const [selectedRestCardId, setSelectedRestCardId] = useState<string>('');
  const [selectedRemoveCardId, setSelectedRemoveCardId] = useState<string>('');
  const [mapToast, setMapToast] = useState<string | null>(null);
  const [hullTrailPct, setHullTrailPct] = useState<number>(100);
  const [enemyTrailPct, setEnemyTrailPct] = useState<number>(100);
  const [handScrollIndex, setHandScrollIndex] = useState<number>(1);
  const mapToastTimerRef = useRef<number | null>(null);
  const handScrollRef = useRef<HTMLDivElement>(null);

  // 答题弹窗状态
  const [answerPayload, setAnswerPayload] = useState<AnswerPayload | null>(null);
  const [answerRevealed, setAnswerRevealed] = useState<boolean>(false);
  const [questionOpenedAt, setQuestionOpenedAt] = useState<number>(() => Date.now());
  const [elapsedSec, setElapsedSec] = useState<number>(0);
  const [cutInBanner, setCutInBanner] = useState<{
    crewId: string;
    cardName: string;
  } | null>(null);

  const activeRun = savedRun;
  const pendingChallenge = activeRun?.encounter?.pendingQuestion ?? null;
  const pendingQuestion = pendingChallenge
    ? (questionsById.get(pendingChallenge.questionId) ?? null)
    : null;

  // ===== 舞台动效 / 手牌动画状态 =====
  const shellRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const playerTargetRef = useRef<HTMLDivElement>(null);
  const enemyTargetRef = useRef<HTMLDivElement>(null);
  const handCardRefs = useRef<Map<string, HTMLButtonElement>>(new Map());
  const fx = useExpeditionFx(stageRef);
  const [hoveredCardId, setHoveredCardId] = useState<string | null>(null);
  const [aimArrow, setAimArrow] = useState<AimArrowState | null>(null);
  const [discarding, setDiscarding] = useState<boolean>(false);
  const [flyingCard, setFlyingCard] = useState<{
    card: AlgorithmCard;
    left: number;
    top: number;
    width: number;
    height: number;
    dx: number;
    dy: number;
  } | null>(null);
  const [linger, setLinger] = useState<{
    run: ExpeditionRun;
    encounter: EncounterState;
    resolution: AlgorithmResolution | null;
  } | null>(null);
  const flyTimerRef = useRef<number | null>(null);
  const lingerTimerRef = useRef<number | null>(null);
  const discardTimerRef = useRef<number | null>(null);
  const bannerTimerRef = useRef<number | null>(null);

  const captain = activeRun ? crewForSubject(activeRun.squad[0]) : null;
  // 无遭遇战、无节点交互、无结算余韵时，航图即为战场底图（单屏主视图）
  const baseMapActive = Boolean(
    activeRun &&
      activeRun.status === 'in_progress' &&
      !activeRun.encounter &&
      !activeRun.activeNodeType &&
      !linger,
  );

  // 预载战场立绘（base / pose_focus / pose_ult），避免出牌瞬间换图闪烁
  useEffect(() => {
    if (!captain) return;
    (['base', 'pose_focus', 'pose_ult'] as const).forEach((pose) => {
      const img = new Image();
      img.src = crewAsset(captain, pose);
    });
  }, [captain?.id]);

  // 卸载时清空所有动画计时器，避免对已卸载组件 setState
  useEffect(
    () => () => {
      [flyTimerRef, lingerTimerRef, discardTimerRef, bannerTimerRef, mapToastTimerRef].forEach((ref) => {
        if (ref.current) window.clearTimeout(ref.current);
      });
    },
    [],
  );

  // 航图事件消息右上角 Toast：3.5s 自动淡出，不再常驻底部挡视野
  useEffect(() => {
    const msg = activeRun?.lastEventMessage ?? null;
    if (mapToastTimerRef.current) {
      window.clearTimeout(mapToastTimerRef.current);
      mapToastTimerRef.current = null;
    }
    if (!msg) {
      setMapToast(null);
      return;
    }
    setMapToast(msg);
    mapToastTimerRef.current = window.setTimeout(() => {
      setMapToast(null);
      mapToastTimerRef.current = null;
    }, 3500);
  }, [activeRun?.lastEventMessage, activeRun?.visitedNodeIds.length, activeRun?.updatedAt]);

  // 延迟掉血残影尾条（Ghost Trail）
  const liveHullPct = activeRun
    ? Math.max(0, Math.min(100, (activeRun.hull / Math.max(1, activeRun.maxHull)) * 100))
    : 100;
  useEffect(() => {
    if (liveHullPct >= hullTrailPct) {
      setHullTrailPct(liveHullPct);
      return;
    }
    const timer = window.setTimeout(() => setHullTrailPct(liveHullPct), 460);
    return () => window.clearTimeout(timer);
  }, [liveHullPct, hullTrailPct]);

  const liveEncForTrail = activeRun?.encounter ?? linger?.encounter ?? null;
  const liveEnemyPct = liveEncForTrail
    ? Math.max(0, Math.min(100, (liveEncForTrail.enemyHp / Math.max(1, liveEncForTrail.enemyMaxHp)) * 100))
    : 100;
  useEffect(() => {
    if (!liveEncForTrail || liveEnemyPct >= enemyTrailPct) {
      setEnemyTrailPct(liveEnemyPct);
      return;
    }
    const timer = window.setTimeout(() => setEnemyTrailPct(liveEnemyPct), 460);
    return () => window.clearTimeout(timer);
  }, [liveEnemyPct, enemyTrailPct, liveEncForTrail?.nodeId]);

  // 手牌「前沿」角标：该科存在未掌握（mastery 为 null 或 < 0.6）的知识点
  const frontierSubjects = useMemo(() => {
    const set = new Set<ExpeditionSubject>();
    if (!activeRun) return set;
    const squad = new Set(activeRun.squad);
    for (const q of questions) {
      const subject = q.subjectId as ExpeditionSubject;
      if (!squad.has(subject)) continue;
      const kpIds = q.kpIds ?? [];
      const frontier =
        kpIds.length > 0 &&
        kpIds.some((kpId) => {
          const metric = kpStats.get(kpId)?.mastery ?? null;
          return metric === null || metric < 0.6;
        });
      if (frontier) set.add(subject);
    }
    return set;
  }, [activeRun, questions, kpStats]);

  /**
   * 勘探内统一声学反馈入口：遵守全局静音 / 音效包设置，
   * 一次结算的多段音效按 150ms 间隔串行播放，避免叠成一团噪音。
   */
  const playCues = (cues: AudioCue[]) => {
    if (cues.length === 0) return;
    const options = expeditionAudioOptions(data.settings);
    if (options.muted) return;
    cues.forEach((cue, index) => {
      if (index === 0) {
        void playAudioCue(cue, options);
        return;
      }
      window.setTimeout(() => {
        void playAudioCue(cue, options);
      }, index * 150);
    });
  };

  const playExpeditionEvent = (event: Parameters<typeof cueForExpeditionEvent>[0]) => {
    const options = expeditionAudioOptions(data.settings);
    if (options.muted) return;
    if (event === 'card_play' || event === 'card_draw' || event === 'question_open') {
      void playExpeditionFoley(event, options);
      return;
    }
    playCues([cueForExpeditionEvent(event)]);
  };

  // 当新题目弹出时初始化答题器与计时器
  useEffect(() => {
    if (!pendingQuestion) {
      setAnswerPayload(null);
      setAnswerRevealed(false);
      setElapsedSec(0);
      return;
    }
    setAnswerPayload(initialAnswerPayload(pendingQuestion));
    setAnswerRevealed(false);
    const startTs = Date.now();
    setQuestionOpenedAt(startTs);
    setElapsedSec(0);
    playExpeditionEvent('question_open');

    const timer = window.setInterval(() => {
      setElapsedSec(Math.floor((Date.now() - startTs) / 1000));
    }, 500);
    return () => window.clearInterval(timer);
  }, [pendingQuestion?.id]);

  const persistRun = (nextRun: ExpeditionRun | null) => {
    update((current) => {
      let history = current.expeditionHistory ?? [];
      if (
        nextRun &&
        (nextRun.status === 'victory' || nextRun.status === 'defeat') &&
        !history.some((h) => h.runId === nextRun.runId)
      ) {
        history = [
          {
            runId: nextRun.runId,
            mode: nextRun.mode,
            squad: nextRun.squad,
            cleared: nextRun.status === 'victory',
            finishedAt: Date.now(),
          },
          ...history,
        ].slice(0, 30);
      }
      return {
        ...current,
        expeditionRun: nextRun,
        expeditionHistory: history,
        updatedAt: Date.now(),
      };
    });
  };

  const handleSelectPreset = (presetId: string, subjects: ExpeditionSubject[]) => {
    setSelectedPresetId(presetId);
    setCustomSquad([...subjects]);
  };

  /**
   * 结算余韵：击杀敌人 / 战败 / 战损归因后，encounter 会被引擎清空或航次结束，
   * 但舞台需要再停留 1.15s 播放最后一击、飘字与回合横幅。
   * - nextRun.encounter 仍存在（战败）：直接展示其最终快照；
   * - encounter 被清空（击杀 / 归因后击杀）：用结算前的快照 + lastResolution 拼出余韵画面。
   */
  const setLingerFor = (
    nextRun: ExpeditionRun,
    prevEnc: EncounterState,
    resolution: AlgorithmResolution | null,
    mode: 'post-answer' | 'post-cause' = 'post-answer',
  ) => {
    let displayEnc: EncounterState;
    if (nextRun.encounter) {
      displayEnc = {
        ...nextRun.encounter,
        pendingQuestion: null,
        awaitingErrorCause: false,
      };
    } else if (mode === 'post-cause') {
      const causeShield = nextRun.artifacts.includes('autopsy') ? 8 : 0;
      displayEnc = {
        ...prevEnc,
        enemyHp: 0,
        enemyShield: 0,
        playerShield: prevEnc.playerShield + causeShield,
        lastResolution: resolution
          ? { ...resolution, shieldGained: resolution.shieldGained + causeShield }
          : prevEnc.lastResolution,
        pendingQuestion: null,
        awaitingErrorCause: false,
      };
    } else {
      displayEnc = {
        ...prevEnc,
        enemyHp: 0,
        enemyShield: 0,
        playerShield: prevEnc.playerShield + (resolution?.shieldGained ?? 0),
        hand: resolution
          ? prevEnc.hand.filter((c) => c.id !== resolution.cardId)
          : prevEnc.hand,
        energy: resolution
          ? Math.max(0, prevEnc.energy - resolution.cost)
          : prevEnc.energy,
        lastResolution: resolution ?? prevEnc.lastResolution,
        pendingQuestion: null,
        awaitingErrorCause: false,
      };
    }
    setLinger({ run: nextRun, encounter: displayEnc, resolution });
    if (lingerTimerRef.current) window.clearTimeout(lingerTimerRef.current);
    lingerTimerRef.current = window.setTimeout(() => {
      setLinger(null);
      lingerTimerRef.current = null;
    }, 1150);
  };

  const handleToggleSubject = (subj: ExpeditionSubject) => {
    setSelectedPresetId('custom');
    setCustomSquad((prev) => {
      if (prev.includes(subj)) {
        return prev.length > 1 ? prev.filter((s) => s !== subj) : prev;
      }
      return [...prev, subj];
    });
  };

  const handleStartNewRun = () => {
    const newRun = createExpeditionRun({
      mode,
      squad: customSquad,
      act: 1,
    });
    persistRun(newRun);
    setShowHangar(false);
    setMapOpen(false);
    setPilePreview(null);
    toast(`远星勘探启航：${ACT_NAMES[newRun.act]}（${newRun.squad.map((s) => SUBJECT_LABELS[s]).join('/')}）`);
  };

  const handleResumeRun = () => {
    if (!activeRun) return;
    setShowHangar(false);
    setMapOpen(false);
    setPilePreview(null);
  };

  const handleEnterNode = (nodeId: string) => {
    if (!activeRun) return;
    const nextRun = startNodeEncounter(activeRun, nodeId);
    persistRun(nextRun);
    setMapOpen(false);
    setPilePreview(null);
    setShowDeckDrawer(false);
    if (lingerTimerRef.current) {
      window.clearTimeout(lingerTimerRef.current);
      lingerTimerRef.current = null;
    }
    setLinger(null);
    if (nextRun.encounter) {
      fx.showBanner('player', nextRun.encounter.turn);
    }
  };

  const handlePlayCard = (card: AlgorithmCard, sourceEl?: HTMLElement | null) => {
    if (!activeRun || !activeRun.encounter) return;
    if (activeRun.encounter.awaitingErrorCause) {
      toast('请先完成上一题的战损归因诊断');
      return;
    }
    if (card.cost > 0 && activeRun.encounter.energy < card.cost) {
      toast('当前回合算力不足');
      return;
    }
    if (flyingCard) return;

    const run = activeRun;
    const start = () => {
      playExpeditionEvent('card_play');
      if (card.cost === 0) {
        const nextRun = playOperatorCard(run, card.id);
        const res = nextRun.encounter?.lastResolution;
        if (res) {
          fx.triggerAttack({
            damage: res.damageDealt,
            trueDamage: res.trueDamageDealt,
            frontier: res.isFrontier,
            emergence: res.triggeredEmergence,
            shield: res.shieldGained,
            heal: res.hullHealed,
          });
        }
        persistRun(nextRun);
        return;
      }
      const nextRun = beginCardQuestion(run, card.id, {
        questions,
        kps: content.kps,
        kpsById: content.kpsById,
        kpStats,
        attempts: data.attempts,
        wrong: data.wrong,
        settings: data.settings,
      });
      persistRun(nextRun);
    };

    const stageEl = stageRef.current;
    if (!sourceEl || !stageEl || prefersReducedMotion()) {
      start();
      return;
    }
    const rect = sourceEl.getBoundingClientRect();
    const stageRect = stageEl.getBoundingClientRect();
    const centerX = stageRect.left + stageRect.width / 2;
    const centerY = stageRect.top + stageRect.height / 2;
    setFlyingCard({
      card,
      left: rect.left,
      top: rect.top,
      width: rect.width,
      height: rect.height,
      dx: centerX - (rect.left + rect.width / 2),
      dy: centerY - (rect.top + rect.height / 2),
    });
    if (flyTimerRef.current) window.clearTimeout(flyTimerRef.current);
    flyTimerRef.current = window.setTimeout(() => {
      flyTimerRef.current = null;
      setFlyingCard(null);
      start();
    }, 340);
  };

  const handleSubmitQuestionAnswer = () => {
    if (!activeRun || !pendingChallenge || !pendingQuestion || !answerPayload) return;
    if (!isAnswerComplete(pendingQuestion, answerPayload)) return;
    setAnswerRevealed(true);
  };

  const handleConfirmQuestionResolution = () => {
    if (!activeRun || !pendingChallenge || !pendingQuestion || !answerPayload) return;
    const evaluation = evaluateAnswer(pendingQuestion, answerPayload);
    const elapsedMs = Math.max(1000, Date.now() - questionOpenedAt);

    let missedRubrics: number[] | undefined;
    let missedRubricTexts: string[] | undefined;
    if (
      pendingQuestion.type === 'short' &&
      answerPayload.type === 'short' &&
      pendingQuestion.rubric.length > 0
    ) {
      const missedIdx: number[] = [];
      const missedTxt: string[] = [];
      pendingQuestion.rubric.forEach((r, idx) => {
        if (!answerPayload.checked.includes(idx)) {
          missedIdx.push(idx);
          missedTxt.push(r.text);
        }
      });
      if (missedIdx.length > 0) {
        missedRubrics = missedIdx;
        missedRubricTexts = missedTxt;
      }
    }

    const sessionAnswer: SessionAnswer = {
      correct: evaluation.correct,
      score: evaluation.score,
      maxScore: evaluation.maxScore,
      elapsedMs,
      answer: answerPayload,
      missedRubrics,
      missedRubricTexts,
    };

    const nextRun = resolveAlgorithmAnswer(activeRun, {
      correct: evaluation.correct,
      elapsedMs,
    });

    const lastRes = nextRun.encounter?.lastResolution;
    if (lastRes?.triggeredCutIn && lastRes.cutInCrewId) {
      setCutInBanner({
        crewId: lastRes.cutInCrewId,
        cardName: lastRes.cardName,
      });
      window.setTimeout(() => setCutInBanner(null), 3200);
    }

    playCues(
      cuesForResolution(lastRes, {
        finished: nextRun.status === 'victory' || nextRun.status === 'defeat',
      }),
    );

    if (lastRes) {
      if (lastRes.correct) {
        fx.triggerAttack({
          damage: lastRes.damageDealt,
          trueDamage: lastRes.trueDamageDealt,
          frontier: lastRes.isFrontier,
          emergence: lastRes.triggeredEmergence,
          shield: lastRes.shieldGained,
          heal: lastRes.hullHealed,
        });
      } else {
        fx.triggerEnemyAttack({
          damage: lastRes.counterDamageTaken,
          blocked: 0,
          hpLoss: lastRes.counterDamageTaken,
        });
      }
    }
    if (activeRun.encounter && (!nextRun.encounter || nextRun.status !== 'in_progress')) {
      setLingerFor(nextRun, activeRun.encounter, lastRes ?? null);
    }

    update((current) => {
      const outcome = applyAnswer(
        current,
        pendingQuestion,
        sessionAnswer,
        { mode: 'expedition', sessionId: activeRun.runId },
        Date.now(),
      );
      let history = outcome.data.expeditionHistory ?? [];
      if (
        (nextRun.status === 'victory' || nextRun.status === 'defeat') &&
        !history.some((h) => h.runId === nextRun.runId)
      ) {
        history = [
          {
            runId: nextRun.runId,
            mode: nextRun.mode,
            squad: nextRun.squad,
            cleared: nextRun.status === 'victory',
            finishedAt: Date.now(),
          },
          ...history,
        ].slice(0, 30);
      }
      return {
        ...outcome.data,
        expeditionRun: nextRun,
        expeditionHistory: history,
        updatedAt: Date.now(),
      };
    });
  };

  const handleSelectErrorCause = (cause: ErrorCause) => {
    if (!activeRun || !activeRun.encounter) return;
    playExpeditionEvent('cause_tagged');
    const lastQid =
      activeRun.seenQuestionIds[activeRun.seenQuestionIds.length - 1] ?? '';
    const lastQuestion = questionsById.get(lastQid);
    const prevEnc = activeRun.encounter;
    const nextRun = applyErrorCauseInBattle(activeRun, cause);
    const prevShield = prevEnc.playerShield;
    const nextShield = nextRun.encounter?.playerShield ?? prevShield;
    const shieldDelta = Math.max(0, nextShield - prevShield);
    if (shieldDelta > 0) {
      fx.triggerAttack({
        damage: 0,
        trueDamage: 0,
        frontier: false,
        emergence: false,
        shield: shieldDelta,
        heal: 0,
      });
    }
    if (!nextRun.encounter || nextRun.status !== 'in_progress') {
      setLingerFor(nextRun, prevEnc, prevEnc.lastResolution ?? null, 'post-cause');
    }

    update((current) => {
      let nextWrong = current.wrong;
      if (lastQuestion && current.wrong[lastQuestion.id]) {
        const prevEntry = current.wrong[lastQuestion.id];
        const prescription = prescribeDamage(
          cause,
          { elapsedMs: elapsedSec * 1000 },
          lastQuestion,
        );
        nextWrong = {
          ...current.wrong,
          [lastQuestion.id]: {
            ...prevEntry,
            damageCause: cause,
            prescription,
          },
        };
      }
      return {
        ...current,
        wrong: nextWrong,
        expeditionRun: nextRun,
        updatedAt: Date.now(),
      };
    });
  };

  const handleEndTurn = () => {
    if (!activeRun || !activeRun.encounter) return;
    if (activeRun.encounter.awaitingErrorCause || discarding) return;
    const run = activeRun;
    const prevEnc = run.encounter;
    if (!prevEnc) return;
    playExpeditionEvent('card_draw');
    const nextRun = endEncounterTurn(run);
    const blocked = Math.min(prevEnc.playerShield, prevEnc.enemyIntentDamage);
    const hpLoss = Math.max(0, prevEnc.enemyIntentDamage - blocked);
    const finish = () => {
      fx.triggerEnemyAttack({
        damage: prevEnc.enemyIntentDamage,
        blocked,
        hpLoss,
      });
      fx.showBanner('enemy', prevEnc.turn + 1);
      persistRun(nextRun);
      if (nextRun.status === 'defeat') {
        setLingerFor(nextRun, prevEnc, nextRun.encounter?.lastResolution ?? null);
      }
      if (nextRun.encounter && nextRun.status === 'in_progress') {
        const nextTurn = nextRun.encounter.turn;
        if (bannerTimerRef.current) window.clearTimeout(bannerTimerRef.current);
        bannerTimerRef.current = window.setTimeout(() => {
          bannerTimerRef.current = null;
          fx.showBanner('player', nextTurn);
        }, 780);
      }
    };
    if (prefersReducedMotion()) {
      finish();
      return;
    }
    setDiscarding(true);
    if (discardTimerRef.current) window.clearTimeout(discardTimerRef.current);
    discardTimerRef.current = window.setTimeout(() => {
      discardTimerRef.current = null;
      setDiscarding(false);
      finish();
    }, 300);
  };

  // 单屏战斗快捷键：M 航图 / D 卡组 / Esc 收起覆盖层（输入框内不触发）
  useEffect(() => {
    if (showHangar || !activeRun) return;
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const tag = target?.tagName ?? '';
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target?.isContentEditable) {
        return;
      }
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const key = event.key.toLowerCase();
      if (key === 'm') {
        if (activeRun.status !== 'in_progress' || pendingChallenge) return;
        event.preventDefault();
        setMapOpen((v) => !v);
        return;
      }
      if (key === 'd') {
        if (pendingChallenge) return;
        event.preventDefault();
        setShowDeckDrawer((v) => !v);
        return;
      }
      if (key === 'escape') {
        if (pilePreview) {
          setPilePreview(null);
          return;
        }
        if (mapOpen && !baseMapActive) {
          setMapOpen(false);
          return;
        }
        if (showDeckDrawer) {
          setShowDeckDrawer(false);
          return;
        }
        if (mapOpen) setMapOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeRun, showHangar, pendingChallenge, pilePreview, mapOpen, showDeckDrawer, baseMapActive]);

  // 战斗结束、牌堆预览失去上下文时自动收起
  useEffect(() => {
    if (!activeRun?.encounter && !linger) {
      setPilePreview(null);
      setHoveredCardId(null);
      setAimArrow(null);
    }
  }, [activeRun?.encounter, linger]);

  const isBattleActive = !showHangar && Boolean(activeRun && (activeRun.encounter ?? linger?.encounter));
  const isPlayActive = !showHangar && Boolean(activeRun);

  useEffect(() => {
    const enc = activeRun?.encounter ?? linger?.encounter ?? null;
    if (!isBattleActive || !hoveredCardId || !enc || pendingChallenge || mapOpen || baseMapActive) {
      setAimArrow(null);
      return;
    }
    const card = enc.hand.find((c) => c.id === hoveredCardId);
    if (!card || enc.energy < card.cost || enc.awaitingErrorCause || discarding || flyingCard) {
      setAimArrow(null);
      return;
    }
    const el = handCardRefs.current.get(hoveredCardId) ?? null;
    const shellEl = shellRef.current;
    const isUtility = card.power <= 0;
    const targetEl = isUtility ? playerTargetRef.current : enemyTargetRef.current;
    if (!el || !shellEl || !targetEl) {
      setAimArrow(null);
      return;
    }
    const compute = () => {
      const shellRect = shellEl.getBoundingClientRect();
      const cardRect = el.getBoundingClientRect();
      const targetRect = targetEl.getBoundingClientRect();
      if (shellRect.width <= 0 || shellRect.height <= 0 || targetRect.width <= 0) {
        setAimArrow(null);
        return;
      }
      setAimArrow({
        fromX: cardRect.left - shellRect.left + cardRect.width / 2,
        fromY: Math.max(72, cardRect.top - shellRect.top + 6),
        toX: targetRect.left - shellRect.left + targetRect.width / 2,
        toY: targetRect.top - shellRect.top + targetRect.height * 0.42,
        width: shellRect.width,
        height: shellRect.height,
        kind: isUtility ? 'utility' : 'attack',
      });
    };
    compute();
    const rafId = window.requestAnimationFrame(compute);
    const settleTimer = window.setTimeout(compute, 150);
    window.addEventListener('resize', compute);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(settleTimer);
      window.removeEventListener('resize', compute);
    };
  }, [
    isBattleActive,
    hoveredCardId,
    activeRun?.encounter,
    linger?.encounter,
    pendingChallenge,
    mapOpen,
    baseMapActive,
    discarding,
    flyingCard,
  ]);

  // 整个勘探游玩态（战斗 + 航图 + 商店 + 泊驿港 + 事件）均隐藏右下草稿浮标，
  // 顶栏「草稿」与 Alt+D 全时可用
  useEffect(() => {
    if (typeof document === 'undefined') return;
    if (isPlayActive) document.body.dataset.expeditionBattle = 'true';
    else delete document.body.dataset.expeditionBattle;
    return () => {
      delete document.body.dataset.expeditionBattle;
    };
  }, [isPlayActive]);

  // ==================== 1. 整备舱视图 ====================
  if (showHangar || !activeRun) {
    return (
      <div className="exp-shell">
        <header className="exp-topbar">
          <div className="exp-topbar__title">
            <span className="exp-badge">EXPEDITION · V0.9</span>
            <h1>远星勘探 · 战前整备舱</h1>
            <p>将高考真实题库化为算力卡组，在尘带、深空与视界中校准负熵星图。</p>
          </div>
          <div className="exp-topbar__actions">
            <button
              type="button"
              className="btn btn--ghost"
              onClick={() => {
                if (onExit) onExit();
                else window.location.hash = '#/';
              }}
            >
              ← 返回大厅
            </button>
            {activeRun && activeRun.status === 'in_progress' && (
              <button type="button" className="btn btn--primary" onClick={handleResumeRun}>
                断点续航（{ACT_NAMES[activeRun.act]} · 节点 {activeRun.visitedNodeIds.length}/
                {activeRun.nodes.length}）
              </button>
            )}
            {onSwitchLegacy && (
              <button type="button" className="btn btn--ghost" onClick={onSwitchLegacy}>
                切换旧版快速演练
              </button>
            )}
          </div>
        </header>

        {activeRun && activeRun.status === 'in_progress' && (
          <section className="exp-resume-banner">
            <div>
              <strong>检测到未完成的勘探航次</strong>
              <p>
                航次 <code>{activeRun.runId}</code> · 模式：
                {activeRun.mode === 'patrol' ? '星域巡航（1幕9节点）' : '远航征程（3幕）'} · 舰体{' '}
                {activeRun.hull}/{activeRun.maxHull} · 测算比特 {activeRun.bits}
              </p>
            </div>
            <button type="button" className="btn btn--primary" onClick={handleResumeRun}>
              立即返回航线
            </button>
          </section>
        )}

        <div className="exp-hangar-grid">
          <section className="exp-panel">
            <h2>1. 选择航程规格</h2>
            <div className="exp-mode-cards">
              <button
                type="button"
                className={`exp-mode-card ${mode === 'patrol' ? 'is-active' : ''}`}
                onClick={() => setMode('patrol')}
              >
                <div className="exp-mode-card__head">
                  <strong>星域巡航（推荐）</strong>
                  <span>1 幕 9 节点 · 12~18 分钟</span>
                </div>
                <p>课间或晚自习单局快刷：穿越【尘带】9 个航标，直面熵增日晷构造体。</p>
              </button>
              <button
                type="button"
                className={`exp-mode-card ${mode === 'voyage' ? 'is-active' : ''}`}
                onClick={() => setMode('voyage')}
              >
                <div className="exp-mode-card__head">
                  <strong>远航征程</strong>
                  <span>3 幕完整星域 · 深度构筑</span>
                </div>
                <p>依次横跨【尘带】【深空】【视界】三大幕次，跨幕保留卡组与星域造物。</p>
              </button>
            </div>
          </section>

          <section className="exp-panel">
            <h2>2. 一键编队预设（席位官联合作战）</h2>
            <div className="exp-preset-grid">
              {SQUAD_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  className={`exp-preset-card ${selectedPresetId === preset.id ? 'is-active' : ''}`}
                  onClick={() => handleSelectPreset(preset.id, preset.subjects)}
                >
                  <div className="exp-preset-card__top">
                    <strong>{preset.name}</strong>
                    <span className="exp-chip">{preset.badge}</span>
                  </div>
                  <p>{preset.description}</p>
                  <div className="exp-preset-card__subjects">
                    {preset.subjects.map((s) => (
                      <span key={s} className="exp-subj-tag">
                        {SUBJECT_LABELS[s]}
                      </span>
                    ))}
                  </div>
                </button>
              ))}
            </div>

            <div className="exp-custom-squad">
              <span className="exp-custom-squad__label">自定义出战学科：</span>
              <div className="exp-subject-pills">
                {ALL_EXPEDITION_SUBJECTS.map((subj) => {
                  const active = customSquad.includes(subj);
                  return (
                    <button
                      key={subj}
                      type="button"
                      className={`exp-subj-pill ${active ? 'is-active' : ''}`}
                      onClick={() => handleToggleSubject(subj)}
                    >
                      {SUBJECT_LABELS[subj]}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="exp-launch-row">
              <button type="button" className="btn btn--primary exp-launch-btn" onClick={handleStartNewRun}>
                <Icon name="compass" size={15} /> 点火启航（构建 {customSquad.length} 科混编卡组）
              </button>
            </div>
          </section>
        </div>
      </div>
    );
  }

  const cutInCrew = cutInBanner ? crewForSubject(cutInBanner.crewId) : null;
  const stageRun: ExpeditionRun = activeRun.encounter ? activeRun : (linger?.run ?? activeRun);
  const stageEnc: EncounterState | null = activeRun.encounter ?? linger?.encounter ?? null;
  const battlePose: 'base' | 'pose_focus' | 'pose_ult' = fx.attack
    ? 'pose_ult'
    : fx.enemyAttack
      ? 'base'
      : 'pose_focus';
  const isBattle = Boolean(stageRun && stageEnc);
  const mapVisible = activeRun.status === 'in_progress' && (baseMapActive || mapOpen);
  const flowStackEntries = stageEnc
    ? FLOW_SPECS.filter((spec) => (stageEnc.flowStacks[spec.id] ?? 0) > 0)
    : [];
  const flowStackTotal = stageEnc
    ? Object.values(stageEnc.flowStacks).reduce((sum, n) => sum + (n ?? 0), 0)
    : 0;
  const stepProgress = String(Math.max(1, activeRun.visitedNodeIds.length)).padStart(2, '0');
  const stepTotal = String(activeRun.nodes.length).padStart(2, '0');
  const fullyBlocked = Boolean(
    stageEnc && (stageEnc.enemyIntentDamage <= 0 || stageEnc.playerShield >= stageEnc.enemyIntentDamage),
  );
  const suggestEndTurn = Boolean(
    stageEnc &&
      !stageEnc.awaitingErrorCause &&
      !discarding &&
      !flyingCard &&
      !stageEnc.hand.some((card) => card.cost <= stageEnc.energy),
  );
  const handleExitExpedition = () => {
    if (onExit) {
      onExit();
      return;
    }
    window.location.hash = '#/';
  };

  // ==================== 2. 航次进行中 · 沉浸全屏游戏主界面 ====================
  return (
    <div
      ref={shellRef}
      data-act={activeRun.act}
      className={`exp-shell exp-shell--play${isBattle ? ' is-battle' : ''}`}
    >
      {/* 顶部紧凑 HUD 条（46px）：内聚 max-width: 1680px 轴线 */}
      <header className="exp-hud exp-hud--play">
        <div className="exp-hud__inner">
          <div className="exp-hud__brand">
            <button
              type="button"
              className="exp-hud-back"
              onClick={handleExitExpedition}
              title="返回观测大厅"
              aria-label="返回观测大厅"
            >
              <span aria-hidden="true">←</span>
              <span className="exp-hud-back__text">返回</span>
            </button>
            <span className="exp-badge">
              第 {activeRun.act} 幕 · {activeRun.actName}
            </span>
            <strong className="exp-hud__title">
              {activeRun.mode === 'patrol' ? '星域巡航' : '远航征程'}
              <em>{activeRun.squad.map((s) => SUBJECT_LABELS[s]).join(' · ')}</em>
            </strong>
          </div>

          <div className="exp-hud__metrics">
            <span className="exp-hud-chip exp-hud-chip--hull" title={`舰体耐久 ${activeRun.hull}/${activeRun.maxHull}`}>
              <Icon name="flame" size={13} />
              <b>{activeRun.hull}</b>
              <i>/{activeRun.maxHull}</i>
              <span className="exp-hud-chip__tag">舰体</span>
            </span>
            <span
              className="exp-hud-chip exp-hud-chip--amber"
              title={`测算比特 ${activeRun.bits} ₿`}
            >
              <b>{activeRun.bits}</b>
              <i>₿</i>
            </span>
            <span
              className="exp-hud-chip exp-hud-chip--progress"
              title={`航层进度 ${activeRun.visitedNodeIds.length}/${activeRun.nodes.length} · 累计命中 ${activeRun.stats.correct}/${activeRun.stats.answered}`}
            >
              <Icon name="compass" size={13} />
              <b>{stepProgress}</b>
              <i>/{stepTotal}</i>
            </span>
          </div>

          <div className="exp-hud__actions">
            <button
              type="button"
              className="exp-hud-btn exp-hud-btn--scratch"
              onClick={() => window.dispatchEvent(new CustomEvent('zx:toggle-scratchpad'))}
              title="草稿板（Alt+D）"
            >
              <Icon name="pen" size={14} />
              <span>草稿</span>
            </button>
            <button
              type="button"
              className="exp-hud-btn"
              onClick={() => setMapOpen((v) => !v)}
              aria-pressed={mapVisible}
              disabled={activeRun.status !== 'in_progress'}
              title="星域航图（快捷键 M）"
            >
              <Icon name="compass" size={14} />
              <span>航图</span>
            </button>
            <button
              type="button"
              className="exp-hud-btn exp-hud-btn--deck"
              onClick={() => setShowDeckDrawer((v) => !v)}
              aria-pressed={showDeckDrawer}
              title="当前卡组（快捷键 D）"
            >
              <Icon name="grid" size={14} />
              <span className="exp-hud-btn__label">卡组</span>
              <b className="exp-hud-btn__count">{activeRun.deck.length}</b>
            </button>
            <button
              type="button"
              className="exp-hud-btn"
              onClick={() => setShowHangar(true)}
              title="返回整备舱"
            >
              <Icon name="sliders" size={14} />
              <span>整备</span>
            </button>
            {onSwitchLegacy && (
              <button
                type="button"
                className="exp-hud-btn exp-hud-btn--legacy"
                onClick={onSwitchLegacy}
                title="切换旧版演练"
              >
                <Icon name="refresh" size={14} />
                <span>旧版</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* 单屏全幅主战场：深邃渐变空间 + 极淡天球地平细线 + 微弱流动星尘 */}
      <div className="exp-playfield">
        <span className="exp-stage__vignette" aria-hidden="true" />
        <span className="exp-playfield__stars" aria-hidden="true" />
        <span className="exp-playfield__dust" aria-hidden="true" />
        <span className="exp-playfield__horizon" aria-hidden="true" />

        {/* 战斗态与航图态统一位置的无框悬吊造物/遗物行（SVG RelicIcon） */}
        <div className="exp-relic-strip" aria-label="已装备遗物栏">
          <div className="exp-relic-strip__inner">
            {activeRun.artifacts.length === 0 ? (
              <span
                className="exp-relic-strip__slot is-empty"
                title="尚未装备造物 · 击败精英或造访科考站可获取"
              >
                ·
              </span>
            ) : (
              activeRun.artifacts.map((artId) => {
                const art = ARTIFACTS[artId];
                return (
                  <span
                    key={artId}
                    className="exp-relic-strip__slot"
                    title={`${art.name} · ${art.description}`}
                    aria-label={`${art.name}：${art.description}`}
                  >
                    <RelicIcon id={artId} size={18} />
                  </span>
                );
              })
            )}
          </div>
        </div>

        {/* 遭遇战舞台（无框透视天文舞台：玩家左 / 敌人右） */}
        {stageRun && stageEnc && (
          <div className="exp-encounter exp-encounter--stage">
            <div className="exp-encounter__stage exp-stage" ref={stageRef}>
              <BeamLayer attack={fx.attack} enemyAttack={fx.enemyAttack} />
              <FloatLayer floats={fx.floats} />
              <TurnBanner banner={fx.banner} />

              <div className="exp-stage__turn">
                <span className="exp-stage__turn-num">第 {stageEnc.turn} 回合</span>
                <span className="exp-stage__turn-node">
                  {NODE_TYPE_LABELS[stageEnc.nodeType]} · {stageEnc.enemyCode}
                </span>
              </div>

              {/* 己方：半身立绘底部柔化羽化 + 接触阴影与细黄铜定位弧 */}
              <div
                className={`exp-unit exp-unit--player exp-fighter exp-fighter--player${
                  fx.enemyAttack && fx.enemyAttack.hpLoss > 0 ? ' is-hit' : ''
                }${fx.enemyAttack && fx.enemyAttack.blocked > 0 ? ' is-guarded' : ''}${
                  fx.attack ? ' is-lunging' : ''
                }${stageEnc.playerShield > 0 ? ' is-shielded' : ''}`}
              >
                <div ref={playerTargetRef} className="exp-fighter__stand exp-fighter__portrait-wrap">
                  <span className="exp-fighter__scrim" aria-hidden="true" />
                  <span className="exp-fighter__contact" aria-hidden="true" />
                  {captain && (
                    <img
                      className="exp-fighter__portrait"
                      src={crewAsset(captain, battlePose)}
                      alt={captain.name}
                      draggable={false}
                    />
                  )}
                  <span className="exp-fighter__shield-aura" aria-hidden="true" />
                </div>

                <div className="exp-fighter__plate">
                  <div className="exp-fighter__plate-head">
                    <h3 className="exp-fighter__name">
                      {captain ? captain.name : '知星号'}
                    </h3>
                    <span className="exp-fighter__hp-text">
                      <b>{stageRun.hull}</b>/{stageRun.maxHull}
                    </span>
                  </div>
                  <div className="exp-bars">
                    <span className="exp-bar exp-bar--hull">
                      <em className="exp-bar__track">
                        <s
                          className="exp-bar__trail"
                          style={{ width: `${hullTrailPct}%` }}
                          aria-hidden="true"
                        />
                        <u style={{ width: `${liveHullPct}%` }} />
                      </em>
                      <b className="exp-bar__sr-val">
                        {stageRun.hull}/{stageRun.maxHull}
                      </b>
                    </span>
                    <span
                      className={`exp-bar exp-bar--shield${
                        stageEnc.playerShield > 0 ? ' is-active' : ''
                      }`}
                      title={`偏导护盾 ${stageEnc.playerShield}`}
                    >
                      <b>{stageEnc.playerShield}</b>
                    </span>
                  </div>
                  <div className="exp-fighter__buffs">
                    {flowStackTotal > 0 && (
                      <span
                        className="exp-buff exp-buff--flow"
                        title={`流派层数：${flowStackEntries
                          .map((spec) => `${spec.name} ×${stageEnc.flowStacks[spec.id] ?? 0}`)
                          .join('、')}`}
                      >
                        <svg viewBox="0 0 16 16" aria-hidden="true">
                          <polygon points="8,1.5 14.5,8 8,14.5 1.5,8" />
                        </svg>
                        <em>{flowStackTotal}</em>
                      </span>
                    )}
                    {stageEnc.resonatedThisTurn && (
                      <span
                        className="exp-buff exp-buff--resonance"
                        title="本回合已触发跨科场域共振"
                      >
                        <svg viewBox="0 0 16 16" aria-hidden="true">
                          <path d="M8 1.5 L9.8 6.2 L14.5 8 L9.8 9.8 L8 14.5 L6.2 9.8 L1.5 8 L6.2 6.2 Z" />
                        </svg>
                      </span>
                    )}
                    {stageEnc.subjectsPlayedThisTurn.length > 0 && (
                      <span
                        className="exp-buff exp-buff--subjects"
                        title={`本回合已出科：${stageEnc.subjectsPlayedThisTurn
                          .map((s) => SUBJECT_LABELS[s])
                          .join(' → ')}`}
                      >
                        <i>{stageEnc.subjectsPlayedThisTurn.length}</i>
                        <span className="exp-buff__dots" aria-hidden="true">
                          {stageEnc.subjectsPlayedThisTurn.map((s) => (
                            <u
                              key={s}
                              style={{ background: SUBJECT_PALETTE[s].stroke }}
                            />
                          ))}
                        </span>
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* 敌方：多层几何星灵构装体 + 智能护盾预览意图 */}
              <div
                className={`exp-unit exp-unit--enemy exp-fighter exp-fighter--enemy${
                  fx.attack ? ' is-hit' : ''
                }${fx.enemyAttack ? ' is-attacking' : ''}${
                  stageEnc.enemyShield > 0 ? ' is-shielded' : ''
                }`}
              >
                <IntentBadge damage={stageEnc.enemyIntentDamage} enemyName={stageEnc.enemyName} playerShield={stageEnc.playerShield} />
                <div ref={enemyTargetRef} className="exp-fighter__stand exp-fighter__entity-wrap">
                  <span className="exp-fighter__contact exp-fighter__contact--enemy" aria-hidden="true" />
                  <EnemyEntity
                    variant={
                      stageEnc.nodeType === 'boss'
                        ? 'boss'
                        : stageEnc.nodeType === 'elite'
                          ? 'elite'
                          : 'combat'
                    }
                    hit={Boolean(fx.attack)}
                    attacking={Boolean(fx.enemyAttack)}
                    name={stageEnc.enemyName}
                    enemyCode={stageEnc.enemyCode}
                  />
                </div>
                <div className="exp-fighter__plate exp-fighter__plate--enemy">
                  <div className="exp-fighter__plate-head">
                    <h3 className="exp-fighter__name">{stageEnc.enemyName}</h3>
                    <span className="exp-fighter__tag exp-fighter__tag--enemy">
                      {stageEnc.enemyCode}
                    </span>
                    <span className="exp-fighter__hp-text">
                      <b>{stageEnc.enemyHp}</b>/{stageEnc.enemyMaxHp}
                    </span>
                  </div>
                  <div className="exp-bars">
                    <span className="exp-bar exp-bar--enemy-hp">
                      <em className="exp-bar__track">
                        <s
                          className="exp-bar__trail"
                          style={{ width: `${enemyTrailPct}%` }}
                          aria-hidden="true"
                        />
                        <u style={{ width: `${liveEnemyPct}%` }} />
                      </em>
                      <b className="exp-bar__sr-val">
                        {stageEnc.enemyHp}/{stageEnc.enemyMaxHp}
                      </b>
                    </span>
                    <span
                      className={`exp-bar exp-bar--enemy-shield${
                        stageEnc.enemyShield > 0 ? ' is-active' : ''
                      }`}
                      title={`敌方护甲 ${stageEnc.enemyShield}`}
                    >
                      <b>{stageEnc.enemyShield}</b>
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* 3费限制算法答对角色立绘 Cut-in 横幅（舞台顶部浮层） */}
        {cutInBanner && cutInCrew && (
          <div className="exp-cutin exp-cutin--stage" role="status">
            <img
              src={crewAsset(cutInCrew, 'pose_ult')}
              alt={cutInCrew.name}
              className="exp-cutin__img"
            />
            <div className="exp-cutin__body">
              <span className="exp-cutin__tag">3 费限制算法 · 终极谐振 CUT-IN</span>
              <h3>
                {cutInCrew.name}（{cutInCrew.title}）：「{cutInCrew.praiseLines[0]}」
              </h3>
              <p>已完全释放【{cutInBanner.cardName}】100% 终极推演功率！</p>
            </div>
          </div>
        )}

        {mapToast && (
          <div className="exp-notice-bar exp-notice-bar--float" role="status">
            <span>{mapToast}</span>
          </div>
        )}

        {/* 上一张卡的结算反馈：中上方轻盈悬浮 Toast（不再挤压手牌高度） */}
        {stageEnc && stageEnc.lastResolution && !stageEnc.awaitingErrorCause && (
          <div
            className={`exp-resolution-banner exp-toast ${
              stageEnc.lastResolution.correct ? 'is-correct' : 'is-wrong'
            }`}
            role="status"
          >
            <div className="exp-resolution-banner__main">
              <strong>{stageEnc.lastResolution.summaryText}</strong>
              <div className="exp-resolution-badges">
                {stageEnc.lastResolution.isFrontier && (
                  <span className="exp-aura-badge exp-aura-badge--frontier">
                    突破前沿 +30%
                  </span>
                )}
                {stageEnc.lastResolution.triggeredEmergence && (
                  <span className="exp-aura-badge exp-aura-badge--emergence">
                    正向涌现 +{stageEnc.lastResolution.trueDamageDealt} 真伤
                  </span>
                )}
                {stageEnc.lastResolution.triggeredResonance && (
                  <span className="exp-aura-badge exp-aura-badge--resonance">
                    跨科场域共振
                  </span>
                )}
              </div>
            </div>
          </div>
        )}

        {/* 答错后的 5 项战损归因：舞台中上方悬浮归因层 */}
        {stageEnc && stageEnc.lastResolution && stageEnc.awaitingErrorCause && (
          <div className="exp-cause-layer" role="dialog" aria-label="算式误差诊断">
            <div className="exp-cause-panel">
              <p className="exp-cause-panel__title">
                <strong>算式误差诊断（必选 1 项战损归因）</strong>
                <span>{stageEnc.lastResolution.summaryText}</span>
              </p>
              {stageRun.artifacts.includes('autopsy') && (
                <p className="exp-cause-panel__hint">
                  持有【战损解剖仪】，完成归因立即 +8 护盾并抽 1 张牌！
                </p>
              )}
              <div className="exp-cause-buttons">
                {ERROR_CAUSE_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    className="exp-cause-btn"
                    onClick={() => handleSelectErrorCause(opt.id)}
                  >
                    <strong>{opt.label}</strong>
                    <span>{opt.desc}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* 泊驿港（Rest Node）交互面板：覆盖层 */}
        {activeRun.status === 'in_progress' && activeRun.activeNodeType === 'rest' && (
          <div className="exp-node-overlay">
            <section className="exp-node-modal">
              <div className="exp-node-modal__head">
                <span className="exp-badge">REST PORT</span>
                <h3>泊驿港 · 船坞维护与算式超频</h3>
                <p>在进入深层星域前，你可以选择修复 30% 舰体装甲，或超频升级 1 张算法卡。</p>
              </div>
              <div className="exp-rest-grid">
                <div className="exp-rest-card">
                  <h4>方案 A：船坞紧急修整</h4>
                  <p>
                    立即恢复 30% 最大舰体耐久（+{Math.round(activeRun.maxHull * 0.3)} HP，当前{' '}
                    {activeRun.hull}/{activeRun.maxHull}）。
                  </p>
                  <button
                    type="button"
                    className="btn btn--primary"
                    onClick={() =>
                      persistRun(resolveRestNode(activeRun, { action: 'repair' }))
                    }
                  >
                    执行舰体修整 (+30% HP)
                  </button>
                </div>

                <div className="exp-rest-card exp-rest-card--overclock">
                  <h4>方案 B：算法卡超频升级</h4>
                  <p>点选 1 张未升级的算法卡，提升基础威力与护盾系数：</p>
                  {activeRun.deck.filter((c) => !c.upgraded).length === 0 ? (
                    <p className="exp-modal-empty">当前卡组已全部完成超频升级。</p>
                  ) : (
                    <div className="exp-select-cards" role="radiogroup" aria-label="选择超频卡牌">
                      {activeRun.deck
                        .filter((c) => !c.upgraded)
                        .map((c) => {
                          const active = selectedRestCardId === c.id;
                          return (
                            <button
                              key={c.id}
                              type="button"
                              role="radio"
                              aria-checked={active}
                              className={`exp-card exp-card--hand exp-card--static exp-card--cost-${c.cost}${active ? ' is-picked' : ''}`}
                              onClick={() => setSelectedRestCardId(c.id)}
                            >
                              <ExpeditionCardFace
                                card={c}
                                frontier={c.subject ? frontierSubjects.has(c.subject) : false}
                              />
                            </button>
                          );
                        })}
                    </div>
                  )}
                  <button
                    type="button"
                    className="btn btn--primary"
                    disabled={activeRun.deck.filter((c) => !c.upgraded).length === 0}
                    onClick={() => {
                      persistRun(
                        resolveRestNode(activeRun, {
                          action: 'overclock',
                          cardId: selectedRestCardId || undefined,
                        }),
                      );
                      setSelectedRestCardId('');
                    }}
                  >
                    {selectedRestCardId ? '超频所选算法卡' : '默认超频首张可升级卡'}
                  </button>
                </div>
              </div>
            </section>
          </div>
        )}

        {/* 科考站（Shop Node）交互面板：覆盖层（内部可滚动） */}
        {activeRun.status === 'in_progress' &&
          activeRun.activeNodeType === 'shop' &&
          activeRun.shopOffers && (
            <div className="exp-node-overlay">
              <section className="exp-node-modal">
                <div className="exp-node-modal__head">
                  <span className="exp-badge">RESEARCH STATION</span>
                  <h3>科考站 · 测算比特补给中心（当前持有：{activeRun.bits} ₿）</h3>
                  <p>使用测算比特购入高阶流派算法卡、配置核心造物或精简冗余算式。</p>
                </div>

                <div className="exp-shop-section">
                  <h4>1. 算法卡补给</h4>
                  <div className="exp-shop-cards">
                    {activeRun.shopOffers.cards.map((item) => (
                      <div
                        key={item.card.id}
                        className={`exp-shop-card-slot${item.sold ? ' is-sold' : ''}`}
                      >
                        <div className={`exp-card exp-card--hand exp-card--static exp-card--cost-${item.card.cost}`}>
                          <ExpeditionCardFace
                            card={item.card}
                            frontier={item.card.subject ? frontierSubjects.has(item.card.subject) : false}
                          />
                        </div>
                        <button
                          type="button"
                          className="btn btn--primary exp-shop-buy-btn"
                          disabled={item.sold || activeRun.bits < item.price}
                          onClick={() =>
                            persistRun(
                              resolveShopNode(activeRun, {
                                action: 'buy_card',
                                cardId: item.card.id,
                              }),
                            )
                          }
                        >
                          {item.sold ? '已购入' : `购入 · ${item.price} ₿`}
                        </button>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="exp-shop-section">
                  <h4>2. 星域核心造物</h4>
                  <div className="exp-preset-grid">
                    {activeRun.shopOffers.artifacts.map((item) => {
                      const spec = ARTIFACTS[item.id];
                      return (
                        <div key={item.id} className={`exp-preset-card exp-shop-relic-card${item.sold ? ' is-sold' : ''}`}>
                          <div className="exp-shop-relic-card__head">
                            <span className="exp-shop-relic-card__icon">
                              <RelicIcon id={item.id} size={28} />
                            </span>
                            <div className="exp-shop-relic-card__meta">
                              <strong>{spec.name}</strong>
                              <span className="exp-chip">{item.price} ₿</span>
                            </div>
                          </div>
                          <p>{spec.description}</p>
                          <button
                            type="button"
                            className="btn btn--primary"
                            disabled={item.sold || activeRun.bits < item.price}
                            onClick={() =>
                              persistRun(
                                resolveShopNode(activeRun, {
                                  action: 'buy_artifact',
                                  artifactId: item.id,
                                }),
                              )
                            }
                          >
                            {item.sold ? '已配置' : `配置造物 · ${item.price} ₿`}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="exp-shop-section">
                  <h4>3. 精简删牌（{activeRun.shopOffers.removePrice} ₿ · 每站限 1 次）</h4>
                  <div className="exp-select-cards exp-select-cards--remove" role="radiogroup" aria-label="选择要移除的卡牌">
                    {activeRun.deck.map((c) => {
                      const active = selectedRemoveCardId === c.id;
                      return (
                        <button
                          key={c.id}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          disabled={activeRun.shopOffers?.removedInShop}
                          className={`exp-card exp-card--hand exp-card--static exp-card--cost-${c.cost}${active ? ' is-picked' : ''}`}
                          onClick={() => setSelectedRemoveCardId(active ? '' : c.id)}
                        >
                          <ExpeditionCardFace
                            card={c}
                            frontier={c.subject ? frontierSubjects.has(c.subject) : false}
                          />
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="exp-shop-section exp-shop-footer">
                  <div className="exp-remove-box">
                    <button
                      type="button"
                      className="btn btn--ghost"
                      disabled={
                        activeRun.shopOffers.removedInShop ||
                        activeRun.bits < activeRun.shopOffers.removePrice ||
                        !selectedRemoveCardId
                      }
                      onClick={() => {
                        persistRun(
                          resolveShopNode(activeRun, {
                            action: 'remove_card',
                            cardId: selectedRemoveCardId,
                          }),
                        );
                        setSelectedRemoveCardId('');
                      }}
                    >
                      {activeRun.shopOffers.removedInShop
                        ? '本站已删牌'
                        : selectedRemoveCardId
                          ? `确认删除所选卡牌 (${activeRun.shopOffers.removePrice} ₿)`
                          : `请点选上方卡牌以删牌 (${activeRun.shopOffers.removePrice} ₿)`}
                    </button>
                  </div>

                  <button
                    type="button"
                    className="btn btn--primary"
                    onClick={() =>
                      persistRun(resolveShopNode(activeRun, { action: 'leave' }))
                    }
                  >
                    离开科考站，继续航行
                  </button>
                </div>
              </section>
            </div>
          )}

        {/* 待定事件档（Event Node）交互面板：覆盖层 */}
        {activeRun.status === 'in_progress' &&
          activeRun.activeNodeType === 'event' &&
          activeRun.activeEventId && (
            <div className="exp-node-overlay">
              <section className="exp-node-modal">
                {(() => {
                  const ev = EXPEDITION_EVENTS[activeRun.activeEventId];
                  return (
                    <>
                      <div className="exp-node-modal__head exp-node-modal__head--event">
                        <span className="exp-node-modal__event-icon" aria-hidden="true">
                          <RelicIcon id={ev.id} size={32} />
                        </span>
                        <div>
                          <span className="exp-badge">{ev.subtitle}</span>
                          <h3>{ev.title}</h3>
                          <p>{ev.narrative}</p>
                        </div>
                      </div>
                      <div className="exp-event-options">
                        {ev.options.map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            className="exp-event-option"
                            onClick={() => persistRun(resolveEventNode(activeRun, opt.id))}
                          >
                            <strong>{opt.label}</strong>
                            <span>{opt.detail}</span>
                          </button>
                        ))}
                      </div>
                    </>
                  );
                })()}
              </section>
            </div>
          )}

        {/* 星域航图：无战斗时作为主视图；战斗/节点中按 M 以半透明覆盖层查阅 */}
        {mapVisible && (
          <div
            className={`exp-map-overlay${baseMapActive ? ' is-main' : ' is-peek'}`}
            role="dialog"
            aria-label="星域航图"
            aria-modal={baseMapActive ? undefined : true}
          >
            <div className="exp-map-overlay__head">
              <div className="exp-map-overlay__title">
                <h3>
                  {activeRun.actName}星域航图
                  <span className="exp-chip">
                    进度 {activeRun.visitedNodeIds.length} / {activeRun.nodes.length}
                  </span>
                </h3>
                <p>
                  点选脉冲高亮的下一航标推进航线，击败第 9 节点【神性构造体】即可完成本幕勘探。
                </p>
              </div>
              {!baseMapActive && (
                <div className="exp-map-overlay__actions">
                  <span className="exp-map-overlay__hint">
                    {stageEnc ? '航行中 · 航图仅供查阅' : '节点交互中 · 航图仅供查阅'}
                  </span>
                  <button
                    type="button"
                    className="btn btn--ghost"
                    onClick={() => setMapOpen(false)}
                  >
                    收起航图（Esc）
                  </button>
                </div>
              )}
            </div>
            <div className="exp-map-overlay__body">
              <ExpeditionMap
                nodes={activeRun.nodes}
                visitedNodeIds={activeRun.visitedNodeIds}
                availableNodeIds={activeRun.availableNodeIds}
                currentNodeId={activeRun.currentNodeId}
                actName={activeRun.actName}
                readOnly={!baseMapActive}
                onEnterNode={handleEnterNode}
              />
            </div>
          </div>
        )}

        {/* 牌堆预览覆盖层 */}
        {stageEnc && pilePreview && (
          <div
            className="exp-pile-overlay"
            role="dialog"
            aria-modal="true"
            aria-label={pilePreview === 'draw' ? '抽牌堆' : '弃牌堆'}
          >
            <div className="exp-pile-modal">
              <header className="exp-pile-modal__head">
                <h3>
                  {pilePreview === 'draw' ? '抽牌堆' : '弃牌堆'}（
                  {(pilePreview === 'draw' ? stageEnc.drawPile : stageEnc.discardPile).length}{' '}
                  张）
                </h3>
                <span className="exp-pile-modal__hint">
                  {pilePreview === 'draw' ? '按抽牌顺序排列，下一张在最前' : '按弃牌先后排列'}
                </span>
                <button
                  type="button"
                  className="btn btn--ghost"
                  onClick={() => setPilePreview(null)}
                >
                  收起（Esc）
                </button>
              </header>
              <div className="exp-pile-modal__grid">
                {(pilePreview === 'draw' ? stageEnc.drawPile : stageEnc.discardPile).length ===
                0 ? (
                  <p className="exp-pile-modal__empty">牌堆为空</p>
                ) : (
                  (pilePreview === 'draw' ? stageEnc.drawPile : stageEnc.discardPile).map((c) => (
                    <div
                      key={c.id}
                      className={`exp-card exp-card--hand exp-card--static exp-card--cost-${c.cost}`}
                    >
                      <ExpeditionCardFace
                        card={c}
                        frontier={c.subject ? frontierSubjects.has(c.subject) : false}
                      />
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}

        {/* 卡组抽屉覆盖层 */}
        {showDeckDrawer && (
          <div className="exp-deck-overlay" role="dialog" aria-modal="true" aria-label="当前搭载算法卡组">
            <section className="exp-deck-drawer">
              <div className="exp-deck-drawer__head">
                <h3>当前搭载算法卡组（共 {activeRun.deck.length} 张）</h3>
                <button
                  type="button"
                  className="btn btn--ghost"
                  onClick={() => setShowDeckDrawer(false)}
                >
                  收起（Esc）
                </button>
              </div>
              <div className="exp-pile-modal__grid">
                {activeRun.deck.map((c) => (
                  <div
                    key={c.id}
                    className={`exp-card exp-card--hand exp-card--static exp-card--cost-${c.cost}`}
                  >
                    <ExpeditionCardFace
                      card={c}
                      frontier={c.subject ? frontierSubjects.has(c.subject) : false}
                    />
                  </div>
                ))}
              </div>
            </section>
          </div>
        )}

        {/* 航次胜负结算覆盖层 */}
        {(activeRun.status === 'victory' || activeRun.status === 'defeat') && (
          <div className="exp-result-overlay">
            <section className="exp-result-panel">
              <h2>
                {activeRun.status === 'victory'
                  ? `远星勘探通关 · ${activeRun.actName}星域已校准`
                  : '舰体失去同步 · 勘探中断'}
              </h2>
              <p>
                本次航程共完成 {activeRun.stats.answered} 道真题推演，命中{' '}
                {activeRun.stats.correct} 道 · 触发突破前沿 {activeRun.stats.frontierTriggers}{' '}
                次 · 正向涌现 {activeRun.stats.emergenceTriggers} 次 · 场域共振{' '}
                {activeRun.stats.resonanceTriggers} 次。
              </p>
              <div className="exp-result-panel__actions">
                <button
                  type="button"
                  className="btn btn--primary"
                  onClick={() => setShowHangar(true)}
                >
                  返回整备舱开启新航次
                </button>
              </div>
            </section>
          </div>
        )}
      </div>

      {/* 手牌控制台（固定高度）：左 精密圆环算力表+抽牌堆 / 中 扇形亚克力手牌 / 右 结束回合+弃牌堆 */}
      {activeRun.status === 'in_progress' && stageRun && stageEnc && (
        <footer className="exp-console" aria-label="出牌控制台">
          <div className="exp-console__left">
            <EnergyOrb
              energy={stageEnc.energy}
              maxEnergy={stageEnc.maxEnergy}
              spent={discarding}
            />
            <button
              type="button"
              className="exp-pile exp-pile--draw exp-pile--btn"
              onClick={() => setPilePreview('draw')}
              title="查看抽牌堆（按抽牌顺序）"
            >
              <i>抽牌堆</i>
              <b>{stageEnc.drawPile.length}</b>
            </button>
          </div>

          <div
            ref={handScrollRef}
            className="exp-console__hand"
            onScroll={(e) => {
              const el = e.currentTarget;
              const maxScroll = Math.max(1, el.scrollWidth - el.clientWidth);
              const ratio = Math.max(0, Math.min(1, el.scrollLeft / maxScroll));
              const idx = Math.min(
                stageEnc.hand.length,
                Math.max(1, Math.round(ratio * (stageEnc.hand.length - 1)) + 1),
              );
              setHandScrollIndex(idx);
            }}
          >
            {stageEnc.hand.length === 0 ? (
              <div className="exp-hand-empty">手牌已空 · 结束回合抽取新的算法卡</div>
            ) : (
              <div className="exp-card-grid exp-hand-fan">
                {stageEnc.hand.map((card, index) => {
                  const unaffordable = stageEnc.energy < card.cost;
                  const disabled =
                    unaffordable ||
                    stageEnc.awaitingErrorCause ||
                    discarding ||
                    Boolean(flyingCard);
                  const hovered = hoveredCardId === card.id;
                  const count = stageEnc.hand.length;
                  const mid = (count - 1) / 2;
                  const distance = index - mid;
                  const rot = distance * 4.2;
                  const lift = Math.abs(distance) * Math.abs(distance) * 2.2;
                  const hoveredIndex = stageEnc.hand.findIndex((c) => c.id === hoveredCardId);
                  const gap = hoveredIndex < 0 ? 0 : Math.abs(index - hoveredIndex);
                  const push =
                    hoveredIndex < 0 || index === hoveredIndex
                      ? 0
                      : (index < hoveredIndex ? -1 : 1) *
                        (gap === 1 ? 34 : gap === 2 ? 20 : 10);
                  const style = {
                    '--tx': `${push}px`,
                    '--ty': `${lift}px`,
                    '--rot': `${rot}deg`,
                    '--i': index,
                    animationDelay: `${index * 60}ms`,
                  } as CSSProperties;
                  return (
                    <button
                      key={card.id}
                      ref={(node) => {
                        if (node) handCardRefs.current.set(card.id, node);
                        else handCardRefs.current.delete(card.id);
                      }}
                      type="button"
                      disabled={disabled}
                      style={style}
                      className={`exp-card exp-card--hand exp-card--interactive exp-card--cost-${card.cost}${
                        unaffordable ? ' is-unaffordable' : ''
                      }${hovered ? ' is-hovered' : ''}${discarding ? ' is-discarding' : ''}${
                        flyingCard?.card.id === card.id ? ' is-flying' : ''
                      }`}
                      onMouseEnter={() => setHoveredCardId(card.id)}
                      onMouseLeave={() => setHoveredCardId((cur) => (cur === card.id ? null : cur))}
                      onFocus={() => setHoveredCardId(card.id)}
                      onBlur={() => setHoveredCardId((cur) => (cur === card.id ? null : cur))}
                      onClick={(event) => {
                        setAimArrow(null);
                        handlePlayCard(card, event.currentTarget);
                      }}
                    >
                      <ExpeditionCardFace
                        card={card}
                        frontier={card.subject ? frontierSubjects.has(card.subject) : false}
                      />
                    </button>
                  );
                })}
              </div>
            )}
            {stageEnc.hand.length > 0 && (
              <span className="exp-hand-count-pill" aria-hidden="true">
                {Math.min(handScrollIndex, stageEnc.hand.length)}/{stageEnc.hand.length}
              </span>
            )}
          </div>

          <div className="exp-console__right">
            <button
              type="button"
              className={`btn btn--primary exp-endturn-btn${fullyBlocked ? ' is-blocked' : ''}${
                suggestEndTurn ? ' is-suggested' : ''
              }`}
              disabled={stageEnc.awaitingErrorCause || discarding || Boolean(flyingCard)}
              onClick={handleEndTurn}
              title={
                fullyBlocked
                  ? `当前护盾已可全额格挡 ${stageEnc.enemyIntentDamage} 点意图伤害`
                  : `结束回合，承受敌方意图 ${stageEnc.enemyIntentDamage}`
              }
            >
              <span className="exp-endturn-btn__label">结束回合</span>
              <span className="exp-endturn-btn__sub">
                {fullyBlocked && <i className="exp-endturn-btn__dot" aria-hidden="true" />}
                {fullyBlocked
                  ? '已全额格挡'
                  : `承受意图 ${Math.max(0, stageEnc.enemyIntentDamage - stageEnc.playerShield)}`}
              </span>
            </button>
            <button
              type="button"
              className="exp-pile exp-pile--discard exp-pile--btn"
              onClick={() => setPilePreview('discard')}
              title="查看弃牌堆"
            >
              <i>弃牌堆</i>
              <b>{stageEnc.discardPile.length}</b>
            </button>
          </div>
        </footer>
      )}

      {/* 沉浸答题弹窗：顶部 3px 动态倒计时色条 + 微型卡牌预览条 + Markdown + AnswerInput */}
      {pendingChallenge && pendingQuestion && (() => {
        const limit = Math.max(1, pendingChallenge.timeLimitSec);
        const remainRatio = Math.max(0, Math.min(1, 1 - elapsedSec / limit));
        const timerTone = remainRatio <= 0.25 ? 'is-urgent' : remainRatio <= 0.5 ? 'is-warn' : 'is-calm';
        const qPalette = SUBJECT_PALETTE[pendingChallenge.subjectId];
        return (
          <div className="exp-question-modal-backdrop" role="dialog" aria-modal="true">
            <div className={`exp-question-modal ${timerTone}`}>
              <span className="exp-question-modal__progress" aria-hidden="true">
                <i style={{ width: `${remainRatio * 100}%` }} />
              </span>
              <header className="exp-question-modal__head">
                <div
                  className="exp-q-card-strip"
                  style={{ '--subj': qPalette.stroke } as CSSProperties}
                >
                  <span className="exp-q-card-strip__cost">{pendingChallenge.card.cost}</span>
                  <strong className="exp-q-card-strip__name">
                    {pendingChallenge.card.name.split(' · ')[0]}
                  </strong>
                  <span className="exp-q-card-strip__stats">
                    {pendingChallenge.card.power > 0 && <em>威力 {pendingChallenge.card.power}</em>}
                    {pendingChallenge.card.shieldGain > 0 && (
                      <em>护盾 +{pendingChallenge.card.shieldGain}</em>
                    )}
                  </span>
                </div>
                <div className="exp-question-modal__meta">
                  <span className="exp-subj-tag">
                    {SUBJECT_LABELS[pendingChallenge.subjectId]} · {typeLabel(pendingQuestion.type)}
                  </span>
                  {pendingChallenge.isFrontier && (
                    <span className="exp-aura-badge exp-aura-badge--frontier">
                      突破前沿 +30% 威力
                    </span>
                  )}
                  {pendingChallenge.isRevenge && (
                    <span className="exp-aura-badge exp-aura-badge--emergence">
                      错题旧档 · 正向涌现真伤
                    </span>
                  )}
                </div>
                <div className="exp-question-modal__timer">
                  <span>
                    {elapsedSec}s / {pendingChallenge.timeLimitSec}s
                  </span>
                </div>
              </header>

              <div className="exp-question-modal__stem">
                <Markdown source={pendingQuestion.stem} />
              </div>

              <div className="exp-question-modal__input">
                <AnswerInput
                  question={pendingQuestion}
                  payload={answerPayload}
                  onChange={setAnswerPayload}
                  revealed={answerRevealed}
                />
              </div>

              {answerRevealed && (
                <div className="exp-question-modal__explain">
                  <div className="exp-question-modal__answer">
                    <strong>标准答案：</strong>
                    <Markdown source={correctAnswerMarkdown(pendingQuestion)} inline />
                  </div>
                  {pendingQuestion.explanation && (
                    <div className="exp-question-modal__analysis">
                      <strong>解析：</strong>
                      <Markdown source={pendingQuestion.explanation} />
                    </div>
                  )}
                </div>
              )}

              <footer className="exp-question-modal__foot">
                <button
                  type="button"
                  className="btn btn--ghost exp-scratchpad-btn"
                  onClick={() => window.dispatchEvent(new CustomEvent('zx:toggle-scratchpad'))}
                  title="打开/收起草稿板（Alt+D）"
                >
                  ✎ 草稿板 (Alt+D)
                </button>
                {!answerRevealed ? (
                  <button
                    type="button"
                    className="btn btn--primary"
                    disabled={!isAnswerComplete(pendingQuestion, answerPayload)}
                    onClick={handleSubmitQuestionAnswer}
                  >
                    锁定算式并验证
                  </button>
                ) : (
                  <button
                    type="button"
                    className="btn btn--primary"
                    onClick={handleConfirmQuestionResolution}
                  >
                    释放算法威力并同步星图记录
                  </button>
                )}
              </footer>
            </div>
          </div>
        );
      })()}

      {/* 出牌飞行动画：克隆卡面从手牌位置飞向舞台中心 */}
      {flyingCard && (
        <div
          className="exp-card exp-card--hand exp-card--fly"
          aria-hidden="true"
          style={
            {
              left: flyingCard.left,
              top: flyingCard.top,
              width: flyingCard.width,
              height: flyingCard.height,
              '--fly-dx': `${flyingCard.dx}px`,
              '--fly-dy': `${flyingCard.dy}px`,
            } as CSSProperties
          }
        >
          <ExpeditionCardFace
            card={flyingCard.card}
            frontier={
              flyingCard.card.subject ? frontierSubjects.has(flyingCard.card.subject) : false
            }
          />
        </div>
      )}
      {/* 极简光学瞄准轨迹（跨出牌区与舞台） */}
      {isBattle && !pendingChallenge && !mapVisible && <AimArrowLayer aim={aimArrow} />}
    </div>
  );
}
