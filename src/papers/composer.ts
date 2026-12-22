import {
  getAllPaperQuestions,
  inferQuestionTier,
  isRecentPaper,
  isSkeletonPaperQuestion,
  type Paper,
  type PaperQuestion,
  type PaperQuestionEntry,
  type PaperSection,
  type QuestionTier,
} from './index.ts';

/** 组卷池只接受可自动判分的客观题（单选 / 多选 / 填空） */
export const COMPOSER_TYPES = ['single', 'multi', 'fill'] as const;
export const COMPOSER_TIERS: QuestionTier[] = ['basic', 'standard', 'finale'];

export const COMPOSER_DEFAULT_COUNT = 10;
export const COMPOSER_MIN_COUNT = 1;
export const COMPOSER_MAX_COUNT = 30;
export const COMPOSER_DEFAULT_DURATION = 25;

/** 组卷条件（/papers 真题中心「按标签随机组卷」表单） */
export interface ComposeCriteria {
  subjectIds?: string[];
  types?: string[];
  tiers?: QuestionTier[];
  regions?: string[];
  kpIds?: string[];
  tags?: string[];
  /** 近两年（refYear-1 / refYear）优先，不足时自动用旧题补位；默认 true */
  preferRecentYears?: boolean;
  /** 重庆卷 / 重庆一诊优先排序；默认 true */
  preferChongqing?: boolean;
  count?: number;
  durationMinutes?: number;
  title?: string;
  /** 随机种子；同 criteria + 同 seed 得到同一张卷（便于测试与复现） */
  seed?: string;
  /** 近两年参照年，默认 2026（即 2025/2026 为近两年） */
  refYear?: number;
}

export interface NormalizedCriteria {
  subjectIds: string[];
  types: string[];
  tiers: QuestionTier[];
  regions: string[];
  kpIds: string[];
  tags: string[];
  preferRecentYears: boolean;
  preferChongqing: boolean;
  count: number;
  durationMinutes: number;
  title: string;
  seed: string;
  refYear: number;
}

export interface ComposePreview {
  /** 满足全部硬性筛选条件的客观题总数 */
  totalMatched: number;
  /** 其中近两年题数 */
  recentMatched: number;
  /** 其中旧题（需要补位）数 */
  olderMatched: number;
  /** 预计入选的近两年题数 */
  recentCount: number;
  /** 预计入选的旧题补位数 */
  fallbackCount: number;
  /** 预计实际入选题数（= min(requestedCount, totalMatched)） */
  totalCount: number;
  requestedCount: number;
  /** 题量不足时缺少的题数（0 表示满足） */
  shortfall: number;
}

export interface ComposeResult {
  paper: Paper;
  questions: PaperQuestion[];
  recentCount: number;
  fallbackCount: number;
  totalCount: number;
  requestedCount: number;
  shortfall: number;
  criteria: NormalizedCriteria;
  seed: string;
}

export interface ComposerPreset {
  id: string;
  name: string;
  hint: string;
  criteria: ComposeCriteria;
}

/** 真题中心一键预设：按现有真题库的学科/档位分布设计 */
export const COMPOSER_PRESETS: ComposerPreset[] = [
  {
    id: 'chongqing-science-quick',
    name: '重庆物化政 · 选填速刷',
    hint: '物理 / 化学 / 政治单选，近两年重庆卷优先，12 题 · 25 分钟',
    criteria: {
      subjectIds: ['physics', 'chemistry', 'politics'],
      types: ['single'],
      count: 12,
      durationMinutes: 25,
      preferRecentYears: true,
      preferChongqing: true,
    },
  },
  {
    id: 'math-choice-foundation',
    name: '数学选填 · 基础稳分',
    hint: '数学单选 + 填空，基础与中档，10 题 · 25 分钟',
    criteria: {
      subjectIds: ['math'],
      types: ['single', 'fill'],
      tiers: ['basic', 'standard'],
      count: 10,
      durationMinutes: 25,
      preferRecentYears: true,
      preferChongqing: true,
    },
  },
  {
    id: 'physics-chemistry-standard',
    name: '物理化学 · 中档稳分练',
    hint: '物理 + 化学单选，近两年优先、旧题自动补位，10 题 · 25 分钟',
    criteria: {
      subjectIds: ['physics', 'chemistry'],
      types: ['single'],
      tiers: ['basic', 'standard'],
      count: 10,
      durationMinutes: 25,
      preferRecentYears: true,
      preferChongqing: true,
    },
  },
  {
    id: 'politics-concept',
    name: '政治 · 高频概念精练',
    hint: '政治单选 10 题 · 15 分钟',
    criteria: {
      subjectIds: ['politics'],
      types: ['single'],
      tiers: ['basic', 'standard'],
      count: 10,
      durationMinutes: 15,
      preferRecentYears: true,
      preferChongqing: true,
    },
  },
  {
    id: 'chemistry-finale',
    name: '化学 · 压轴冲刺',
    hint: '化学高难单选（压轴档）6 题 · 20 分钟',
    criteria: {
      subjectIds: ['chemistry'],
      types: ['single'],
      tiers: ['finale'],
      count: 6,
      durationMinutes: 20,
      preferRecentYears: true,
      preferChongqing: true,
    },
  },
];

