import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  inferQuestionTier,
  isRecentPaper,
} from '../src/papers/index.ts';
import {
  CHOICE_EXAM_MINUTES,
  fillAnswerCandidates,
  gradeObjectiveQuestion,
  gradePaperExam,
  isFillCorrect,
  makePaperExam,
  normalizeFillAnswer,
  normalizeMultiAnswer,
  objectiveQuestions,
  officialMultiAnswer,
} from '../src/papers/exam.ts';
import { resolveQuestionElapsed } from '../src/papers/sync.ts';
import {
  COMPOSER_DEFAULT_COUNT,
  COMPOSER_DEFAULT_DURATION,
  COMPOSER_MAX_COUNT,
  COMPOSER_PRESETS,
  COMPOSER_TIERS,
  COMPOSER_TYPES,
  composePaperByTags,
  matchComposeEntries,
  normalizeCriteria,
  previewCompose,
} from '../src/papers/composer.ts';

const ROOT = process.cwd();

function read(file) {
  return fs.readFileSync(path.join(ROOT, file), 'utf8');
}

/** Node 侧没有 Vite 的 import.meta.glob，直接读 content/papers 的 JSON（与浏览器端 paperQuestions 等价） */
function loadRealPapers() {
  const dir = path.join(ROOT, 'content', 'papers');
  return fs.readdirSync(dir).map((id) => {
    const paper = JSON.parse(fs.readFileSync(path.join(dir, id, 'paper.json'), 'utf8'));
    const questions = paper.questionIds.map((qid) => {
      const match = qid.match(/q\d+$/);
      return JSON.parse(fs.readFileSync(path.join(dir, id, `${match[0]}.json`), 'utf8'));
    });
    return { paper, questions };
  });
}

function loadRealPaper(id) {
  const found = loadRealPapers().find((item) => item.paper.id === id);
  if (!found) throw new Error(`missing real paper ${id}`);
  return found;
}

function realEntries() {
  return loadRealPapers().flatMap(({ paper, questions }) =>
    questions.map((question) => ({ paper, question })),
  );
}

/* ------------------------------------------------------------------ */
/* 测试夹具：合成试卷 / 题目 / 全库条目                                  */
/* ------------------------------------------------------------------ */

function makePaper(overrides = {}) {
  return {
    id: 'x',
    title: 'X 卷',
    shortTitle: 'X 卷',
    subjectId: 'physics',
    subjectName: '物理',
    region: '重庆',
    year: 2026,
    score: 100,
    durationMinutes: 60,
    assetBase: '',
    source: { publisher: '测试', type: 'test', note: '' },
    sections: [],
    questionIds: [],
    reviewStatus: 'draft',
    notes: [],
    ...overrides,
  };
}

function makeQuestion(overrides = {}) {
  return {
    id: 'x-q01',
    paperId: 'x',
    number: 1,
    section: '一、选择题',
    type: 'single',
    score: 6,
    answer: 'A',
    answerKind: 'official',
    sourcePage: 'p1',
    analysisPage: 1,
    reviewStatus: 'draft',
    tags: [],
    kpIds: [],
    difficulty: 3,
    ...overrides,
  };
}

function entriesOf(paper, questions) {
  return questions.map((question) => ({ paper, question }));
}

/** 合成全库：近两年（2026 重庆 3 单选 + 1 多选、2026 全国 2 单选）+ 旧卷（2018 重庆 2 单选、2017 全国 2 单选、2016 重庆 1 单选） */
function fixtureEntries() {
  const cq2026 = makePaper({ id: 'fx-2026-cq', region: '重庆', year: 2026, title: '重庆 2026 物理', subjectId: 'physics', subjectName: '物理' });
  const nat2026 = makePaper({ id: 'fx-2026-nat', region: '全国', year: 2026, title: '全国 2026 物理', subjectId: 'physics', subjectName: '物理' });
  const cq2018 = makePaper({ id: 'fx-2018-cq', region: '重庆', year: 2018, title: '重庆 2018 物理', subjectId: 'physics', subjectName: '物理' });
  const nat2017 = makePaper({ id: 'fx-2017-nat', region: '全国', year: 2017, title: '全国 2017 物理', subjectId: 'physics', subjectName: '物理' });
  const cq2016 = makePaper({ id: 'fx-2016-cq', region: '重庆', year: 2016, title: '重庆 2016 物理', subjectId: 'physics', subjectName: '物理' });

  const q = (paperId, n, overrides = {}) =>
    makeQuestion({ id: `${paperId}-q${n}`, paperId, number: n, ...overrides });

  return [
    ...entriesOf(cq2026, [
      q('fx-2026-cq', 1, { kpIds: ['kp-a'], tags: ['力学'], difficulty: 2 }),
      q('fx-2026-cq', 2, { kpIds: ['kp-b'], tags: ['力学'], difficulty: 3 }),
      q('fx-2026-cq', 3, { kpIds: ['kp-c'], tags: ['电磁'], difficulty: 5 }),
      q('fx-2026-cq', 4, { type: 'multi', answer: 'AC', score: 6, kpIds: ['kp-a'], tags: ['力学'], difficulty: 4 }),
    ]),
    ...entriesOf(nat2026, [
      q('fx-2026-nat', 1, { kpIds: ['kp-b'], tags: ['电磁'], difficulty: 2 }),
      q('fx-2026-nat', 2, { kpIds: ['kp-c'], tags: ['电磁'], difficulty: 3 }),
    ]),
    ...entriesOf(cq2018, [
      q('fx-2018-cq', 1, { kpIds: ['kp-a'], tags: ['力学'], difficulty: 3 }),
      q('fx-2018-cq', 2, { kpIds: ['kp-b'], tags: ['力学'], difficulty: 4 }),
    ]),
    ...entriesOf(nat2017, [
      q('fx-2017-nat', 1, { kpIds: ['kp-c'], tags: ['电磁'], difficulty: 2 }),
      q('fx-2017-nat', 2, { kpIds: ['kp-a'], tags: ['电磁'], difficulty: 3 }),
    ]),
    ...entriesOf(cq2016, [q('fx-2016-cq', 1, { kpIds: ['kp-b'], tags: ['力学'], difficulty: 2 })]),
  ];
}

