import { createStore, del, get, keys, set } from 'idb-keyval';
import type { Paper, PaperQuestion } from './index';

/** Phase 2 AI 评卷结果槽位：当前仅定义契约并在结果页预留展示位置 */
export interface AiGradingResult {
  score: number;
  maxScore: number;
  matchedPoints: string[];
  missedPoints: string[];
  feedback: string;
  /** 0~1，模型对本次评分的置信度（可选） */
  confidence?: number;
  /** 评卷模型标识（可选，例如 'deepseek-chat'） */
  model?: string;
  gradedAt: number;
  status: 'pending' | 'ready' | 'error';
}

export interface PaperExamSession {
  id: string;
  paperId: string;
  startedAt: number;
  endsAt: number;
  durationMinutes: number;
  status: 'doing' | 'submitted';
  answers: Record<string, string>;
  /** 单题真实累计耗时（毫秒）：questionId -> ms；旧会话缺省时回退平均分配 */
  questionTimingsMs?: Record<string, number>;
  /** 综合题整题自评得分：questionId -> 得分 */
  selfScores?: Record<string, number>;
  /** Phase 2 AI 参考打分槽位：questionId -> 结果（Phase 2 起由 /api/grade 写入） */
  aiGradings?: Record<string, AiGradingResult>;
  /** Phase 2：已被用户采纳的 AI 遗漏采分点（questionId -> 文本数组） */
  aiAdoptedMissed?: Record<string, string[]>;
  /** 是否已写入学习数据（attempts/cards/wrong） */
  applied?: boolean;
  submittedAt?: number;
  score?: number;
  maxScore?: number;
  correctCount?: number;
  /** 多选漏选等部分得分题数 */
  partialCount?: number;
  questionCount?: number;
}

const store = createStore('zhixing-db', 'kv');
const KEY_PREFIX = 'paper-exam:';
const keyOf = (paperId: string) => `${KEY_PREFIX}${paperId}`;

/** 选择题模拟统一限时（分钟）：图片卷与文本卷共用 */
export const CHOICE_EXAM_MINUTES = 30;

const examListeners = new Set<(event: { type: 'save' | 'clear'; paperId: string; at: number }) => void>();

export function onPaperExamMutation(
  fn: (event: { type: 'save' | 'clear'; paperId: string; at: number }) => void,
): () => void {
  examListeners.add(fn);
  return () => examListeners.delete(fn);
}

function emitExamMutation(type: 'save' | 'clear', paperId: string) {
  const at = Date.now();
  for (const fn of examListeners) fn({ type, paperId, at });
}

export function choiceQuestions(questions: PaperQuestion[]): PaperQuestion[] {
  return questions.filter((question) => question.type === 'single');
}

export function isChoiceQuestion(question: PaperQuestion): boolean {
  return question.type === 'single';
}

/** 客观题：单选 / 多选 / 填空（可自动判分，无需自评） */
export function isObjectiveQuestion(question: PaperQuestion): boolean {
  return question.type === 'single' || question.type === 'multi' || question.type === 'fill';
}

/** 考试与结果页的客观题集合（single / multi / fill），顺序保持卷面顺序 */
export function objectiveQuestions(questions: PaperQuestion[]): PaperQuestion[] {
  return questions.filter(isObjectiveQuestion);
}

export function makePaperExam(
  paper: Paper,
  questions: PaperQuestion[],
  durationMinutes = CHOICE_EXAM_MINUTES,
): PaperExamSession {
  const now = Date.now();
  return {
    id: `pex-${paper.id}-${now}-${Math.random().toString(36).slice(2, 6)}`,
    paperId: paper.id,
    startedAt: now,
    endsAt: now + durationMinutes * 60_000,
    durationMinutes,
    status: 'doing',
    answers: {},
    questionTimingsMs: {},
    maxScore: questions.reduce((sum, question) => sum + question.score, 0),
    questionCount: questions.length,
  };
}

export async function loadPaperExam(paperId: string): Promise<PaperExamSession | null> {
  try {
    return (await get<PaperExamSession>(keyOf(paperId), store)) ?? null;
  } catch {
    return null;
  }
}

export async function savePaperExam(session: PaperExamSession): Promise<void> {
  try {
    await set(keyOf(session.paperId), session, store);
    emitExamMutation('save', session.paperId);
  } catch {
    // IndexedDB 不可用时仍允许本次作答，只是不能续考。
  }
}

