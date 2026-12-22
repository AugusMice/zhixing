/* ============================================================
 * 知星 · 真题中心「个人战绩 / 时间黑洞 / 薄弱考点定向补强」（纯函数，无 UI、无存储）
 *
 * 数据来源全部是已有的只读学习数据：
 * - PaperExamSession[]：交卷记录（得分 / 时长 / 客观题作答情况）
 * - Attempt[]：逐题作答（多选半对带 score/maxScore；elapsedMs 来自单题真实计时）
 * - Question[]：试卷适配后的题目（含知识点 kpIds）
 * - KnowledgePoint[]：知识点元数据
 *
 * 骨架卷（reviewStatus === 'needs-review' / 题型 unknown）不会产生可作答的
 * 适配题目，因此既进不了交卷记录，也不会出现在薄弱考点与时间黑洞里；
 * 组卷侧另由 composer.matchesCriteria + getAllPaperQuestions 双重剔除。
 * ============================================================ */

import type { Attempt, KnowledgePoint, Question } from '../types.ts';
import { detectSinkHoles, type SinkHole, type SinkOptions } from '../engine/advisor.ts';
import type { Paper, QuestionTier } from './index.ts';
import type { PaperExamSession } from './exam.ts';
import type { ComposeCriteria } from './composer.ts';

const DAY_MS = 86_400_000;

/** 薄弱考点：得分率低于 75% 才算薄弱 */
export const PAPER_WEAK_BELOW = 0.75;
/** 薄弱考点默认回看最近 60 天 */
export const PAPER_WEAK_WITHIN_DAYS = 60;
/** 定向补强默认题量 */
export const TARGETED_DEFAULT_COUNT = 6;
export const TARGETED_MAX_COUNT = 30;
export const TARGETED_MIN_COUNT = 1;
export const TARGETED_MAX_DURATION = 120;
export const TARGETED_MIN_DURATION = 5;
export const TARGETED_DEFAULT_TITLE = '定向补强 · 智能组卷';

function clampRatio(value: number): number {
  return Math.min(1, Math.max(0, value));
}

/** 单次作答得分率：优先 score/maxScore（多选半对 / 大题自评），否则按 correct 计 0/1 */
export function attemptScoreRatio(attempt: Pick<Attempt, 'correct' | 'score' | 'maxScore'>): number {
  if (
    typeof attempt.score === 'number' &&
    Number.isFinite(attempt.score) &&
    typeof attempt.maxScore === 'number' &&
    Number.isFinite(attempt.maxScore) &&
    attempt.maxScore > 0
  ) {
    return clampRatio(attempt.score / attempt.maxScore);
  }
  return attempt.correct ? 1 : 0;
}

/* ------------------------------------------------------------------ */
/* 1. 个人真题战绩                                                       */
/* ------------------------------------------------------------------ */

export interface PaperRecordRow {
  sessionId: string;
  paperId: string;
  title: string;
  subjectId: string;
  subjectName: string;
  submittedAt: number;
  score: number;
  maxScore: number;
  /** 0~1 得分率 */
  ratio: number;
  /** 建议时长（分钟） */
  durationMinutes: number;
  /** 实际作答用时（毫秒） */
  elapsedMs: number;
  /** 是否压线/超时交卷（与 Advisor 口径一致：submittedAt >= endsAt - 1500） */
  timeout: boolean;
  answeredCount: number;
  blankCount: number;
  questionCount: number;
  /** 多选漏选等部分得分题数 */
  partialCount: number;
}

export interface PaperSubjectRecord {
  subjectId: string;
  subjectName: string;
  attempts: number;
  score: number;
  maxScore: number;
  averageRatio: number | null;
  bestRatio: number;
  totalElapsedMs: number;
  timeoutCount: number;
  partialCount: number;
  lastAt: number;
}

export interface PaperRecordSummary {
  /** 有效交卷次数（已交卷、能找回对应试卷） */
  totalAttempts: number;
  totalScore: number;
  totalMaxScore: number;
  averageRatio: number | null;
  bestRatio: number | null;
  totalElapsedMs: number;
  averageElapsedMs: number;
  timeoutCount: number;
  partialCount: number;
  bySubject: PaperSubjectRecord[];
  /** 最近交卷记录（submittedAt 降序），默认 6 条 */
  recent: PaperRecordRow[];
}

