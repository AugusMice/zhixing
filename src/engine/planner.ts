import type {
  AppData,
  CardState,
  KnowledgePoint,
  KpStat,
  Question,
  SessionConfig,
  SessionMode,
  Settings,
  WrongEntry,
} from '../types';
import { dateKey, shuffle } from '../lib/format.ts';
import { isDue } from './srs.ts';
import type { KpMemoryStat } from './kpMemory';

export interface PlanContext {
  questions: Question[];
  questionsById: Map<string, Question>;
  kps: KnowledgePoint[];
  kpsById: Map<string, KnowledgePoint>;
  questionCountByKp: Map<string, number>;
  cards: Record<string, CardState>;
  kpStats: Map<string, KpStat>;
  settings: Settings;
  now: number;
  /** v0.9: 记忆轨统计，供双轨抽题使用 */
  memoryStats?: Map<string, KpMemoryStat>;
}

/** v0.9: 从设置中解析已启用的选科集合，undefined/空 = 全科 */
export function getSelectedSubjects(settings: Settings): Set<string> | null {
  const sel = settings.selectedSubjects;
  if (!sel || sel.length === 0) return null;
  return new Set(sel);
}

/** v0.9: 判断题目是否在选科范围内 */
export function isInSelectedSubjects(q: Question, selectedSubjects: Set<string> | null): boolean {
  if (!selectedSubjects) return true;
  return selectedSubjects.has(q.subjectId);
}

/** v0.9: 判断题目是否属于记忆轨（古诗文背默/字词或一星概念记忆题） */
export function isMemoryTrackQuestion(q: Question): boolean {
  if (q.textId != null || q.recite != null) return true;
  if (q.difficulty === 1 && (q.subjectId === 'chinese' || q.subjectId === 'english' || q.subjectId === 'politics')) {
    return true;
  }
  return false;
}

/** v0.9: 判断题目是否为模型轨旧档重测（已做过且非记忆轨） */
export function isOldRecheckQuestion(q: Question, cards: Record<string, CardState>): boolean {
  return Boolean(cards[q.id]) && !isMemoryTrackQuestion(q);
}

/** 题目关联知识点的平均掌握度；没接触过的点按 0.3 处理，优先介绍 */
function weaknessOf(q: Question, ctx: PlanContext): number {
  if (q.kpIds.length === 0) return 0.5;
  let sum = 0;
  for (const kpId of q.kpIds) sum += ctx.kpStats.get(kpId)?.mastery ?? 0.3;
  return sum / q.kpIds.length;
}

function byWeakness(a: Question, b: Question, ctx: PlanContext): number {
  return weaknessOf(a, ctx) - weaknessOf(b, ctx) || a.difficulty - b.difficulty || a.id.localeCompare(b.id);
}

/** 前置知识点有题且尚未达到 0.4 掌握度时，暂不介绍后继知识点 */
export function isKpUnlocked(kpId: string, ctx: PlanContext): boolean {
  const kp = ctx.kpsById.get(kpId);
  if (!kp) return false;
  for (const parentId of kp.parents ?? []) {
    // 前置点本身没有题，永远无法被评估，不能拿它卡住后继
    if ((ctx.questionCountByKp.get(parentId) ?? 0) === 0) continue;
    const st = ctx.kpStats.get(parentId);
    if (!st || st.attempts === 0) return false;
    if ((st.mastery ?? 0) < 0.4) return false;
  }
  return true;
}

/** v0.9: 判断知识点是否需要由记忆轨（遗忘曲线）召回复习 */
function isMemoryDue(kpId: string, ctx: PlanContext): boolean {
  if (!ctx.memoryStats) return false;
  const stat = ctx.memoryStats.get(kpId);
  if (!stat || stat.dueAt == null) return false;
  return stat.dueAt <= ctx.now;
}

export function dueQuestions(ctx: PlanContext, selectedSubjects: Set<string> | null = null): Question[] {
  return ctx.questions
    .filter((q) => {
      if (!isInSelectedSubjects(q, selectedSubjects)) return false;
      const c = ctx.cards[q.id];
      return c != null && isDue(c, ctx.now);
    })
    .sort((a, b) => {
      const ca = ctx.cards[a.id];
      const cb = ctx.cards[b.id];
      return (ca?.due ?? 0) - (cb?.due ?? 0) || a.id.localeCompare(b.id);
    });
}

