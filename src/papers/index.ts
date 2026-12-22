export interface PaperOption {
  key: string;
  text: string;
}

/** 文本真题卷题型（图片卷抓取中的卷子可能为 unknown） */
export type PaperQuestionType = 'single' | 'multi' | 'fill' | 'short' | 'unknown';

/** 题目难度档位：基础 / 中档 / 压轴 */
export type QuestionTier = 'basic' | 'standard' | 'finale';

/** 整卷层级：全国甲/乙/新课标 II 等全国卷、省卷、一诊模拟、智能组卷 */
export type PaperExamTier =
  | 'gaokao-national-2'
  | 'gaokao-provincial'
  | 'gaokao-national'
  | 'yizhen-mock'
  | 'custom';

/** 综合题采分点：供自评勾选与后续 AI 评卷参考 */
export interface PaperRubricPoint {
  id: string;
  text: string;
  score: number;
}

export interface PaperQuestion {
  id: string;
  paperId: string;
  number: number;
  section: string;
  /** 文本卷：single / multi / fill / short；图片卷抓取中为 unknown */
  type: string;
  score: number;
  /** 难度档位（可选；缺省由 inferQuestionTier 依据 difficulty 推断） */
  tier?: QuestionTier;
  /** 综合题采分点（可选；供自评与 AI 评卷） */
  rubricPoints?: PaperRubricPoint[];
  /** 图片卷：题干 / 解析 / 答案裁图（相对 public/） */
  stemImage?: string;
  analysisImage?: string;
  answerImage?: string;
  /** 文本卷：题干 Markdown + LaTeX（与图片卷二选一） */
  stemText?: string;
  /** 文本卷：解析 / 官方答案（与图片卷二选一） */
  analysisText?: string;
  answerText?: string;
  /** 文本卷选择题选项；缺省时界面按 A/B/C/D 占位（图片卷） */
  options?: PaperOption[];
  answer?: string | null;
  answerKind: 'official' | 'ai' | 'missing';
  sourcePage: string;
  analysisPage: number | string;
  reviewStatus: 'crop-ok' | 'needs-review' | 'draft';
  tags: string[];
  kpIds: string[];
  /** 1~5，缺省按 3 处理 */
  difficulty?: number;
}

export interface PaperSection {
  id: string;
  title: string;
  hint: string;
  score: number;
  questionIds: string[];
}

export interface Paper {
  id: string;
  title: string;
  shortTitle: string;
  subjectId: string;
  subjectName: string;
  region: string;
  year: number;
  score: number;
  durationMinutes: number;
  /** 整卷层级（可选；缺省由 paperTierLabel 依据 region/来源推断） */
  examTier?: PaperExamTier;
  /** 卷面标签（可选；用于真题中心筛选展示） */
  paperTags?: string[];
  choiceAnswerKey?: string[];
  assetBase: string;
  source: { publisher: string; type: string; note: string };
  sections: PaperSection[];
  questionIds: string[];
  reviewStatus: string;
  notes: string[];
}

const hasViteEnv = typeof import.meta.env !== 'undefined';

let paperModules: Record<string, Paper> = {};
let questionModules: Record<string, PaperQuestion> = {};
if (hasViteEnv) {
  paperModules = import.meta.glob('../../content/papers/*/paper.json', {
    eager: true,
    import: 'default',
  }) as Record<string, Paper>;

  questionModules = import.meta.glob('../../content/papers/*/q*.json', {
    eager: true,
    import: 'default',
  }) as Record<string, PaperQuestion>;
}

const questionsById = new Map<string, PaperQuestion>();
for (const question of Object.values(questionModules)) {
  questionsById.set(question.id, question);
}

export const PAPERS: Paper[] = Object.values(paperModules).sort((a, b) => b.year - a.year);

/* ------------------------------------------------------------------ */
/* 自定义组卷（/papers 真题中心「按标签随机组卷」生成，存 localStorage） */
/* ------------------------------------------------------------------ */

const CUSTOM_PAPERS_KEY = 'zhixing:custom-papers:v1';
const MAX_CUSTOM_PAPERS = 12;

interface CustomPaperBundle {
  paper: Paper;
  questions: PaperQuestion[];
  createdAt: number;
}

const customPapers = new Map<string, Paper>();
/** paperId -> (questionId -> question)；同一道原题可被多张定制卷复用，故按卷分组存放 */
const customQuestionsByPaper = new Map<string, Map<string, PaperQuestion>>();
let customLoaded = false;

function readCustomStore(): Record<string, CustomPaperBundle> {
  try {
    if (typeof localStorage === 'undefined') return {};
    const raw = localStorage.getItem(CUSTOM_PAPERS_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return {};
    return parsed as Record<string, CustomPaperBundle>;
  } catch {
    return {};
  }
}

function writeCustomStore(store: Record<string, CustomPaperBundle>): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(CUSTOM_PAPERS_KEY, JSON.stringify(store));
  } catch {
    /* 存储不可用（隐私模式 / 配额）时静默降级为内存态 */
  }
}

function rememberCustomBundle(paper: Paper, questions: PaperQuestion[]): void {
  customPapers.set(paper.id, paper);
  const byId = new Map<string, PaperQuestion>();
  for (const question of questions) byId.set(question.id, question);
  customQuestionsByPaper.set(paper.id, byId);
}