function uniqueStrings(values: string[] | undefined): string[] {
  return [...new Set((values ?? []).map((value) => String(value).trim()).filter(Boolean))];
}

function clampInt(value: number | undefined, fallback: number, min: number, max: number): number {
  const raw = typeof value === 'number' && Number.isFinite(value) ? Math.round(value) : fallback;
  return Math.min(max, Math.max(min, raw));
}

export function normalizeCriteria(criteria: ComposeCriteria = {}): NormalizedCriteria {
  const tiers = (criteria.tiers ?? []).filter((tier): tier is QuestionTier =>
    (COMPOSER_TIERS as string[]).includes(tier),
  );
  return {
    subjectIds: uniqueStrings(criteria.subjectIds),
    types: uniqueStrings(criteria.types).filter((type) => (COMPOSER_TYPES as readonly string[]).includes(type)),
    tiers: [...new Set(tiers)],
    regions: uniqueStrings(criteria.regions),
    kpIds: uniqueStrings(criteria.kpIds),
    tags: uniqueStrings(criteria.tags),
    preferRecentYears: criteria.preferRecentYears !== false,
    preferChongqing: criteria.preferChongqing !== false,
    count: clampInt(criteria.count, COMPOSER_DEFAULT_COUNT, COMPOSER_MIN_COUNT, COMPOSER_MAX_COUNT),
    durationMinutes: clampInt(
      criteria.durationMinutes,
      COMPOSER_DEFAULT_DURATION,
      5,
      120,
    ),
    title: (criteria.title ?? '').trim(),
    seed: (criteria.seed ?? '').trim(),
    refYear: clampInt(criteria.refYear, 2026, 2000, 2100),
  };
}

/* ---------------------------- 随机与排序 ---------------------------- */