/* ------------------------------------------------------------------ */
/* 一、数据契约：题型 / 档位 / 近两年判定                                */
/* ------------------------------------------------------------------ */

test('真题库：52 张整卷，含 single / fill / short，数学卷有 2 道填空', () => {
  const papers = loadRealPapers();
  assert.equal(papers.length, 52);
  const math = loadRealPaper('gk-2020-math');
  const mathQs = math.questions;
  const types = new Set(mathQs.map((q) => q.type));
  assert.ok(types.has('single'));
  assert.ok(types.has('fill'));
  assert.ok(types.has('short'));
  const fills = mathQs.filter((q) => q.type === 'fill');
  assert.equal(fills.length, 2);
  assert.deepEqual(fills.map((q) => q.answer), ['240', '(2)(3)']);
  assert.deepEqual(fills.map((q) => q.number), [14, 16]);
});

test('objectiveQuestions：单选/多选/填空入选，综合题剔除', () => {
  const math = loadRealPaper('gk-2020-math');
  const mathObj = objectiveQuestions(math.questions);
  assert.equal(mathObj.length, 13);
  assert.ok(mathObj.every((q) => q.type === 'single' || q.type === 'multi' || q.type === 'fill'));

  const phy = loadRealPaper('gk-2017-phy');
  assert.equal(objectiveQuestions(phy.questions).length, 4);

  const chem = loadRealPaper('gk-2016-chem');
  assert.equal(objectiveQuestions(chem.questions).length, 7);

  const pol = loadRealPaper('gk-2015-pol');
  assert.equal(objectiveQuestions(pol.questions).length, 12);

  // 合成多选/填空/综合混合：仅客观题保留
  const mixed = [
    makeQuestion({ id: 'm1', type: 'single' }),
    makeQuestion({ id: 'm2', type: 'multi', answer: 'AC' }),
    makeQuestion({ id: 'm3', type: 'fill', answer: '240', answerText: '240' }),
    makeQuestion({ id: 'm4', type: 'short' }),
    makeQuestion({ id: 'm5', type: 'unknown' }),
  ];
  assert.deepEqual(objectiveQuestions(mixed).map((q) => q.id), ['m1', 'm2', 'm3']);
});

test('inferQuestionTier：显式 tier 优先，否则 difficulty>=4 压轴 / <=2 基础 / 其余中档', () => {
  assert.equal(inferQuestionTier({ difficulty: 1 }), 'basic');
  assert.equal(inferQuestionTier({ difficulty: 2 }), 'basic');
  assert.equal(inferQuestionTier({ difficulty: 3 }), 'standard');
  assert.equal(inferQuestionTier({ difficulty: 4 }), 'finale');
  assert.equal(inferQuestionTier({ difficulty: 5 }), 'finale');
  assert.equal(inferQuestionTier({}), 'standard');
  assert.equal(inferQuestionTier({ tier: 'finale', difficulty: 1 }), 'finale');
  assert.equal(inferQuestionTier({ tier: 'basic', difficulty: 5 }), 'basic');
  // 真实题库每题都能推断到三档之一
  const allowed = new Set(['basic', 'standard', 'finale']);
  for (const entry of realEntries()) {
    assert.ok(allowed.has(inferQuestionTier(entry.question)), `${entry.question.id} 档位异常`);
  }
  assert.deepEqual(COMPOSER_TIERS, ['basic', 'standard', 'finale']);
});

