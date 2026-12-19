import type {
  Difficulty,
  KpStat,
  Question,
  QuestionSourceFilter,
  QuestionSourceKind,
  QuestionType,
  ShortQuestion,
} from '../types';
import { PAPERS, assetUrl, paperQuestions, type Paper, type PaperQuestion } from '../papers/index.ts';
import { paperQuestionToQuestion } from '../papers/adapt.ts';
import { paperSortWeight } from '../papers/composer.ts';
import type { TaxonomyIndex } from './taxonomy';

export type Playability =
  | 'text-auto'
  | 'text-short'
  | 'image-auto'
  | 'image-short'
  | 'skeleton-locked';

export const QUESTION_TYPE_ORDER: readonly QuestionType[] = [
  'single',
  'multiple',
  'judge',
  'fill',
  'short',
];

export const QUESTION_TYPE_LABELS: Readonly<Record<QuestionType, string>> = {
  single: '单选',
  multiple: '多选',
  judge: '判断',
  fill: '填空',
  short: '大题',
};

export const PLAYABILITY_LABELS: Readonly<Record<Playability, string>> = {
  'text-auto': '文本·自动判分',
  'text-short': '文本·自评',
  'image-auto': '图片·自动判分',
  'image-short': '图片·自评',
  'skeleton-locked': '骨架卷·待核验',
};

export interface PoolPaperMeta {
  paperId: string;
  paperTitle: string;
  year?: number;
  region?: string;
  examTier?: string;
  tier?: string;
  section?: string;
  number: number;
  score?: number;
  isText: boolean;
}

export interface PoolItem {
  id: string;
  question: Question;
  subjectId: string;
  type: QuestionType;
  sourceKind: QuestionSourceKind;
  playability: Playability;
  kpIds: string[];
  difficulty: Difficulty;
  tags: string[];
  /** 真题附加元信息（来源卷/年份/考区/档位/题号/原始分值） */
  paperMeta?: PoolPaperMeta;
}

export interface SubjectPoolStats {
  total: number;
  paper: number;
  bank: number;
  skeleton: number;
}

export interface QuestionPool {
  items: PoolItem[];
  byId: Map<string, PoolItem>;
  statsBySubject: Record<string, SubjectPoolStats>;
  statsByType: Record<QuestionType, number>;
}

export interface PoolFilter {
  subjectIds?: readonly string[];
  source?: QuestionSourceFilter;
  types?: readonly QuestionType[];
  books?: readonly string[];
  units?: readonly string[];
  topics?: readonly string[];
  groups?: readonly string[];
  kpIds?: readonly string[];
  tags?: readonly string[];
  difficultyRange?: readonly [number, number];
  /** 默认 true：自动过滤 51test 整页图骨架卷 */
  excludeSkeleton?: boolean;
  onlyAutoGradable?: boolean;
  excludeQuestionIds?: ReadonlySet<string> | readonly string[];
}

export interface PoolFacets {
  total: number;
  bySource: { paper: number; bank: number };
  byType: Record<QuestionType, number>;
  bySubject: Record<string, number>;
  byKp: Record<string, number>;
}

export interface DrillSampleOptions extends PoolFilter {
  /** 抽题数量（1~50，默认 10） */
  count?: number;
  /** 知识目录索引，按册/单元/专题/模块筛选时传入 */
  taxonomyIndex?: TaxonomyIndex;
  /** 优先抽真题 */
  preferPaper?: boolean;
  /** 近两年（2025–2026）真题优先，默认 true */
  preferRecent?: boolean;
  /** 重庆与全国 II 卷优先，默认 true */
  preferChongqing?: boolean;
  /** 近两年参照年，默认 2026 */
  refYear?: number;
  /** 低掌握度 KP 优先抽中 */
  weakFirst?: boolean;
  /** 知识点掌握统计，供 weakFirst / excludeMastered 使用 */
  kpStats?: Map<string, KpStat>;
  /** 跳过已熟练（KP 掌握度 >= 85 分或近期刚做对）的题 */
  excludeMastered?: boolean;
  /** 近期刚做对的题目 id 集合，配合 excludeMastered 使用 */
  recentCorrectIds?: ReadonlySet<string> | readonly string[];
  /** 确定性随机种子（mulberry32） */
  seed?: string;
}