export async function clearPaperExam(paperId: string): Promise<void> {
  try {
    await del(keyOf(paperId), store);
    emitExamMutation('clear', paperId);
  } catch {
    // ignore
  }
}

export async function loadAllPaperExams(): Promise<Record<string, PaperExamSession>> {
  const out: Record<string, PaperExamSession> = {};
  try {
    const allKeys = await keys(store);
    const examKeys = allKeys.filter(
      (k): k is string => typeof k === 'string' && k.startsWith(KEY_PREFIX),
    );
    await Promise.all(
      examKeys.map(async (k) => {
        const value = await get<PaperExamSession>(k, store);
        if (value && typeof value.paperId === 'string') {
          out[value.paperId] = value;
        }
      }),
    );
  } catch {
    // ignore
  }
  return out;
}

export async function replaceAllPaperExams(
  exams: Record<string, PaperExamSession>,
): Promise<void> {
  try {
    const allKeys = await keys(store);
    const existingKeys = new Set(
      allKeys.filter((k): k is string => typeof k === 'string' && k.startsWith(KEY_PREFIX)),
    );
    for (const [paperId, session] of Object.entries(exams)) {
      const k = keyOf(paperId);
      existingKeys.delete(k);
      await set(k, session, store);
    }
    for (const staleKey of existingKeys) {
      await del(staleKey, store);
    }
  } catch {
    // ignore
  }
}

export function officialChoiceAnswer(
  question: PaperQuestion,
  answerKey?: string[],
): string {
  return answerKey?.[question.number - 1] ?? question.answer ?? '';
}

/* ------------------------------------------------------------------ */
/* 答案规范化（多选 / 填空）                                            */
/* ------------------------------------------------------------------ */

const OPTION_LETTERS = 'ABCD';

/** 多选答案规范化：只保留 A~D、转大写、去重并按字母序拼接（"C,A" -> "AC"） */
export function normalizeMultiAnswer(value: string | string[] | null | undefined): string {
  if (value == null) return '';
  const raw = Array.isArray(value) ? value.join('') : String(value);
  const letters = raw
    .toUpperCase()
    .split('')
    .filter((ch) => OPTION_LETTERS.includes(ch));
  return [...new Set(letters)].sort().join('');
}

/** 填空答案规范化：NFKC、去 `$`、去空白、小写（"(2)(3)"、"240" 直接比较） */
export function normalizeFillAnswer(value: string | null | undefined): string {
  return String(value ?? '')
    .normalize('NFKC')
    .replace(/\$/g, '')
    .replace(/\s+/g, '')
    .toLowerCase();
}

/** 多选标准答案（多选字母有序拼接） */
export function officialMultiAnswer(
  question: PaperQuestion,
  answerKey?: string[],
): string {
  return normalizeMultiAnswer(answerKey?.[question.number - 1] ?? question.answer ?? '');
}

/** 填空可接受答案集合：answerText / answer 按 `|` 拆分后规范化 */
export function fillAnswerCandidates(question: PaperQuestion): string[] {
  const out: string[] = [];
  for (const source of [question.answerText, question.answer]) {
    if (source == null) continue;
    for (const part of String(source).split('|')) {
      const normalized = normalizeFillAnswer(part);
      if (normalized && !out.includes(normalized)) out.push(normalized);
    }
  }
  return out;
}

/**
 * 判断真题填空是否适合转为单空自动判分 `FillQuestion`。
 * 排除含多问编号 `(1)...(2)...`、分号/逗号分句、换行或长说明文字的实验填空，避免学生永远输不对。
 * 注意：允许如 `(2)(3)` 或 `(1)(2)` 这类纯命题序号连写。
 */
export function isAutoGradablePaperFill(
  pq: Pick<PaperQuestion, 'type' | 'answer' | 'answerText'>,
): boolean {
  if (pq.type !== 'fill') return false;
  const primary = String(pq.answer ?? pq.answerText ?? '').trim();
  if (!primary) return false;
  return isConciseFillText(primary);
}