test('isRecentPaper：默认以 2026 为参照年（2025/2026 为近两年），支持 refYear 偏移', () => {
  assert.equal(isRecentPaper({ year: 2026 }), true);
  assert.equal(isRecentPaper({ year: 2025 }), true);
  assert.equal(isRecentPaper({ year: 2024 }), false);
  assert.equal(isRecentPaper({ year: 2020 }), false);
  assert.equal(isRecentPaper({ year: 2024 }, 2025), true);
  assert.equal(isRecentPaper({ year: 2023 }, 2025), false);
  // 真实题库：近两年卷（t51 / cq）与旧卷（gk）都存在
  const papers = loadRealPapers().map((item) => item.paper);
  const recent = papers.filter((p) => isRecentPaper(p));
  assert.ok(recent.length >= 4, '近两年卷应不少于 4 张');
  assert.ok(recent.some((p) => p.id === 'cq-2026-chem'));
  assert.ok(recent.every((p) => p.year >= 2025));
  assert.ok(papers.some((p) => p.id === 'gk-2020-math' && !isRecentPaper(p)));
});

/* ------------------------------------------------------------------ */
/* 二、判分：单选 / 多选（全对/漏选半分/错选 0）/ 填空（规范化）          */
/* ------------------------------------------------------------------ */

test('多选规范化：大小写/顺序/数组/去重/过滤非法字符', () => {
  assert.equal(normalizeMultiAnswer('C,A'), 'AC');
  assert.equal(normalizeMultiAnswer('ca'), 'AC');
  assert.equal(normalizeMultiAnswer(['b', 'a']), 'AB');
  assert.equal(normalizeMultiAnswer('A A B'), 'AB');
  assert.equal(normalizeMultiAnswer('ABD'), 'ABD');
  assert.equal(normalizeMultiAnswer('A1B?'), 'AB');
  assert.equal(normalizeMultiAnswer(''), '');
  assert.equal(normalizeMultiAnswer(null), '');
  assert.equal(normalizeMultiAnswer(undefined), '');
});

test('填空规范化：NFKC + 去 $ + 去空白 + 小写', () => {
  assert.equal(normalizeFillAnswer('240'), '240');
  assert.equal(normalizeFillAnswer(' 240 '), '240');
  assert.equal(normalizeFillAnswer('$240$'), '240');
  assert.equal(normalizeFillAnswer('（2）（3）'), '(2)(3)');
  assert.equal(normalizeFillAnswer('(2) (3)'), '(2)(3)');
  assert.equal(normalizeFillAnswer('ABC'), 'abc');
  assert.equal(normalizeFillAnswer(null), '');
});

test('填空判分：真实数学填空题 240 / (2)(3) 命中，错答 0 分', () => {
  const math = loadRealPaper('gk-2020-math');
  const q14 = math.questions.find((q) => q.number === 14);
  const q16 = math.questions.find((q) => q.number === 16);
  assert.ok(q14 && q16);

  assert.equal(isFillCorrect(q14, '240'), true);
  assert.equal(isFillCorrect(q14, ' 240 '), true);
  assert.equal(isFillCorrect(q14, '$240$'), true);
  assert.equal(isFillCorrect(q14, '24'), false);
  assert.equal(isFillCorrect(q14, ''), false);
  assert.equal(isFillCorrect(q14, null), false);

  assert.equal(isFillCorrect(q16, '(2)(3)'), true);
  assert.equal(isFillCorrect(q16, '（2）（3）'), true);
  assert.equal(isFillCorrect(q16, '(2)(4)'), false);

  const g14 = gradeObjectiveQuestion(q14, '240');
  assert.deepEqual([g14.score, g14.maxScore, g14.correct, g14.partial], [5, 5, true, false]);
  const g16bad = gradeObjectiveQuestion(q16, '2');
  assert.deepEqual([g16bad.score, g16bad.correct], [0, false]);
  assert.equal(g16bad.correctAnswer, '(2)(3)');
});

test('fillAnswerCandidates：answerText / answer 按 | 拆分并规范化去重', () => {
  const q = makeQuestion({ type: 'fill', answer: '240', answerText: '240|240.0|$240$' });
  assert.deepEqual(fillAnswerCandidates(q), ['240', '240.0']);
  const q2 = makeQuestion({ type: 'fill', answer: 'x', answerText: undefined });
  assert.deepEqual(fillAnswerCandidates(q2), ['x']);
});

