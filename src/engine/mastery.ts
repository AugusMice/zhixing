import type {
  Attempt,
  KnowledgePoint,
  KpMasteryDelta,
  KpStat,
  Question,
} from '../types';
import { DAY_MS, clamp } from '../lib/format.ts';

/** 21 天半衰期：三周前的一次作答，权重只有今天的一半 */
export const MASTERY_HALF_LIFE_DAYS = 21;

/** 贝叶斯先验：α=1.6, β=1.6，先验均值 0.50（50 分），新知识点首题答对约 +11~+14，手感直观且边界平滑 */
export const PRIOR_ALPHA = 1.6;
export const PRIOR_BETA = 1.6;

/** 未接触知识点的默认基准分（用于首次作答 delta 计算） */
export const BASELINE_SCORE = 50;

/** 防背答案护栏：correct && recalledByMemory 时的权重倍率 */
const MEMORY_RECALL_WEIGHT = 0.18;

/** 粗心失误（审题/计算）温和惩罚权重倍率 */
const CARELESS_ERROR_WEIGHT = 0.65;

/**
 * 解析单次作答的 0~1 得分率：
 * - 若有合法 score/maxScore 且 maxScore > 0，按 score / maxScore 折算（支持多选半对、大题采分比例）
 * - 否则按 correct 折算为 1 或 0
 */
function resolveAttemptRatio(attempt: Attempt): number {
  if (
    typeof attempt.score === 'number' &&
    Number.isFinite(attempt.score) &&
    typeof attempt.maxScore === 'number' &&
    Number.isFinite(attempt.maxScore) &&
    attempt.maxScore > 0
  ) {
    return clamp(attempt.score / attempt.maxScore, 0, 1);
  }
  return attempt.correct ? 1 : 0;
}

/**
 * 计算单次作答的综合权重倍率：
 * - 难度加权：0.75 + 0.15 * difficulty（1→0.90, 3→1.20, 5→1.50）
 * - 时间衰减：21 天半衰期
 * - 防背答案护栏：答对且 recalledByMemory === true 时压低至 0.18x
 * - 粗心温和扣分：答错且归因为 signal/compute 时权重降至 0.65x；core/model 等保持 1.0x
 */
function computeAttemptWeight(attempt: Attempt, difficulty: number, now: number): number {
  const ageDays = Math.max(0, (now - attempt.ts) / DAY_MS);
  const recency = Math.pow(0.5, ageDays / MASTERY_HALF_LIFE_DAYS);
  const difficultyWeight = 0.75 + 0.15 * difficulty;

  let modifier = 1;
  if (attempt.correct && attempt.recalledByMemory === true) {
    modifier = MEMORY_RECALL_WEIGHT;
  } else if (
    !attempt.correct &&
    (attempt.errorCause === 'signal' || attempt.errorCause === 'compute')
  ) {
    modifier = CARELESS_ERROR_WEIGHT;
  }

  return recency * difficultyWeight * modifier;
}

export function computeKpStats(
  kps: KnowledgePoint[],
  questions: Question[],
  attempts: Attempt[],
  now: number = Date.now(),
): Map<string, KpStat> {
  const questionById = new Map(questions.map((q) => [q.id, q]));
  const acc = new Map<
    string,
    {
      weight: number;
      weightedCorrect: number;
      attempts: number;
      correct: number;
      lastAt: number | null;
      questionCount: number;
      attemptedQuestions: Set<string>;
    }
  >();

  for (const kp of kps) {
    acc.set(kp.id, {
      weight: 0,
      weightedCorrect: 0,
      attempts: 0,
      correct: 0,
      lastAt: null,
      questionCount: 0,
      attemptedQuestions: new Set(),
    });
  }

  for (const q of questions) {
    const uniqueKpIds = new Set(q.kpIds);
    for (const kpId of uniqueKpIds) {
      const a = acc.get(kpId);
      if (a) a.questionCount += 1;
    }
  }

  for (const attempt of attempts) {
    const q = questionById.get(attempt.qid);
    if (!q) continue;
    const ratio = resolveAttemptRatio(attempt);
    const weight = computeAttemptWeight(attempt, q.difficulty, now);
    const weightedScore = weight * ratio;
    const uniqueKpIds = new Set(q.kpIds);

    for (const kpId of uniqueKpIds) {
      const a = acc.get(kpId);
      if (!a) continue;
      a.weight += weight;
      a.weightedCorrect += weightedScore;
      a.attempts += 1;
      if (attempt.correct) a.correct += 1;
      a.lastAt = a.lastAt == null ? attempt.ts : Math.max(a.lastAt, attempt.ts);
      a.attemptedQuestions.add(q.id);
    }
  }

  const out = new Map<string, KpStat>();
  for (const [kpId, a] of acc) {
    const mastery =
      a.attempts === 0
        ? null
        : clamp((a.weightedCorrect + PRIOR_ALPHA) / (a.weight + PRIOR_ALPHA + PRIOR_BETA), 0, 1);
    out.set(kpId, {
      kpId,
      attempts: a.attempts,
      correct: a.correct,
      mastery,
      lastAt: a.lastAt,
      questionCount: a.questionCount,
      attemptedQuestions: a.attemptedQuestions.size,
    });
  }
  return out;
}

