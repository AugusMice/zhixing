import { useEffect, useMemo, useState } from 'react';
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
import { crewAsset, crewForSubject } from '../../data/crew.ts';
import type { ErrorCause, Question, SessionAnswer } from '../../types.ts';
import {
  ACT_NAMES,
  ALL_EXPEDITION_SUBJECTS,
  ARTIFACTS,
  CARD_COST_LABELS,
  ERROR_CAUSE_OPTIONS,
  EXPEDITION_EVENTS,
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
  ExpeditionMode,
  ExpeditionRun,
  ExpeditionSubject,
} from './types.ts';
import './expedition.css';

export interface ExpeditionViewProps {
  onSwitchLegacy?: () => void;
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

export function ExpeditionView({ onSwitchLegacy }: ExpeditionViewProps) {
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
  const [selectedRestCardId, setSelectedRestCardId] = useState<string>('');
  const [selectedRemoveCardId, setSelectedRemoveCardId] = useState<string>('');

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
    toast(`远星勘探启航：${ACT_NAMES[newRun.act]}（${newRun.squad.map((s) => SUBJECT_LABELS[s]).join('/')}）`);
  };

  const handleResumeRun = () => {
    if (!activeRun) return;
    setShowHangar(false);
  };

  const handleEnterNode = (nodeId: string) => {
    if (!activeRun) return;
    const nextRun = startNodeEncounter(activeRun, nodeId);
    persistRun(nextRun);
  };