test('多选判分：全对满分；漏选得半分（向下取整）；错选/未答 0 分', () => {
  const multi6 = makeQuestion({ id: 'm6', type: 'multi', score: 6, answer: 'AC' });
  const full = gradeObjectiveQuestion(multi6, 'AC');
  assert.deepEqual([full.score, full.correct, full.partial], [6, true, false]);
  // 顺序无关
  assert.equal(gradeObjectiveQuestion(multi6, 'CA').score, 6);
  assert.equal(gradeObjectiveQuestion(multi6, 'ca').correct, true);
  // 漏选（只选对子集）→ floor(6/2)=3
  const partialA = gradeObjectiveQuestion(multi6, 'A');
  assert.deepEqual([partialA.score, partialA.correct, partialA.partial], [3, false, true]);
  const partialC = gradeObjectiveQuestion(multi6, 'C');
  assert.deepEqual([partialC.score, partialC.correct, partialC.partial], [3, false, true]);
  // 错选 → 0
  assert.deepEqual([gradeObjectiveQuestion(multi6, 'AB').score, gradeObjectiveQuestion(multi6, 'AB').partial], [0, false]);
  assert.equal(gradeObjectiveQuestion(multi6, 'ACD').score, 0);
  assert.equal(gradeObjectiveQuestion(multi6, 'BD').score, 0);
  // 未答 → 0
  assert.equal(gradeObjectiveQuestion(multi6, '').score, 0);
  assert.equal(gradeObjectiveQuestion(multi6, null).score, 0);
  assert.equal(gradeObjectiveQuestion(multi6, null).correctAnswer, 'AC');
  // 奇数分值向下取整
  const multi5 = makeQuestion({ id: 'm5', type: 'multi', score: 5, answer: 'AB' });
  assert.equal(gradeObjectiveQuestion(multi5, 'A').score, 2);
  // answerKey 覆盖
  const multiKey = makeQuestion({ id: 'mk', type: 'multi', score: 6, answer: 'A' });
  assert.equal(officialMultiAnswer(multiKey, ['BC']), 'BC');
  assert.equal(gradeObjectiveQuestion(multiKey, 'BC', ['BC']).score, 6);
});

test('单选判分保持原语义：全对满分、错选 0', () => {
  const single = makeQuestion({ id: 's1', type: 'single', score: 6, answer: 'B' });
  const ok = gradeObjectiveQuestion(single, 'B');
  assert.deepEqual([ok.score, ok.maxScore, ok.correct, ok.partial, ok.correctAnswer], [6, 6, true, false, 'B']);
  const bad = gradeObjectiveQuestion(single, 'A');
  assert.deepEqual([bad.score, bad.correct], [0, false]);
  assert.equal(gradeObjectiveQuestion(single, null).score, 0);
  assert.equal(gradeObjectiveQuestion(single, null).correctAnswer, 'B');
});

test('gradePaperExam：单选 + 多选漏选 + 填空混合汇总（score / correctCount / partialCount）', () => {
  const paper = makePaper({ id: 'mix' });
  const qs = [
    makeQuestion({ id: 'mix-q01', paperId: 'mix', number: 1, type: 'single', score: 6, answer: 'A' }),
    makeQuestion({ id: 'mix-q02', paperId: 'mix', number: 2, type: 'multi', score: 6, answer: 'AC' }),
    makeQuestion({ id: 'mix-q03', paperId: 'mix', number: 3, type: 'fill', score: 6, answer: '240', answerText: '240' }),
    makeQuestion({ id: 'mix-q04', paperId: 'mix', number: 4, type: 'short', score: 10 }),
  ];
  const objective = objectiveQuestions(qs);
  assert.equal(objective.length, 3);
  const session = {
    ...makePaperExam(paper, objective, 20),
    answers: { 'mix-q01': 'A', 'mix-q02': 'A', 'mix-q03': '240' },
  };
  assert.equal(session.maxScore, 18);
  assert.equal(session.questionCount, 3);
  assert.equal(session.durationMinutes, 20);
  const graded = gradePaperExam(session, objective);
  assert.equal(graded.status, 'submitted');
  assert.equal(graded.score, 6 + 3 + 6);
  assert.equal(graded.maxScore, 18);
  assert.equal(graded.correctCount, 2);
  assert.equal(graded.partialCount, 1);
  assert.equal(graded.questionCount, 3);
  assert.ok(typeof graded.submittedAt === 'number');
  // 未作答不扣分也不计正确
  const empty = gradePaperExam({ ...session, answers: {} }, objective);
  assert.deepEqual([empty.score, empty.correctCount, empty.partialCount], [0, 0, 0]);
  // 多选错选拉低总分
  const wrongMulti = gradePaperExam({ ...session, answers: { 'mix-q01': 'A', 'mix-q02': 'AB', 'mix-q03': '240' } }, objective);
  assert.equal(wrongMulti.score, 12);
  assert.equal(wrongMulti.partialCount, 0);
});

test('真实卷：选择题判分与既有断言一致（物理 4 题 / 数学 11 题）', () => {
  const phy = loadRealPaper('gk-2017-phy');
  const math = loadRealPaper('gk-2020-math');
  const phyChoice = objectiveQuestions(phy.questions);
  const mathChoice = objectiveQuestions(math.questions);
  assert.equal(phyChoice.length, 4);
  // 数学客观题 = 11 单选 + 2 填空；纯单选仍为 11 题（与既有 choiceQuestions 断言一致）
  assert.equal(mathChoice.length, 13);
  assert.equal(math.questions.filter((q) => q.type === 'single').length, 11);
  assert.equal(CHOICE_EXAM_MINUTES, 30);
  assert.equal(makePaperExam(phy.paper, phyChoice).maxScore, 24);
  assert.equal(makePaperExam(math.paper, mathChoice).maxScore, 65);
});

/* ------------------------------------------------------------------ */
/* 三、单题真实计时（resolveQuestionElapsed）                           */
/* ------------------------------------------------------------------ */