/** 判断一段文本是否为简洁、可精确单空比对的填空答案 */
export function isConciseFillText(raw: string): boolean {
  const text = raw.trim();
  if (!text) return false;
  // 多行或含分号分问（如 "(1) 7.415；(2) 184"）
  if (/[\r\n；;]/.test(text)) return false;
  // 含 "(1) ..." 形式的小题编号；排除纯命题序号连写如 "(1)(2)" 或末尾单选 "(1)"
  if (/(?:^|\s)[(（]\s*1\s*[)）](?!\s*(?:[(（]\d+[)）]|$))/.test(text)) return false;
  // 含常见主观说明措辞，无法精确字符串比对
  if (/见解析|理由|如图所示|如右图|如下图|不符合|符合|略/.test(text)) return false;
  const parts = text.split('|').map((p) => p.trim()).filter(Boolean);
  if (parts.length === 0) return false;
  for (const part of parts) {
    const compact = normalizeFillAnswer(part);
    if (!compact) return false;
    if (compact.length > 32) return false;
    if (/[。！：，]/.test(part)) return false;
  }
  return true;
}

export function isFillCorrect(question: PaperQuestion, picked: string | null | undefined): boolean {
  const candidate = normalizeFillAnswer(picked);
  if (!candidate) return false;
  return fillAnswerCandidates(question).includes(candidate);
}

/* ------------------------------------------------------------------ */
/* 判分                                                                 */
/* ------------------------------------------------------------------ */

export interface ObjectiveGrade {
  /** 该题得分（多选漏选为半分向下取整） */
  score: number;
  maxScore: number;
  /** 完全正确 */
  correct: boolean;
  /** 多选漏选（无错选、未选全）的部分得分 */
  partial: boolean;
  /** 标准答案展示文案（单选字母 / 多选字母串 / 填空答案） */
  correctAnswer: string;
}

/**
 * 单道客观题判分：
 * - single：全对得满分，否则 0
 * - multi：全对满分；错选（含任一错项）0；漏选（仅选对子集）得 `Math.floor(score / 2)`；未答 0
 * - fill：规范化后命中任一可接受答案得满分，否则 0
 */
export function gradeObjectiveQuestion(
  question: PaperQuestion,
  picked: string | null | undefined,
  answerKey?: string[],
): ObjectiveGrade {
  const maxScore = question.score;
  const empty: ObjectiveGrade = {
    score: 0,
    maxScore,
    correct: false,
    partial: false,
    correctAnswer: '',
  };

  if (question.type === 'single') {
    const official = officialChoiceAnswer(question, answerKey);
    const correct = picked != null && picked === official;
    return { score: correct ? maxScore : 0, maxScore, correct, partial: false, correctAnswer: official };
  }

  if (question.type === 'multi') {
    const official = officialMultiAnswer(question, answerKey);
    const normalized = normalizeMultiAnswer(picked);
    if (!normalized || !official) return { ...empty, correctAnswer: official };
    if (normalized === official) {
      return { score: maxScore, maxScore, correct: true, partial: false, correctAnswer: official };
    }
    const hasWrong = normalized.split('').some((ch) => !official.includes(ch));
    const isSubset = !hasWrong && normalized.length < official.length;
    if (isSubset) {
      const half = Math.floor(maxScore / 2);
      return { score: half, maxScore, correct: false, partial: half > 0, correctAnswer: official };
    }
    return { ...empty, correctAnswer: official };
  }

  if (question.type === 'fill') {
    const candidates = fillAnswerCandidates(question);
    const correct = isFillCorrect(question, picked);
    return {
      score: correct ? maxScore : 0,
      maxScore,
      correct,
      partial: false,
      correctAnswer: candidates[0] ?? String(question.answer ?? ''),
    };
  }

  return empty;
}

export function gradePaperExam(
  session: PaperExamSession,
  questions: PaperQuestion[],
  answerKey?: string[],
): PaperExamSession {
  let score = 0;
  let correctCount = 0;
  let partialCount = 0;
  for (const question of questions) {
    if (!isObjectiveQuestion(question)) continue;
    const grade = gradeObjectiveQuestion(question, session.answers[question.id], answerKey);
    score += grade.score;
    if (grade.correct) correctCount += 1;
    else if (grade.partial) partialCount += 1;
  }
  return {
    ...session,
    status: 'submitted',
    submittedAt: Date.now(),
    score,
    maxScore: questions.reduce((sum, question) => sum + question.score, 0),
    correctCount,
    partialCount,
    questionCount: questions.length,
  };
}

export function remainingMs(session: PaperExamSession, now = Date.now()): number {
  return Math.max(0, session.endsAt - now);
}

export function formatRemaining(ms: number): string {
  const total = Math.ceil(ms / 1000);
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}