function hashString(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function hashHex(input: string): string {
  return hashString(input).toString(16).padStart(8, '0');
}

/** mulberry32：小而稳定的确定性伪随机数生成器 */
function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffleInPlace<T>(items: T[], rng: () => number): T[] {
  for (let i = items.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
}

/** 重庆优先：0 = 重庆卷 / 重庆一诊；1 = 全国卷；2 = 其他省卷 */
export function regionPriority(paper: Pick<Paper, 'region' | 'title'>): number {
  const label = `${paper.region ?? ''} ${paper.title ?? ''}`;
  if (label.includes('重庆')) return 0;
  if (label.includes('全国')) return 1;
  return 2;
}

/**
 * 试卷排序权重（越小越靠前），供专项快刷与组卷复用：
 * - 近两年优先：近两年（>= refYear-1）桶为 0，其余为 100
 * - 重庆与全国 II 卷优先：重庆 0、全国 II 9.5、其他全国 10、其他省 20
 * - 同档内年份越新权重越小（步长 0.01，不会跨桶溢出）
 */
export function paperSortWeight(
  paper: Pick<Paper, 'year' | 'region' | 'title' | 'examTier'>,
  opts: { preferRecent?: boolean; preferChongqing?: boolean; refYear?: number } = {},
): number {
  const preferRecent = opts.preferRecent !== false;
  const preferChongqing = opts.preferChongqing !== false;
  const refYear = opts.refYear ?? 2026;
  const recentBucket = preferRecent ? (isRecentPaper(paper, refYear) ? 0 : 100) : 0;
  const regionBucket = preferChongqing ? regionPriority(paper) * 10 : 0;
  const tierBonus = preferChongqing && paper.examTier === 'gaokao-national-2' ? -0.5 : 0;
  const yearBonus = preferRecent ? Math.max(0, refYear - (paper.year ?? 0)) * 0.01 : 0;
  return recentBucket + regionBucket + tierBonus + yearBonus;
}

/* ------------------------------ 筛选 ------------------------------ */

function matchesCriteria(entry: PaperQuestionEntry, criteria: NormalizedCriteria): boolean {
  const { paper, question } = entry;
  // 骨架卷 / 骨架题（整页图片抓取、待人工核验）一律不进入组卷池
  if (isSkeletonPaperQuestion(question, paper) || paper.reviewStatus === 'needs-review') return false;
  if (!(COMPOSER_TYPES as readonly string[]).includes(question.type)) return false;
  if (criteria.subjectIds.length > 0 && !criteria.subjectIds.includes(paper.subjectId)) return false;
  if (criteria.types.length > 0 && !criteria.types.includes(question.type)) return false;
  if (criteria.tiers.length > 0 && !criteria.tiers.includes(inferQuestionTier(question))) return false;
  if (criteria.regions.length > 0) {
    const label = `${paper.region ?? ''} ${paper.title ?? ''}`;
    if (!criteria.regions.some((region) => label.includes(region))) return false;
  }
  if (criteria.kpIds.length > 0 && !question.kpIds.some((kpId) => criteria.kpIds.includes(kpId))) return false;
  if (criteria.tags.length > 0) {
    const allTags = [...(question.tags ?? []), ...(paper.paperTags ?? [])];
    if (!criteria.tags.some((tag) => allTags.includes(tag))) return false;
  }
  return true;
}

/** 满足筛选条件的全库客观题（仅内置整卷） */
export function matchComposeEntries(
  criteria: ComposeCriteria = {},
  entries: PaperQuestionEntry[] = getAllPaperQuestions(),
): PaperQuestionEntry[] {
  const normalized = normalizeCriteria(criteria);
  return entries.filter((entry) => matchesCriteria(entry, normalized));
}

interface Selection {
  selected: PaperQuestionEntry[];
  recentCount: number;
  fallbackCount: number;
  matched: PaperQuestionEntry[];
  recentMatched: number;
  olderMatched: number;
  requestedCount: number;
  shortfall: number;
  criteria: NormalizedCriteria;
}

function selectEntries(criteriaInput: ComposeCriteria, entries: PaperQuestionEntry[]): Selection {
  const criteria = normalizeCriteria(criteriaInput);
  const matched = entries.filter((entry) => matchesCriteria(entry, criteria));
  const recent = matched.filter((entry) => isRecentPaper(entry.paper, criteria.refYear));
  const older = matched.filter((entry) => !isRecentPaper(entry.paper, criteria.refYear));

  const seedBase = `${JSON.stringify(criteria)}|${criteria.seed}`;
  const rng = mulberry32(hashString(seedBase));

  // 近两年池：重庆优先（可关闭），同优先级内随机
  const recentPool = shuffleInPlace([...recent], rng).sort((a, b) =>
    criteria.preferChongqing ? regionPriority(a.paper) - regionPriority(b.paper) : 0,
  );

  // 旧题池：年份新的在前，同一年内重庆优先（可关闭），同优先级内随机
  const olderPool = shuffleInPlace([...older], rng).sort((a, b) => {
    if (b.paper.year !== a.paper.year) return b.paper.year - a.paper.year;
    return criteria.preferChongqing ? regionPriority(a.paper) - regionPriority(b.paper) : 0;
  });

  let pool: PaperQuestionEntry[];
  if (criteria.preferRecentYears) {
    pool = [...recentPool, ...olderPool];
  } else {
    // 关闭「近两年优先」：新旧题同池随机，仅保留可选的重庆优先，不再按年份排序
    pool = shuffleInPlace([...matched], rng);
    if (criteria.preferChongqing) {
      pool.sort((a, b) => regionPriority(a.paper) - regionPriority(b.paper));
    }
  }

  const selected = pool.slice(0, criteria.count);
  const recentCount = selected.filter((entry) => isRecentPaper(entry.paper, criteria.refYear)).length;

  return {
    selected,
    recentCount,
    fallbackCount: selected.length - recentCount,
    matched,
    recentMatched: recent.length,
    olderMatched: older.length,
    requestedCount: criteria.count,
    shortfall: Math.max(0, criteria.count - selected.length),
    criteria,
  };
}

/** 实时预览：只算数量，不生成卷子（组卷面板每次改条件调用） */
export function previewCompose(
  criteria: ComposeCriteria = {},
  entries: PaperQuestionEntry[] = getAllPaperQuestions(),
): ComposePreview {
  const selection = selectEntries(criteria, entries);
  return {
    totalMatched: selection.matched.length,
    recentMatched: selection.recentMatched,
    olderMatched: selection.olderMatched,
    recentCount: selection.recentCount,
    fallbackCount: selection.fallbackCount,
    totalCount: selection.selected.length,
    requestedCount: selection.requestedCount,
    shortfall: selection.shortfall,
  };
}

const SUBJECT_NAME_FALLBACK: Record<string, string> = {
  math: '数学',
  physics: '物理',
  chemistry: '化学',
  politics: '政治',
  chinese: '语文',
  english: '英语',
  biology: '生物',
  history: '历史',
  geography: '地理',
};

function subjectNameOf(subjectId: string, entries: PaperQuestionEntry[]): string {
  const hit = entries.find((entry) => entry.paper.subjectId === subjectId);
  return hit?.paper.subjectName || SUBJECT_NAME_FALLBACK[subjectId] || subjectId;
}

/**
 * 按标签随机组卷：近两年优先 + 旧题自动补位 + 重庆卷优先。
 * - 选择顺序：近两年池（重庆优先、随机）→ 旧题池（年份新→旧、同一年重庆优先、随机）
 * - 题目 id 复用原题 id，使作答记录仍落到原题；题目 paperId 指向定制卷 id
 * - 同 criteria + 同 seed 得到同一张卷（id 由 criteria 哈希决定）
 */
export function composePaperByTags(
  criteriaInput: ComposeCriteria = {},
  entries: PaperQuestionEntry[] = getAllPaperQuestions(),
): ComposeResult {
  const selection = selectEntries(criteriaInput, entries);
  const { criteria, selected, recentCount, fallbackCount } = selection;
  const seedKey = `${JSON.stringify(criteria)}|${criteria.seed}`;
  const paperId = `custom-${hashHex(seedKey)}`;

  const subjectOrder: string[] = [];
  for (const entry of selected) {
    if (!subjectOrder.includes(entry.paper.subjectId)) subjectOrder.push(entry.paper.subjectId);
  }
  if (criteria.subjectIds.length > 0) {
    subjectOrder.sort((a, b) => criteria.subjectIds.indexOf(a) - criteria.subjectIds.indexOf(b));
  }

  const sections: PaperSection[] = [];
  const questions: PaperQuestion[] = [];
  for (const subjectId of subjectOrder) {
    const group = selected.filter((entry) => entry.paper.subjectId === subjectId);
    const name = subjectNameOf(subjectId, entries);
    const sectionTitle = `${name} · 客观题`;
    const sectionId = `${subjectId}-composed`;
    sections.push({
      id: sectionId,
      title: sectionTitle,
      hint: `${group.length} 题 · ${group.reduce((sum, entry) => sum + entry.question.score, 0)} 分`,
      score: group.reduce((sum, entry) => sum + entry.question.score, 0),
      questionIds: group.map((entry) => entry.question.id),
    });
    for (const entry of group) {
      const index = questions.length;
      questions.push({
        ...entry.question,
        paperId,
        number: index + 1,
        section: sectionTitle,
        tier: inferQuestionTier(entry.question),
      });
    }
  }

  const totalScore = questions.reduce((sum, question) => sum + question.score, 0);
  const subjectNames = subjectOrder.map((subjectId) => subjectNameOf(subjectId, entries));
  const subjectLabel = subjectNames.join('·') || '综合';
  const defaultTitle = `${subjectLabel} 智能组卷 · ${questions.length} 题`;
  const paperTags = [
    ...new Set(selected.flatMap((entry) => entry.question.tags ?? [])),
  ].slice(0, 8);

  const paper: Paper = {
    id: paperId,
    title: criteria.title || defaultTitle,
    shortTitle: `组卷 · ${questions.length} 题`,
    subjectId: subjectOrder[0] ?? criteria.subjectIds[0] ?? 'math',
    subjectName: subjectOrder.length > 1 ? `${subjectLabel} 综合` : subjectLabel,
    region: '智能组卷',
    year: criteria.refYear,
    score: totalScore,
    durationMinutes: criteria.durationMinutes,
    examTier: 'custom',
    paperTags,
    assetBase: '',
    source: {
      publisher: '知星智能组卷',
      type: 'composed',
      note: `按标签随机组卷：近两年 ${recentCount} 题${fallbackCount > 0 ? ` + 旧题补位 ${fallbackCount} 题` : ''}`,
    },
    sections,
    questionIds: questions.map((question) => question.id),
    reviewStatus: 'composed',
    notes: [
      `组卷条件：${subjectLabel}${criteria.tiers.length > 0 ? ` · 档位 ${criteria.tiers.join('/')}` : ''} · ${questions.length} 题`,
      `近两年优先 ${criteria.preferRecentYears ? '开' : '关'} · 重庆优先 ${criteria.preferChongqing ? '开' : '关'}`,
    ],
  };

  return {
    paper,
    questions,
    recentCount,
    fallbackCount,
    totalCount: questions.length,
    requestedCount: selection.requestedCount,
    shortfall: selection.shortfall,
    criteria,
    seed: criteria.seed,
  };
}