test('resolveQuestionElapsed：优先真实计时，缺省/非法回退，过短过长做钳制', () => {
  const base = {
    ...makePaperExam(makePaper({ id: 't' }), [], 30),
    questionTimingsMs: { 't-q01': 45_000, 't-q02': 500, 't-q03': 999_999, 't-q04': 0, 't-q05': Number.NaN },
  };
  assert.equal(resolveQuestionElapsed(base, 't-q01', 60_000), 45_000);
  // 下限 1s
  assert.equal(resolveQuestionElapsed(base, 't-q02', 60_000), 1_000);
  // 上限 6min
  assert.equal(resolveQuestionElapsed(base, 't-q03', 60_000), 360_000);
  // 0 / NaN 视为未记录 → 回退
  assert.equal(resolveQuestionElapsed(base, 't-q04', 60_000), 60_000);
  assert.equal(resolveQuestionElapsed(base, 't-q05', 60_000), 60_000);
  // 完全没有该字段的旧会话 → 回退
  const legacy = { ...makePaperExam(makePaper({ id: 't' }), [], 30) };
  delete legacy.questionTimingsMs;
  assert.equal(resolveQuestionElapsed(legacy, 't-q01', 33_333), 33_333);
  // 未作答的题 → 回退
  assert.equal(resolveQuestionElapsed(base, 't-q99', 12_345), 12_345);
});

/* ------------------------------------------------------------------ */
/* 四、composer：近两年优先 / 旧题补位 / 标签过滤 / 确定性 / 卷结构        */
/* ------------------------------------------------------------------ */

test('normalizeCriteria：默认值与边界钳制', () => {
  const defaults = normalizeCriteria({});
  assert.equal(defaults.count, COMPOSER_DEFAULT_COUNT);
  assert.equal(defaults.durationMinutes, COMPOSER_DEFAULT_DURATION);
  assert.equal(defaults.refYear, 2026);
  assert.equal(defaults.preferRecentYears, true);
  assert.equal(defaults.preferChongqing, true);
  assert.deepEqual(defaults.types, []);
  assert.deepEqual(defaults.tiers, []);
  assert.deepEqual(defaults.subjectIds, []);

  const clamped = normalizeCriteria({ count: 0, durationMinutes: 1, refYear: 1990 });
  assert.equal(clamped.count, 1);
  assert.equal(clamped.durationMinutes, 5);
  assert.equal(clamped.refYear, 2000);
  assert.equal(normalizeCriteria({ count: 999 }).count, COMPOSER_MAX_COUNT);
  assert.equal(normalizeCriteria({ count: 999 }).count, 30);
  assert.equal(normalizeCriteria({ durationMinutes: 999 }).durationMinutes, 120);

  // 非法题型/档位被过滤
  const filtered = normalizeCriteria({ types: ['single', 'judge', 'multi'], tiers: ['basic', 'nope', 'finale'] });
  assert.deepEqual(filtered.types, ['single', 'multi']);
  assert.deepEqual(filtered.tiers, ['basic', 'finale']);
  // 去重 + trim
  const dedup = normalizeCriteria({ subjectIds: ['math', ' math ', 'physics', 'math'] });
  assert.deepEqual(dedup.subjectIds, ['math', 'physics']);
  assert.equal(normalizeCriteria({ preferRecentYears: false, preferChongqing: false }).preferRecentYears, false);
  assert.equal(normalizeCriteria({ preferRecentYears: false, preferChongqing: false }).preferChongqing, false);
});

test('COMPOSER_PRESETS：5 套预设，id 唯一、题型合法、数量在范围内', () => {
  assert.equal(COMPOSER_PRESETS.length, 5);
  const ids = new Set(COMPOSER_PRESETS.map((preset) => preset.id));
  assert.equal(ids.size, 5);
  for (const preset of COMPOSER_PRESETS) {
    assert.ok(preset.name.length > 0);
    assert.ok(preset.hint.length > 0);
    for (const type of preset.criteria.types ?? []) {
      assert.ok(COMPOSER_TYPES.includes(type), `${preset.id} 题型非法: ${type}`);
    }
    const count = preset.criteria.count ?? COMPOSER_DEFAULT_COUNT;
    assert.ok(count >= 1 && count <= COMPOSER_MAX_COUNT);
  }
  assert.ok(COMPOSER_PRESETS.some((p) => p.id === 'chongqing-science-quick'));
  assert.ok(COMPOSER_PRESETS.some((p) => p.id === 'math-choice-foundation'));
});

