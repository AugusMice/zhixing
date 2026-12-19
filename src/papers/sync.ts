import type { AppData, Question, SessionAnswer } from '../types';
import { applyAnswer } from '../engine/store.ts';
import { paperQuestions, type Paper, type PaperQuestion } from './index.ts';
import {
  gradeObjectiveQuestion,
  isObjectiveQuestion,
  normalizeMultiAnswer,
  type PaperExamSession,
} from './exam.ts';
import { paperQuestionToQuestion } from './adapt.ts';

export interface PaperSyncSummary {
  recorded: number;
  correct: number;
  xp: number;
  coins: number;
  wrongAdded: number;
}

export interface PaperSyncResult {
  data: AppData;
  summary: PaperSyncSummary;
}

const MIN_ELAPSED = 4_000;
/** 单题真实计时的下限（毫秒）：作答记录里过短的时间按 1 秒记，避免 0 值 */
const MIN_TRACKED_ELAPSED = 1_000;
const MAX_ELAPSED = 6 * 60_000;

export function emptySummary(): PaperSyncSummary {
  return { recorded: 0, correct: 0, xp: 0, coins: 0, wrongAdded: 0 };
}

/** 平均分配每题用时：旧会话只记录总用时、没有单题计时时的回退 */
function estimateElapsed(session: PaperExamSession, count: number): number {
  const total = Math.max(0, (session.submittedAt ?? Date.now()) - session.startedAt);
  const per = Math.round(total / Math.max(1, count));
  return Math.min(MAX_ELAPSED, Math.max(MIN_ELAPSED, per));
}

function clampTrackedElapsed(ms: number): number {
  return Math.min(MAX_ELAPSED, Math.max(MIN_TRACKED_ELAPSED, Math.round(ms)));
}

/**
 * 单题耗时：优先使用考试页累计的真实计时（session.questionTimingsMs），
 * 旧会话没有该字段时回退到整卷总用时平均分配。
 */
export function resolveQuestionElapsed(
  session: PaperExamSession,
  questionId: string,
  fallbackMs: number,
): number {
  const tracked = session.questionTimingsMs?.[questionId];
  if (typeof tracked === 'number' && Number.isFinite(tracked) && tracked > 0) {
    return clampTrackedElapsed(tracked);
  }
  return fallbackMs;
}

/** 单题写入：attempts、cards（SRS 排程）、wrong（错题本） */
export function applyPaperQuestion(
  data: AppData,
  paper: Paper,
  pq: PaperQuestion,
  result: SessionAnswer,
  sessionId: string,
): PaperSyncResult {
  const question = paperQuestionToQuestion(pq, paper);
  const summary = emptySummary();
  if (!question) return { data, summary };

  const hadWrong = Boolean(data.wrong[question.id]);
  const outcome = applyAnswer(data, question, result, { mode: 'paper', sessionId });
  summary.recorded = 1;
  if (result.correct) summary.correct = 1;
  summary.xp = outcome.xp;
  summary.coins = outcome.coins;
  summary.wrongAdded = !hadWrong && Boolean(outcome.data.wrong[question.id]) ? 1 : 0;
  return { data: outcome.data, summary };
}

/**
 * 把一次真题作答写进学习数据。
 * 只记录真正作答过的题；未作答不视为错误，避免污染掌握度。
 * 客观题（单选 / 多选 / 填空）按自动判分，主观题（short）按自评得分。
 */
export function applyPaperSession(
  data: AppData,
  paper: Paper,
  session: PaperExamSession,
): PaperSyncResult {
  const questions = paperQuestions(paper);
  const answered = questions.filter((question) => {
    if (isObjectiveQuestion(question)) return Boolean(session.answers[question.id]);
    return typeof session.selfScores?.[question.id] === 'number';
  });

  const averageElapsed = estimateElapsed(session, answered.length);
  const total = emptySummary();
  let next = data;

  for (const pq of answered) {
    const question = paperQuestionToQuestion(pq, paper);
    if (!question) continue;
    const elapsedMs = resolveQuestionElapsed(session, pq.id, averageElapsed);
    const result = buildResult(question, pq, session, paper, elapsedMs);
    if (!result) continue;
    const step = applyPaperQuestion(next, paper, pq, result, session.id);
    next = step.data;
    total.recorded += step.summary.recorded;
    total.correct += step.summary.correct;
    total.xp += step.summary.xp;
    total.coins += step.summary.coins;
    total.wrongAdded += step.summary.wrongAdded;
  }

  return { data: next, summary: total };
}

export function buildChoiceResult(
  pq: PaperQuestion,
  paper: Paper,
  picked: string,
  elapsedMs: number,
): SessionAnswer {
  const official = paper.choiceAnswerKey?.[pq.number - 1] ?? pq.answer ?? '';
  return {
    correct: picked === official,
    elapsedMs,
    answer: { type: 'single', selected: [picked] },
  };
}

/** 多选结果：全对满分；错选 0；漏选（仅选对子集）记半分；均写入 score/maxScore */
export function buildMultiResult(
  pq: PaperQuestion,
  paper: Paper,
  picked: string,
  elapsedMs: number,
): SessionAnswer {
  const grade = gradeObjectiveQuestion(pq, picked, paper.choiceAnswerKey);
  const selected = normalizeMultiAnswer(picked).split('').filter(Boolean);
  return {
    correct: grade.correct,
    score: grade.score,
    maxScore: grade.maxScore,
    elapsedMs,
    answer: { type: 'multiple', selected },
  };
}

/** 填空结果：规范化后命中任一可接受答案得满分，否则 0 */
export function buildFillResult(
  pq: PaperQuestion,
  picked: string,
  elapsedMs: number,
): SessionAnswer {
  const grade = gradeObjectiveQuestion(pq, picked);
  return {
    correct: grade.correct,
    score: grade.score,
    maxScore: grade.maxScore,
    elapsedMs,
    answer: { type: 'fill', values: [String(picked ?? '')] },
  };
}

function buildResult(
  _question: Question,
  pq: PaperQuestion,
  session: PaperExamSession,
  paper: Paper,
  elapsedMs: number,
): SessionAnswer | null {
  if (pq.type === 'single') {
    const picked = session.answers[pq.id];
    if (!picked) return null;
    return buildChoiceResult(pq, paper, picked, elapsedMs);
  }

  if (pq.type === 'multi') {
    const picked = session.answers[pq.id];
    if (!picked) return null;
    return buildMultiResult(pq, paper, picked, elapsedMs);
  }

  if (pq.type === 'fill') {
    const picked = session.answers[pq.id];
    if (!picked) return null;
    return buildFillResult(pq, picked, elapsedMs);
  }

  if (pq.type === 'short') {
    const score = session.selfScores?.[pq.id];
    if (typeof score !== 'number') return null;
    return buildShortResult(pq, score, elapsedMs);
  }

  return null;
}

export function buildShortResult(
  pq: PaperQuestion,
  score: number,
  elapsedMs: number,
  missedRubricTexts?: string[],
): SessionAnswer {
  const maxScore = pq.score;
  return {
    correct: maxScore > 0 ? score / maxScore >= 0.6 : false,
    score,
    maxScore,
    elapsedMs,
    answer: { type: 'short', checked: [], score },
    missedRubricTexts: missedRubricTexts && missedRubricTexts.length > 0 ? missedRubricTexts : undefined,
  };
}