export function freshQuestions(
  ctx: PlanContext,
  opts: { subjectId?: string; kpId?: string; gate?: boolean; selectedSubjects?: Set<string> | null } = {},
): Question[] {
  const { subjectId, kpId, gate = true, selectedSubjects = null } = opts;
  return ctx.questions
    .filter((q) => {
      if (ctx.cards[q.id]) return false;
      if (!isInSelectedSubjects(q, selectedSubjects)) return false;
      if (subjectId && q.subjectId !== subjectId) return false;
      if (kpId && !q.kpIds.includes(kpId)) return false;
      if (gate && !q.kpIds.every((k) => isKpUnlocked(k, ctx))) return false;
      return true;
    })
    .sort((a, b) => byWeakness(a, b, ctx));
}

/** 按科目轮转，避免一次学习全是同一科 */
export function interleaveBySubject(questions: Question[]): Question[] {
  const groups = new Map<string, Question[]>();
  for (const q of questions) {
    const arr = groups.get(q.subjectId) ?? [];
    arr.push(q);
    groups.set(q.subjectId, arr);
  }
  const out: Question[] = [];
  let added = true;
  while (added) {
    added = false;
    for (const group of groups.values()) {
      const next = group.shift();
      if (next) {
        out.push(next);
        added = true;
      }
    }
  }
  return out;
}

export interface DailyPlan {
  due: Question[];
  fresh: Question[];
  dueTotal: number;
  newTotal: number;
  /** v0.9: 由记忆轨（遗忘曲线）召回的题目，标记 recalledByMemory */
  memoryRecall: Question[];
}

export function planDaily(ctx: PlanContext): DailyPlan {
  const selectedSubjects = getSelectedSubjects(ctx.settings);
  const allDue = dueQuestions(ctx, selectedSubjects);
  const due = allDue.slice(0, Math.max(0, ctx.settings.dailyReview));

  const introducedToday = Object.values(ctx.cards).filter(
    (c) => dateKey(c.introducedAt) === dateKey(ctx.now),
  ).length;
  const newSlots = Math.max(0, ctx.settings.dailyNew - introducedToday);
  const gated = interleaveBySubject(freshQuestions(ctx, { selectedSubjects }));
  // 前置未达标的知识点默认不进每日计划；只有在「解锁的题不够今天的量」时才兜底补，
  // 否则整套题库会让每日新题卡死在少数根节点上。
  let allFresh = gated;
  if (gated.length < newSlots) {
    const taken = new Set(gated.map((q) => q.id));
    const extra = interleaveBySubject(freshQuestions(ctx, { gate: false, selectedSubjects })).filter(
      (q) => !taken.has(q.id),
    );
    allFresh = [...gated, ...extra];
  }
  const fresh = allFresh.slice(0, newSlots);

  // v0.9: 记忆轨召回 —— 找出记忆到期但尚未在 due 队列中的题目
  const dueIds = new Set(due.map((q) => q.id));
  const memoryRecall = ctx.memoryStats
    ? ctx.questions.filter((q) => {
        if (dueIds.has(q.id)) return false;
        if (!isInSelectedSubjects(q, selectedSubjects)) return false;
        // 该题至少被接触过（有卡片）
        if (!ctx.cards[q.id]) return false;
        // 该题关联的知识点是否有记忆召回需求
        return q.kpIds.some((kpId) => isMemoryDue(kpId, ctx));
      })
    : [];

  return { due, fresh, dueTotal: allDue.length, newTotal: allFresh.length, memoryRecall };
}

/** 到期优先，其余按薄弱程度排序 */
function orderDueFirst(pool: Question[], ctx: PlanContext): Question[] {
  const due: Question[] = [];
  const rest: Question[] = [];
  for (const q of pool) {
    const c = ctx.cards[q.id];
    if (c && isDue(c, ctx.now)) due.push(q);
    else rest.push(q);
  }
  due.sort((a, b) => (ctx.cards[a.id]?.due ?? 0) - (ctx.cards[b.id]?.due ?? 0));
  rest.sort((a, b) => byWeakness(a, b, ctx));
  return [...due, ...rest];
}

export function pickForSubject(subjectId: string, count: number, ctx: PlanContext): Question[] {
  return orderDueFirst(
    ctx.questions.filter((q) => q.subjectId === subjectId),
    ctx,
  ).slice(0, Math.max(0, count));
}