test('matchComposeEntries：题型 / 科目 / 档位 / 标签 / 知识点筛选', () => {
  const entries = fixtureEntries();
  assert.equal(matchComposeEntries({}, entries).length, 11);
  assert.equal(matchComposeEntries({ types: ['single'] }, entries).length, 10);
  assert.equal(matchComposeEntries({ types: ['multi'] }, entries).length, 1);
  assert.equal(matchComposeEntries({ types: ['fill'] }, entries).length, 0);
  assert.equal(matchComposeEntries({ subjectIds: ['physics'] }, entries).length, 11);
  assert.equal(matchComposeEntries({ subjectIds: ['chemistry'] }, entries).length, 0);
  assert.equal(matchComposeEntries({ tiers: ['finale'] }, entries).length, 3);
  assert.equal(matchComposeEntries({ tiers: ['basic'] }, entries).length, 4);
  assert.equal(matchComposeEntries({ tags: ['力学'] }, entries).length, 6);
  assert.equal(matchComposeEntries({ kpIds: ['kp-a'] }, entries).length, 4);
  assert.equal(matchComposeEntries({ kpIds: ['kp-a', 'kp-c'] }, entries).length, 7);
  // 交叉条件：物理 单选 力学 重庆
  assert.equal(
    matchComposeEntries({ subjectIds: ['physics'], types: ['single'], tags: ['力学'], regions: ['重庆'] }, entries).length,
    5,
  );
});

test('previewCompose：近两年/旧卷命中数与补位数量', () => {
  const entries = fixtureEntries();
  const single = previewCompose({ types: ['single'], count: 7 }, entries);
  assert.deepEqual(
    {
      totalMatched: single.totalMatched,
      recentMatched: single.recentMatched,
      olderMatched: single.olderMatched,
      recentCount: single.recentCount,
      fallbackCount: single.fallbackCount,
      totalCount: single.totalCount,
      requestedCount: single.requestedCount,
      shortfall: single.shortfall,
    },
    { totalMatched: 10, recentMatched: 5, olderMatched: 5, recentCount: 5, fallbackCount: 2, totalCount: 7, requestedCount: 7, shortfall: 0 },
  );
  // 多选不足 → shortfall
  const multi = previewCompose({ types: ['multi'], count: 3 }, entries);
  assert.equal(multi.totalMatched, 1);
  assert.equal(multi.recentCount, 1);
  assert.equal(multi.fallbackCount, 0);
  assert.equal(multi.totalCount, 1);
  assert.equal(multi.shortfall, 2);
  // 请求超过全库 → 全库入选 + shortfall
  const all = previewCompose({ count: 30 }, entries);
  assert.equal(all.totalCount, 11);
  assert.equal(all.shortfall, 19);
  // refYear 偏移：2025 时 2026 仍属近两年
  const shifted = previewCompose({ types: ['single'], count: 5, refYear: 2025 }, entries);
  assert.equal(shifted.recentMatched, 5);
});

test('composePaperByTags：近两年优先（全部来自近两年）', () => {
  const entries = fixtureEntries();
  const result = composePaperByTags({ types: ['single'], count: 4 }, entries);
  assert.equal(result.totalCount, 4);
  assert.equal(result.recentCount, 4);
  assert.equal(result.fallbackCount, 0);
  assert.equal(result.shortfall, 0);
  assert.ok(result.questions.every((q) => q.paperId === result.paper.id));
  const selectedPapers = result.questions.map((q) => entries.find((e) => e.question.id === q.id).paper);
  assert.ok(selectedPapers.every((p) => p.year === 2026));
});

test('composePaperByTags：近两年不足时旧题自动补位，且旧题按年份新→旧补', () => {
  const entries = fixtureEntries();
  const result = composePaperByTags({ types: ['single'], count: 7 }, entries);
  assert.equal(result.totalCount, 7);
  assert.equal(result.recentCount, 5);
  assert.equal(result.fallbackCount, 2);
  const selected = result.questions.map((q) => entries.find((e) => e.question.id === q.id).paper);
  const fallbackPapers = selected.filter((p) => p.year < 2025);
  assert.equal(fallbackPapers.length, 2);
  assert.ok(fallbackPapers.every((p) => p.year === 2018), '旧题补位应先补最新的 2018 卷');
  assert.equal(result.paper.source.type, 'composed');
  assert.match(result.paper.source.note, /近两年 5 题/);
  assert.match(result.paper.source.note, /旧题补位 2 题/);
});

test('composePaperByTags：重庆优先（可关闭）', () => {
  const entries = fixtureEntries();
  // 开启：近两年单选池 = 3 重庆 + 2 全国；取 3 题应全为重庆
  for (let seed = 0; seed < 12; seed += 1) {
    const result = composePaperByTags({ types: ['single'], count: 3, seed: `cq-${seed}` }, entries);
    assert.equal(result.totalCount, 3);
    for (const q of result.questions) {
      const paper = entries.find((e) => e.question.id === q.id).paper;
      assert.equal(paper.region, '重庆', `seed ${seed} 应优先重庆卷`);
    }
  }
  // 关闭：至少有一个 seed 会抽到非重庆卷（3 重庆 + 2 全国，24 个 seed 全抽重庆概率极低）
  let nonCq = false;
  for (let seed = 0; seed < 24; seed += 1) {
    const result = composePaperByTags(
      { types: ['single'], count: 1, preferChongqing: false, seed: `no-cq-${seed}` },
      entries,
    );
    const paper = entries.find((e) => e.question.id === result.questions[0].id).paper;
    if (paper.region !== '重庆') nonCq = true;
  }
  assert.ok(nonCq, '关闭重庆优先后应能抽到全国卷');
});