export interface PaperRecordOptions {
  limit?: number;
}

function nonEmptyAnswerCount(answers: Record<string, string> | undefined): number {
  if (!answers || typeof answers !== 'object') return 0;
  let count = 0;
  for (const value of Object.values(answers)) {
    if (typeof value === 'string' && value.trim().length > 0) count += 1;
  }
  return count;
}

/**
 * 个人真题战绩：只统计已交卷且能找回对应试卷的会话。
 * 已删除/被用户数据挤出缓存的定制卷（getPaperById 返回 undefined）不计入，避免孤儿记录污染统计。
 */
export function summarizePaperRecords(
  sessions: PaperExamSession[],
  getPaperById: (paperId: string) => Paper | undefined,
  opts: PaperRecordOptions = {},
): PaperRecordSummary {
  const limit = Math.max(0, Math.round(opts.limit ?? 6));
  const rows: PaperRecordRow[] = [];

  for (const session of sessions ?? []) {
    if (!session || session.status !== 'submitted') continue;
    const submittedAt = session.submittedAt;
    if (typeof submittedAt !== 'number' || !Number.isFinite(submittedAt)) continue;
    const paper = getPaperById(session.paperId);
    if (!paper) continue;

    const fallbackMax = typeof paper.score === 'number' && paper.score > 0 ? paper.score : 0;
    const maxScore =
      typeof session.maxScore === 'number' && Number.isFinite(session.maxScore) && session.maxScore > 0
        ? session.maxScore
        : fallbackMax;
    const rawScore = typeof session.score === 'number' && Number.isFinite(session.score) ? session.score : 0;
    const score = maxScore > 0 ? Math.min(maxScore, Math.max(0, rawScore)) : Math.max(0, rawScore);
    const ratio = maxScore > 0 ? clampRatio(score / maxScore) : 0;

    const startedAt = typeof session.startedAt === 'number' && Number.isFinite(session.startedAt)
      ? session.startedAt
      : submittedAt;
    const elapsedMs = Math.max(0, submittedAt - startedAt);
    const endsAt = typeof session.endsAt === 'number' && Number.isFinite(session.endsAt) ? session.endsAt : Infinity;
    const timeout = submittedAt >= endsAt - 1500;

    const questionCount =
      typeof session.questionCount === 'number' && session.questionCount > 0
        ? session.questionCount
        : Array.isArray(paper.questionIds)
          ? paper.questionIds.length
          : 0;
    const answeredCount = Math.min(questionCount, nonEmptyAnswerCount(session.answers));
    const partialRaw = typeof session.partialCount === 'number' && Number.isFinite(session.partialCount)
      ? Math.round(session.partialCount)
      : 0;

    rows.push({
      sessionId: session.id ?? `${session.paperId}-${submittedAt}`,
      paperId: paper.id,
      title: paper.title || paper.shortTitle || paper.id,
      subjectId: paper.subjectId,
      subjectName: paper.subjectName || paper.subjectId,
      submittedAt,
      score,
      maxScore,
      ratio,
      durationMinutes:
        typeof session.durationMinutes === 'number' && session.durationMinutes > 0
          ? session.durationMinutes
          : paper.durationMinutes,
      elapsedMs,
      timeout,
      answeredCount,
      blankCount: Math.max(0, questionCount - answeredCount),
      questionCount,
      partialCount: Math.max(0, partialRaw),
    });
  }

  const totalAttempts = rows.length;
  let totalScore = 0;
  let totalMaxScore = 0;
  let totalElapsedMs = 0;
  let timeoutCount = 0;
  let partialCount = 0;
  let bestRatio: number | null = null;
  const subjectAcc = new Map<
    string,
    { subjectName: string; attempts: number; score: number; maxScore: number; bestRatio: number; totalElapsedMs: number; timeoutCount: number; partialCount: number; lastAt: number }
  >();

  for (const row of rows) {
    totalScore += row.score;
    totalMaxScore += row.maxScore;
    totalElapsedMs += row.elapsedMs;
    if (row.timeout) timeoutCount += 1;
    partialCount += row.partialCount;
    bestRatio = bestRatio === null ? row.ratio : Math.max(bestRatio, row.ratio);

    const acc = subjectAcc.get(row.subjectId) ?? {
      subjectName: row.subjectName,
      attempts: 0,
      score: 0,
      maxScore: 0,
      bestRatio: 0,
      totalElapsedMs: 0,
      timeoutCount: 0,
      partialCount: 0,
      lastAt: 0,
    };
    acc.attempts += 1;
    acc.score += row.score;
    acc.maxScore += row.maxScore;
    acc.bestRatio = Math.max(acc.bestRatio, row.ratio);
    acc.totalElapsedMs += row.elapsedMs;
    if (row.timeout) acc.timeoutCount += 1;
    acc.partialCount += row.partialCount;
    acc.lastAt = Math.max(acc.lastAt, row.submittedAt);
    subjectAcc.set(row.subjectId, acc);
  }

  const bySubject: PaperSubjectRecord[] = [...subjectAcc.entries()]
    .map(([subjectId, acc]) => ({
      subjectId,
      subjectName: acc.subjectName,
      attempts: acc.attempts,
      score: acc.score,
      maxScore: acc.maxScore,
      averageRatio: acc.maxScore > 0 ? clampRatio(acc.score / acc.maxScore) : null,
      bestRatio: acc.bestRatio,
      totalElapsedMs: acc.totalElapsedMs,
      timeoutCount: acc.timeoutCount,
      partialCount: acc.partialCount,
      lastAt: acc.lastAt,
    }))
    .sort((a, b) => b.attempts - a.attempts || a.subjectId.localeCompare(b.subjectId));

  const recent = [...rows]
    .sort((a, b) => b.submittedAt - a.submittedAt || a.sessionId.localeCompare(b.sessionId))
    .slice(0, limit);

  return {
    totalAttempts,
    totalScore,
    totalMaxScore,
    averageRatio: totalMaxScore > 0 ? clampRatio(totalScore / totalMaxScore) : null,
    bestRatio,
    totalElapsedMs,
    averageElapsedMs: totalAttempts > 0 ? Math.round(totalElapsedMs / totalAttempts) : 0,
    timeoutCount,
    partialCount,
    bySubject,
    recent,
  };
}

