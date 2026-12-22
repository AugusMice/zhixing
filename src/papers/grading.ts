/**
 * 真题 Phase 2：综合题「AI 参考打分」前端全链路模块
 *
 * - 纯函数（可被 Node 24 单测直接导入）：
 *   buildGradePayload / parseGradeResponse / normalizeAiGrading /
 *   mergeAiGradingResult / aiGradingSummary / buildGradeRequestToken
 * - 浏览器侧：
 *   requestAiGrading —— 请求 /api/grade；无 Key（ai_not_configured）或网络失败时返回降级结果，
 *   绝不抛出异常阻塞结果页。
 *   applyAdoptedMissedRubrics —— 把采纳的漏采分点写入 data.missedRubrics 规范词库（纯函数）。
 */
import type { AppData, MissedRubricItem } from '../types';
import type { AiGradingResult, PaperExamSession } from './exam';
import type { Paper, PaperQuestion } from './index';

/** /api/grade 渲染前最多带入的题干 / 答案文本长度（与后端上限保持一致） */
const MAX_TEXT_CHARS = 4000;

export interface GradeRequestPayload {
  sessionId: string;
  questionId: string;
  questionNumber: number;
  subjectName: string;
  maxScore: number;
  stem: string;
  answer: string;
  rubric: Array<{ id: string; text: string; score: number }>;
}

interface GradeQuestionLike {
  id: string;
  number: number;
  score: number;
  stemText?: string;
  answerText?: string;
  analysisText?: string;
  rubricPoints?: Array<{ id: string; text: string; score: number }>;
}

interface GradePaperLike {
  subjectId?: string;
  subjectName?: string;
  choiceAnswerKey?: string[];
}

/** 构造 /api/grade 请求体（纯函数，可单测） */
export function buildGradePayload(
  sessionId: string,
  paper: GradePaperLike,
  question: GradeQuestionLike,
): GradeRequestPayload {
  const stem = String(question.stemText ?? '').slice(0, MAX_TEXT_CHARS);
  const answer = [question.answerText, question.analysisText]
    .filter((part): part is string => typeof part === 'string' && part.trim() !== '')
    .join('\n\n')
    .slice(0, MAX_TEXT_CHARS);
  const rubric = (question.rubricPoints ?? [])
    .filter((point) => point && typeof point.text === 'string' && point.text.trim() !== '')
    .map((point) => ({
      id: point.id,
      text: point.text,
      score: Number.isFinite(point.score) ? point.score : 1,
    }));
  return {
    sessionId,
    questionId: question.id,
    questionNumber: question.number,
    subjectName: String(paper.subjectName ?? ''),
    maxScore: question.score,
    stem,
    answer,
    rubric,
  };
}

/** 解析 /api/grade 响应：兼容 ok / 无 Key 降级 / 各类错误码 */
export type GradeResponseParsed =
  | { ok: true; grading: Omit<AiGradingResult, 'gradedAt' | 'status'> & { gradedAt?: number }; latencyMs?: number; model?: string }
  | { ok: false; code: string; message: string; status?: number };

const ERROR_MESSAGES: Record<string, string> = {
  ai_not_configured:
    '未配置 AI 评卷（OPENAI_API_KEY），不影响本页自评；可在 .env 中配置后用同一入口重试。',
  ai_upstream_error: 'AI 评卷服务返回错误，请稍后重试。',
  ai_upstream_unreachable: 'AI 评卷服务暂不可达，请稍后重试。',
  ai_timeout: 'AI 评卷超时，请稍后重试。',
  rate_limited: '本会话 AI 评卷次数已达每小时上限，请稍后再试。',
  invalid_grade_token: 'AI 评卷签名无效或已过期，请刷新页面后重试。',
  invalid_origin: '请求来源不被允许。',
  missing_ids: '缺少会话或题目标识。',
  method_not_allowed: '请求方法不被允许。',
  invalid_request: '请求格式有误。',
};

export function errorMessageFor(code: string): string {
  return ERROR_MESSAGES[code] ?? 'AI 评卷暂时不可用，可稍后重试或先按采分点自评。';
}

export function parseGradeResponse(data: unknown, status = 200): GradeResponseParsed {
  const body = (data ?? {}) as Record<string, unknown>;
  if (body.ok === true && body.grading && typeof body.grading === 'object') {
    const g = body.grading as Record<string, unknown>;
    const maxScore = Number(g.maxScore);
    const score = Number(g.score);
    if (!Number.isFinite(score) || !Number.isFinite(maxScore) || maxScore <= 0) {
      return { ok: false, code: 'invalid_response', message: 'AI 返回的评分格式不合法。', status };
    }
    return {
      ok: true,
      grading: {
        score: Math.max(0, Math.min(maxScore, Math.round(score))),
        maxScore,
        matchedPoints: toStringList(g.matchedPoints),
        missedPoints: toStringList(g.missedPoints),
        feedback: typeof g.feedback === 'string' ? g.feedback : '',
        confidence: clampConfidence(g.confidence),
        model: typeof g.model === 'string' && g.model ? g.model : undefined,
        gradedAt: Number.isFinite(Number(g.gradedAt)) ? Number(g.gradedAt) : undefined,
      },
      latencyMs: typeof body.latencyMs === 'number' ? body.latencyMs : undefined,
      model: typeof body.model === 'string' ? body.model : undefined,
    };
  }
  const code = typeof body.code === 'string' && body.code
    ? body.code
    : typeof body.error === 'string' && body.error
      ? body.error
      : status === 429
        ? 'rate_limited'
        : status >= 500
          ? 'ai_upstream_error'
          : 'invalid_response';
  return { ok: false, code, message: errorMessageFor(code), status };
}