export function computeSubjectMastery(
  subjectId: string,
  kps: KnowledgePoint[],
  stats: Map<string, KpStat>,
): number | null {
  const values = kps
    .filter((k) => k.subjectId === subjectId)
    .map((k) => stats.get(k.id)?.mastery)
    .filter((m): m is number => m != null);
  if (values.length === 0) return null;
  return values.reduce((s, m) => s + m, 0) / values.length;
}

export type MasteryTone = 'none' | 'weak' | 'shaky' | 'ok' | 'good' | 'mastered';

export function masteryBand(mastery: number | null): {
  label: string;
  tone: MasteryTone;
  short: string;
} {
  if (mastery == null) return { label: '未探索', tone: 'none', short: '—' };
  if (mastery < 0.35) return { label: '薄弱', tone: 'weak', short: '弱' };
  if (mastery < 0.55) return { label: '待巩固', tone: 'shaky', short: '待' };
  if (mastery < 0.75) return { label: '一般', tone: 'ok', short: '中' };
  if (mastery < 0.9) return { label: '熟练', tone: 'good', short: '熟' };
  return { label: '精通', tone: 'mastered', short: '精' };
}

/** 将 0~1 掌握度映射为 0~100 整数分；未接触（null）返回 null */
export function masteryToScore(mastery: number | null): number | null {
  if (mastery == null || !Number.isFinite(mastery)) return null;
  return Math.round(clamp(mastery, 0, 1) * 100);
}

export type ScoreBandKey = 'untouched' | 'weak' | 'shaky' | 'fair' | 'good' | 'mastered';

export interface ScoreBandMeta {
  key: ScoreBandKey;
  label: string;
  short: string;
  tone: MasteryTone;
  colorVar: string;
}

export const SCORE_BAND_META: Record<ScoreBandKey, ScoreBandMeta> = {
  untouched: {
    key: 'untouched',
    label: '未接触',
    short: '—',
    tone: 'none',
    colorVar: 'var(--kp-band-untouched, var(--none, #58648a))',
  },
  weak: {
    key: 'weak',
    label: '薄弱',
    short: '弱',
    tone: 'weak',
    colorVar: 'var(--kp-band-weak, var(--weak, #ff7d8c))',
  },
  shaky: {
    key: 'shaky',
    label: '待巩固',
    short: '待',
    tone: 'shaky',
    colorVar: 'var(--kp-band-shaky, var(--shaky, #ffc46b))',
  },
  fair: {
    key: 'fair',
    label: '进阶',
    short: '进',
    tone: 'ok',
    colorVar: 'var(--kp-band-fair, #6baeff)',
  },
  good: {
    key: 'good',
    label: '熟练',
    short: '熟',
    tone: 'good',
    colorVar: 'var(--kp-band-good, var(--ok, #4fd6a4))',
  },
  mastered: {
    key: 'mastered',
    label: '精通',
    short: '精',
    tone: 'mastered',
    colorVar: 'var(--kp-band-mastered, var(--accent, #d8b884))',
  },
};