/* ------------------------------------------------------------------ */
/* 2. 薄弱考点                                                          */
/* ------------------------------------------------------------------ */

export interface WeakKpOptions {
  /** 只统计该模式的作答；默认 'paper'（真题作答）；传 null 表示全部模式 */
  mode?: string | null;
  now?: number;
  /** 只看最近多少天，默认 60 */
  withinDays?: number;
  /** 得分率低于此值才算薄弱，默认 0.75 */
  weakBelow?: number;
  /** 至少作答次数，默认 1 */
  minAttempts?: number;
  limit?: number;
}

export interface WeakKpRow {
  kpId: string;
  name: string;
  subjectId: string;
  group?: string;
  /** 覆盖到的作答次数（多选半对 / 大题自评都按得分率计入） */
  attempts: number;
  /** 满分次数 */
  fullCreditCount: number;
  /** 部分得分次数（0 < 得分率 < 1，例如多选漏选） */
  partialCount: number;
  /** 零分次数 */
  wrongCount: number;
  /** 0~1 加权得分率（= 各次得分率均值） */
  accuracy: number;
  lastAt: number;
}

/**
 * 薄弱考点：真题作答里得分率低于 weakBelow 的知识点，按得分率升序。
 * 多选半对（score/maxScore）按部分得分计入，不再当成全错。
 */
