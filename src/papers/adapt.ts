import type {
  Difficulty,
  FillQuestion,
  MultipleQuestion,
  Option,
  Question,
  ShortQuestion,
  SingleQuestion,
} from '../types';
import { PAPERS, assetUrl, paperQuestions, type Paper, type PaperQuestion } from './index.ts';
import {
  isAutoGradablePaperFill,
  isConciseFillText,
  officialChoiceAnswer,
  officialMultiAnswer,
} from './exam.ts';

export { isAutoGradablePaperFill };

const LETTERS = ['A', 'B', 'C', 'D'];

const KP_PREFIX_TO_SUBJECT: Readonly<Record<string, string>> = {
  math: 'math',
  phy: 'physics',
  chem: 'chemistry',
  pol: 'politics',
  chn: 'chinese',
  eng: 'english',
  geo: 'geography',
  bio: 'biology',
  his: 'history',
};

function inferSubjectFromKpIds(kpIds: readonly string[] | undefined): string | undefined {
  if (!kpIds || kpIds.length === 0) return undefined;
  const counts = new Map<string, number>();
  for (const kpId of kpIds) {
    const prefix = kpId.split('-')[0];
    const subjectId = KP_PREFIX_TO_SUBJECT[prefix];
    if (subjectId) counts.set(subjectId, (counts.get(subjectId) ?? 0) + 1);
  }
  if (counts.size === 0) return undefined;
  const ranked = [...counts.entries()].sort((a, b) => b[1] - a[1]);
  if (ranked.length === 1 || ranked[0][1] > ranked[1][1]) {
    return ranked[0][0];
  }
  return undefined;
}

function isCrossSubjectCustomPaper(paper: Paper): boolean {
  if (paper.examTier === 'custom') return true;
  if (paper.source?.type === 'composed') return true;
  if (paper.reviewStatus === 'composed') return true;
  if (paper.paperTags?.some((tag) => /跨科|自定义|组卷|综合/.test(tag))) return true;
  return false;
}

/**
 * 解析真题转换后的真实 `subjectId`：
 * - 若题目自身携带显式 `subjectId`，优先使用；
 * - 若所属试卷为跨科自定义卷/组卷，则根据 `kpIds` 前缀可靠推断科目；
 * - 其余情况沿用试卷 `paper.subjectId`。
 */
export function resolvePaperQuestionSubjectId(
  pq: PaperQuestion & { subjectId?: string },
  paper: Paper,
): string {
  const explicit =
    typeof pq.subjectId === 'string' && pq.subjectId.trim() ? pq.subjectId.trim() : undefined;
  if (explicit) return explicit;
  if (isCrossSubjectCustomPaper(paper)) {
    const inferred = inferSubjectFromKpIds(pq.kpIds);
    if (inferred) return inferred;
  }
  return paper.subjectId;
}

/** 生成兼容 AnswerInput（blankMatches）与展示（correctAnswerMarkdown）的填空 accept 列表 */
function buildFillAcceptList(pq: PaperQuestion): string[] {
  const rawSources: string[] = [];
  if (pq.answer != null && String(pq.answer).trim()) {
    rawSources.push(String(pq.answer).trim());
  }
  if (pq.answerText != null && isConciseFillText(String(pq.answerText))) {
    rawSources.push(String(pq.answerText).trim());
  }

  const accept: string[] = [];
  const seenNormalized = new Set<string>();
  const pushCandidate = (candidate: string) => {
    const trimmed = candidate.trim();
    if (!trimmed) return;
    const key = trimmed.normalize('NFKC').replace(/\s+/g, '').toLowerCase();
    if (!key || seenNormalized.has(key)) return;
    seenNormalized.add(key);
    accept.push(trimmed);
  };

  for (const source of rawSources) {
    for (const part of source.split('|')) {
      const trimmed = part.trim();
      if (!trimmed) continue;
      // 保留原始写法在首位，确保 correctAnswerMarkdown 正常渲染 KaTeX
      pushCandidate(trimmed);
      // 补充去 `$` 写法，兼容 AnswerInput 的 blankMatches
      const stripped = trimmed.replace(/\$/g, '').trim();
      pushCandidate(stripped);
      // 补充简单分数写法（如 `\frac{9}{4}` -> `9/4`）
      const fracMatch = stripped.match(/^(-?)\\frac\{(\d+)\}\{(\d+)\}$/);
      if (fracMatch) {
        pushCandidate(`${fracMatch[1]}${fracMatch[2]}/${fracMatch[3]}`);
      }
      // 补充简单根式函数写法（如 `\sqrt{2}` -> `sqrt(2)`）
      const sqrtMatch = stripped.match(/^(-?)\\sqrt\{([^{}]+)\}$/);
      if (sqrtMatch) {
        pushCandidate(`${sqrtMatch[1]}sqrt(${sqrtMatch[2]})`);
      }
    }
  }
  return accept;
}