  const handlePlayCard = (card: AlgorithmCard) => {
    if (!activeRun || !activeRun.encounter) return;
    if (activeRun.encounter.awaitingErrorCause) {
      toast('请先完成上一题的战损归因诊断');
      return;
    }
    if (card.cost === 0) {
      const nextRun = playOperatorCard(activeRun, card.id);
      persistRun(nextRun);
      return;
    }
    if (activeRun.encounter.energy < card.cost) {
      toast('当前回合算力不足');
      return;
    }
    const nextRun = beginCardQuestion(activeRun, card.id, {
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
    const lastQid =
      activeRun.seenQuestionIds[activeRun.seenQuestionIds.length - 1] ?? '';
    const lastQuestion = questionsById.get(lastQid);
    const nextRun = applyErrorCauseInBattle(activeRun, cause);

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
    if (!activeRun) return;
    persistRun(endEncounterTurn(activeRun));
  };

  // ==================== 1. 整备舱视图 ====================
  if (showHangar || !activeRun) {
    return (
      <div className="exp-shell">
        <header className="exp-topbar">
          <div className="exp-topbar__title">
            <span className="exp-badge">V0.9 ROGUELIKE</span>
            <h1>远星勘探 · 战前整备舱</h1>
            <p>将高考真实题库化为算力卡组，在尘带、深空与视界中校准负熵星图。</p>
          </div>
          <div className="exp-topbar__actions">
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
                <Icon name="sparkles" size={16} /> 点火启航（构建 {customSquad.length} 科混编卡组）
              </button>
            </div>
          </section>
        </div>
      </div>
    );
  }

  const cutInCrew = cutInBanner ? crewForSubject(cutInBanner.crewId) : null;

  // ==================== 2. 航次进行中主舞台 ====================
  return (
    <div className="exp-shell">
      {/* 顶部状态栏：船体 / 测算比特 / 造物栏 / 卡组查看 */}
      <header className="exp-hud">
        <div className="exp-hud__brand">
          <span className="exp-badge">
            第 {activeRun.act} 幕 · {activeRun.actName}
          </span>
          <strong>
            {activeRun.mode === 'patrol' ? '星域巡航' : '远航征程'}（
            {activeRun.squad.map((s) => SUBJECT_LABELS[s]).join(' · ')}）
          </strong>
        </div>

        <div className="exp-hud__metrics">
          <div className="exp-metric">
            <span className="exp-metric__label">舰体耐久</span>
            <strong className="exp-metric__val">
              {activeRun.hull} / {activeRun.maxHull}
            </strong>
          </div>
          <div className="exp-metric">
            <span className="exp-metric__label">测算比特</span>
            <strong className="exp-metric__val exp-metric__val--amber">{activeRun.bits} ₿</strong>
          </div>
          <div className="exp-metric">
            <span className="exp-metric__label">命中率</span>
            <strong className="exp-metric__val">
              {activeRun.stats.correct}/{activeRun.stats.answered}
            </strong>
          </div>
        </div>

        <div className="exp-hud__artifacts" aria-label="已装备造物">
          {activeRun.artifacts.map((artId) => {
            const art = ARTIFACTS[artId];
            return (
              <span key={artId} className="exp-artifact-pill" title={art.description}>
                ✦ {art.name}
              </span>
            );
          })}
        </div>

        <div className="exp-hud__actions">
          <button
            type="button"
            className="btn btn--ghost"
            onClick={() => setShowDeckDrawer((v) => !v)}
          >
            卡组 ({activeRun.deck.length})
          </button>
          <button type="button" className="btn btn--ghost" onClick={() => setShowHangar(true)}>
            整备舱
          </button>
          {onSwitchLegacy && (
            <button type="button" className="btn btn--ghost" onClick={onSwitchLegacy}>
              旧版演练
            </button>
          )}
        </div>
      </header>

      {/* 3费限制算法答对角色立绘 Cut-in 横幅 */}
      {cutInBanner && cutInCrew && (
        <div className="exp-cutin" role="status">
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

      {activeRun.lastEventMessage && (
        <div className="exp-notice-bar" role="status">
          <span>{activeRun.lastEventMessage}</span>
        </div>
      )}

      {/* 卡组抽屉 */}
      {showDeckDrawer && (
        <section className="exp-deck-drawer">
          <div className="exp-deck-drawer__head">
            <h3>当前搭载算法卡组（共 {activeRun.deck.length} 张）</h3>
            <button
              type="button"
              className="btn btn--ghost"
              onClick={() => setShowDeckDrawer(false)}
            >
              收起
            </button>
          </div>
          <div className="exp-card-grid">
            {activeRun.deck.map((c) => (
              <div key={c.id} className={`exp-card exp-card--cost-${c.cost}`}>
                <div className="exp-card__top">
                  <span className="exp-card__cost">{c.cost} 费</span>
                  <span className="exp-card__type">{CARD_COST_LABELS[c.cost]}</span>
                </div>
                <strong className="exp-card__title">{c.name}</strong>
                <p className="exp-card__desc">{c.description}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* 航次胜负结算面板 */}
      {(activeRun.status === 'victory' || activeRun.status === 'defeat') && (
        <section className="exp-result-panel">
          <h2>
            {activeRun.status === 'victory'
              ? `★ 远星勘探通关 · ${activeRun.actName}星域已校准`
              : '▲ 舰体失去同步 · 勘探中断'}
          </h2>
          <p>
            本次航程共完成 {activeRun.stats.answered} 道真题推演，命中 {activeRun.stats.correct} 道
            · 触发突破前沿 {activeRun.stats.frontierTriggers} 次 · 正向涌现{' '}
            {activeRun.stats.emergenceTriggers} 次 · 场域共振 {activeRun.stats.resonanceTriggers} 次。
          </p>
          <div className="exp-result-panel__actions">
            <button type="button" className="btn btn--primary" onClick={() => setShowHangar(true)}>
              返回整备舱开启新航次
            </button>
          </div>
        </section>
      )}

      {/* 遭遇战视图 */}
      {activeRun.status === 'in_progress' && activeRun.encounter && (
        <section className="exp-encounter">
          <div className="exp-encounter__stage">
            <div className="exp-unit exp-unit--player">
              <span className="exp-unit__tag">勘探母舰 · 己方</span>
              <h3>知星号勘探艇</h3>
              <div className="exp-bars">
                <span>
                  舰体 {activeRun.hull}/{activeRun.maxHull}
                </span>
                <span>偏导护盾 +{activeRun.encounter.playerShield}</span>
                <span>
                  算力 {activeRun.encounter.energy}/{activeRun.encounter.maxEnergy}
                </span>
              </div>
              <div className="exp-turn-meta">
                <span>第 {activeRun.encounter.turn} 回合</span>
                {activeRun.encounter.subjectsPlayedThisTurn.length > 0 && (
                  <span>
                    本回合已出科：
                    {activeRun.encounter.subjectsPlayedThisTurn
                      .map((s) => SUBJECT_LABELS[s])
                      .join(' → ')}
                  </span>
                )}
              </div>
            </div>

            <div className="exp-unit exp-unit--enemy">
              <span className="exp-unit__tag">{activeRun.encounter.enemyCode}</span>
              <h3>{activeRun.encounter.enemyName}</h3>
              <div className="exp-bars">
                <span>
                  敌方耐久 {activeRun.encounter.enemyHp}/{activeRun.encounter.enemyMaxHp}
                </span>
                <span>敌方护甲 {activeRun.encounter.enemyShield}</span>
                <span className="exp-intent">
                  下回合意图：攻击 {activeRun.encounter.enemyIntentDamage}
                </span>
              </div>
            </div>
          </div>

          {/* 上一张卡的结算反馈（含突破前沿 / 正向涌现 / 算式误差） */}
          {activeRun.encounter.lastResolution && (
            <div
              className={`exp-resolution-banner ${
                activeRun.encounter.lastResolution.correct ? 'is-correct' : 'is-wrong'
              }`}
            >
              <div className="exp-resolution-banner__main">
                <strong>{activeRun.encounter.lastResolution.summaryText}</strong>
                <div className="exp-resolution-badges">
                  {activeRun.encounter.lastResolution.isFrontier && (
                    <span className="exp-aura-badge exp-aura-badge--frontier">
                      突破前沿 +30%
                    </span>
                  )}
                  {activeRun.encounter.lastResolution.triggeredEmergence && (
                    <span className="exp-aura-badge exp-aura-badge--emergence">
                      正向涌现 +{activeRun.encounter.lastResolution.trueDamageDealt} 真伤
                    </span>
                  )}
                  {activeRun.encounter.lastResolution.triggeredResonance && (
                    <span className="exp-aura-badge exp-aura-badge--resonance">
                      跨科场域共振
                    </span>
                  )}
                </div>
              </div>

              {/* 答错后点选 5 项战损归因 */}
              {activeRun.encounter.awaitingErrorCause && (
                <div className="exp-error-attribution">
                  <p>
                    <strong>算式误差诊断（必选 1 项战损归因）：</strong>
                    {activeRun.artifacts.includes('autopsy') &&
                      '持有【战损解剖仪】，完成归因立即 +8 护盾并抽 1 张牌！'}
                  </p>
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
              )}
            </div>
          )}

          {/* 手牌区 */}
          <div className="exp-hand-header">
            <h4>
              当前手牌（{activeRun.encounter.hand.length} 张 · 抽牌堆{' '}
              {activeRun.encounter.drawPile.length} · 弃牌堆{' '}
              {activeRun.encounter.discardPile.length}）
            </h4>
            <button
              type="button"
              className="btn btn--primary"
              disabled={activeRun.encounter.awaitingErrorCause}
              onClick={handleEndTurn}
            >
              结束回合（承受敌方意图）
            </button>
          </div>

          <div className="exp-card-grid">
            {activeRun.encounter.hand.map((card) => {
              const disabled =
                activeRun.encounter!.energy < card.cost ||
                activeRun.encounter!.awaitingErrorCause;
              return (
                <button
                  key={card.id}
                  type="button"
                  disabled={disabled}
                  className={`exp-card exp-card--interactive exp-card--cost-${card.cost}`}
                  onClick={() => handlePlayCard(card)}
                >
                  <div className="exp-card__top">
                    <span className="exp-card__cost">{card.cost} 费</span>
                    <span className="exp-card__type">
                      {card.subject ? SUBJECT_LABELS[card.subject] : '通用'} ·{' '}
                      {CARD_COST_LABELS[card.cost]}
                    </span>
                  </div>
                  <strong className="exp-card__title">{card.name}</strong>
                  <p className="exp-card__desc">{card.description}</p>
                  <span className="exp-card__cta">
                    {card.cost === 0
                      ? '免答题立即释放'
                      : `出牌答题（限时 ${card.timeLimitSec}s）`}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* 泊驿港（Rest Node）交互面板 */}
      {activeRun.status === 'in_progress' && activeRun.activeNodeType === 'rest' && (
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
                onClick={() => persistRun(resolveRestNode(activeRun, { action: 'repair' }))}
              >
                执行舰体修整 (+30% HP)
              </button>
            </div>

            <div className="exp-rest-card">
              <h4>方案 B：算法卡超频升级</h4>
              <p>选择卡组中 1 张未升级的算法卡提升基础威力与护盾系数：</p>
              <select
                className="exp-select"
                value={selectedRestCardId}
                onChange={(e) => setSelectedRestCardId(e.target.value)}
              >
                <option value="">默认升级第一张可升级卡</option>
                {activeRun.deck
                  .filter((c) => !c.upgraded)
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}（{c.cost}费 · 威力 {c.power}）
                    </option>
                  ))}
              </select>
              <button
                type="button"
                className="btn btn--primary"
                onClick={() =>
                  persistRun(
                    resolveRestNode(activeRun, {
                      action: 'overclock',
                      cardId: selectedRestCardId || undefined,
                    }),
                  )
                }
              >
                执行超频升级
              </button>
            </div>
          </div>
        </section>
      )}

      {/* 科考站（Shop Node）交互面板 */}
      {activeRun.status === 'in_progress' &&
        activeRun.activeNodeType === 'shop' &&
        activeRun.shopOffers && (
          <section className="exp-node-modal">
            <div className="exp-node-modal__head">
              <span className="exp-badge">RESEARCH STATION</span>
              <h3>科考站 · 测算比特补给中心（当前持有：{activeRun.bits} ₿）</h3>
              <p>使用测算比特购入高阶流派算法卡、配置核心造物或精简冗余算式。</p>
            </div>

            <div className="exp-shop-section">
              <h4>1. 算法卡补给</h4>
              <div className="exp-card-grid">
                {activeRun.shopOffers.cards.map((item) => (
                  <div key={item.card.id} className={`exp-card exp-card--cost-${item.card.cost}`}>
                    <div className="exp-card__top">
                      <span className="exp-card__cost">{item.card.cost} 费</span>
                      <span className="exp-card__type">{item.price} ₿</span>
                    </div>
                    <strong className="exp-card__title">{item.card.name}</strong>
                    <p className="exp-card__desc">{item.card.description}</p>
                    <button
                      type="button"
                      className="btn btn--primary"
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
                      {item.sold ? '已购入' : `购入 (${item.price} ₿)`}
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
                    <div key={item.id} className="exp-preset-card">
                      <div className="exp-preset-card__top">
                        <strong>✦ {spec.name}</strong>
                        <span className="exp-chip">{item.price} ₿</span>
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
                        {item.sold ? '已配置' : `配置造物 (${item.price} ₿)`}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="exp-shop-section exp-shop-footer">
              <div className="exp-remove-box">
                <select
                  className="exp-select"
                  value={selectedRemoveCardId}
                  onChange={(e) => setSelectedRemoveCardId(e.target.value)}
                >
                  <option value="">选择要移除的冗余卡牌…</option>
                  {activeRun.deck.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}（{c.cost}费）
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  className="btn btn--ghost"
                  disabled={
                    activeRun.shopOffers.removedInShop ||
                    activeRun.bits < activeRun.shopOffers.removePrice ||
                    !selectedRemoveCardId
                  }
                  onClick={() =>
                    persistRun(
                      resolveShopNode(activeRun, {
                        action: 'remove_card',
                        cardId: selectedRemoveCardId,
                      }),
                    )
                  }
                >
                  {activeRun.shopOffers.removedInShop
                    ? '本站已删牌'
                    : `精简删牌 (${activeRun.shopOffers.removePrice} ₿)`}
                </button>
              </div>

              <button
                type="button"
                className="btn btn--primary"
                onClick={() => persistRun(resolveShopNode(activeRun, { action: 'leave' }))}
              >
                离开科考站，继续航行
              </button>
            </div>
          </section>
        )}

      {/* 待定事件档（Event Node）交互面板 */}
      {activeRun.status === 'in_progress' &&
        activeRun.activeNodeType === 'event' &&
        activeRun.activeEventId && (
          <section className="exp-node-modal">
            {(() => {
              const ev = EXPEDITION_EVENTS[activeRun.activeEventId];
              return (
                <>
                  <div className="exp-node-modal__head">
                    <span className="exp-badge">{ev.subtitle}</span>
                    <h3>{ev.title}</h3>
                    <p>{ev.narrative}</p>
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
        )}

      {/* 星域航图（9 节点递进拓扑） */}
      {activeRun.status === 'in_progress' && !activeRun.activeNodeType && (
        <section className="exp-map-panel">
          <div className="exp-map-panel__head">
            <h3>
              {activeRun.actName}星域航图（9 节点巡航拓扑 · 当前进度{' '}
              {activeRun.visitedNodeIds.length} / {activeRun.nodes.length}）
            </h3>
            <p>点选高亮的下一航标推进航线，击败第 9 节点【神性构造体】即可完成本幕勘探。</p>
          </div>

          <div className="exp-map-track">
            {activeRun.nodes.map((node) => {
              const visited = activeRun.visitedNodeIds.includes(node.id);
              const available = activeRun.availableNodeIds.includes(node.id);
              return (
                <button
                  key={node.id}
                  type="button"
                  disabled={!available}
                  className={`exp-map-node exp-map-node--${node.type} ${
                    visited ? 'is-visited' : ''
                  } ${available ? 'is-available' : ''}`}
                  onClick={() => handleEnterNode(node.id)}
                >
                  <span className="exp-map-node__step">0{node.step + 1}</span>
                  <strong className="exp-map-node__kind">{NODE_TYPE_LABELS[node.type]}</strong>
                  <span className="exp-map-node__label">{node.label}</span>
                  <span className="exp-map-node__status">
                    {visited ? '已勘探' : available ? '► 点击跃迁' : '待解锁'}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* 沉浸答题弹窗（复用 Markdown + AnswerInput） */}
      {pendingChallenge && pendingQuestion && (
        <div className="exp-question-modal-backdrop" role="dialog" aria-modal="true">
          <div className="exp-question-modal">
            <header className="exp-question-modal__head">
              <div className="exp-question-modal__meta">
                <span className="exp-badge">
                  {pendingChallenge.card.cost} 费 · {pendingChallenge.card.name}
                </span>
                <span className="exp-subj-tag">
                  {SUBJECT_LABELS[pendingChallenge.subjectId]} · {typeLabel(pendingQuestion.type)}
                </span>
                {pendingChallenge.isFrontier && (
                  <span className="exp-aura-badge exp-aura-badge--frontier">
                    ★ 突破前沿 +30% 威力（低负熵/待拓荒）
                  </span>
                )}
                {pendingChallenge.isRevenge && (
                  <span className="exp-aura-badge exp-aura-badge--emergence">
                    ⚡ 错题旧档 · 答对触发「正向涌现」真伤
                  </span>
                )}
              </div>
              <div className="exp-question-modal__timer">
                <span>
                  用时 {elapsedSec}s / 建议 {pendingChallenge.timeLimitSec}s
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
      )}
    </div>
  );
}
