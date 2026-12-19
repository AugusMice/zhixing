import type { ErrorCause, KnowledgePoint, KpStat, Question, Settings, WrongEntry } from '../../types.ts';
import { computeKpMemoryStats, DEFAULT_ENTROPY_THRESHOLD } from '../../engine/kpMemory.ts';
import type { Attempt } from '../../types.ts';
import {
  ACT_NAMES,
  ARTIFACT_LIST,
  ARTIFACTS,
  buildRewardCardPool,
  buildStarterDeck,
  CARD_TIME_LIMIT_SEC,
  EXPEDITION_EVENTS,
  FLOW_BY_ID,
  SUBJECT_LABELS,
  upgradeCard,
} from './cards.ts';
import type {
  ActId,
  AlgorithmCard,
  AlgorithmResolution,
  ArtifactId,
  EncounterState,
  ExpeditionEventId,
  ExpeditionMode,
  ExpeditionRun,
  ExpeditionSubject,
  MapNode,
  MapNodeType,
  PendingQuestionChallenge,
  ShopOfferState,
} from './types.ts';

/** 确定性伪随机数生成器（Mulberry32） */
export function createRng(seed: number): () => number {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffleWithSeed<T>(items: readonly T[], seed: number): T[] {
  const arr = [...items];
  const rand = createRng(seed);
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/**
 * 生成 1 幕 9 节点巡航航图（涵盖 combat / elite / event / rest / shop / boss）
 */
export function generateActMap(act: ActId = 1, seed = 202609): MapNode[] {
  const rand = createRng(seed + act * 997);
  const eventPool: ExpeditionEventId[] = ['lost_fragment', 'sisters_bench', 'silent_archive'];
  const eventOrder = shuffleWithSeed(eventPool, Math.floor(rand() * 100000));

  const blueprint: Array<{ type: MapNodeType; eventId?: ExpeditionEventId }> = [
    { type: 'combat' },
    { type: 'event', eventId: eventOrder[0] },
    { type: 'combat' },
    { type: 'elite' },
    { type: 'rest' },
    { type: 'event', eventId: eventOrder[1] },
    { type: 'shop' },
    { type: 'combat' },
    { type: 'boss' },
  ];

  const sectorSublabels: Record<MapNodeType, string[]> = {
    combat: ['外缘哨位', '碎屑航道', '巡弋区段', '回声带'],
    elite: ['失谐星巢'],
    event: ['漂流信标'],
    rest: ['星坞修整'],
    shop: ['测算补给'],
    boss: act === 1 ? ['熵增日晷'] : act === 2 ? ['麦克斯韦妖核'] : ['奇点观测者'],
  };

  const nodes: MapNode[] = blueprint.map((item, step) => {
    const id = `act${act}-node-${step + 1}`;
    const nextId = step < blueprint.length - 1 ? `act${act}-node-${step + 2}` : undefined;
    const pool = sectorSublabels[item.type];
    const sublabel = pool[step % pool.length];
    const label =
      item.type === 'event' && item.eventId
        ? EXPEDITION_EVENTS[item.eventId].title
        : item.type === 'boss'
          ? sublabel
          : `${ACT_NAMES[act]} · ${sublabel}`;
    return {
      id,
      act,
      step,
      lane: step % 2,
      type: item.type,
      label,
      nextIds: nextId ? [nextId] : [],
      eventId: item.eventId,
    };
  });

  return nodes;
}

export interface CreateExpeditionRunOptions {
  mode?: ExpeditionMode;
  squad?: ExpeditionSubject[];
  act?: ActId;
  seed?: number;
  initialArtifacts?: ArtifactId[];
  now?: number;
}

/** 创建一局新的远星勘探航次 */
export function createExpeditionRun(options: CreateExpeditionRunOptions = {}): ExpeditionRun {
  const now = options.now ?? Date.now();
  const mode: ExpeditionMode = options.mode ?? 'patrol';
  const act: ActId = options.act ?? 1;
  const squad: ExpeditionSubject[] =
    options.squad && options.squad.length > 0
      ? [...options.squad]
      : ['physics', 'chemistry', 'politics'];
  const seed = options.seed ?? (now % 1_000_000_000);
  const nodes = generateActMap(act, seed);
  const deck = buildStarterDeck(squad);
  const artifacts: ArtifactId[] = options.initialArtifacts
    ? [...options.initialArtifacts]
    : ['metronome'];

  return {
    version: 1,
    runId: `exp-${seed}-${act}`,
    mode,
    act,
    actName: ACT_NAMES[act],
    squad,
    seed,
    hull: 100,
    maxHull: 100,
    bits: 90,
    deck,
    artifacts,
    nodes,
    currentNodeId: null,
    visitedNodeIds: [],
    availableNodeIds: nodes.length > 0 ? [nodes[0].id] : [],
    activeNodeType: null,
    activeEventId: null,
    encounter: null,
    shopOffers: null,
    seenQuestionIds: [],
    lastEventMessage: null,
    stats: {
      answered: 0,
      correct: 0,
      frontierTriggers: 0,
      emergenceTriggers: 0,
      resonanceTriggers: 0,
    },
    status: 'in_progress',
    startedAt: now,
    updatedAt: now,
  };
}

/** 从抽牌堆抽牌到手牌（抽空时自动将弃牌堆洗回抽牌堆） */
export function drawHand(
  encounter: EncounterState,
  count = 5,
  seed = 101,
): EncounterState {
  const hand = [...encounter.hand];
  let drawPile = [...encounter.drawPile];
  let discardPile = [...encounter.discardPile];

  for (let i = 0; i < count; i++) {
    if (drawPile.length === 0) {
      if (discardPile.length === 0) break;
      drawPile = shuffleWithSeed(discardPile, seed + encounter.turn * 37 + i);
      discardPile = [];
    }
    const nextCard = drawPile.shift();
    if (nextCard) hand.push(nextCard);
  }

  return {
    ...encounter,
    hand,
    drawPile,
    discardPile,
  };
}

function enemySpecForNode(
  act: ActId,
  nodeType: 'combat' | 'elite' | 'boss',
  step: number,
): { name: string; code: string; hp: number; shield: number; intentDamage: number } {
  const scale = act === 1 ? 1 : act === 2 ? 1.35 : 1.75;
  if (nodeType === 'boss') {
    const bosses: Record<ActId, { name: string; code: string }> = {
      1: { name: '尘带神性构造体 · 熵增日晷', code: 'BOSS-01' },
      2: { name: '深空神性构造体 · 麦克斯韦妖核', code: 'BOSS-02' },
      3: { name: '视界神性构造体 · 奇点观测者', code: 'BOSS-03' },
    };
    return {
      name: bosses[act].name,
      code: bosses[act].code,
      hp: Math.round(135 * scale),
      shield: Math.round(18 * scale),
      intentDamage: Math.round(16 * scale),
    };
  }
  if (nodeType === 'elite') {
    return {
      name: `${ACT_NAMES[act]}兽群领主 · 失谐巨像`,
      code: `ELITE-${act}${step}`,
      hp: Math.round(88 * scale),
      shield: Math.round(10 * scale),
      intentDamage: Math.round(13 * scale),
    };
  }
  return {
    name: `${ACT_NAMES[act]}游弋哨卫 · 熵兽`,
    code: `UNIT-${act}${step}`,
    hp: Math.round((52 + step * 4) * scale),
    shield: step >= 5 ? 6 : 0,
    intentDamage: Math.round((9 + Math.floor(step / 3)) * scale),
  };
}

function buildShopOffers(run: ExpeditionRun): ShopOfferState {
  const pool = shuffleWithSeed(buildRewardCardPool(run.squad), run.seed + run.visitedNodeIds.length * 41);
  const cards = pool.slice(0, 3).map((card) => ({
    card,
    price: card.cost === 1 ? 35 : card.cost === 2 ? 55 : 80,
    sold: false,
  }));
  const unownedArtifacts = ARTIFACT_LIST.filter((a) => !run.artifacts.includes(a.id));
  const artifacts = unownedArtifacts.slice(0, 2).map((a) => ({
    id: a.id,
    price: a.price,
    sold: false,
  }));
  return {
    cards,
    artifacts,
    removePrice: 40,
    removedInShop: false,
  };
}

/** 进入航图节点（战斗/精英/Boss 启动遭遇战，泊驿港/科考站/事件档打开对应交互） */
export function startNodeEncounter(run: ExpeditionRun, nodeId?: string): ExpeditionRun {
  const targetId = nodeId ?? run.availableNodeIds[0];
  const node = run.nodes.find((n) => n.id === targetId);
  if (!node) return run;

  const visitedNodeIds = run.visitedNodeIds.includes(node.id)
    ? run.visitedNodeIds
    : [...run.visitedNodeIds, node.id];

  if (node.type === 'combat' || node.type === 'elite' || node.type === 'boss') {
    const spec = enemySpecForNode(run.act, node.type, node.step);
    const maxEnergy = 3 + (run.artifacts.includes('overload_lens') ? 1 : 0);
    const shuffledDeck = shuffleWithSeed(run.deck, run.seed + node.step * 131);
    const baseEncounter: EncounterState = {
      nodeId: node.id,
      nodeType: node.type,
      enemyName: spec.name,
      enemyCode: spec.code,
      enemyHp: spec.hp,
      enemyMaxHp: spec.hp,
      enemyShield: spec.shield,
      enemyIntentDamage: spec.intentDamage,
      playerShield: 0,
      turn: 1,
      energy: maxEnergy,
      maxEnergy,
      hand: [],
      drawPile: shuffledDeck,
      discardPile: [],
      subjectsPlayedThisTurn: [],
      resonatedThisTurn: false,
      flowStacks: {},
      pendingQuestion: null,
      lastResolution: null,
      awaitingErrorCause: false,
      errorCauseApplied: false,
    };

    return {
      ...run,
      currentNodeId: node.id,
      visitedNodeIds,
      activeNodeType: node.type,
      activeEventId: null,
      encounter: drawHand(baseEncounter, 5, run.seed + node.step),
      shopOffers: null,
      lastEventMessage: null,
      updatedAt: Date.now(),
    };
  }

  if (node.type === 'shop') {
    return {
      ...run,
      currentNodeId: node.id,
      visitedNodeIds,
      activeNodeType: 'shop',
      activeEventId: null,
      encounter: null,
      shopOffers: buildShopOffers(run),
      lastEventMessage: null,
      updatedAt: Date.now(),
    };
  }

  if (node.type === 'event') {
    const fallbackEvents: ExpeditionEventId[] = ['lost_fragment', 'sisters_bench', 'silent_archive'];
    const eventId = node.eventId ?? fallbackEvents[node.step % fallbackEvents.length];
    return {
      ...run,
      currentNodeId: node.id,
      visitedNodeIds,
      activeNodeType: 'event',
      activeEventId: eventId,
      encounter: null,
      shopOffers: null,
      lastEventMessage: null,
      updatedAt: Date.now(),
    };
  }

  // rest (泊驿港)
  return {
    ...run,
    currentNodeId: node.id,
    visitedNodeIds,
    activeNodeType: 'rest',
    activeEventId: null,
    encounter: null,
    shopOffers: null,
    lastEventMessage: null,
    updatedAt: Date.now(),
  };
}

function completeCurrentNode(run: ExpeditionRun): ExpeditionRun {
  const current = run.nodes.find((n) => n.id === run.currentNodeId);
  if (!current) return run;

  if (current.type === 'boss') {
    if (run.mode === 'voyage' && run.act < 3) {
      const nextAct = (run.act + 1) as ActId;
      const nextNodes = generateActMap(nextAct, run.seed + nextAct * 1009);
      return {
        ...run,
        act: nextAct,
        actName: ACT_NAMES[nextAct],
        nodes: nextNodes,
        currentNodeId: null,
        availableNodeIds: nextNodes.length > 0 ? [nextNodes[0].id] : [],
        activeNodeType: null,
        activeEventId: null,
        encounter: null,
        shopOffers: null,
        hull: Math.min(run.maxHull, run.hull + 20),
        updatedAt: Date.now(),
      };
    }
    return {
      ...run,
      availableNodeIds: [],
      activeNodeType: null,
      activeEventId: null,
      encounter: null,
      shopOffers: null,
      status: 'victory',
      updatedAt: Date.now(),
    };
  }

  return {
    ...run,
    availableNodeIds: [...current.nextIds],
    activeNodeType: null,
    activeEventId: null,
    encounter: null,
    shopOffers: null,
    updatedAt: Date.now(),
  };
}

/**
 * 0 费调度算子：免答题直接结算抽牌、护盾与流派层数
 */
export function playOperatorCard(run: ExpeditionRun, cardId: string): ExpeditionRun {
  const enc = run.encounter;
  if (!enc) return run;
  const idx = enc.hand.findIndex((c) => c.id === cardId);
  if (idx < 0) return run;
  const card = enc.hand[idx];
  if (card.cost !== 0) return run;

  const remainingHand = enc.hand.filter((_, i) => i !== idx);
  const discardPile = [...enc.discardPile, card];
  const primarySubject = run.squad[0] ?? 'physics';
  const defaultFlowId =
    card.flowId ??
    (primarySubject === 'chinese'
      ? 'rhythm'
      : primarySubject === 'chemistry'
        ? 'reversal'
        : primarySubject === 'politics'
          ? 'planning'
          : 'field');

  const flowStacks = {
    ...enc.flowStacks,
    [defaultFlowId]: (enc.flowStacks[defaultFlowId] ?? 0) + 1,
  };

  let nextEnc: EncounterState = {
    ...enc,
    hand: remainingHand,
    discardPile,
    playerShield: enc.playerShield + card.shieldGain,
    flowStacks,
    lastResolution: {
      cardId: card.id,
      cardName: card.name,
      cost: 0,
      subject: card.subject,
      correct: true,
      damageDealt: 0,
      trueDamageDealt: 0,
      shieldGained: card.shieldGain,
      counterDamageTaken: 0,
      hullHealed: 0,
      isFrontier: false,
      frontierBonusMultiplier: 1,
      isRevenge: false,
      triggeredEmergence: false,
      triggeredCutIn: false,
      triggeredResonance: false,
      powerRatio: 1,
      summaryText: `${card.name}：免答题直接展开 +${card.shieldGain} 护盾${card.drawCount > 0 ? `，抽 ${card.drawCount} 张牌` : ''}，流派层数 +1。`,
    },
  };

  if (card.drawCount > 0) {
    nextEnc = drawHand(nextEnc, card.drawCount, run.seed + enc.turn * 19);
  }

  return {
    ...run,
    encounter: nextEnc,
    updatedAt: Date.now(),
  };
}

export interface PickQuestionContext {
  questions: readonly Question[];
  kps?: readonly KnowledgePoint[];
  kpsById?: ReadonlyMap<string, KnowledgePoint>;
  kpStats?: ReadonlyMap<string, KpStat>;
  kpMemoryStats?: ReadonlyMap<string, { retention: number | null }>;
  attempts?: readonly Attempt[];
  wrong?: Record<string, WrongEntry>;
  settings?: Partial<Settings>;
  seenQuestionIds?: readonly string[];
  hasOverloadLens?: boolean;
  now?: number;
}

/**
 * 为 1~3 费算法卡智能抽题：
 * - 1 费优先抽语文已启用古诗文抽句题（严格过滤 disabledTexts） / 政治高频概念 / 物化轻题
 * - 2~3 费抽对应难度题
 * - 当关联知识点有效负熵或掌握度 < 0.6 时激活「突破前沿 +30%」光环
 * - 错题本旧题标记 isRevenge
 */
export function pickQuestionForCard(
  card: AlgorithmCard,
  ctx: PickQuestionContext,
): { question: Question; challenge: PendingQuestionChallenge } | null {
  if (card.cost === 0 || ctx.questions.length === 0) return null;

  const disabledTexts = new Set(ctx.settings?.disabledTexts ?? []);
  const seenSet = new Set(ctx.seenQuestionIds ?? []);
  const wrongMap = ctx.wrong ?? {};
  const targetSubject: ExpeditionSubject = card.subject ?? 'physics';

  // 过滤掉已禁用古诗文篇目的关联题
  const enabledQuestions = ctx.questions.filter(
    (q) => !q.textId || !disabledTexts.has(q.textId),
  );
  const subjectPool = enabledQuestions.filter((q) => q.subjectId === targetSubject);
  const basePool = subjectPool.length > 0 ? subjectPool : enabledQuestions;
  if (basePool.length === 0) return null;

  const flow = card.flowId ? FLOW_BY_ID.get(card.flowId) : undefined;
  let candidates: Question[] = [];
  let reciteFilterApplied = false;

  if (card.cost === 1) {
    if (targetSubject === 'chinese') {
      // 1费语文：优先已启用古诗文抽句默写题
      const recitePool = basePool.filter(
        (q) =>
          Boolean(q.textId) ||
          q.recite === 'direct' ||
          q.recite === 'context' ||
          q.type === 'fill',
      );
      if (recitePool.length > 0) {
        candidates = recitePool;
        reciteFilterApplied = true;
      }
    } else if (targetSubject === 'politics') {
      // 1费政治：高频概念轻题
      const conceptPool = basePool.filter((q) => q.difficulty <= 2 && q.type !== 'short');
      if (conceptPool.length > 0) candidates = conceptPool;
    } else {
      // 1费物化等：轻题（难度<=2，非大题）
      const lightPool = basePool.filter((q) => q.difficulty <= 2 && q.type !== 'short');
      if (lightPool.length > 0) candidates = lightPool;
    }
  } else if (card.cost === 2) {
    const medPool = basePool.filter((q) => q.difficulty >= 2 && q.difficulty <= 3);
    if (medPool.length > 0) candidates = medPool;
  } else if (card.cost === 3) {
    const hardPool = basePool.filter((q) => q.difficulty >= 4);
    if (hardPool.length > 0) {
      candidates = hardPool;
    } else {
      const fallbackHard = basePool.filter((q) => q.difficulty >= 3);
      if (fallbackHard.length > 0) candidates = fallbackHard;
    }
  }

  if (candidates.length === 0) {
    candidates = basePool;
  }

  // 如果卡牌绑定了流派且有知识点映射，优先匹配流派章节分组
  if (flow && ctx.kpsById && candidates.length > 1) {
    const flowMatched = candidates.filter((q) =>
      q.kpIds.some((kpId) => {
        const group = ctx.kpsById?.get(kpId)?.group ?? '';
        return flow.groups.includes(group);
      }),
    );
    if (flowMatched.length > 0) {
      candidates = flowMatched;
    }
  }

  // 优先未见过的题，且优先错题本旧题或低负熵前沿题
  const unseen = candidates.filter((q) => !seenSet.has(q.id));
  const finalPool = unseen.length > 0 ? unseen : candidates;

  // 计算知识点的有效负熵 / 掌握度
  const memoryMap =
    ctx.kpMemoryStats ??
    (ctx.kps && ctx.attempts
      ? computeKpMemoryStats(
          [...ctx.kps],
          [...ctx.questions],
          [...ctx.attempts],
          ctx.now ?? Date.now(),
          ctx.settings?.entropyAlertThreshold ?? DEFAULT_ENTROPY_THRESHOLD,
        )
      : undefined);

  const inspectQuestionAura = (q: Question): { isFrontier: boolean; kpRetention: number | null } => {
    let minMetric: number | null = null;
    let isFrontier = false;

    for (const kpId of q.kpIds) {
      const memRetention = memoryMap?.get(kpId)?.retention ?? null;
      const statMastery = ctx.kpStats?.get(kpId)?.mastery ?? null;
      const metric = memRetention ?? statMastery;
      if (metric === null) {
        // 未接触或低掌握度知识点视为待拓荒前沿
        isFrontier = true;
      } else {
        if (minMetric === null || metric < minMetric) minMetric = metric;
        if (metric < DEFAULT_ENTROPY_THRESHOLD) {
          isFrontier = true;
        }
      }
    }

    if (q.kpIds.length === 0) {
      isFrontier = false;
    }
    return { isFrontier, kpRetention: minMetric };
  };

  // 排序：错题优先 -> 前沿题优先 -> 原顺序
  const scored = finalPool.map((q, idx) => {
    const isRevenge = Boolean(wrongMap[q.id]);
    const aura = inspectQuestionAura(q);
    const priority = (isRevenge ? 4 : 0) + (aura.isFrontier ? 2 : 0);
    return { q, isRevenge, aura, priority, idx };
  });
  scored.sort((a, b) => b.priority - a.priority || a.idx - b.idx);

  const picked = scored[0];
  const baseLimit = card.timeLimitSec || CARD_TIME_LIMIT_SEC[card.cost];
  const timeLimitSec = ctx.hasOverloadLens ? Math.max(10, Math.round(baseLimit * 0.8)) : baseLimit;

  return {
    question: picked.q,
    challenge: {
      card,
      questionId: picked.q.id,
      subjectId: (picked.q.subjectId as ExpeditionSubject) || targetSubject,
      timeLimitSec,
      isFrontier: picked.aura.isFrontier,
      isRevenge: picked.isRevenge,
      kpRetention: picked.aura.kpRetention,
      reciteFilterApplied,
    },
  };
}

/** 选择一张 1~3 费手牌发起答题挑战 */
export function beginCardQuestion(
  run: ExpeditionRun,
  cardId: string,
  ctx: PickQuestionContext,
): ExpeditionRun {
  const enc = run.encounter;
  if (!enc) return run;
  const card = enc.hand.find((c) => c.id === cardId);
  if (!card) return run;
  if (card.cost === 0) {
    return playOperatorCard(run, cardId);
  }
  if (enc.energy < card.cost) return run;

  const picked = pickQuestionForCard(card, {
    ...ctx,
    seenQuestionIds: run.seenQuestionIds,
    hasOverloadLens: run.artifacts.includes('overload_lens'),
  });
  if (!picked) return run;

  return {
    ...run,
    encounter: {
      ...enc,
      pendingQuestion: picked.challenge,
    },
    updatedAt: Date.now(),
  };
}

export interface ResolveAnswerInput {
  correct: boolean;
  elapsedMs?: number;
  errorCause?: ErrorCause;
}

/**
 * 结算 1~3 费算法卡作答结果：
 * - 答对：100% 威力 + 突破前沿 +30% + 旧错题「正向涌现」真伤 + 3费角色立绘 Cut-in + 同回合跨科「场域共振」
 * - 答错：「算式误差」按 35% 威力释放并受敌方反击，进入战损归因待选状态
 */
export function resolveAlgorithmAnswer(
  run: ExpeditionRun,
  input: ResolveAnswerInput,
): ExpeditionRun {
  const enc = run.encounter;
  if (!enc || !enc.pendingQuestion) return run;

  const pending = enc.pendingQuestion;
  const card = pending.card;
  const elapsedMs = input.elapsedMs ?? 15_000;
  const correct = input.correct;

  // 从手牌移入弃牌堆并扣除算力
  const remainingHand = enc.hand.filter((c) => c.id !== card.id);
  const discardPile = [...enc.discardPile, card];
  let energy = Math.max(0, enc.energy - card.cost);

  const flowId = card.flowId;
  const prevFlowStack = flowId ? (enc.flowStacks[flowId] ?? 0) : 0;
  const nextFlowStack = correct ? prevFlowStack + 1 : prevFlowStack;
  const flowStacks = flowId ? { ...enc.flowStacks, [flowId]: nextFlowStack } : enc.flowStacks;

  const powerRatio = correct ? 1.0 : 0.35;
  const frontierBonusMultiplier = correct && pending.isFrontier ? 1.3 : 1.0;

  // 造物加成
  const hasMetronome = run.artifacts.includes('metronome');
  const withinTime = elapsedMs <= pending.timeLimitSec * 1000;
  const metronomeMult = correct && hasMetronome && withinTime ? 1.25 : 1.0;

  const hasScale = run.artifacts.includes('le_chatelier_scale');
  const scaleActive =
    hasScale && (run.hull < run.maxHull * 0.6 || enc.enemyIntentDamage >= 15);
  const scaleMult = scaleActive ? 1.2 : 1.0;

  // 流派层数加成
  const flowBonus = correct ? prevFlowStack * 3 : 0;

  // 跨科同回合「场域共振」
  const cardSubject = card.subject ?? pending.subjectId;
  const priorSubjects = enc.subjectsPlayedThisTurn;
  const hasDifferentPriorSubject = priorSubjects.some((s) => s !== cardSubject);
  const triggeredResonance = correct && hasDifferentPriorSubject && !enc.resonatedThisTurn;
  const resonanceBonusDamage = triggeredResonance ? 12 : 0;
  const resonanceBonusShield = triggeredResonance ? 6 : 0;

  // 计算常规伤害与「正向涌现」真伤
  const rawDamage =
    (card.power + flowBonus) *
      powerRatio *
      frontierBonusMultiplier *
      metronomeMult *
      scaleMult +
    resonanceBonusDamage;
  const damageDealt = Math.max(1, Math.round(rawDamage));

  const triggeredEmergence = correct && pending.isRevenge;
  const hasMirror = run.artifacts.includes('cinnabar_mirror');
  const trueDamageDealt = triggeredEmergence
    ? Math.round(card.power * (hasMirror ? 1.0 : 0.5))
    : 0;
  const hullHealed =
    (triggeredEmergence && hasMirror ? 6 : 0) +
    (correct && flowId === 'rhythm' ? 4 : 0);

  // 3 费限制算法答对触发角色立绘 Cut-in
  const triggeredCutIn = correct && card.cost === 3;
  const cutInCrewId = triggeredCutIn ? cardSubject : undefined;

  // 结算对敌伤害（真伤无视护盾，常规伤害先扣敌盾）
  const shieldAbsorbed = Math.min(enc.enemyShield, damageDealt);
  const enemyShieldAfter = enc.enemyShield - shieldAbsorbed;
  const normalHullDamage = damageDealt - shieldAbsorbed;
  const totalEnemyHpLoss = normalHullDamage + trueDamageDealt;
  const enemyHpAfter = Math.max(0, enc.enemyHp - totalEnemyHpLoss);

  // 己方护盾变化
  let shieldGained =
    (correct ? card.shieldGain : Math.round(card.shieldGain * 0.35)) + resonanceBonusShield;
  let playerShield = enc.playerShield + shieldGained;

  // 答错「算式误差」受到反击
  let counterDamageTaken = 0;
  let hullAfter = Math.min(run.maxHull, run.hull + hullHealed);

  if (!correct) {
    const rawCounter = Math.max(4, Math.round(enc.enemyIntentDamage * (scaleActive ? 0.45 : 0.7)));
    const blocked = Math.min(playerShield, rawCounter);
    playerShield -= blocked;
    counterDamageTaken = rawCounter - blocked;
    hullAfter = Math.max(0, hullAfter - counterDamageTaken);
  }

  const subjectsPlayedThisTurn = priorSubjects.includes(cardSubject)
    ? priorSubjects
    : [...priorSubjects, cardSubject];

  // 纠缠核：触发场域共振时恢复 1 点算力并抽 1 张牌
  let extraDraw = correct ? card.drawCount : 0;
  if (triggeredResonance && run.artifacts.includes('entanglement_core')) {
    energy += 1;
    extraDraw += 1;
  }

  const tags: string[] = [];
  if (correct) {
    tags.push(`命中 ${damageDealt} 伤害`);
    if (pending.isFrontier) tags.push('突破前沿 +30%');
    if (triggeredEmergence) tags.push(`正向涌现 +${trueDamageDealt} 真伤`);
    if (triggeredResonance) tags.push('场域共振 +12');
    if (triggeredCutIn) tags.push(`${SUBJECT_LABELS[cardSubject]}席位官立绘 Cut-in`);
  } else {
    tags.push(`算式误差（35% 威力 = ${damageDealt}），受反击 ${counterDamageTaken} 点`);
  }

  const resolution: AlgorithmResolution = {
    cardId: card.id,
    cardName: card.name,
    cost: card.cost,
    subject: cardSubject,
    correct,
    damageDealt,
    trueDamageDealt,
    shieldGained,
    counterDamageTaken,
    hullHealed,
    isFrontier: pending.isFrontier,
    frontierBonusMultiplier,
    isRevenge: pending.isRevenge,
    triggeredEmergence,
    triggeredCutIn,
    cutInCrewId,
    triggeredResonance,
    powerRatio,
    errorCause: input.errorCause,
    summaryText: `${card.name}：${tags.join(' · ')}`,
  };

  let nextEnc: EncounterState = {
    ...enc,
    enemyHp: enemyHpAfter,
    enemyShield: enemyShieldAfter,
    playerShield,
    energy,
    hand: remainingHand,
    discardPile,
    subjectsPlayedThisTurn,
    resonatedThisTurn: enc.resonatedThisTurn || triggeredResonance,
    flowStacks,
    pendingQuestion: null,
    lastResolution: resolution,
    awaitingErrorCause: !correct,
    errorCauseApplied: false,
  };

  if (extraDraw > 0 && enemyHpAfter > 0) {
    nextEnc = drawHand(nextEnc, extraDraw, run.seed + enc.turn * 53);
  }

  const seenQuestionIds = run.seenQuestionIds.includes(pending.questionId)
    ? run.seenQuestionIds
    : [...run.seenQuestionIds, pending.questionId];

  const stats = {
    answered: run.stats.answered + 1,
    correct: run.stats.correct + (correct ? 1 : 0),
    frontierTriggers: run.stats.frontierTriggers + (correct && pending.isFrontier ? 1 : 0),
    emergenceTriggers: run.stats.emergenceTriggers + (triggeredEmergence ? 1 : 0),
    resonanceTriggers: run.stats.resonanceTriggers + (triggeredResonance ? 1 : 0),
  };

  // 如果舰体归零，航次失败
  if (hullAfter <= 0) {
    return {
      ...run,
      hull: 0,
      encounter: nextEnc,
      seenQuestionIds,
      stats,
      status: 'defeat',
      updatedAt: Date.now(),
    };
  }

  // 如果敌方被击败且不需要等待战损归因，直接结算胜利奖励并推进航图
  if (enemyHpAfter <= 0 && correct) {
    const rewardBits =
      enc.nodeType === 'boss' ? 90 : enc.nodeType === 'elite' ? 55 : 30;
    const postWinRun: ExpeditionRun = {
      ...run,
      hull: hullAfter,
      bits: run.bits + rewardBits,
      encounter: nextEnc,
      seenQuestionIds,
      stats,
      lastEventMessage: `击败 ${enc.enemyName}，获得 ${rewardBits} 测算比特。`,
      updatedAt: Date.now(),
    };
    return completeCurrentNode(postWinRun);
  }

  let updatedRun: ExpeditionRun = {
    ...run,
    hull: hullAfter,
    encounter: nextEnc,
    seenQuestionIds,
    stats,
    updatedAt: Date.now(),
  };

  // 如果调用方在 input 中直接传入了 errorCause，立即应用战损归因
  if (!correct && input.errorCause) {
    updatedRun = applyErrorCauseInBattle(updatedRun, input.errorCause);
  }

  return updatedRun;
}

/**
 * 答错后在战斗中点选 5 项战损归因：
 * - 记录归因类型
 * - 若持有【战损解剖仪】（autopsy），立即获得 8 点护盾并抽 1 张牌
 */
export function applyErrorCauseInBattle(
  run: ExpeditionRun,
  cause: ErrorCause,
): ExpeditionRun {
  const enc = run.encounter;
  if (!enc || enc.errorCauseApplied) return run;

  const hasAutopsy = run.artifacts.includes('autopsy');
  const bonusShield = hasAutopsy ? 8 : 0;
  const bonusDraw = hasAutopsy ? 1 : 0;

  let nextEnc: EncounterState = {
    ...enc,
    playerShield: enc.playerShield + bonusShield,
    awaitingErrorCause: false,
    errorCauseApplied: true,
    lastResolution: enc.lastResolution
      ? {
          ...enc.lastResolution,
          errorCause: cause,
          shieldGained: enc.lastResolution.shieldGained + bonusShield,
          summaryText: `${enc.lastResolution.summaryText}${hasAutopsy ? ' · 战损解剖仪触发：+8 护盾 & 抽 1 牌' : ''}`,
        }
      : null,
  };

  if (bonusDraw > 0) {
    nextEnc = drawHand(nextEnc, bonusDraw, run.seed + enc.turn * 71);
  }

  // 如果敌方在刚才 35% 算式误差下已经被击败，归因完成后推进节点
  if (nextEnc.enemyHp <= 0) {
    const rewardBits =
      nextEnc.nodeType === 'boss' ? 90 : nextEnc.nodeType === 'elite' ? 55 : 30;
    const postWinRun: ExpeditionRun = {
      ...run,
      bits: run.bits + rewardBits,
      encounter: nextEnc,
      lastEventMessage: `击败 ${nextEnc.enemyName}，获得 ${rewardBits} 测算比特。`,
      updatedAt: Date.now(),
    };
    return completeCurrentNode(postWinRun);
  }

  return {
    ...run,
    encounter: nextEnc,
    updatedAt: Date.now(),
  };
}

/** 结束当前战斗回合：敌方发起攻击，随后补满算力并补抽手牌 */
export function endEncounterTurn(run: ExpeditionRun): ExpeditionRun {
  const enc = run.encounter;
  if (!enc) return run;

  const blocked = Math.min(enc.playerShield, enc.enemyIntentDamage);
  const damageToHull = Math.max(0, enc.enemyIntentDamage - blocked);
  const hullAfter = Math.max(0, run.hull - damageToHull);

  if (hullAfter <= 0) {
    return {
      ...run,
      hull: 0,
      status: 'defeat',
      encounter: {
        ...enc,
        playerShield: Math.max(0, enc.playerShield - blocked),
      },
      updatedAt: Date.now(),
    };
  }

  const discardedHand = [...enc.discardPile, ...enc.hand];
  const nextTurn = enc.turn + 1;
  const resetEnc: EncounterState = {
    ...enc,
    turn: nextTurn,
    energy: enc.maxEnergy,
    playerShield: 0,
    hand: [],
    discardPile: discardedHand,
    subjectsPlayedThisTurn: [],
    resonatedThisTurn: false,
    awaitingErrorCause: false,
  };

  return {
    ...run,
    hull: hullAfter,
    encounter: drawHand(resetEnc, 5, run.seed + nextTurn * 89),
    updatedAt: Date.now(),
  };
}

export type RestChoice =
  | { action: 'repair' }
  | { action: 'overclock'; cardId?: string };

/**
 * 泊驿港结算：
 * - repair：修整回血 30% 最大舰体
 * - overclock：超频升级卡组中指定（或第一张未升级）算法卡
 */
export function resolveRestNode(run: ExpeditionRun, choice: RestChoice): ExpeditionRun {
  if (choice.action === 'repair') {
    const healAmount = Math.round(run.maxHull * 0.3);
    const hull = Math.min(run.maxHull, run.hull + healAmount);
    return completeCurrentNode({
      ...run,
      hull,
      lastEventMessage: `泊驿港修整完成：舰体恢复 +${healAmount}（当前 ${hull}/${run.maxHull}）。`,
    });
  }

  const targetId =
    choice.cardId ?? run.deck.find((c) => !c.upgraded)?.id ?? run.deck[0]?.id;
  let upgradedName = '';
  const deck = run.deck.map((c) => {
    if (c.id === targetId && !c.upgraded) {
      const up = upgradeCard(c);
      upgradedName = up.name;
      return up;
    }
    return c;
  });

  return completeCurrentNode({
    ...run,
    deck,
    lastEventMessage: upgradedName
      ? `泊驿港超频完成：已升级【${upgradedName}】。`
      : '泊驿港超频完成。',
  });
}

export type ShopAction =
  | { action: 'buy_card'; cardId: string }
  | { action: 'buy_artifact'; artifactId: ArtifactId }
  | { action: 'remove_card'; cardId: string }
  | { action: 'leave' };

/**
 * 科考站结算：使用测算比特买卡 / 买造物 / 删牌 / 离站推进
 */
export function resolveShopNode(run: ExpeditionRun, shopAction: ShopAction): ExpeditionRun {
  const offers = run.shopOffers ?? buildShopOffers(run);

  if (shopAction.action === 'leave') {
    return completeCurrentNode({
      ...run,
      lastEventMessage: '已离开科考站，继续推进航线。',
    });
  }

  if (shopAction.action === 'buy_card') {
    const entry = offers.cards.find((c) => c.card.id === shopAction.cardId && !c.sold);
    if (!entry || run.bits < entry.price) return run;
    return {
      ...run,
      bits: run.bits - entry.price,
      deck: [...run.deck, entry.card],
      shopOffers: {
        ...offers,
        cards: offers.cards.map((c) =>
          c.card.id === shopAction.cardId ? { ...c, sold: true } : c,
        ),
      },
      lastEventMessage: `已购入算法卡【${entry.card.name}】（-${entry.price} 比特）。`,
      updatedAt: Date.now(),
    };
  }

  if (shopAction.action === 'buy_artifact') {
    const entry = offers.artifacts.find((a) => a.id === shopAction.artifactId && !a.sold);
    if (!entry || run.bits < entry.price || run.artifacts.includes(entry.id)) return run;
    return {
      ...run,
      bits: run.bits - entry.price,
      artifacts: [...run.artifacts, entry.id],
      shopOffers: {
        ...offers,
        artifacts: offers.artifacts.map((a) =>
          a.id === shopAction.artifactId ? { ...a, sold: true } : a,
        ),
      },
      lastEventMessage: `已配置造物【${ARTIFACTS[entry.id].name}】（-${entry.price} 比特）。`,
      updatedAt: Date.now(),
    };
  }

  if (shopAction.action === 'remove_card') {
    if (offers.removedInShop || run.bits < offers.removePrice || run.deck.length <= 4) {
      return run;
    }
    const target = run.deck.find((c) => c.id === shopAction.cardId);
    if (!target) return run;
    return {
      ...run,
      bits: run.bits - offers.removePrice,
      deck: run.deck.filter((c) => c.id !== shopAction.cardId),
      shopOffers: {
        ...offers,
        removedInShop: true,
      },
      lastEventMessage: `已从卡组移除【${target.name}】（-${offers.removePrice} 比特）。`,
      updatedAt: Date.now(),
    };
  }

  return run;
}

/**
 * 待定事件档结算：
 * - lost_fragment（失落真题残片）：salvage_bits / overclock_card
 * - sisters_bench（姐妹的实验台）：take_artifact / patch_hull
 * - silent_archive（寂静典籍舱）：purify_deck / draw_scroll
 */
export function resolveEventNode(run: ExpeditionRun, optionId: string): ExpeditionRun {
  const eventId = run.activeEventId ?? 'lost_fragment';

  if (eventId === 'lost_fragment') {
    if (optionId === 'overclock_card') {
      const target = run.deck.find((c) => !c.upgraded) ?? run.deck[0];
      const deck = run.deck.map((c) => (c.id === target?.id ? upgradeCard(c) : c));
      return completeCurrentNode({
        ...run,
        hull: Math.max(1, run.hull - 8),
        deck,
        lastEventMessage: `失落真题残片：损耗 8 点舰体，超频升级【${target?.name ?? '算法卡'}】。`,
      });
    }
    return completeCurrentNode({
      ...run,
      bits: run.bits + 45,
      lastEventMessage: '失落真题残片：解析频谱获得 +45 测算比特。',
    });
  }

  if (eventId === 'sisters_bench') {
    if (optionId === 'take_artifact') {
      const preferred: ArtifactId[] = [
        'autopsy',
        'le_chatelier_scale',
        'cinnabar_mirror',
        'entanglement_core',
        'overload_lens',
        'metronome',
      ];
      const nextArtifact = preferred.find((id) => !run.artifacts.includes(id));
      const artifacts = nextArtifact ? [...run.artifacts, nextArtifact] : run.artifacts;
      return completeCurrentNode({
        ...run,
        artifacts,
        lastEventMessage: nextArtifact
          ? `姐妹的实验台：获得造物【${ARTIFACTS[nextArtifact].name}】。`
          : '姐妹的实验台：全造物已满载，额外获得 35 测算比特。',
        bits: nextArtifact ? run.bits : run.bits + 35,
      });
    }
    const heal = Math.round(run.maxHull * 0.25);
    return completeCurrentNode({
      ...run,
      hull: Math.min(run.maxHull, run.hull + heal),
      bits: run.bits + 20,
      lastEventMessage: `姐妹的实验台：纳米焊补恢复 +${heal} 舰体，并获得 +20 测算比特。`,
    });
  }

  // silent_archive (寂静典籍舱)
  if (optionId === 'purify_deck') {
    const removable = run.deck.find((c) => c.cost === 1 && !c.upgraded);
    const filtered = removable ? run.deck.filter((c) => c.id !== removable.id) : [...run.deck];
    const upgradable = filtered.find((c) => !c.upgraded && c.cost >= 2) ?? filtered[0];
    const deck = filtered.map((c) => (c.id === upgradable?.id ? upgradeCard(c) : c));
    return completeCurrentNode({
      ...run,
      deck,
      lastEventMessage: '寂静典籍舱：已精简 1 张基础算式并超频升级主力算法。',
    });
  }

  const rewardPool = buildRewardCardPool(run.squad).filter((c) => c.cost === 2);
  const newCard = upgradeCard(rewardPool[0] ?? buildStarterDeck(run.squad)[2]);
  return completeCurrentNode({
    ...run,
    deck: [...run.deck, newCard],
    lastEventMessage: `寂静典籍舱：拓印获得高阶算法【${newCard.name}】。`,
  });
}