export interface DrillSampleResult {
  queue: string[];
  items: PoolItem[];
  totalMatched: number;
  paperCount: number;
  bankCount: number;
  breakdownByType: Record<QuestionType, number>;
}

const IMAGE_MD_RE = /!\[[^\]]*\]\([^)]+\)/;
const DEFAULT_DRILL_COUNT = 10;
const MIN_DRILL_COUNT = 1;
const MAX_DRILL_COUNT = 50;
const MASTERED_SKIP_THRESHOLD = 0.85;
const UNATTEMPTED_WEAKNESS = 0.3;

/** 归一化题型：将真题 `multi` 映射为统一类型 `multiple` */
export function normalizeQuestionType(type: string | null | undefined): QuestionType | null {
  switch (type) {
    case 'single':
      return 'single';
    case 'multi':
    case 'multiple':
      return 'multiple';
    case 'judge':
      return 'judge';
    case 'fill':
      return 'fill';
    case 'short':
      return 'short';
    default:
      return null;
  }
}

export function isAutoGradableType(type: QuestionType): boolean {
  return type === 'single' || type === 'multiple' || type === 'judge' || type === 'fill';
}

export function isAutoGradablePlayability(playability: Playability): boolean {
  return playability === 'text-auto' || playability === 'image-auto';
}

function emptyTypeCounts(): Record<QuestionType, number> {
  return {
    single: 0,
    multiple: 0,
    judge: 0,
    fill: 0,
    short: 0,
  };
}

function isSkeletonPaperQuestion(pq: PaperQuestion, paper: Paper): boolean {
  if (pq.type === 'unknown') return true;
  if (paper.reviewStatus === 'needs-review') return true;
  if (pq.tags?.includes('待人工核验')) return true;
  return false;
}

function classifyPaperQuestionPlayability(
  pq: PaperQuestion,
  paper: Paper,
  adapted: Question,
): Playability {
  if (isSkeletonPaperQuestion(pq, paper)) return 'skeleton-locked';
  const isText = Boolean(pq.stemText && pq.stemText.trim().length > 0);
  const auto = isAutoGradableType(adapted.type);
  if (isText) return auto ? 'text-auto' : 'text-short';
  return auto ? 'image-auto' : 'image-short';
}

function classifyBankQuestionPlayability(q: Question): Playability {
  const hasImage = IMAGE_MD_RE.test(q.stem);
  const auto = isAutoGradableType(q.type);
  if (hasImage) return auto ? 'image-auto' : 'image-short';
  return auto ? 'text-auto' : 'text-short';
}

function normalizeDifficulty(value: number | undefined): Difficulty {
  const raw = typeof value === 'number' && Number.isFinite(value) ? Math.round(value) : 3;
  return Math.min(5, Math.max(1, raw)) as Difficulty;
}

function buildSkeletonPlaceholder(pq: PaperQuestion, paper: Paper): ShortQuestion {
  const stem = pq.stemText
    ? pq.stemText
    : pq.stemImage
      ? `![第 ${pq.number} 题题干](${assetUrl(pq.stemImage)})`
      : `${paper.shortTitle} · 第 ${pq.number} 题（待核验整页图）`;
  return {
    id: pq.id,
    subjectId: paper.subjectId,
    kpIds: pq.kpIds ?? [],
    difficulty: normalizeDifficulty(pq.difficulty),
    source: `${paper.shortTitle} · 第 ${pq.number} 题`,
    tags: pq.tags,
    stem,
    type: 'short',
    rubric: [],
    maxScore: pq.score,
  };
}

function isComposedPaper(paper: Paper): boolean {
  return paper.source?.type === 'composed' || paper.reviewStatus === 'composed';
}

/**
 * 统一构建「题库 + 真题」检索池：
 * - 先收录真题整卷题目（含骨架卷标记为 `skeleton-locked`），保留完整 `paperMeta`；
 * - 再收录题库题目，并自动去重已合并进 `AppState.questions` 的 `PAPER_QUESTIONS`；
 * - 可通过第 3 个参数注入自定义题目读取函数（便于 Node 单测直接传入 JSON 语料）。
 */