export function computeWeakKps(
  attempts: Attempt[],
  questions: Map<string, Question> | Question[],
  kps: KnowledgePoint[],
  opts: WeakKpOptions = {},
): WeakKpRow[] {
  const now = opts.now ?? Date.now();
  const mode = opts.mode === undefined ? 'paper' : opts.mode;
  const withinMs = Math.max(0, opts.withinDays ?? PAPER_WEAK_WITHIN_DAYS) * DAY_MS;
  const weakBelow = opts.weakBelow ?? PAPER_WEAK_BELOW;
  const minAttempts = Math.max(1, Math.round(opts.minAttempts ?? 1));
  const limit = Math.max(0, Math.round(opts.limit ?? 8));

  const byId = questions instanceof Map ? questions : new Map(questions.map((q) => [q.id, q]));
  const kpById = new Map(kps.map((kp) => [kp.id, kp]));

  interface Acc {
    kpId: string;
    name: string;
    subjectId: string;
    group?: string;
    attempts: number;
    ratioSum: number;
    fullCreditCount: number;
    partialCount: number;
    wrongCount: number;
    lastAt: number;
  }
  const acc = new Map<string, Acc>();

  for (const attempt of attempts ?? []) {
    if (!attempt) continue;
    if (mode !== null && attempt.mode !== mode) continue;
    if (!Number.isFinite(attempt.ts)) continue;
    if (now - attempt.ts > withinMs) continue;
    const question = byId.get(attempt.qid);
    if (!question) continue;
    const ratio = attemptScoreRatio(attempt);
    const kpIds = Array.isArray(question.kpIds) ? [...new Set(question.kpIds)] : [];

    for (const kpId of kpIds) {
      const kp = kpById.get(kpId);
      const prev = acc.get(kpId) ?? {
        kpId,
        name: kp?.name ?? kpId,
        subjectId: kp?.subjectId ?? question.subjectId,
        ...(kp?.group ? { group: kp.group } : {}),
        attempts: 0,
        ratioSum: 0,
        fullCreditCount: 0,
        partialCount: 0,
        wrongCount: 0,
        lastAt: 0,
      };
      prev.attempts += 1;
      prev.ratioSum += ratio;
      if (ratio >= 0.999) prev.fullCreditCount += 1;
      else if (ratio > 0) prev.partialCount += 1;
      else prev.wrongCount += 1;
      prev.lastAt = Math.max(prev.lastAt, attempt.ts);
      acc.set(kpId, prev);
    }
  }

  return [...acc.values()]
    .map((item) => ({
      kpId: item.kpId,
      name: item.name,
      subjectId: item.subjectId,
      ...(item.group ? { group: item.group } : {}),
      attempts: item.attempts,
      fullCreditCount: item.fullCreditCount,
      partialCount: item.partialCount,
      wrongCount: item.wrongCount,
      accuracy: item.attempts > 0 ? clampRatio(item.ratioSum / item.attempts) : 0,
      lastAt: item.lastAt,
    }))
    .filter((row) => row.attempts >= minAttempts && row.accuracy < weakBelow)
    .sort((a, b) => a.accuracy - b.accuracy || b.attempts - a.attempts || a.kpId.localeCompare(b.kpId))
    .slice(0, limit);
}

/* ------------------------------------------------------------------ */
/* 3. 个人真题报告（战绩 + 时间黑洞 + 薄弱考点）                          */
/* ------------------------------------------------------------------ */

export interface PersonalPaperReportInput {
  sessions: PaperExamSession[];
  getPaperById: (paperId: string) => Paper | undefined;
  attempts: Attempt[];
  questions: Map<string, Question> | Question[];
  kps: KnowledgePoint[];
  now?: number;
  /** 只统计该作答模式；默认 'paper'（真题作答）；null = 全部 */
  mode?: string | null;
  recordLimit?: number;
  weakOptions?: WeakKpOptions;
  sinkOptions?: SinkOptions;
}

export interface PersonalPaperReport {
  records: PaperRecordSummary;
  weakKps: WeakKpRow[];
  sinkHoles: SinkHole[];
}

/**
 * /papers 个人真题面板的单一数据入口：
 * - records：交卷战绩（总分 / 得分率 / 用时 / 超时 / 部分得分 / 按科汇总 / 最近记录）
 * - sinkHoles：复用 Advisor 的 detectSinkHoles（单选 150s、其余 210s 阈值，超时且答错）
 * - weakKps：同一批真题作答里的低得分率知识点（多选半对按 score/maxScore 计）
 */