function toStringList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of value) {
    const text = String(item ?? '').trim();
    if (!text || seen.has(text)) continue;
    seen.add(text);
    out.push(text);
  }
  return out;
}

function clampConfidence(value: unknown): number | undefined {
  const n = Number(value);
  if (!Number.isFinite(n)) return undefined;
  if (n > 1 && n <= 100) return Math.min(1, n / 100);
  return Math.max(0, Math.min(1, n));
}

/** 把解析结果 / 错误码归一成 AiGradingResult（纯函数）：ready / error / 无 Key 的 error + code */
export function normalizeAiGrading(
  parsed: GradeResponseParsed,
  maxScore: number,
  now = Date.now(),
): AiGradingResult {
  if (parsed.ok) {
    return {
      score: parsed.grading.score,
      maxScore: parsed.grading.maxScore || maxScore,
      matchedPoints: parsed.grading.matchedPoints,
      missedPoints: parsed.grading.missedPoints,
      feedback: parsed.grading.feedback,
      confidence: parsed.grading.confidence,
      model: parsed.grading.model ?? parsed.model,
      gradedAt: parsed.grading.gradedAt ?? now,
      status: 'ready',
    };
  }
  return {
    score: 0,
    maxScore,
    matchedPoints: [],
    missedPoints: [],
    feedback: parsed.message,
    gradedAt: now,
    status: 'error',
  };
}

/** 写入 session.aiGradings 的合并（纯函数）：失败时保留上一次的 ready 结果？——不，失败覆盖为 error 并保留 message */
export function mergeAiGradingResult(
  session: PaperExamSession,
  questionId: string,
  result: AiGradingResult,
): PaperExamSession {
  return {
    ...session,
    aiGradings: { ...(session.aiGradings ?? {}), [questionId]: result },
  };
}

export interface AiGradingSummary {
  /** 最近一次 ready 的评卷结果（若 status 为 error 则回落到上一次 ready） */
  ready?: AiGradingResult;
  error?: AiGradingResult;
  pending?: AiGradingResult;
  /** 已 ready 的题数 / 已评卷题数（含失败） */
  readyCount: number;
  attemptedCount: number;
  /** ready 结果得分合计 / 满分合计 */
  score: number;
  maxScore: number;
  /** 最近一次结果（按 gradedAt 最新） */
  latest?: AiGradingResult;
}

export function aiGradingSummary(
  aiGradings: Record<string, AiGradingResult> | undefined,
  questionIds: string[],
): AiGradingSummary {
  const list = questionIds
    .map((id) => aiGradings?.[id])
    .filter((item): item is AiGradingResult => Boolean(item));
  const ready = list.filter((item) => item.status === 'ready');
  return {
    ready: list.find((item) => item.status === 'ready'),
    error: list.find((item) => item.status === 'error'),
    pending: list.find((item) => item.status === 'pending'),
    readyCount: ready.length,
    attemptedCount: list.length,
    score: ready.reduce((sum, item) => sum + item.score, 0),
    maxScore: ready.reduce((sum, item) => sum + item.maxScore, 0),
    latest: list.slice().sort((a, b) => (b.gradedAt ?? 0) - (a.gradedAt ?? 0))[0],
  };
}

/**
 * 采纳 AI 遗漏点 → 写入 data.missedRubrics 词库（纯函数）。
 * 复用 applyAnswer 的沉淀槽位：id = `${question.id}:${text}`，missedCount 累加、resolved=false。
 */
export function applyAdoptedMissedRubrics(
  data: AppData,
  paper: Paper,
  question: PaperQuestion,
  missedTexts: string[],
  now = Date.now(),
): { data: AppData; added: number } {
  const texts = toStringList(missedTexts);
  if (texts.length === 0) return { data, added: 0 };
  const existing = data.missedRubrics ?? {};
  const next: Record<string, MissedRubricItem> = { ...existing };
  let added = 0;
  for (const text of texts) {
    const id = `${question.id}:${text}`;
    const prev = existing[id];
    next[id] = {
      id,
      qid: question.id,
      subjectId: paper.subjectId,
      kpIds: question.kpIds ?? [],
      text,
      score: prev?.score,
      missedCount: (prev?.missedCount ?? 0) + 1,
      lastMissedAt: now,
      resolved: false,
    };
    added += 1;
  }
  return {
    data: {
      ...data,
      missedRubrics: next,
      updatedAt: now,
    },
    added,
  };
}

/**
 * 浏览器侧请求 AI 参考打分：任何失败都转为 error 型 AiGradingResult，不抛异常。
 * 签名 token 由服务端在未配置 secret 时免验；配置了 secret 时，页面会在首次 401 后提示。
 */
export async function requestAiGrading(
  payload: { sessionId: string; questionId: string; maxScore: number },
  options: { fetchImpl?: typeof fetch; signal?: AbortSignal } = {},
): Promise<AiGradingResult> {
  const doFetch = options.fetchImpl ?? fetch;
  try {
    const res = await doFetch('/api/grade', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload),
      signal: options.signal,
    });
    const data = await res.json().catch(() => null);
    const parsed = parseGradeResponse(data, res.status);
    return normalizeAiGrading(parsed, payload.maxScore);
  } catch (err) {
    const isAbort = (err as { name?: string })?.name === 'AbortError';
    return {
      score: 0,
      maxScore: payload.maxScore,
      matchedPoints: [],
      missedPoints: [],
      feedback: isAbort
        ? 'AI 评卷已取消。'
        : errorMessageFor('ai_upstream_unreachable'),
      gradedAt: Date.now(),
      status: 'error',
    };
  }
}
