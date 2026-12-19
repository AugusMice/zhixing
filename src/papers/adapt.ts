import type {
  Difficulty,
  MultipleQuestion,
  Option,
  Question,
  ShortQuestion,
  SingleQuestion,
} from '../types';
import { PAPERS, assetUrl, paperQuestions, type Paper, type PaperQuestion } from './index.ts';
import { officialChoiceAnswer, officialMultiAnswer } from './exam.ts';

const LETTERS = ['A', 'B', 'C', 'D'];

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
 * 综合题 / 填空题：没有采分点文本，交给成绩页的「整题自评」打分。
 */
export function paperQuestionToQuestion(
  pq: PaperQuestion,
  paper: Paper,
): Question | null {
  const stem = stemOf(pq);
  const explanation = analysisOf(pq);
  const base = {
    id: pq.id,
    subjectId: paper.subjectId,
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

  if (pq.type === 'short' || pq.type === 'fill') {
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
