/* ============================================================
 * 知星 · 一诊提分参谋（纯函数，无 UI、无存储、无全局状态）
 *
 * 三件事，全部只读学习数据：
 * 1. 严苛准入的模拟估分：单科必须真的限时做完至少 1 套真题卷才解锁；
 *    估分 = 知识星图底盘 + 限时真题实战 + 单题配速惩罚，不外推虚高分。
 * 2. 沉没时间黑洞：耗时超阈值却最终答错的题，训练考场果断跳题。
 * 3. 提分性价比 Top 3：考频 × 重要度 × (1 - 有效负熵) × 中档易突破系数，
 *    按板块聚合，直接指出当下最值得投入的 3 块。
 *
 * 约定：所有函数接收 now / 阈值等参数，同输入必然同输出（有 id 兜底排序）。
 * ============================================================ */

import type { Attempt, KnowledgePoint, KpStat, Question } from '../types';
import type { KpMemoryStat } from './kpMemory';

const DAY_MS = 86_400_000;

/* ---------------------------- 公共小工具 ---------------------------- */

function clamp(n: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, Number.isFinite(n) ? n : lo));
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

/** 单题耗时超过这个秒数才算「黑洞」：单选 150 秒，其余 210 秒 */
export const DEFAULT_SINK_THRESHOLD_SEC = 150;
export const DEFAULT_SINK_LONG_THRESHOLD_SEC = 210;

/** 真题卷多久之内算「刚考过」，超过就按 45 天半衰期折算权重 */
const RUN_HALF_LIFE_DAYS = 45;
/** 没有作答证据的知识点在底盘里按 25% 计，不按 0 也不按 50% */
const UNSEEN_CHASSIS = 0.25;
/** 单次限时真题卷最多往前取几套参与实战分 */
const MAX_RUNS = 3;

/* ---------------------------- 准入与估分 ---------------------------- */

/** 一条「限时真题实战」记录：由 PaperExamSession 映射而来，不含卷子引用。 */
export interface TimedPaperRun {
  paperId: string;
  subjectId: string;
  /** 实际得分 */
  score: number;
  /** 卷面满分（100 / 150 分制） */
  maxScore: number;
  /** 卷子规定时长（分钟） */
  durationMinutes: number;
  /** 实际用时；缺省按时长计 */
  elapsedMs?: number;
  submittedAt: number;
  /** 是否到点自动交卷（最能暴露配速问题） */
  timedOut?: boolean;
  /** 未作答的题量 */
  blankCount?: number;
}

export interface GateCheck {
  unlocked: boolean;
  runs: number;
  /** 尚未作答的题量是否已被记录（用于文案，不参与解锁判定） */
  reason: string;
}

/**
 * 严苛准入：单科必须真的限时做完至少 1 套真题卷才解锁估分。
 * 判据是「到点交卷 / 用满一半时长」且卷面有分，做两分钟就退出的不算。
 */
export function checkEstimateGate(runs: TimedPaperRun[], subjectId: string): GateCheck {
  const own = runs.filter((run) => run.subjectId === subjectId && run.maxScore > 0);
  const eligible = own.filter((run) => {
    const plannedMs = Math.max(1, run.durationMinutes * 60_000);
    const elapsed = run.elapsedMs ?? plannedMs;
    return run.timedOut === true || elapsed >= plannedMs * 0.5;
  });
  if (eligible.length === 0) {
    return {
      unlocked: false,
      runs: 0,
      reason: own.length === 0 ? '还没做过限时真题卷' : '上一套没做满一半时长，重考一次再解锁',
    };
  }
  return { unlocked: true, runs: eligible.length, reason: '已具备限时实战样本' };
}

export type EstimateConfidence = 'high' | 'medium' | 'low';

export interface SubjectEstimate {
  subjectId: string;
  gate: GateCheck;
  /** 卷面满分，未解锁时为 null */
  fullMark: number | null;
  /** 估分中值；未解锁为 null */
  score: number | null;
  low: number | null;
  high: number | null;
  confidence: EstimateConfidence | null;
  /** 知识星图底盘 0~1（失分率视角：越高越好） */
  chassis: number;
  /** 限时真题实战得分率 0~1 */
  realRate: number;
  /** 配速惩罚系数 0~1 */
  pacing: number;
  /** 已覆盖且有题的知识点占比，用于置信度 */
  coverage: number;
  /** 最高分的卷子决定分制 */
  scalePaperId: string | null;
}

