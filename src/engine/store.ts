import { createStore, get, set } from 'idb-keyval';
import type {
  AppData,
  DamageCause,
  DamagePrescription,
  MissedRubricItem,
  Question,
  SessionAnswer,
  SessionState,
  Settings,
  WrongEntry,
} from '../types';
import { DAY_MS, dateKey, uid } from '../lib/format.ts';
import { normalizeOnboarding } from '../lib/onboarding.ts';
import { normalizeCustomTheme } from '../lib/themeStudio.ts';
import { gradeFromResult, newCard, reviewCard } from './srs.ts';
import { attemptCoins, attemptXp } from './game.ts';

const DB_NAME = 'zhixing-db';
const STORE_NAME = 'kv';
const KEY = 'appdata';
const DATA_VERSION = 1;
const MAX_ATTEMPTS = 20_000;

/**
 * v0.9 战损处方：根据错因、耗时、得分给出 5 项中的一项处方。
 * - review: 需要复习，记忆消退（signal/sampling）
 * - targeted: 需要针对性训练，题目做错（core/model 且有误入选项）
 * - concept: 概念不清，核心错误（core）
 * - pattern: 题型模式不熟，需刷题（compute）
 * - speed: 速度/计算问题（compute/model，耗时超标）
 */
export function prescribeDamage(
  cause: DamageCause,
  result: Pick<SessionAnswer, 'elapsedMs' | 'score' | 'maxScore'>,
  _question: Pick<Question, 'type' | 'difficulty'>,
): DamagePrescription {
  if (cause === 'signal' || cause === 'sampling') return 'review';
  if (cause === 'compute') {
    if (result.elapsedMs > 180_000) return 'speed';
    return 'pattern';
  }
  if (cause === 'model') {
    if (result.elapsedMs > 180_000) return 'speed';
    return 'targeted';
  }
  // core: 判断是否概念完全不懂
  if (result.score != null && result.maxScore != null && result.maxScore > 0) {
    if (result.score / result.maxScore < 0.3) return 'concept';
  }
  return 'targeted';
}

const store = createStore(DB_NAME, STORE_NAME);

export const DEFAULT_SETTINGS: Settings = {
  dailyNew: 10,
  dailyReview: 40,
  theme: 'auto',
  fontSize: 'md',
  showTimer: true,
  autoNext: false,
  autoNextDelaySec: 1,
  /** v0.9: 默认选科为物化政 */
  selectedSubjects: ['physics', 'chemistry', 'politics'],
  examSubjects: ['chinese', 'math', 'english', 'physics', 'chemistry', 'politics'],
  examPreset: 'phys_chem_pol',
  workspaceMode: 'joint',
  audioPack: 'quiet',
  audioFadeIn: false,
  audioFadeOut: false,
  muted: false,
  observatoryWarp: {
    preset: 'screen_center',
    x: 0.5,
    y: 0.5,
    angle: 0,
    spin: 0,
  },
  entropyAlertThreshold: 0.6,
  examTargetLabel: '一诊',
  examTargetDate: '',
  showCountdown: true,
};

export function defaultData(now: number = Date.now()): AppData {
  return {
    version: DATA_VERSION,
    cards: {},
    attempts: [],
    favorites: [],
    wrong: {},
    dailyLog: {},
    settings: { ...DEFAULT_SETTINGS },
    session: null,
    userQuestions: [],
    missedRubrics: {},
    expeditionRun: null,
    expeditionHistory: [],
    createdAt: now,
    updatedAt: now,
  };
}

function migrate(raw: Partial<AppData>): AppData {
  const base = defaultData(raw.createdAt ?? Date.now());
  return {
    ...base,
    ...raw,
    version: DATA_VERSION,
    cards: raw.cards ?? {},
    attempts: raw.attempts ?? [],
    favorites: raw.favorites ?? [],
    wrong: raw.wrong ?? {},
    dailyLog: raw.dailyLog ?? {},
    settings: {
      ...DEFAULT_SETTINGS,
      ...(raw.settings ?? {}),
      observatoryWarp: {
        ...DEFAULT_SETTINGS.observatoryWarp!,
        ...(raw.settings?.observatoryWarp ?? {}),
      },
      ...(raw.settings?.customTheme
        ? { customTheme: normalizeCustomTheme(raw.settings.customTheme) }
        : {}),
      ...(raw.settings?.onboarding
        ? { onboarding: normalizeOnboarding(raw.settings.onboarding) }
        : {}),
    },
    session: raw.session ?? null,
    userQuestions: raw.userQuestions ?? [],
    missedRubrics: raw.missedRubrics ?? {},
    expeditionRun: raw.expeditionRun ?? null,
    expeditionHistory: raw.expeditionHistory ?? [],
    updatedAt: Date.now(),
  };
}