export function buildPersonalPaperReport(input: PersonalPaperReportInput): PersonalPaperReport {
  const now = input.now ?? Date.now();
  const mode = input.mode === undefined ? 'paper' : input.mode;
  const scopedAttempts = mode === null
    ? input.attempts ?? []
    : (input.attempts ?? []).filter((attempt) => attempt && attempt.mode === mode);

  const records = summarizePaperRecords(input.sessions ?? [], input.getPaperById, {
    limit: input.recordLimit,
  });
  const sinkHoles = detectSinkHoles(scopedAttempts, input.questions, {
    now,
    ...(input.sinkOptions ?? {}),
  });
  const weakKps = computeWeakKps(scopedAttempts, input.questions, input.kps ?? [], {
    now,
    mode: null,
    ...(input.weakOptions ?? {}),
  });
  return { records, weakKps, sinkHoles };
}

/* ------------------------------------------------------------------ */
/* 4. 定向补强组卷条件                                                   */
/* ------------------------------------------------------------------ */

export interface TargetedComposeSpec {
  /** 要补强的知识点（薄弱考点 / 时间黑洞题目的 kpIds） */
  kpIds?: string[];
  /** 限定科目（留空 = 不限） */
  subjectIds?: string[];
  /** 题型，默认单选 / 多选 / 填空 */
  types?: string[];
  /** 题量，默认 6（1~30） */
  count?: number;
  /** 时长（分钟），缺省按题量 × 2.5 估算（5~120） */
  durationMinutes?: number;
  /** 卷面标题，默认「定向补强 · 智能组卷」 */
  title?: string;
  /** 随机种子；缺省由知识点 / 科目 / 题型 / 题量确定性生成（同条件可复现） */
  seed?: string;
  tiers?: QuestionTier[];
  preferRecentYears?: boolean;
  preferChongqing?: boolean;
}

const TARGETED_TYPES = ['single', 'multi', 'fill'];
const TARGETED_TIERS: QuestionTier[] = ['basic', 'standard', 'finale'];

function uniqueTrimmed(values: string[] | undefined): string[] {
  const out: string[] = [];
  for (const raw of values ?? []) {
    const value = String(raw ?? '').trim();
    if (value && !out.includes(value)) out.push(value);
  }
  return out;
}

/**
 * 由薄弱考点 / 时间黑洞生成组卷条件（可直接交给 previewCompose / composePaperByTags）。
 * 生成的 criteria 仍走 composer 的骨架过滤与近两年优先 / 重庆优先逻辑，不绕过隔离。
 */
export function buildTargetedCriteria(spec: TargetedComposeSpec = {}): ComposeCriteria {
  const kpIds = uniqueTrimmed(spec.kpIds);
  const subjectIds = uniqueTrimmed(spec.subjectIds);
  const requestedTypes = uniqueTrimmed(spec.types).filter((type) => TARGETED_TYPES.includes(type));
  const types = requestedTypes.length > 0 ? requestedTypes : [...TARGETED_TYPES];
  const rawCount =
    typeof spec.count === 'number' && Number.isFinite(spec.count) ? Math.round(spec.count) : TARGETED_DEFAULT_COUNT;
  const count = Math.min(TARGETED_MAX_COUNT, Math.max(TARGETED_MIN_COUNT, rawCount));
  const rawDuration =
    typeof spec.durationMinutes === 'number' && Number.isFinite(spec.durationMinutes)
      ? Math.round(spec.durationMinutes)
      : Math.max(10, Math.round(count * 2.5));
  const durationMinutes = Math.min(TARGETED_MAX_DURATION, Math.max(TARGETED_MIN_DURATION, rawDuration));
  const title = (spec.title ?? '').trim() || TARGETED_DEFAULT_TITLE;
  const explicitSeed = spec.seed === undefined ? '' : String(spec.seed).trim();
  const seed = explicitSeed || `targeted|${kpIds.join('+')}|${subjectIds.join('+')}|${types.join('+')}|${count}`;
  const tiers = [...new Set((spec.tiers ?? []).filter((tier): tier is QuestionTier => TARGETED_TIERS.includes(tier)))];

  return {
    subjectIds,
    kpIds,
    types,
    tiers,
    count,
    durationMinutes,
    title,
    seed,
    preferRecentYears: spec.preferRecentYears !== false,
    preferChongqing: spec.preferChongqing !== false,
  };
}