export interface EstimateOptions {
  now?: number;
  /** 覆盖度高于此值才允许 high 置信（默认 0.6） */
  coverageHigh?: number;
  /** 覆盖度高于此值才允许 medium 置信（默认 0.4） */
  coverageMedium?: number;
}

/** 知识点权重：考频 × 重要度，都缺省按 3 */
function kpWeight(kp: KnowledgePoint): number {
  const freq = clamp(kp.examFrequency ?? 3, 1, 5);
  const importance = clamp(kp.importance ?? 3, 1, 5);
  return freq * importance;
}

interface SubjectSignals {
  chassis: number;
  coverage: number;
  realRate: number;
  pacing: number;
  fullMark: number;
  scalePaperId: string | null;
  confidence: EstimateConfidence;
  gap: number;
}

function collectSignals(
  subjectId: string,
  kps: KnowledgePoint[],
  kpStats: Map<string, KpStat>,
  questionCountByKp: Map<string, number>,
  runs: TimedPaperRun[],
  gate: GateCheck,
  now: number,
  opts: EstimateOptions,
): SubjectSignals {
  const scoped = kps.filter(
    (kp) => kp.subjectId === subjectId && (questionCountByKp.get(kp.id) ?? 0) > 0,
  );
  let weightSum = 0;
  let chassisSum = 0;
  let seen = 0;
  for (const kp of scoped) {
    const weight = kpWeight(kp);
    weightSum += weight;
    const mastery = kpStats.get(kp.id)?.mastery;
    if (mastery != null) seen += 1;
    chassisSum += weight * (mastery ?? UNSEEN_CHASSIS);
  }
  const chassis = weightSum === 0 ? 0 : chassisSum / weightSum;
  const coverage = scoped.length === 0 ? 0 : seen / scoped.length;

  const recent = runs
    .filter((run) => run.subjectId === subjectId && run.maxScore > 0)
    .sort((a, b) => b.submittedAt - a.submittedAt)
    .slice(0, MAX_RUNS);

  let runWeight = 0;
  let rateSum = 0;
  let paceSum = 0;
  let blankSum = 0;
  for (const run of recent) {
    const ageDays = Math.max(0, (now - run.submittedAt) / DAY_MS);
    const weight = Math.pow(0.5, ageDays / RUN_HALF_LIFE_DAYS);
    runWeight += weight;
    rateSum += weight * clamp(run.score / run.maxScore, 0, 1);
    const plannedMs = Math.max(1, run.durationMinutes * 60_000);
    paceSum += weight * clamp((run.elapsedMs ?? plannedMs) / plannedMs, 0, 3);
    blankSum += weight * (run.blankCount ?? 0);
  }
  const realRate = runWeight === 0 ? 0 : rateSum / runWeight;
  const paceRatio = runWeight === 0 ? 1 : paceSum / runWeight;
  // 配速超支最多扣 35%，到点交卷且有空题再打 9 折
  const pacing = clamp(1 - 0.35 * Math.max(0, paceRatio - 1), 0.65, 1) *
    (blankSum > 0 ? 0.9 : 1);

  const fullMark = recent.reduce((best, run) => Math.max(best, run.maxScore), 0);
  const scalePaperId = recent.find((run) => run.maxScore === fullMark)?.paperId ?? null;

  const coverageHigh = opts.coverageHigh ?? 0.6;
  const coverageMedium = opts.coverageMedium ?? 0.4;
  const confidence: EstimateConfidence =
    !gate.unlocked || recent.length === 0
      ? 'low'
      : recent.length >= 3 && coverage >= coverageHigh
        ? 'high'
        : recent.length >= 2 || coverage >= coverageMedium
          ? 'medium'
          : 'low';

  const gap = Math.abs(chassis - realRate);
  return { chassis, coverage, realRate, pacing, fullMark, scalePaperId, confidence, gap };
}