export async function loadData(): Promise<AppData> {
  try {
    const raw = await get<Partial<AppData>>(KEY, store);
    if (!raw || typeof raw !== 'object') return defaultData();
    return migrate(raw);
  } catch (err) {
    console.error('[知星] 读取本地进度失败，使用空数据', err);
    return defaultData();
  }
}

export async function saveData(data: AppData): Promise<void> {
  try {
    await set(KEY, { ...data, updatedAt: Date.now() }, store);
  } catch (err) {
    console.error('[知星] 保存进度失败', err);
  }
}

export interface AnswerOutcome {
  data: AppData;
  grade: number;
  xp: number;
  coins: number;
  isNewCard: boolean;
  removedFromWrong: boolean;
}

/** 纯函数：把一次作答写进学习记录，返回新数据和奖励信息 */
export function applyAnswer(
  data: AppData,
  question: Question,
  result: SessionAnswer,
  meta: { mode: string; sessionId: string },
  now: number = Date.now(),
): AnswerOutcome {
  const isNewCard = !data.cards[question.id];
  const grade = gradeFromResult(
    result.correct,
    result.elapsedMs,
    result.score,
    result.maxScore,
  );

  const prevCard = data.cards[question.id];
  let card = prevCard
    ? reviewCard(prevCard, grade, now)
    : reviewCard(newCard(question.id, now), grade, now);
  if (result.correct && result.recalledByMemory === true && prevCard) {
    // v0.9: 模型轨旧题若仅凭记忆记住选项，不虚涨 interval 与 ease，仅轻推 1 天重测
    card = {
      ...prevCard,
      due: now + DAY_MS,
      lastReview: now,
      lastGrade: grade,
    };
  }

  const cards = { ...data.cards, [question.id]: card };

  const attempts = [
    ...data.attempts,
    {
      id: uid(),
      qid: question.id,
      ts: now,
      correct: result.correct,
      errorCause: result.errorCause,
      score: result.score,
      maxScore: result.maxScore,
      grade,
      elapsedMs: result.elapsedMs,
      mode: meta.mode,
      sessionId: meta.sessionId,
      answer: result.answer,
      isOldRecheck: result.isOldRecheck,
      recalledByMemory: result.recalledByMemory,
      missedRubrics: result.missedRubrics,
      missedRubricTexts: result.missedRubricTexts,
    },
  ].slice(-MAX_ATTEMPTS);

  // v0.9: 沉淀大题漏采规范词库（data.missedRubrics）
  let missedRubrics: Record<string, MissedRubricItem> = data.missedRubrics ?? {};
  const rubricTextsToRecord: Array<{ text: string; score?: number }> = [];
  if (result.missedRubricTexts && result.missedRubricTexts.length > 0) {
    for (const text of result.missedRubricTexts) {
      if (text && text.trim()) rubricTextsToRecord.push({ text: text.trim() });
    }
  } else if (question.type === 'short' && result.missedRubrics && result.missedRubrics.length > 0) {
    for (const idx of result.missedRubrics) {
      const item = question.rubric[idx];
      if (item?.text) rubricTextsToRecord.push({ text: item.text, score: item.score });
    }
  }
  if (rubricTextsToRecord.length > 0) {
    missedRubrics = { ...missedRubrics };
    for (const r of rubricTextsToRecord) {
      const id = `${question.id}:${r.text}`;
      const existing = missedRubrics[id];
      missedRubrics[id] = {
        id,
        qid: question.id,
        subjectId: question.subjectId,
        kpIds: question.kpIds,
        text: r.text,
        score: r.score ?? existing?.score,
        missedCount: (existing?.missedCount ?? 0) + 1,
        lastMissedAt: now,
        resolved: false,
      };
    }
  }

  let wrong: Record<string, WrongEntry> = data.wrong;
  let removedFromWrong = false;
  if (!result.correct) {
    const prev = data.wrong[question.id];
    // v0.9: 战损归因 → 5 项处方映射
    const damageCause = result.errorCause ?? 'core';
    const prescription = prescribeDamage(damageCause, result, question);
    // v0.9: 漏采词库合并（去重排序）
    const missed = Array.from(
      new Set([...(prev?.missedRubrics ?? []), ...(result.missedRubrics ?? [])]),
    ).sort((a, b) => a - b);
    wrong = {
      ...data.wrong,
      [question.id]: {
        qid: question.id,
        count: (prev?.count ?? 0) + 1,
        lastAt: now,
        streak: 0,
        prescription,
        damageCause,
        missedRubrics: missed.length > 0 ? missed : undefined,
      },
    };
  } else if (data.wrong[question.id]) {
    const prev = data.wrong[question.id];
    const streak = prev.streak + 1;
    const next = { ...data.wrong };
    if (streak >= 2) {
      delete next[question.id];
      removedFromWrong = true;
    } else {
      next[question.id] = { ...prev, streak, lastAt: now };
    }
    wrong = next;
  }

  const key = dateKey(now);
  const daily = data.dailyLog[key] ?? { count: 0, correct: 0, ms: 0, newCount: 0 };
  const dailyLog = {
    ...data.dailyLog,
    [key]: {
      count: daily.count + 1,
      correct: daily.correct + (result.correct ? 1 : 0),
      ms: daily.ms + (result.elapsedMs || 0),
      newCount: daily.newCount + (isNewCard ? 1 : 0),
    },
  };

  return {
    data: {
      ...data,
      cards,
      attempts,
      wrong,
      dailyLog,
      missedRubrics,
      updatedAt: now,
    },
    grade,
    xp: attemptXp(result.correct, question.difficulty, grade),
    coins: attemptCoins(result.correct, question.difficulty),
    isNewCard,
    removedFromWrong,
  };
}