export function buildQuestionPool(
  bankQuestions: readonly Question[],
  papers: readonly Paper[] = PAPERS,
  getQuestionsForPaper: (paper: Paper) => readonly PaperQuestion[] = paperQuestions,
): QuestionPool {
  const items: PoolItem[] = [];
  const byId = new Map<string, PoolItem>();
  const statsBySubject: Record<string, SubjectPoolStats> = {};
  const statsByType = emptyTypeCounts();

  const recordItem = (item: PoolItem) => {
    items.push(item);
    byId.set(item.id, item);
    statsByType[item.type] += 1;
    let subjectStat = statsBySubject[item.subjectId];
    if (!subjectStat) {
      subjectStat = { total: 0, paper: 0, bank: 0, skeleton: 0 };
      statsBySubject[item.subjectId] = subjectStat;
    }
    subjectStat.total += 1;
    if (item.sourceKind === 'paper') subjectStat.paper += 1;
    else subjectStat.bank += 1;
    if (item.playability === 'skeleton-locked') subjectStat.skeleton += 1;
  };

  // 先处理内置整卷，再处理自定义组卷（避免组卷复用原题覆盖原始年份/考区元数据）
  const orderedPapers = [...papers].sort((a, b) => Number(isComposedPaper(a)) - Number(isComposedPaper(b)));

  for (const paper of orderedPapers) {
    for (const pq of getQuestionsForPaper(paper)) {
      if (byId.has(pq.id)) continue;
      const skeleton = isSkeletonPaperQuestion(pq, paper);
      const adapted = paperQuestionToQuestion(pq, paper);
      if (!adapted && !skeleton) continue;

      const question = adapted ?? buildSkeletonPlaceholder(pq, paper);
      const type = adapted ? adapted.type : (normalizeQuestionType(pq.type) ?? 'short');
      const playability = adapted
        ? classifyPaperQuestionPlayability(pq, paper, adapted)
        : 'skeleton-locked';
      const isText = Boolean(pq.stemText && pq.stemText.trim().length > 0);
      const tags = [...new Set([...(pq.tags ?? []), ...(paper.paperTags ?? [])])];

      recordItem({
        id: question.id,
        question,
        subjectId: question.subjectId,
        type,
        sourceKind: 'paper',
        playability,
        kpIds: [...new Set(question.kpIds)],
        difficulty: normalizeDifficulty(question.difficulty),
        tags,
        paperMeta: {
          paperId: paper.id,
          paperTitle: paper.title,
          year: paper.year,
          region: paper.region,
          examTier: paper.examTier,
          tier: pq.tier,
          section: pq.section,
          number: pq.number,
          score: pq.score,
          isText,
        },
      });
    }
  }

  // 收录题库题，自动跳过与真题同 ID 的重复项（例如 AppState 已合并的 PAPER_QUESTIONS）
  for (const q of bankQuestions) {
    if (byId.has(q.id)) continue;
    const type = normalizeQuestionType(q.type) ?? 'short';
    recordItem({
      id: q.id,
      question: q,
      subjectId: q.subjectId,
      type,
      sourceKind: 'bank',
      playability: classifyBankQuestionPlayability(q),
      kpIds: [...new Set(q.kpIds ?? [])],
      difficulty: normalizeDifficulty(q.difficulty),
      tags: [...new Set(q.tags ?? [])],
    });
  }

  return {
    items,
    byId,
    statsBySubject,
    statsByType,
  };
}

function collectKpSet(labels: readonly string[], map: Map<string, Set<string>>): Set<string> {
  const out = new Set<string>();
  for (const label of labels) {
    const bucket = map.get(label);
    if (!bucket) continue;
    for (const kpId of bucket) out.add(kpId);
  }
  return out;
}

function toReadonlySet(input: ReadonlySet<string> | readonly string[] | undefined): Set<string> | null {
  if (!input) return null;
  if (input instanceof Set) return input as Set<string>;
  return new Set(input as readonly string[]);
}