/** 单科模拟估分；未解锁时 score / low / high 全为 null。 */
export function estimateSubjectScore(
  subjectId: string,
  kps: KnowledgePoint[],
  kpStats: Map<string, KpStat>,
  questionCountByKp: Map<string, number>,
  runs: TimedPaperRun[],
  opts: EstimateOptions = {},
): SubjectEstimate {
  const now = opts.now ?? Date.now();
  const gate = checkEstimateGate(runs, subjectId);
  const signals = collectSignals(
    subjectId,
    kps,
    kpStats,
    questionCountByKp,
    runs,
    gate,
    now,
    opts,
  );

  if (!gate.unlocked || signals.fullMark === 0) {
    return {
      subjectId,
      gate,
      fullMark: null,
      score: null,
      low: null,
      high: null,
      confidence: null,
      chassis: signals.chassis,
      realRate: signals.realRate,
      pacing: signals.pacing,
      coverage: signals.coverage,
      scalePaperId: null,
    };
  }

  // 底盘 40% + 实战 60%，再乘配速惩罚：没有实战样本不可能解锁，所以两路都有值
  const rate = 0.4 * signals.chassis + 0.6 * signals.realRate;
  const score = clamp(rate * signals.pacing, 0, 1) * signals.fullMark;

  const baseMargin = signals.confidence === 'high' ? 0.05 : signals.confidence === 'medium' ? 0.09 : 0.14;
  // 底盘与实战分歧越大，区间越宽（两种证据在互相打脸时不该给窄区间）
  const margin = clamp(baseMargin + signals.gap * 0.4, baseMargin, 0.28) * signals.fullMark;

  return {
    subjectId,
    gate,
    fullMark: signals.fullMark,
    score: round1(score),
    low: round1(clamp(score - margin, 0, signals.fullMark)),
    high: round1(clamp(score + margin, 0, signals.fullMark)),
    confidence: signals.confidence,
    chassis: signals.chassis,
    realRate: signals.realRate,
    pacing: signals.pacing,
    coverage: signals.coverage,
    scalePaperId: signals.scalePaperId,
  };
}

/** 目标分缺口：正数表示还要补多少分，负数表示已超过目标 */
export function targetGap(score: number | null, target: number | null): number | null {
  if (score == null || target == null) return null;
  return round1(target - score);
}

/* ---------------------------- 沉没时间黑洞 ---------------------------- */

export interface SinkHole {
  qid: string;
  subjectId: string;
  stem: string;
  kpIds: string[];
  /** 该题最慢一次耗时 */
  worstMs: number;
  /** 阈值 */
  thresholdMs: number;
  /** 超出阈值的时长合计（按每次超支累加） */
  wastedMs: number;
  /** 超阈值且答错的次数 */
  slowWrongCount: number;
  lastAt: number;
}

export interface SinkOptions {
  now?: number;
  /** 单选阈值秒数 */
  thresholdSec?: number;
  /** 非单选（多选/判断/填空/大题）阈值秒数 */
  longThresholdSec?: number;
  /** 只看最近多少天，默认 30 */
  withinDays?: number;
  limit?: number;
}

/**
 * 沉没时间黑洞：耗时超阈值却最终答错的题。
 * 单选题阈值更严（考场上一道单选卡住就是灾难），其余题型用更宽的阈值。
 * 同一题多次踩坑会累加浪费时长，按浪费总量降序。
 */
export function detectSinkHoles(
  attempts: Attempt[],
  questions: Map<string, Question> | Question[],
  opts: SinkOptions = {},
): SinkHole[] {
  const now = opts.now ?? Date.now();
  const thresholdSec = opts.thresholdSec ?? DEFAULT_SINK_THRESHOLD_SEC;
  const longThresholdSec = opts.longThresholdSec ?? DEFAULT_SINK_LONG_THRESHOLD_SEC;
  const withinMs = (opts.withinDays ?? 30) * DAY_MS;
  const byId = questions instanceof Map ? questions : new Map(questions.map((q) => [q.id, q]));

  const acc = new Map<string, SinkHole>();
  for (const attempt of attempts) {
    if (attempt.correct) continue;
    if (!Number.isFinite(attempt.ts) || now - attempt.ts > withinMs) continue;
    const question = byId.get(attempt.qid);
    if (!question) continue;
    const elapsed = attempt.elapsedMs ?? 0;
    const thresholdMs = (question.type === 'single' ? thresholdSec : longThresholdSec) * 1000;
    if (elapsed <= thresholdMs) continue;

    const prev = acc.get(question.id);
    const hole: SinkHole = prev ?? {
      qid: question.id,
      subjectId: question.subjectId,
      stem: question.stem,
      kpIds: question.kpIds,
      worstMs: 0,
      thresholdMs,
      wastedMs: 0,
      slowWrongCount: 0,
      lastAt: 0,
    };
    hole.worstMs = Math.max(hole.worstMs, elapsed);
    hole.wastedMs += elapsed - thresholdMs;
    hole.slowWrongCount += 1;
    hole.lastAt = Math.max(hole.lastAt, attempt.ts);
    acc.set(question.id, hole);
  }

  return Array.from(acc.values())
    .sort((a, b) => b.wastedMs - a.wastedMs || b.lastAt - a.lastAt || a.qid.localeCompare(b.qid))
    .slice(0, Math.max(0, opts.limit ?? 8));
}