/** 从 localStorage 懒加载自定义组卷（刷新后仍可回看/重考） */
export function loadCustomPapers(): Paper[] {
  if (!customLoaded) {
    customLoaded = true;
    for (const bundle of Object.values(readCustomStore())) {
      if (!bundle || typeof bundle !== 'object' || !bundle.paper || !Array.isArray(bundle.questions)) continue;
      if (typeof bundle.paper.id !== 'string') continue;
      rememberCustomBundle(bundle.paper, bundle.questions);
    }
  }
  return [...customPapers.values()];
}

export function listCustomPapers(): Paper[] {
  loadCustomPapers();
  return [...customPapers.values()].sort((a, b) => b.year - a.year || a.id.localeCompare(b.id));
}

export function registerCustomPaper(paper: Paper, questions: PaperQuestion[]): void {
  loadCustomPapers();
  rememberCustomBundle(paper, questions);
  const store = readCustomStore();
  store[paper.id] = { paper, questions, createdAt: Date.now() };
  const entries = Object.entries(store).sort((a, b) => (b[1]?.createdAt ?? 0) - (a[1]?.createdAt ?? 0));
  for (const [id] of entries.slice(MAX_CUSTOM_PAPERS)) {
    delete store[id];
    customPapers.delete(id);
    customQuestionsByPaper.delete(id);
  }
  writeCustomStore(store);
}

export function unregisterCustomPaper(id: string): void {
  loadCustomPapers();
  const store = readCustomStore();
  delete store[id];
  writeCustomStore(store);
  customPapers.delete(id);
  customQuestionsByPaper.delete(id);
}

/* ------------------------------------------------------------------ */
/* 查询与推断                                                          */
/* ------------------------------------------------------------------ */

export function getPaper(id: string): Paper | undefined {
  loadCustomPapers();
  return PAPERS.find((paper) => paper.id === id) ?? customPapers.get(id);
}

export function getPaperQuestion(id: string): PaperQuestion | undefined {
  loadCustomPapers();
  for (const byId of customQuestionsByPaper.values()) {
    const hit = byId.get(id);
    if (hit) return hit;
  }
  return questionsById.get(id);
}

export function paperQuestions(paper: Paper): PaperQuestion[] {
  const custom = customQuestionsByPaper.get(paper.id);
  return paper.questionIds
    .map((id) => custom?.get(id) ?? questionsById.get(id))
    .filter((question): question is PaperQuestion => Boolean(question));
}

export interface PaperQuestionEntry {
  paper: Paper;
  question: PaperQuestion;
}

/**
 * 骨架卷判定：整卷复核状态为 needs-review（整页图片抓取，题型/答案尚未人工核验）。
 * 骨架卷不参与智能组卷、个人战绩与知识点统计，也不支持自动判分。
 */
export function isSkeletonPaper(paper: Pick<Paper, 'reviewStatus'>): boolean {
  return paper.reviewStatus === 'needs-review';
}

/**
 * 骨架题判定（与 questionPool 的 skeleton-locked 同一口径）：
 * 题型 unknown、所属整卷 needs-review，或题目标签含「待人工核验」。
 */
export function isSkeletonPaperQuestion(
  question: Pick<PaperQuestion, 'type' | 'tags'>,
  paper?: Pick<Paper, 'reviewStatus'> | null,
): boolean {
  if (question.type === 'unknown') return true;
  if (paper && isSkeletonPaper(paper)) return true;
  return Boolean(question.tags?.includes('待人工核验'));
}

/**
 * 全库真题扁平列表（仅内置整卷；自定义组卷只是原题的重新组合，不重复入池）。
 * 供 /papers 真题中心「按标签随机组卷」与标签统计使用。
 * 默认剔除骨架卷/骨架题（includeSkeleton=true 仅供诊断/展示核对）。
 */
export function getAllPaperQuestions(includeSkeleton = false): PaperQuestionEntry[] {
  const entries: PaperQuestionEntry[] = [];
  for (const paper of PAPERS) {
    for (const question of paperQuestions(paper)) {
      if (!includeSkeleton && isSkeletonPaperQuestion(question, paper)) continue;
      entries.push({ paper, question });
    }
  }
  return entries;
}

/** 近两年优先：默认以 2026 为参照年，即 2025/2026 的卷子置顶 */
export function isRecentPaper(paper: Pick<Paper, 'year'>, refYear = 2026): boolean {
  return paper.year >= refYear - 1;
}

/** 题目档位：显式 tier 优先，否则 difficulty>=4 压轴、<=2 基础、其余中档 */
export function inferQuestionTier(question: Pick<PaperQuestion, 'tier' | 'difficulty'>): QuestionTier {
  if (question.tier === 'basic' || question.tier === 'standard' || question.tier === 'finale') return question.tier;
  const difficulty = question.difficulty ?? 3;
  if (difficulty >= 4) return 'finale';
  if (difficulty <= 2) return 'basic';
  return 'standard';
}

/** public assets use Vite's base so the app still works under a subpath */
export function assetUrl(path: string): string {
  const base = typeof import.meta.env !== 'undefined' ? import.meta.env.BASE_URL : '/';
  return `${base}${path.replace(/^\/+/, '')}`;
}