function difficultyOf(pq: PaperQuestion): Difficulty {
  const value = pq.difficulty ?? 3;
  const clamped = Math.min(5, Math.max(1, Math.round(value)));
  return clamped as Difficulty;
}

/** 文本卷直接返回题干文本；图片卷退化为题干图 Markdown。 */
function stemOf(pq: PaperQuestion): string {
  if (pq.stemText) return pq.stemText;
  if (pq.stemImage) return `![第 ${pq.number} 题题干](${assetUrl(pq.stemImage)})`;
  return '';
}

function analysisOf(pq: PaperQuestion): string | undefined {
  if (pq.analysisText) return pq.analysisText;
  if (pq.analysisImage) return `![第 ${pq.number} 题解析](${assetUrl(pq.analysisImage)})`;
  return undefined;
}

function answerOf(pq: PaperQuestion): string | undefined {
  if (pq.answerText) return pq.answerText;
  if (pq.answerImage) return `![第 ${pq.number} 题答案](${assetUrl(pq.answerImage)})`;
  return undefined;
}

function optionsOf(pq: PaperQuestion): Option[] {
  if (pq.options && pq.options.length > 0) {
    return pq.options.map((option) => ({ key: option.key, text: option.text ?? '' }));
  }
  return LETTERS.map((key) => ({ key, text: '' }));
}

/**
 * 把真题（图片卷或文本卷）转换成学习系统认识的 Question。
 * 选择题：文本卷带选项文字；图片卷选项文字留空，界面上只显示 A/B/C/D（题干图里已有选项内容）。
 * 填空题：可精确单空比对的常规填空转为 FillQuestion；多问复杂实验填空安全回退为 ShortQuestion 供自评。
 * 综合题：没有采分点文本时交给成绩页的「整题自评」打分。
 */
export function paperQuestionToQuestion(
  pq: PaperQuestion & { subjectId?: string },
  paper: Paper,
): Question | null {
  const stem = stemOf(pq);
  const explanation = analysisOf(pq);
  const base = {
    id: pq.id,
    subjectId: resolvePaperQuestionSubjectId(pq, paper),
    kpIds: pq.kpIds ?? [],
    difficulty: difficultyOf(pq),
    source: `${paper.shortTitle} · 第 ${pq.number} 题`,
    tags: pq.tags,
    stem,
    explanation,
  };

  if (pq.type === 'single') {
    const answer = officialChoiceAnswer(pq, paper.choiceAnswerKey);
    if (!answer) return null;
    const options: Option[] = optionsOf(pq);
    const question: SingleQuestion = { ...base, type: 'single', options, answer };
    return question;
  }

  if (pq.type === 'multi') {
    const answer = officialMultiAnswer(pq, paper.choiceAnswerKey);
    if (!answer) return null;
    const options: Option[] = optionsOf(pq);
    const question: MultipleQuestion = {
      ...base,
      type: 'multiple',
      options,
      answer: answer.split(''),
    };
    return question;
  }

  if (pq.type === 'fill') {
    if (isAutoGradablePaperFill(pq)) {
      const accept = buildFillAcceptList(pq);
      if (accept.length > 0) {
        const extraAnswerText =
          pq.answerText &&
          pq.answer &&
          pq.answerText.trim() !== pq.answer.trim() &&
          !isConciseFillText(pq.answerText)
            ? pq.answerText.trim()
            : undefined;
        const fillExplanation =
          extraAnswerText && extraAnswerText !== explanation
            ? [extraAnswerText, explanation].filter(Boolean).join('\n\n')
            : explanation;
        const question: FillQuestion = {
          ...base,
          explanation: fillExplanation,
          type: 'fill',
          blanks: [{ accept }],
        };
        return question;
      }
    }
    const reference = [answerOf(pq), explanation].filter(Boolean).join('\n\n') || undefined;
    const question: ShortQuestion = {
      ...base,
      type: 'short',
      rubric: [],
      maxScore: pq.score,
      reference,
    };
    return question;
  }

  if (pq.type === 'short') {
    const reference = [answerOf(pq), explanation].filter(Boolean).join('\n\n') || undefined;
    const question: ShortQuestion = {
      ...base,
      type: 'short',
      rubric: [],
      maxScore: pq.score,
      reference,
    };
    return question;
  }

  return null;
}

/** 所有真题转换后的题目，模块加载时算一次 */
export const PAPER_QUESTIONS: Question[] = PAPERS.flatMap((paper) =>
  paperQuestions(paper)
    .map((pq) => paperQuestionToQuestion(pq, paper))
    .filter((question): question is Question => question !== null),
);

export const PAPER_QUESTIONS_BY_ID = new Map(PAPER_QUESTIONS.map((q) => [q.id, q]));
