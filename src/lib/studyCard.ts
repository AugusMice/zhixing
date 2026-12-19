/* ============================================================
 * 知星 · 微讲义（StudyCard）纯逻辑
 * 这里不依赖 Vite / DOM：content/index.ts 用它做容错解析，
 * 单测也可以直接 import 这个 .ts 文件。
 * ============================================================ */
import type {
  KnowledgePoint,
  KpStat,
  StudyCard,
  StudyConfusion,
  StudyFormula,
  StudyLink,
} from '../types';

export const STUDY_CARD_KINDS = ['concept', 'math_physics', 'chemistry'] as const;

export type StudyCardKind = (typeof STUDY_CARD_KINDS)[number];

const isObj = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

/** 非空字符串才保留，首尾空白清掉；其它类型一律丢弃 */
const str = (v: unknown): string | undefined => {
  if (typeof v !== 'string') return undefined;
  const s = v.trim();
  return s.length > 0 ? s : undefined;
};

function strList(v: unknown): string[] | undefined {
  if (!Array.isArray(v)) return undefined;
  const out: string[] = [];
  for (const item of v) {
    const s = str(item);
    if (s) out.push(s);
  }
  return out.length > 0 ? out : undefined;
}

function parseConfusions(v: unknown): StudyConfusion[] | undefined {
  if (!Array.isArray(v)) return undefined;
  const out: StudyConfusion[] = [];
  for (const item of v) {
    if (!isObj(item)) continue;
    const a = str(item.a);
    const b = str(item.b);
    const diff = str(item.diff);
    if (!a || !b || !diff) continue;
    out.push({ a, b, diff });
  }
  return out.length > 0 ? out : undefined;
}

function parseFormulas(v: unknown): StudyFormula[] | undefined {
  if (!Array.isArray(v)) return undefined;
  const out: StudyFormula[] = [];
  for (const item of v) {
    if (!isObj(item)) continue;
    const expr = str(item.expr);
    const condition = str(item.condition);
    if (!expr || !condition) continue;
    const pitfall = str(item.pitfall);
    out.push(pitfall ? { expr, condition, pitfall } : { expr, condition });
  }
  return out.length > 0 ? out : undefined;
}

function parseLinks(v: unknown): StudyLink[] | undefined {
  if (!Array.isArray(v)) return undefined;
  const out: StudyLink[] = [];
  for (const item of v) {
    if (!isObj(item)) continue;
    const label = str(item.label);
    const why = str(item.why);
    if (!label || !why) continue;
    const targetKpId = str(item.targetKpId);
    out.push(targetKpId ? { targetKpId, label, why } : { label, why });
  }
  return out.length > 0 ? out : undefined;
}

/**
 * 把知识点 JSON 里的 studyCard 原始值解析成 StudyCard。
 * 容错策略：非法子项直接丢弃，不因为一个坏字段丢掉整张卡；
 * 整张卡没有任何可展示内容（本质/公式/步骤/易混/陷阱/脉络/口诀都为空）时返回 undefined。
 */
export function parseStudyCard(raw: unknown): StudyCard | undefined {
  if (!isObj(raw)) return undefined;

  const essence = str(raw.essence) ?? '';
  const formulas = parseFormulas(raw.formulas);
  const steps = strList(raw.steps);
  const calcTraps = strList(raw.calcTraps);
  const confusions = parseConfusions(raw.confusions);
  const traps = strList(raw.traps);
  const links = parseLinks(raw.links);
  const microTip = str(raw.microTip);

  const hasContent =
    essence.length > 0 ||
    !!formulas ||
    !!steps ||
    !!calcTraps ||
    !!confusions ||
    !!traps ||
    !!links ||
    !!microTip;
  if (!hasContent) return undefined;

  const rawKind = raw.kind;
  const kind: StudyCardKind =
    typeof rawKind === 'string' && (STUDY_CARD_KINDS as readonly string[]).includes(rawKind)
      ? (rawKind as StudyCardKind)
      : formulas || steps || calcTraps
        ? 'math_physics'
        : 'concept';

  return {
    kind,
    essence,
    confusions,
    traps,
    links,
    formulas,
    steps,
    calcTraps,
    microTip,
  };
}

export interface StudyIntroContext {
  /** 当前题目关联的知识点，按关联顺序传入 */
  kps: readonly KnowledgePoint[];
  /** 知识点练习统计（Map 或带 get 的只读映射） */
  kpStats: { get(id: string): Pick<KpStat, 'attempts'> | undefined };
  /** 答题卡记录：questionId -> 任意记录（只判断是否答过） */
  cards: Record<string, unknown>;
  questionId: string;
  /** 本次 session 已经展示过前置微讲义的知识点 id */
  shownKpIds: ReadonlySet<string>;
}

/**
 * 选出当前题应该先学的「前置微讲义」知识点：
 * - 取题目关联知识点中第一个带 studyCard 的；
 * - 本 session 已经展示过该点则跳过；
 * - 用户还没练过该点（无统计 / attempts === 0）或这道题还没答过 → 值得先学；
 * - 已经练过该点且这道题也答过 → 返回 undefined（旧题不打断、不重复讲）。
 */
export function pickStudyIntroKp(ctx: StudyIntroContext): KnowledgePoint | undefined {
  const { kps, kpStats, cards, questionId, shownKpIds } = ctx;
  const questionSeen = Object.prototype.hasOwnProperty.call(cards, questionId);
  for (const kp of kps) {
    if (!kp.studyCard) continue;
    if (shownKpIds.has(kp.id)) continue;
    const attempts = kpStats.get(kp.id)?.attempts ?? 0;
    if (attempts === 0 || !questionSeen) return kp;
  }
  return undefined;
}