export function scoreBand(score: number | null): ScoreBandKey {
  if (score == null || !Number.isFinite(score)) return 'untouched';
  if (score < 35) return 'weak';
  if (score < 55) return 'shaky';
  if (score < 75) return 'fair';
  if (score < 90) return 'good';
  return 'mastered';
}

/**
 * 对比作答前后两个 KpStat 快照，计算受影响知识点的整数分变化。
 * 若作答前为 null（首次接触），以 50 基准分计算 delta 并标记 isNew: true。
 * 返回结果按 |delta| 降序排列。
 */
export function diffKpMastery(
  beforeMap: Map<string, KpStat>,
  afterMap: Map<string, KpStat>,
  kpIds: readonly string[],
  kpsById: Map<string, KnowledgePoint>,
  meta?: { recalledByMemory?: boolean; partialRatio?: number },
): KpMasteryDelta[] {
  const uniqueIds = Array.from(new Set(kpIds));
  const out: KpMasteryDelta[] = [];

  for (const kpId of uniqueIds) {
    const afterScore = masteryToScore(afterMap.get(kpId)?.mastery ?? null);
    if (afterScore == null) continue;
    const kp = kpsById.get(kpId);
    if (!kp) continue;

    const beforeScore = masteryToScore(beforeMap.get(kpId)?.mastery ?? null);
    const isNew = beforeScore == null;
    const delta = afterScore - (beforeScore ?? BASELINE_SCORE);

    const entry: KpMasteryDelta = {
      kpId,
      name: kp.name,
      subjectId: kp.subjectId,
      before: beforeScore,
      after: afterScore,
      delta,
      isNew,
      ...(kp.book ? { book: kp.book } : {}),
      ...(kp.unit ? { unit: kp.unit } : {}),
      ...(kp.topic ? { topic: kp.topic } : {}),
      ...(kp.group ? { group: kp.group } : {}),
      ...(meta?.recalledByMemory ? { recalledByMemory: true } : {}),
      ...(typeof meta?.partialRatio === 'number' && Number.isFinite(meta.partialRatio)
        ? { partialRatio: clamp(meta.partialRatio, 0, 1) }
        : {}),
    };
    out.push(entry);
  }

  return out.sort(
    (a, b) => Math.abs(b.delta) - Math.abs(a.delta) || b.after - a.after || a.kpId.localeCompare(b.kpId),
  );
}

/**
 * 纯派生：计算某一道特定作答（targetAttemptId）带来的知识点掌握分变化。
 * 按时间顺序切片比较「截至该次作答之前」与「包含该次作答」，零额外持久化状态。
 */
export function computeAttemptKpDeltas(
  attempts: readonly Attempt[],
  questions: readonly Question[],
  kps: readonly KnowledgePoint[],
  targetAttemptId: string,
  now: number = Date.now(),
): KpMasteryDelta[] {
  const targetExists = attempts.some((a) => a.id === targetAttemptId);
  if (!targetExists) return [];

  const ordered = attempts
    .map((attempt, idx) => ({ attempt, idx }))
    .sort((a, b) => a.attempt.ts - b.attempt.ts || a.idx - b.idx)
    .map((item) => item.attempt);

  const pos = ordered.findIndex((a) => a.id === targetAttemptId);
  if (pos < 0) return [];
  const target = ordered[pos];

  const qById = new Map(questions.map((q) => [q.id, q]));
  const question = qById.get(target.qid);
  if (!question || question.kpIds.length === 0) return [];

  const kpsList = kps as KnowledgePoint[];
  const qList = questions as Question[];
  const beforeAttempts = ordered.slice(0, pos);
  const afterAttempts = ordered.slice(0, pos + 1);

  const beforeMap = computeKpStats(kpsList, qList, beforeAttempts, now);
  const afterMap = computeKpStats(kpsList, qList, afterAttempts, now);
  const kpsById = new Map(kpsList.map((kp) => [kp.id, kp]));

  const ratio = resolveAttemptRatio(target);
  const partialRatio = ratio > 0 && ratio < 1 ? ratio : undefined;
  const recalledByMemory = Boolean(target.correct && target.recalledByMemory === true);

  return diffKpMastery(beforeMap, afterMap, question.kpIds, kpsById, {
    recalledByMemory,
    partialRatio,
  });
}