export function pickForKp(kpId: string, count: number, ctx: PlanContext): Question[] {
  return orderDueFirst(
    ctx.questions.filter((q) => q.kpIds.includes(kpId)),
    ctx,
  ).slice(0, Math.max(0, count));
}

export function pickWrong(
  wrong: Record<string, WrongEntry>,
  count: number,
  ctx: PlanContext,
): Question[] {
  return Object.values(wrong)
    .filter((w) => w.streak < 2)
    .sort((a, b) => a.lastAt - b.lastAt)
    .map((w) => ctx.questionsById.get(w.qid))
    .filter((q): q is Question => q != null)
    .slice(0, Math.max(0, count));
}

export function pickFavorites(favorites: string[], count: number, ctx: PlanContext): Question[] {
  return shuffle(
    favorites.map((id) => ctx.questionsById.get(id)).filter((q): q is Question => q != null),
  ).slice(0, Math.max(0, count));
}

export function pickRandom(subjectIds: string[], count: number, ctx: PlanContext): Question[] {
  const selectedSubjects = getSelectedSubjects(ctx.settings);
  const set = new Set(subjectIds);
  const pool = ctx.questions.filter((q) => {
    if (!isInSelectedSubjects(q, selectedSubjects)) return false;
    return set.size === 0 || set.has(q.subjectId);
  });
  return shuffle(pool).slice(0, Math.max(0, count));
}

/** 组卷：各科轮流取题，尽量覆盖不同知识点 */
export function pickExam(subjectIds: string[], count: number, ctx: PlanContext): Question[] {
  const selectedSubjects = getSelectedSubjects(ctx.settings);
  const baseIds =
    subjectIds.length > 0
      ? subjectIds
      : Array.from(new Set(ctx.questions.map((q) => q.subjectId)));
  // v0.9: 若指定了 selectedSubjects，优先只在选科内组卷；若无可用题则回退全科
  const ids = selectedSubjects
    ? baseIds.filter((id) => selectedSubjects.has(id))
    : baseIds;
  const finalIds = ids.length > 0 ? ids : baseIds;
  const groups = finalIds.map((id) => shuffle(ctx.questions.filter((q) => q.subjectId === id)));
  const out: Question[] = [];
  let guard = 0;
  while (out.length < count && groups.some((g) => g.length > 0) && guard++ < count * 10) {
    for (const group of groups) {
      if (out.length >= count) break;
      const next = group.shift();
      if (next) out.push(next);
    }
  }
  return out;
}

export interface BuiltSession {
  questions: Question[];
  config: SessionConfig;
  /** v0.9: 记忆轨召回题目的 id 集合，用于在作答时标记 recalledByMemory */
  memoryRecallIds?: Set<string>;
}

/** 把「模式 + 配置」翻译成实际题目队列；没有可用题目时返回 null */
export function buildSession(
  mode: SessionMode,
  config: SessionConfig,
  ctx: PlanContext,
  data: Pick<AppData, 'wrong' | 'favorites'>,
): BuiltSession | null {
  let questions: Question[] = [];
  let memoryRecallIds: Set<string> | undefined;
  switch (mode) {
    case 'daily': {
      const plan = planDaily(ctx);
      // v0.9: 双轨合并 —— 记忆轨题目插在普通 due 题之后、新题之前
      questions = [...plan.due, ...plan.memoryRecall, ...plan.fresh];
      if (plan.memoryRecall.length > 0) {
        memoryRecallIds = new Set(plan.memoryRecall.map((q) => q.id));
      }
      break;
    }
    case 'subject':
      questions = config.subjectId ? pickForSubject(config.subjectId, config.count, ctx) : [];
      break;
    case 'kp':
      questions = config.kpId ? pickForKp(config.kpId, config.count, ctx) : [];
      break;
    case 'wrong':
      questions = pickWrong(data.wrong, config.count, ctx);
      break;
    case 'favorite':
      questions = pickFavorites(data.favorites, config.count, ctx);
      break;
    case 'random':
      questions = pickRandom(config.subjectIds ?? [], config.count, ctx);
      break;
    case 'exam':
      questions = pickExam(config.subjectIds ?? [], config.count, ctx);
      break;
  }
  if (questions.length === 0) return null;
  return {
    questions,
    config: { ...config, count: questions.length },
    memoryRecallIds,
  };
}