/* ---------------------------- 提分性价比 ---------------------------- */

export interface UpgradeCandidate {
  subjectId: string;
  /** 板块名（知识点 group），缺省为「未分板块」 */
  block: string;
  kpIds: string[];
  /** 性价比总分，越大越该先练 */
  score: number;
  /** 平均考频 1~5 */
  frequency: number;
  /** 平均重要度 1~5 */
  weight: number;
  /** 平均 (1 - 有效负熵) 0~1 */
  decay: number;
  /** 中档易突破系数 */
  breakthrough: number;
  /** 该板块可出题量 */
  questionCount: number;
  /** 平均掌握度，未接触为 null */
  mastery: number | null;
  /** 平均有效负熵，无证据为 null */
  entropy: number | null;
}

export interface UpgradeOptions {
  limit?: number;
  /** 板块至少要有多少题才值得练，默认 3 */
  minQuestions?: number;
  /** 已掌握（有效负熵）超过此值的板块算「够稳」，默认 0.85 */
  stableAbove?: number;
}

/** 中档题最好突破：太简单提不动分，太难短期吃不下 */
function breakthroughOf(difficulty: number): number {
  const d = clamp(difficulty, 1, 5);
  if (d <= 2) return 0.8;
  if (d === 3) return 1;
  if (d === 4) return 0.7;
  return 0.5;
}

/**
 * 提分性价比 Top 3：按「科目 + 板块」聚合。
 * 有效负熵缺失时用掌握度兜底，两者都缺失按「没接触过」= 高回报处理。
 */
export function topUpgrades(
  kps: KnowledgePoint[],
  kpStats: Map<string, KpStat>,
  memory: Map<string, KpMemoryStat> | null,
  questionCountByKp: Map<string, number>,
  opts: UpgradeOptions = {},
): UpgradeCandidate[] {
  const minQuestions = opts.minQuestions ?? 3;
  const stableAbove = opts.stableAbove ?? 0.85;

  const groups = new Map<string, KnowledgePoint[]>();
  for (const kp of kps) {
    if ((questionCountByKp.get(kp.id) ?? 0) < 1) continue;
    const key = `${kp.subjectId}\u0000${kp.group ?? '未分板块'}`;
    const arr = groups.get(key) ?? [];
    arr.push(kp);
    groups.set(key, arr);
  }

  const out: UpgradeCandidate[] = [];
  for (const [, members] of groups) {
    const questionCount = members.reduce((s, kp) => s + (questionCountByKp.get(kp.id) ?? 0), 0);
    if (questionCount < minQuestions) continue;

    let freq = 0;
    let weight = 0;
    let difficulty = 0;
    let decay = 0;
    let masterySum = 0;
    let masteryCount = 0;
    let entropySum = 0;
    let entropyCount = 0;

    for (const kp of members) {
      freq += clamp(kp.examFrequency ?? 3, 1, 5);
      weight += clamp(kp.importance ?? 3, 1, 5);
      difficulty += clamp(kp.difficulty ?? 3, 1, 5);

      const mastery = kpStats.get(kp.id)?.mastery ?? null;
      if (mastery != null) {
        masterySum += mastery;
        masteryCount += 1;
      }
      const retention = memory?.get(kp.id)?.retention ?? null;
      if (retention != null) {
        entropySum += retention;
        entropyCount += 1;
      }
      // 负熵缺失：掌握度已知就用 1 - 掌握度，全无证据按「没碰过」0.7
      const value = 1 - (retention ?? (mastery == null ? 0.3 : mastery));
      decay += clamp(value, 0, 1);
    }

    const n = members.length;
    const entropy = entropyCount === 0 ? null : entropySum / entropyCount;
    // 稳过头的板块往后排（只降权，不淘汰：稳定也要偶尔保温）
    const stabilityPenalty = entropy != null && entropy > stableAbove ? 0.75 : 1;
    const score =
      (freq / n) * (weight / n) * (decay / n) * breakthroughOf(difficulty / n) * stabilityPenalty;

    out.push({
      subjectId: members[0].subjectId,
      block: members[0].group ?? '未分板块',
      kpIds: members.map((kp) => kp.id).sort((a, b) => a.localeCompare(b)),
      score: round1(score * 100) / 100,
      frequency: round1(freq / n),
      weight: round1(weight / n),
      decay: round1((decay / n) * 100) / 100,
      breakthrough: breakthroughOf(difficulty / n),
      questionCount,
      mastery: masteryCount === 0 ? null : masterySum / masteryCount,
      entropy,
    });
  }

  return out
    .sort(
      (a, b) =>
        b.score - a.score ||
        b.frequency - a.frequency ||
        a.subjectId.localeCompare(b.subjectId) ||
        a.block.localeCompare(b.block),
    )
    .slice(0, Math.max(0, opts.limit ?? 3));
}