/** 多维筛选统一题池（支持 O(1) 知识树反查、骨架卷过滤与排除集合） */
export function filterPoolItems(
  pool: QuestionPool,
  filter: PoolFilter = {},
  taxonomyIndex?: TaxonomyIndex,
): PoolItem[] {
  const excludeSkeleton = filter.excludeSkeleton !== false;
  const source = filter.source ?? 'all';
  const subjectSet = filter.subjectIds?.length ? new Set(filter.subjectIds) : null;
  const typeSet = filter.types?.length ? new Set(filter.types) : null;
  const kpSet = filter.kpIds?.length ? new Set(filter.kpIds) : null;
  const tagSet = filter.tags?.length ? new Set(filter.tags) : null;
  const excludeIds = toReadonlySet(filter.excludeQuestionIds);

  const hasTaxonomyFilters = Boolean(
    filter.books?.length || filter.units?.length || filter.topics?.length || filter.groups?.length,
  );
  if (hasTaxonomyFilters && !taxonomyIndex) return [];

  const bookKpSet = filter.books?.length && taxonomyIndex
    ? collectKpSet(filter.books, taxonomyIndex.kpIdsByBook)
    : null;
  const unitKpSet = filter.units?.length && taxonomyIndex
    ? collectKpSet(filter.units, taxonomyIndex.kpIdsByUnit)
    : null;
  const topicKpSet = filter.topics?.length && taxonomyIndex
    ? collectKpSet(filter.topics, taxonomyIndex.kpIdsByTopic)
    : null;
  const groupKpSet = filter.groups?.length && taxonomyIndex
    ? collectKpSet(filter.groups, taxonomyIndex.kpIdsByGroup)
    : null;

  const hasDiffRange = filter.difficultyRange != null;
  const minDiff = hasDiffRange ? filter.difficultyRange![0] : 1;
  const maxDiff = hasDiffRange ? filter.difficultyRange![1] : 5;

  return pool.items.filter((item) => {
    if (excludeSkeleton && item.playability === 'skeleton-locked') return false;
    if (filter.onlyAutoGradable && !isAutoGradablePlayability(item.playability)) return false;
    if (source !== 'all' && item.sourceKind !== source) return false;
    if (subjectSet && !subjectSet.has(item.subjectId)) return false;
    if (typeSet && !typeSet.has(item.type)) return false;
    if (excludeIds && excludeIds.has(item.id)) return false;
    if (hasDiffRange && (item.difficulty < minDiff || item.difficulty > maxDiff)) return false;
    if (kpSet && !item.kpIds.some((kpId) => kpSet.has(kpId))) return false;
    if (bookKpSet && !item.kpIds.some((kpId) => bookKpSet.has(kpId))) return false;
    if (unitKpSet && !item.kpIds.some((kpId) => unitKpSet.has(kpId))) return false;
    if (topicKpSet && !item.kpIds.some((kpId) => topicKpSet.has(kpId))) return false;
    if (groupKpSet && !item.kpIds.some((kpId) => groupKpSet.has(kpId))) return false;
    if (tagSet && !item.tags.some((tag) => tagSet.has(tag))) return false;
    return true;
  });
}

/** 计算当前筛选条件下的实时分面数量统计 */
export function computePoolFacets(
  pool: QuestionPool,
  filter: PoolFilter = {},
  taxonomyIndex?: TaxonomyIndex,
): PoolFacets {
  const matched = filterPoolItems(pool, filter, taxonomyIndex);
  const bySource = { paper: 0, bank: 0 };
  const byType = emptyTypeCounts();
  const bySubject: Record<string, number> = {};
  const byKp: Record<string, number> = {};

  for (const item of matched) {
    if (item.sourceKind === 'paper') bySource.paper += 1;
    else bySource.bank += 1;

    byType[item.type] += 1;
    bySubject[item.subjectId] = (bySubject[item.subjectId] ?? 0) + 1;

    for (const kpId of item.kpIds) {
      byKp[kpId] = (byKp[kpId] ?? 0) + 1;
    }
  }

  return {
    total: matched.length,
    bySource,
    byType,
    bySubject,
    byKp,
  };
}