test('composePaperByTags：preferRecentYears=false 时新旧题同池随机，旧卷可被抽中', () => {
  const entries = fixtureEntries();
  let oldPicked = false;
  for (let seed = 0; seed < 24; seed += 1) {
    const result = composePaperByTags(
      { types: ['single'], count: 1, preferRecentYears: false, seed: `old-${seed}` },
      entries,
    );
    const paper = entries.find((e) => e.question.id === result.questions[0].id).paper;
    if (paper.year < 2025) oldPicked = true;
  }
  assert.ok(oldPicked, '关闭近两年优先后新旧题同池随机，应能抽到旧卷');
});

test('composePaperByTags：同 criteria + 同 seed 确定性复现；不同 seed 换卷', () => {
  const entries = fixtureEntries();
  const a = composePaperByTags({ types: ['single'], count: 6, seed: 'alpha' }, entries);
  const b = composePaperByTags({ types: ['single'], count: 6, seed: 'alpha' }, entries);
  assert.equal(a.paper.id, b.paper.id);
  assert.deepEqual(a.paper.questionIds, b.paper.questionIds);
  assert.deepEqual(a.questions.map((q) => q.id), b.questions.map((q) => q.id));
  assert.match(a.paper.id, /^custom-[0-9a-f]{8}$/);
  const c = composePaperByTags({ types: ['single'], count: 6, seed: 'beta' }, entries);
  assert.notEqual(c.paper.id, a.paper.id);
});

test('composePaperByTags：生成卷结构（sections / 题号 / 分值 / 标签 / 档位）', () => {
  const entries = fixtureEntries();
  const result = composePaperByTags({ types: ['single'], count: 7, seed: 'struct' }, entries);
  const { paper, questions } = result;
  assert.equal(paper.examTier, 'custom');
  assert.equal(paper.reviewStatus, 'composed');
  assert.equal(paper.region, '智能组卷');
  assert.equal(paper.durationMinutes, COMPOSER_DEFAULT_DURATION);
  assert.equal(paper.subjectId, 'physics');
  assert.equal(paper.subjectName, '物理');
  assert.equal(paper.year, 2026);
  assert.equal(paper.source.publisher, '知星智能组卷');
  assert.equal(paper.score, questions.reduce((sum, q) => sum + q.score, 0));
  assert.equal(paper.score, 42);
  assert.equal(paper.questionIds.length, 7);
  assert.deepEqual(paper.questionIds, questions.map((q) => q.id));
  assert.equal(paper.sections.length, 1);
  assert.equal(paper.sections[0].title, '物理 · 客观题');
  assert.equal(paper.sections[0].score, 42);
  assert.equal(paper.sections[0].questionIds.length, 7);
  assert.equal(paper.notes.length, 2);
  assert.ok(paper.paperTags && paper.paperTags.length > 0);
  // 题号连续 1..n，档位被显式落库，section 名与 section 标题一致
  questions.forEach((question, index) => {
    assert.equal(question.number, index + 1);
    assert.equal(question.paperId, paper.id);
    assert.equal(question.section, '物理 · 客观题');
    assert.ok(['basic', 'standard', 'finale'].includes(question.tier));
  });
  // 题面沿用原题 id（作答记录仍落到原题）
  for (const question of questions) {
    assert.ok(entries.some((entry) => entry.question.id === question.id));
  }
  // 多科组卷 → 每科一个 section
  const multiSubject = fixtureEntries().map((entry) =>
    entry.paper.id === 'fx-2018-cq'
      ? { ...entry, paper: { ...entry.paper, subjectId: 'chemistry', subjectName: '化学' } }
      : entry,
  );
  const mixed = composePaperByTags({ types: ['single'], count: 7, seed: 'mix' }, multiSubject);
  assert.equal(mixed.paper.sections.length, 2, '多科组卷应分科分节');
  assert.deepEqual(mixed.paper.sections.map((s) => s.title), ['物理 · 客观题', '化学 · 客观题']);
  assert.equal(mixed.paper.subjectId, 'physics');
  assert.equal(mixed.paper.subjectName, '物理·化学 综合');
  const sectionQuestionCount = mixed.paper.sections.reduce((sum, s) => sum + s.questionIds.length, 0);
  assert.equal(sectionQuestionCount, mixed.questions.length);
});