/* ---------------------------- 五维战损归因 ---------------------------- */

/** 失误五维：越靠前越该先救，顺序也是平手时的裁决顺序 */
export const ERROR_CAUSES = ['signal', 'core', 'compute', 'model', 'sampling'] as const;
export type ErrorCause = (typeof ERROR_CAUSES)[number];

export const CAUSE_LABELS: Record<ErrorCause, string> = {
  signal: '审题漏条件',
  core: '知识断点',
  compute: '计算与推导',
  model: '建模与思路',
  sampling: '蒙猜与节奏',
};

/** 每种战损对应的处方，写「下一步做什么」，不写空话 */
export const CAUSE_PRESCRIPTIONS: Record<ErrorCause, string> = {
  signal: '每道题先圈出限制条件与问法再动笔，做完回读一遍题干，专练带干扰项的中档题。',
  core: '回到对应知识星图节点做 5 题一组的闭环，先补定义与判定条件，再碰综合题。',
  compute: '限时做纯计算小卷，固定「列式—约分—代回核对」三步，草稿分区写清每一步。',
  model: '先只看题干写解题路径（不计算），对照解析补路径，练 3 道同类模型题定型。',
  sampling: '单选超过 90 秒仍无思路就标记跳过，先收后放，蒙猜留到最后统一处理。',
};

export interface CauseDim {
  cause: ErrorCause;
  label: string;
  /** 窗口内的次数 */
  count: number;
  /** 占比 0~1 */
  share: number;
  /** 相对最重伤维的比重 0~1，雷达半径用 */
  severity: number;
}

export interface CausePrescription {
  cause: ErrorCause;
  label: string;
  advice: string;
}

export interface CauseRadar {
  dims: CauseDim[];
  /** 窗口内带归因的错题总数 */
  total: number;
  /** 最伤的维度，无证据为 null */
  dominant: ErrorCause | null;
  headline: string;
  /** 按伤害从大到小，最多 3 条 */
  prescriptions: CausePrescription[];
  hasEvidence: boolean;
}

export interface CauseOptions {
  now?: number;
  /** 归因窗口，默认 60 天 */
  withinDays?: number;
  /** 只看这些科目；空数组=全科 */
  subjectIds?: string[];
}

export const DEFAULT_CAUSE_WINDOW_DAYS = 60;

/**
 * 五维战损归因：统计窗口内「答错且标注了失误原因」的题，算占比与相对严重度，并给处方。
 * 没标原因的历史错题不参与，避免把未知摊成噪声。
 */