function hashString(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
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

function clampCount(raw: number | undefined): number {
  const value = typeof raw === 'number' && Number.isFinite(raw) ? Math.round(raw) : DEFAULT_DRILL_COUNT;
  return Math.min(MAX_DRILL_COUNT, Math.max(MIN_DRILL_COUNT, value));
}

function itemWeaknessBucket(item: PoolItem, kpStats: Map<string, KpStat>): number {
  if (item.kpIds.length === 0) return Math.round(0.5 * 20);
  let sum = 0;
  for (const kpId of item.kpIds) {
    sum += kpStats.get(kpId)?.mastery ?? UNATTEMPTED_WEAKNESS;
  }
  const avg = sum / item.kpIds.length;
  return Math.round(avg * 20);
}

function isItemMastered(
  item: PoolItem,
  kpStats: Map<string, KpStat> | undefined,
  recentCorrectIds: Set<string> | null,
): boolean {
  if (recentCorrectIds && recentCorrectIds.has(item.id)) return true;
  if (!kpStats || item.kpIds.length === 0) return false;
  return item.kpIds.every((kpId) => {
    const mastery = kpStats.get(kpId)?.mastery;
    return mastery != null && mastery >= MASTERED_SKIP_THRESHOLD;
  });
}

function itemPaperWeight(
  item: PoolItem,
  preferRecent: boolean,
  preferChongqing: boolean,
  refYear: number,
): number {
  if (item.sourceKind !== 'paper' || !item.paperMeta) {
    // 非真题处于近两年重点卷之后、旧真题之前（当启用近两年/重庆优先时）
    return preferRecent || preferChongqing ? 25 : 0;
  }
  return paperSortWeight(
    {
      year: item.paperMeta.year ?? 0,
      region: item.paperMeta.region ?? '',
      title: item.paperMeta.paperTitle,
      examTier: item.paperMeta.examTier as Paper['examTier'],
    },
    { preferRecent, preferChongqing, refYear },
  );
}

/**
 * 专项快刷抽题引擎：
 * - 支持多维筛选 + 自动排除 51test 骨架卷；
 * - 支持 `preferPaper` / `preferRecent`（近两年 2025–2026 优先）/ `preferChongqing`（重庆与全国 II 卷优先）；
 * - 支持 `weakFirst`（低掌握度 KP 优先）、`excludeMastered`（跳过已熟练 >=85 分或近期做对题）；
 * - 支持确定性 `seed`（mulberry32），同参数同种子得到稳定队列。
 */
export function sampleDrillQueue(
  pool: QuestionPool,
  options: DrillSampleOptions = {},
): DrillSampleResult {
  const count = clampCount(options.count);
  const preferPaper = options.preferPaper === true;
  const preferRecent = options.preferRecent !== false;
  const preferChongqing = options.preferChongqing !== false;
  const refYear = options.refYear ?? 2026;
  const weakFirst = options.weakFirst === true && options.kpStats != null;
  const recentCorrectIds = toReadonlySet(options.recentCorrectIds);

  let candidates = filterPoolItems(pool, options, options.taxonomyIndex);
  if (options.excludeMastered) {
    candidates = candidates.filter(
      (item) => !isItemMastered(item, options.kpStats, recentCorrectIds),
    );
  }

  const seedText =
    options.seed && options.seed.trim()
      ? options.seed.trim()
      : `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const seedKey = JSON.stringify({
    seed: seedText,
    count,
    preferPaper,
    preferRecent,
    preferChongqing,
    refYear,
    weakFirst,
    source: options.source ?? 'all',
    subjectIds: options.subjectIds ?? [],
    types: options.types ?? [],
    books: options.books ?? [],
    units: options.units ?? [],
    topics: options.topics ?? [],
    kpIds: options.kpIds ?? [],
    tags: options.tags ?? [],
  });
  const rng = mulberry32(hashString(seedKey));

  const decorated = candidates.map((item) => ({
    item,
    paperRank: preferPaper ? (item.sourceKind === 'paper' ? 0 : 1) : 0,
    weakness: weakFirst ? itemWeaknessBucket(item, options.kpStats!) : 0,
    sortWeight:
      preferRecent || preferChongqing
        ? itemPaperWeight(item, preferRecent, preferChongqing, refYear)
        : 0,
    tie: rng(),
  }));

  decorated.sort((a, b) => {
    if (a.paperRank !== b.paperRank) return a.paperRank - b.paperRank;
    if (a.weakness !== b.weakness) return a.weakness - b.weakness;
    if (a.sortWeight !== b.sortWeight) return a.sortWeight - b.sortWeight;
    return a.tie - b.tie;
  });

  const selected = decorated.slice(0, count).map((entry) => entry.item);
  const breakdownByType = emptyTypeCounts();
  let paperCount = 0;
  let bankCount = 0;

  for (const item of selected) {
    breakdownByType[item.type] += 1;
    if (item.sourceKind === 'paper') paperCount += 1;
    else bankCount += 1;
  }

  return {
    queue: selected.map((item) => item.id),
    items: selected,
    totalMatched: candidates.length,
    paperCount,
    bankCount,
    breakdownByType,
  };
}