test('composePaperByTags：全库真实数据可组卷（近两年优先 + 旧题补位）', () => {
  const entries = realEntries();
  const recentSingle = entries.filter((e) => e.question.type === 'single' && isRecentPaper(e.paper)).length;
  const count = 12;
  const result = composePaperByTags({ types: ['single'], count, seed: 'real' }, entries);
  assert.equal(result.totalCount, count);
  assert.equal(result.recentCount + result.fallbackCount, count);
  assert.equal(result.recentCount, Math.min(count, recentSingle), '近两年单选应优先选满');
  assert.equal(result.fallbackCount, count - Math.min(count, recentSingle), '不足部分由旧卷补位');
  assert.equal(result.shortfall, 0);
  const { paper, questions } = result;
  assert.match(paper.id, /^custom-[0-9a-f]{8}$/);
  assert.equal(paper.examTier, 'custom');
  assert.equal(questions.length, count);
  assert.equal(new Set(questions.map((q) => q.id)).size, count);
  // 每道题都是客观题且带 kpIds
  assert.ok(questions.every((q) => ['single', 'multi', 'fill'].includes(q.type)));
  assert.ok(questions.every((q) => q.kpIds.length > 0));
});

/* ------------------------------------------------------------------ */
/* 五、静态契约：/papers 中心 / 考试页 / 结果页 / App / 样式              */
/* ------------------------------------------------------------------ */

test('/papers 真题中心：PaperHub 存在且接入 App 路由与功能入口', () => {
  const hub = read('src/views/PaperHub.tsx');
  assert.ok(hub.length > 4000);
  assert.match(hub, /export default function PaperHub/);
  assert.match(hub, /近两年真题/);
  assert.match(hub, /历年母题库/);
  assert.match(hub, /按标签随机组卷/);
  assert.match(hub, /composePaperByTags/);
  assert.match(hub, /previewCompose/);
  assert.match(hub, /registerCustomPaper/);
  assert.match(hub, /isRecentPaper/);
  assert.match(hub, /paper-hub-older/);
  assert.match(hub, /composer-preset/);
  assert.match(hub, /\/paper\/\$\{/);

  const app = read('src/App.tsx');
  assert.match(app, /path === '\/papers'/);
  assert.match(app, /views\/PaperHub/);
  assert.match(app, /TAB_ROUTES = new Set\(\['\/', '\/subjects', '\/wrong', '\/stats', '\/settings'\]\)/);
  assert.match(app, /FULL_ROUTES = new Set\(\['\/session', '\/battle'\]\)/);

  const subjects = read('src/views/Subjects.tsx');
  assert.match(subjects, /真题中心/);
  assert.match(subjects, /navigate\('\/papers'\)/);
});

test('考试页：多选 / 填空 / 单题真实计时 / 客观题集合', () => {
  const exam = read('src/views/PaperExam.tsx');
  assert.match(exam, /objectiveQuestions\(paperQuestions\(paper\)\)/);
  assert.match(exam, /normalizeMultiAnswer/);
  assert.match(exam, /exam-fill-input/);
  assert.match(exam, /questionTimingsMs/);
  assert.match(exam, /gradePaperExam/);
  assert.match(exam, /<Markdown source=\{current\.stemText\} \/>/);
  assert.match(exam, /<Markdown inline source=\{text\} \/>/);
  assert.match(exam, /exam-hint/);
  assert.match(exam, /exam-fill/);
  assert.match(exam, /'multi'/);
  assert.match(exam, /'fill'/);
});

test('结果页：多选/填空自动判分、单题耗时、采分点自评、AI 评卷槽位', () => {
  const result = read('src/views/PaperResult.tsx');
  assert.match(result, /gradeObjectiveQuestion/);
  assert.match(result, /objectiveQuestions/);
  assert.match(result, /questionTimingsMs|resolveQuestionElapsed/);
  assert.match(result, /formatElapsed/);
  assert.match(result, /self-grade-rubric/);
  assert.match(result, /rubricPoints/);
  assert.match(result, /ai-grading-card/);
  assert.match(result, /session\.aiGradings/);
  assert.match(result, /aiGrading/);
  assert.match(result, /Phase 2/);
  assert.match(result, /partialCount|部分得分/);
  assert.match(result, /<Markdown source=\{question\.stemText\} \/>/);
  assert.match(result, /<Markdown source=\{question\.answerText\} \/>/);
  assert.match(result, /<Markdown source=\{question\.analysisText\} \/>/);
});

test('样式：Phase 1 关键类与移动端断点已落地', () => {
  const css = read('src/styles-exam.css');
  for (const selector of [
    '.exam-fill-input',
    '.exam-hint',
    '.exam-result-badge.is-partial',
    '.exam-result-sub',
    '.self-grade-rubric',
    '.self-grade-rubric-item',
    '.ai-grading-card',
    '.ai-grading-badge',
    '.paper-hub',
    '.paper-hub-tabs',
    '.paper-hub-older',
    '.paper-card',
    '.paper-card-actions',
    '.composer-panel',
    '.composer-preset',
    '.composer-preview-stats',
  ]) {
    assert.ok(css.includes(selector), `styles-exam.css 缺少 ${selector}`);
  }
  assert.match(css, /@media \(max-width: 719px\)[\s\S]*\.paper-hub-grid/);
});

test('check-content 脚本：校验多选/填空/综合题型与 tier 契约', () => {
  const script = read('scripts/check-content.mjs');
  assert.match(script, /'multi'/);
  assert.match(script, /'fill'/);
  assert.match(script, /tier/);
  assert.match(script, /answerText/);
});