/**
 * 纯派生：计算一整轮练习 / 一套真题（sessionId）累计带来的知识点掌握分变化。
 * 剔除该 sessionId 作答作为 before，包含全部作答作为 after。
 */
export function computeSessionKpDeltas(
  attempts: readonly Attempt[],
  questions: readonly Question[],
  kps: readonly KnowledgePoint[],
  sessionId: string,
  now: number = Date.now(),
): KpMasteryDelta[] {
  const sessionAttempts = attempts.filter((a) => a.sessionId === sessionId);
  if (sessionAttempts.length === 0) return [];

  const qById = new Map(questions.map((q) => [q.id, q]));
  const touchedKpIds = new Set<string>();
  const kpAttemptMeta = new Map<
    string,
    { correctCount: number; memoryCount: number; attemptCount: number; singlePartial?: number }
  >();

  for (const a of sessionAttempts) {
    const q = qById.get(a.qid);
    if (!q) continue;
    const ratio = resolveAttemptRatio(a);
    const partial = ratio > 0 && ratio < 1 ? ratio : undefined;
    for (const kpId of new Set(q.kpIds)) {
      touchedKpIds.add(kpId);
      const cur = kpAttemptMeta.get(kpId) ?? {
        correctCount: 0,
        memoryCount: 0,
        attemptCount: 0,
      };
      cur.attemptCount += 1;
      if (a.correct) {
        cur.correctCount += 1;
        if (a.recalledByMemory === true) cur.memoryCount += 1;
      }
      if (cur.attemptCount === 1 && partial !== undefined) {
        cur.singlePartial = partial;
      } else if (cur.attemptCount > 1) {
        cur.singlePartial = undefined;
      }
      kpAttemptMeta.set(kpId, cur);
    }
  }

  if (touchedKpIds.size === 0) return [];

  const kpsList = kps as KnowledgePoint[];
  const qList = questions as Question[];
  const beforeAttempts = attempts.filter((a) => a.sessionId !== sessionId);
  const afterAttempts = attempts.slice();

  const beforeMap = computeKpStats(kpsList, qList, beforeAttempts, now);
  const afterMap = computeKpStats(kpsList, qList, afterAttempts, now);
  const kpsById = new Map(kpsList.map((kp) => [kp.id, kp]));

  const deltas = diffKpMastery(beforeMap, afterMap, Array.from(touchedKpIds), kpsById);
  return deltas.map((d) => {
    const meta = kpAttemptMeta.get(d.kpId);
    if (!meta) return d;
    const allCorrectRecalled = meta.correctCount > 0 && meta.memoryCount === meta.correctCount;
    return {
      ...d,
      ...(allCorrectRecalled ? { recalledByMemory: true } : {}),
      ...(meta.singlePartial !== undefined ? { partialRatio: meta.singlePartial } : {}),
    };
  });
}

export function weakKps(
  kps: KnowledgePoint[],
  stats: Map<string, KpStat>,
  limit = 8,
): KnowledgePoint[] {
  return kps
    .filter((k) => {
      const m = stats.get(k.id)?.mastery;
      return m != null && m < 0.65;
    })
    .sort((a, b) => (stats.get(a.id)?.mastery ?? 1) - (stats.get(b.id)?.mastery ?? 1))
    .slice(0, limit);
}

export function coverage(
  kps: KnowledgePoint[],
  stats: Map<string, KpStat>,
): { attempted: number; total: number; ratio: number } {
  const total = kps.length;
  const attempted = kps.filter((k) => (stats.get(k.id)?.attempts ?? 0) > 0).length;
  return { attempted, total, ratio: total === 0 ? 0 : attempted / total };
}

/** 已掌握的知识点数量（mastery >= 0.7） */
export function masteredCount(stats: Map<string, KpStat>): number {
  let n = 0;
  for (const s of stats.values()) if ((s.mastery ?? 0) >= 0.7) n++;
  return n;
}