export function toggleMissedRubricResolved(data: AppData, id: string): AppData {
  const existing = data.missedRubrics?.[id];
  if (!existing) return data;
  return {
    ...data,
    missedRubrics: {
      ...(data.missedRubrics ?? {}),
      [id]: {
        ...existing,
        resolved: !existing.resolved,
      },
    },
    updatedAt: Date.now(),
  };
}

export async function recordAnswer(
  data: AppData,
  question: Question,
  result: SessionAnswer,
  meta: { mode: string; sessionId: string },
  now: number = Date.now(),
): Promise<AnswerOutcome> {
  const outcome = applyAnswer(data, question, result, meta, now);
  await saveData(outcome.data);
  return outcome;
}

export function setSession(data: AppData, session: SessionState | null): AppData {
  return { ...data, session, updatedAt: Date.now() };
}

export function toggleFavorite(data: AppData, qid: string): AppData {
  const has = data.favorites.includes(qid);
  return {
    ...data,
    favorites: has ? data.favorites.filter((id) => id !== qid) : [...data.favorites, qid],
    updatedAt: Date.now(),
  };
}

export function removeWrong(data: AppData, qid: string): AppData {
  if (!data.wrong[qid]) return data;
  const wrong = { ...data.wrong };
  delete wrong[qid];
  return { ...data, wrong, updatedAt: Date.now() };
}

export function clearWrong(data: AppData): AppData {
  return { ...data, wrong: {}, updatedAt: Date.now() };
}

export function updateSettings(data: AppData, patch: Partial<Settings>): AppData {
  return {
    ...data,
    settings: { ...data.settings, ...patch },
    updatedAt: Date.now(),
  };
}

export function resetProgress(data: AppData): AppData {
  return {
    ...data,
    cards: {},
    attempts: [],
    favorites: [],
    wrong: {},
    dailyLog: {},
    session: null,
    updatedAt: Date.now(),
  };
}

/* ---------------------------- 导入导出 ---------------------------- */

export function exportJson(data: AppData): string {
  return JSON.stringify(
    {
      app: 'zhixing',
      version: DATA_VERSION,
      exportedAt: new Date().toISOString(),
      data,
    },
    null,
    2,
  );
}

function isObj(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

export function importJson(text: string): AppData {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error('不是合法的 JSON 文件');
  }
  if (!isObj(parsed)) throw new Error('文件结构不正确');
  const payload = isObj(parsed.data) ? parsed.data : parsed;
  if (!isObj(payload)) throw new Error('文件里没有学习记录');
  if (!isObj(payload.cards) && !Array.isArray(payload.attempts)) {
    throw new Error('这不像知星的进度文件');
  }
  return migrate(payload as Partial<AppData>);
}