export function analyzeErrorCauses(
  attempts: Attempt[],
  questions: Map<string, Question> | Question[],
  opts: CauseOptions = {},
): CauseRadar {
  const now = opts.now ?? Date.now();
  const withinDays = Math.max(1, opts.withinDays ?? DEFAULT_CAUSE_WINDOW_DAYS);
  const since = now - withinDays * 86_400_000;
  const focus = new Set(opts.subjectIds ?? []);
  const byId = questions instanceof Map ? questions : new Map(questions.map((q) => [q.id, q]));

  const counts = new Map<ErrorCause, number>();
  let total = 0;
  for (const a of attempts) {
    if (a.correct) continue;
    if (!a.errorCause) continue;
    if (a.ts < since || a.ts > now) continue;
    if (!(ERROR_CAUSES as readonly string[]).includes(a.errorCause)) continue;
    if (focus.size > 0) {
      const subjectId = byId.get(a.qid)?.subjectId;
      if (!subjectId || !focus.has(subjectId)) continue;
    }
    counts.set(a.errorCause, (counts.get(a.errorCause) ?? 0) + 1);
    total += 1;
  }

  const maxCount = Math.max(0, ...counts.values());
  const dims = ERROR_CAUSES.map((cause) => {
    const count = counts.get(cause) ?? 0;
    return {
      cause,
      label: CAUSE_LABELS[cause],
      count,
      share: total === 0 ? 0 : count / total,
      severity: maxCount === 0 ? 0 : count / maxCount,
    };
  });

  let dominant: ErrorCause | null = null;
  let best = 0;
  for (const dim of dims) {
    if (dim.count > best) {
      best = dim.count;
      dominant = dim.cause;
    }
  }

  const prescriptions = dims
    .filter((dim) => dim.count > 0)
    .sort((a, b) => b.count - a.count || ERROR_CAUSES.indexOf(a.cause) - ERROR_CAUSES.indexOf(b.cause))
    .slice(0, 3)
    .map((dim) => ({ cause: dim.cause, label: dim.label, advice: CAUSE_PRESCRIPTIONS[dim.cause] }));

  return {
    dims,
    total,
    dominant,
    headline:
      dominant == null
        ? '最近的错题还没标失误原因，标了才看得见战损在哪一维'
        : `最伤的是「${CAUSE_LABELS[dominant]}」，占 ${Math.round((best / total) * 100)}%`,
    prescriptions,
    hasEvidence: total > 0,
  };
}

/* ---------------------------- 参谋总报告 ---------------------------- */

export interface AdvisorInput {
  kps: KnowledgePoint[];
  kpStats: Map<string, KpStat>;
  memory: Map<string, KpMemoryStat> | null;
  questionCountByKp: Map<string, number>;
  questions: Map<string, Question> | Question[];
  attempts: Attempt[];
  runs: TimedPaperRun[];
  subjectIds: string[];
  /** 目标分，按科目 */
  targets?: Record<string, number | null>;
}

export interface AdvisorReport {
  estimates: SubjectEstimate[];
  sinkHoles: SinkHole[];
  upgrades: UpgradeCandidate[];
  /** 五维战损归因（只看 input.subjectIds 这些科目） */
  causeRadar: CauseRadar;
  /** 全部可估分科目都已解锁 */
  allUnlocked: boolean;
  /** 还差几科没解锁估分 */
  lockedCount: number;
}

export function buildAdvisorReport(
  input: AdvisorInput,
  opts: EstimateOptions & SinkOptions & UpgradeOptions & CauseOptions = {},
): AdvisorReport {
  const now = opts.now ?? Date.now();
  const estimates = input.subjectIds.map((subjectId) =>
    estimateSubjectScore(subjectId, input.kps, input.kpStats, input.questionCountByKp, input.runs, {
      ...opts,
      now,
    }),
  );
  const lockedCount = estimates.filter((e) => !e.gate.unlocked).length;
  const focus = new Set(input.subjectIds);
  const focusKps = focus.size === 0 ? input.kps : input.kps.filter((kp) => focus.has(kp.subjectId));
  return {
    estimates,
    sinkHoles: detectSinkHoles(input.attempts, input.questions, { ...opts, now }),
    upgrades: topUpgrades(focusKps, input.kpStats, input.memory, input.questionCountByKp, opts),
    causeRadar: analyzeErrorCauses(input.attempts, input.questions, {
      now,
      withinDays: opts.withinDays,
      subjectIds: input.subjectIds,
    }),
    allUnlocked: lockedCount === 0,
    lockedCount,
  };
}
