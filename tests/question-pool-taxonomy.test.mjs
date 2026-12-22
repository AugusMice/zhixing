import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  isAutoGradablePaperFill,
  paperQuestionToQuestion,
  resolvePaperQuestionSubjectId,
} from '../src/papers/adapt.ts';
import { paperSortWeight, regionPriority } from '../src/papers/composer.ts';
import {
  QUESTION_TYPE_LABELS,
  buildQuestionPool,
  computePoolFacets,
  filterPoolItems,
  normalizeQuestionType,
  sampleDrillQueue,
} from '../src/engine/questionPool.ts';
import {
  buildAllTaxonomyTrees,
  buildSubjectTaxonomyTree,
  buildTaxonomyIndex,
  collectDescendantKpIds,
} from '../src/engine/taxonomy.ts';
import { computeSubjectMastery } from '../src/engine/mastery.ts';
import { blankMatches, correctAnswerMarkdown } from '../src/lib/answers.ts';

const ROOT = process.cwd();
const PAPERS_DIR = path.join(ROOT, 'content', 'papers');
const QUESTIONS_DIR = path.join(ROOT, 'content', 'questions');
const KNOWLEDGE_DIR = path.join(ROOT, 'content', 'knowledge');

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

function loadRealPapersWithQuestions() {
  const papers = [];
  const questionsByPaper = new Map();
  for (const entry of fs.readdirSync(PAPERS_DIR, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const dir = path.join(PAPERS_DIR, entry.name);
    const paperPath = path.join(dir, 'paper.json');
    if (!fs.existsSync(paperPath)) continue;
    const paper = readJson(paperPath);
    const qs = paper.questionIds.map((qid) => {
      const m = String(qid).match(/(q\d+)$/);
      return readJson(path.join(dir, `${m[1]}.json`));
    });
    papers.push(paper);
    questionsByPaper.set(paper.id, qs);
  }
  papers.sort((a, b) => a.id.localeCompare(b.id));
  return {
    papers,
    questionsByPaper,
    lookup: (paper) => questionsByPaper.get(paper.id) ?? [],
  };
}

function loadRealBankQuestions() {
  const out = [];
  for (const name of fs.readdirSync(QUESTIONS_DIR)) {
    if (!name.endsWith('.json')) continue;
    const raw = readJson(path.join(QUESTIONS_DIR, name));
    const list = Array.isArray(raw) ? raw : raw.questions ?? [];
    out.push(...list);
  }
  return out;
}

function loadRealKps() {
  const out = [];
  for (const name of fs.readdirSync(KNOWLEDGE_DIR)) {
    if (!name.endsWith('.json')) continue;
    const raw = readJson(path.join(KNOWLEDGE_DIR, name));
    const list = Array.isArray(raw) ? raw : raw.knowledge ?? [];
    out.push(...list);
  }
  return out;
}

function loadRealSubjects() {
  const raw = readJson(path.join(ROOT, 'content', 'subjects.json'));
  return Array.isArray(raw) ? raw : raw.subjects ?? [];
}

/* ------------------------------------------------------------------ */
/* 1. adapt.ts：填空保真与复杂实验填空安全回退 + 跨科归属              */
/* ------------------------------------------------------------------ */

test('adapt.ts：8 道数学常规填空保留 FillQuestion 并兼容 AnswerInput，4 道物理实验填空安全回退 ShortQuestion', () => {
  const { papers, lookup } = loadRealPapersWithQuestions();
  const autoFills = [];
  const fallbackShorts = [];

  for (const paper of papers) {
    for (const pq of lookup(paper)) {
      if (pq.type !== 'fill') continue;
      const adapted = paperQuestionToQuestion(pq, paper);
      assert.ok(adapted, `${pq.id} 应能转换`);
      if (isAutoGradablePaperFill(pq)) {
        assert.equal(adapted.type, 'fill', `${pq.id} 应保持 fill 题型`);
        assert.equal(adapted.blanks.length, 1);
        assert.ok(adapted.blanks[0].accept.length >= 1);
        autoFills.push({ pq, adapted });
      } else {
        assert.equal(adapted.type, 'short', `${pq.id} 复杂实验填空应回退 short`);
        assert.deepEqual(adapted.rubric, []);
        assert.equal(adapted.maxScore, pq.score);
        assert.ok(adapted.reference && adapted.reference.length > 0);
        fallbackShorts.push({ pq, adapted });
      }
    }
  }

  assert.equal(autoFills.length, 8, '数学常规填空应为 8 道');
  assert.equal(fallbackShorts.length, 4, '物理复杂实验填空应为 4 道');

  const byId = new Map(autoFills.map((item) => [item.pq.id, item.adapted]));
  assert.equal(blankMatches('240', byId.get('gk-2020-math-q14').blanks[0].accept), true);
  assert.equal(blankMatches('（2）（3）', byId.get('gk-2020-math-q16').blanks[0].accept), true);
  assert.equal(blankMatches('(2) (3)', byId.get('gk-2020-math-q16').blanks[0].accept), true);
  assert.equal(blankMatches('\\sqrt{2}', byId.get('gk-2025-math-q12').blanks[0].accept), true);
  assert.equal(blankMatches('$\\sqrt{2}$', byId.get('gk-2025-math-q12').blanks[0].accept), true);
  assert.equal(blankMatches('sqrt(2)', byId.get('gk-2025-math-q12').blanks[0].accept), true);
  assert.equal(blankMatches('-4', byId.get('gk-2025-math-q13').blanks[0].accept), true);
  assert.equal(blankMatches('9/4', byId.get('gk-2025-math-q14').blanks[0].accept), true);
  assert.equal(blankMatches('\\frac{9}{4}', byId.get('gk-2025-math-q14').blanks[0].accept), true);
  assert.equal(blankMatches('24', byId.get('gk-2026-math-q12').blanks[0].accept), true);
  assert.equal(blankMatches('(4,+\\infty)', byId.get('gk-2026-math-q13').blanks[0].accept), true);
  assert.equal(blankMatches('\\frac{5\\sqrt{3}}{4}', byId.get('gk-2026-math-q14').blanks[0].accept), true);
  // 错误答案仍应判错
  assert.equal(blankMatches('241', byId.get('gk-2020-math-q14').blanks[0].accept), false);
  // 展示首项保留原始 LaTeX 便于 KaTeX 渲染
  assert.equal(correctAnswerMarkdown(byId.get('gk-2025-math-q12')), '$\\sqrt{2}$');

  // 边界用例：命题序号连写 `(1)(2)` 允许自动判分，长说明与分问拒绝
  assert.equal(isAutoGradablePaperFill({ type: 'fill', answer: '(1)(2)', answerText: '(1)(2)' }), true);
  assert.equal(isAutoGradablePaperFill({ type: 'fill', answer: '(1) 3；(2) 5', answerText: '(1) 3；(2) 5' }), false);
  assert.equal(isAutoGradablePaperFill({ type: 'fill', answer: '见解析', answerText: '见解析' }), false);
  assert.equal(isAutoGradablePaperFill({ type: 'single', answer: 'A', answerText: 'A' }), false);

  // answer 简洁但 answerText 冗长时，accept 不应混入整段解析文字
  const concise = paperQuestionToQuestion(
    {
      id: 'edge-fill-1',
      paperId: 'p1',
      number: 1,
      section: '填空题',
      type: 'fill',
      score: 5,
      stemText: '测试填空',
      answer: '240',
      answerText: '展开式通项为 C_6^r，令 12-3r=0 得 r=4，故常数项为 240。',
      answerKind: 'official',
      sourcePage: '',
      analysisPage: '',
      reviewStatus: 'crop-ok',
      tags: ['二项式'],
      kpIds: ['math-binomial'],
    },
    {
      id: 'p1',
      title: '测试卷',
      shortTitle: '测试卷',
      subjectId: 'math',
      subjectName: '数学',
      region: '重庆',
      year: 2026,
      score: 5,
      durationMinutes: 10,
      assetBase: '',
      source: { publisher: 'test', type: 'text-latex', note: '' },
      sections: [],
      questionIds: ['edge-fill-1'],
      reviewStatus: 'draft',
      notes: [],
    },
  );
  assert.equal(concise.type, 'fill');
  assert.deepEqual(concise.blanks[0].accept, ['240']);
});

test('adapt.ts：跨科定制卷按题级 subjectId / kpIds 前缀归属真实科目', () => {
  const customPaper = {
    id: 'custom-mix',
    title: '物理·化学·政治 综合组卷',
    shortTitle: '综合组卷',
    subjectId: 'physics',
    subjectName: '物理·化学·政治 综合',
    region: '智能组卷',
    year: 2026,
    score: 20,
    durationMinutes: 25,
    examTier: 'custom',
    paperTags: ['跨科', '自定义'],
    assetBase: '',
    source: { publisher: '知星智能组卷', type: 'composed', note: '' },
    sections: [],
    questionIds: [],
    reviewStatus: 'composed',
    notes: [],
  };

  const basePq = {
    paperId: 'custom-mix',
    number: 1,
    section: '客观题',
    type: 'single',
    score: 5,
    stemText: '题干',
    options: [{ key: 'A', text: '1' }, { key: 'B', text: '2' }],
    answer: 'A',
    answerKind: 'official',
    sourcePage: '',
    analysisPage: '',
    reviewStatus: 'crop-ok',
    tags: ['测试'],
  };

  assert.equal(paperQuestionToQuestion({ ...basePq, id: 'c1', kpIds: ['chem-redox'] }, customPaper).subjectId, 'chemistry');
  assert.equal(paperQuestionToQuestion({ ...basePq, id: 'c2', kpIds: ['pol-dialectics'] }, customPaper).subjectId, 'politics');
  assert.equal(paperQuestionToQuestion({ ...basePq, id: 'c3', kpIds: ['math-derivative'] }, customPaper).subjectId, 'math');
  assert.equal(paperQuestionToQuestion({ ...basePq, id: 'c4', kpIds: ['chn-poetry'] }, customPaper).subjectId, 'chinese');
  assert.equal(paperQuestionToQuestion({ ...basePq, id: 'c5', kpIds: ['eng-reading'] }, customPaper).subjectId, 'english');
  assert.equal(paperQuestionToQuestion({ ...basePq, id: 'c6', kpIds: ['geo-climate'] }, customPaper).subjectId, 'geography');
  // 显式题级 subjectId 优先级最高
  assert.equal(
    resolvePaperQuestionSubjectId({ ...basePq, id: 'c7', subjectId: 'biology', kpIds: ['chem-redox'] }, customPaper),
    'biology',
  );
  // 仅靠 paperTags 标注跨科也能触发推断
  const taggedPaper = { ...customPaper, examTier: undefined, reviewStatus: 'draft', source: { publisher: 'x', type: 'text-latex', note: '' } };
  assert.equal(resolvePaperQuestionSubjectId({ ...basePq, id: 'c8', kpIds: ['chem-acid'] }, taggedPaper), 'chemistry');
  // 普通单科卷严格保留 paper.subjectId
  const regularPaper = { ...taggedPaper, paperTags: ['高考', '真题', '物理'], subjectId: 'physics' };
  assert.equal(resolvePaperQuestionSubjectId({ ...basePq, id: 'c9', kpIds: ['chem-acid'] }, regularPaper), 'physics');
});

test('PaperExam.tsx：使用 paper.durationMinutes || CHOICE_EXAM_MINUTES 生效自定义限时', () => {
  const src = fs.readFileSync(path.join(ROOT, 'src', 'views', 'PaperExam.tsx'), 'utf8');
  assert.match(src, /makePaperExam\(paper,\s*questions,\s*paper\.durationMinutes\s*\|\|\s*CHOICE_EXAM_MINUTES\)/);
});

test('composer.ts：paperSortWeight 与 regionPriority 排序稳定', () => {
  assert.equal(regionPriority({ region: '重庆', title: '2026 重庆卷' }), 0);
  assert.equal(regionPriority({ region: '全国', title: '2026 全国 II 卷' }), 1);
  assert.equal(regionPriority({ region: '陕西', title: '2026 陕西卷' }), 2);

  const wCq26 = paperSortWeight({ year: 2026, region: '重庆', title: '2026 重庆物理', examTier: 'gaokao-provincial' });
  const wCq25 = paperSortWeight({ year: 2025, region: '重庆', title: '2025 重庆物理', examTier: 'gaokao-provincial' });
  const wNat2_26 = paperSortWeight({ year: 2026, region: '全国', title: '2026 全国II数学', examTier: 'gaokao-national-2' });
  const wNat2_25 = paperSortWeight({ year: 2025, region: '全国', title: '2025 全国II数学', examTier: 'gaokao-national-2' });
  const wShx26 = paperSortWeight({ year: 2026, region: '陕西', title: '2026 陕西卷', examTier: 'gaokao-provincial' });
  const wNat20 = paperSortWeight({ year: 2020, region: '全国', title: '2020 全国卷', examTier: 'gaokao-national' });
  const wNat15 = paperSortWeight({ year: 2015, region: '全国', title: '2015 全国卷', examTier: 'gaokao-national' });

  assert.ok(wCq26 < wCq25);
  assert.ok(wCq25 < wNat2_26);
  assert.ok(wNat2_26 < wNat2_25);
  assert.ok(wNat2_25 < wShx26);
  assert.ok(wShx26 < wNat20);
  assert.ok(wNat20 < wNat15);
});

/* ------------------------------------------------------------------ */
/* 2. questionPool.ts：统一索引、去重合并、题型归一化、骨架过滤、分面   */
/* ------------------------------------------------------------------ */

test('questionPool.ts：真题 + 题库去重合并、题型归一化、51test 骨架卷过滤与分面一致性', () => {
  const { papers, lookup } = loadRealPapersWithQuestions();
  const bankQuestions = loadRealBankQuestions();
  const adaptedPaperQuestions = papers.flatMap((paper) =>
    lookup(paper)
      .map((pq) => paperQuestionToQuestion(pq, paper))
      .filter(Boolean),
  );

  assert.equal(normalizeQuestionType('multi'), 'multiple');
  assert.equal(normalizeQuestionType('multiple'), 'multiple');
  assert.equal(normalizeQuestionType('unknown'), null);
  assert.deepEqual(QUESTION_TYPE_LABELS, {
    single: '单选',
    multiple: '多选',
    judge: '判断',
    fill: '填空',
    short: '大题',
  });

  // 刻意把 PAPER_QUESTIONS 混入 bankQuestions，模拟 AppState.questions，验证不会重复收录
  const pool = buildQuestionPool([...bankQuestions, ...adaptedPaperQuestions], papers, lookup);
  assert.equal(pool.items.length, bankQuestions.length + 215, '应精确去重合并全部题库与 215 道真题');
  assert.equal(pool.byId.get('gk-2025-math-q09').type, 'multiple');
  assert.equal(pool.byId.get('gk-2025-math-q12').type, 'fill');
  assert.equal(pool.byId.get('gk-2025-math-q12').playability, 'text-auto');
  assert.equal(pool.byId.get('cq-2025-phy-q11').type, 'short');
  assert.equal(pool.byId.get('cq-2025-phy-q11').playability, 'text-short');
  // cq-2026-chem 现在 18 题都带文字化题干（stemText 非空），因此由图片兜底转为文字优先。
  assert.equal(pool.byId.get('cq2026-chem-q01').playability, 'text-auto');
  assert.equal(pool.byId.get('cq2026-chem-q15').playability, 'text-short');
  assert.equal(pool.byId.get('t51-cq-2025-math-q01').playability, 'skeleton-locked');

  // 骨架卷默认过滤，共 4 卷 × 7 题 = 28 题
  const playable = filterPoolItems(pool, {});
  const withSkeleton = filterPoolItems(pool, { excludeSkeleton: false });
  assert.equal(withSkeleton.length - playable.length, 28);
  assert.ok(playable.every((item) => item.playability !== 'skeleton-locked'));

  // 难度区间、标签与排除集合筛选
  const hardMath = filterPoolItems(pool, { subjectIds: ['math'], difficultyRange: [4, 5], tags: ['导数'] });
  assert.ok(hardMath.length > 0);
  assert.ok(hardMath.every((item) => item.difficulty >= 4 && item.difficulty <= 5 && item.tags.includes('导数')));
  const withoutFirst = filterPoolItems(pool, {
    subjectIds: ['math'],
    difficultyRange: [4, 5],
    tags: ['导数'],
    excludeQuestionIds: [hardMath[0].id],
  });
  assert.equal(withoutFirst.length, hardMath.length - 1);

  // 仅真题 + 仅自动判分
  const autoPaper = filterPoolItems(pool, { source: 'paper', onlyAutoGradable: true });
  assert.ok(autoPaper.length > 100);
  assert.ok(autoPaper.every((item) => item.sourceKind === 'paper'));
  assert.ok(autoPaper.every((item) => ['text-auto', 'image-auto'].includes(item.playability)));
  assert.ok(autoPaper.some((item) => item.id === 'gk-2025-math-q12' && item.type === 'fill'));

  // 分面计数不变量
  const facets = computePoolFacets(pool, { subjectIds: ['math'] });
  assert.equal(facets.bySource.paper + facets.bySource.bank, facets.total);
  assert.equal(
    Object.values(facets.byType).reduce((s, n) => s + n, 0),
    facets.total,
  );
  assert.equal(
    Object.values(facets.bySubject).reduce((s, n) => s + n, 0),
    facets.total,
  );
  assert.equal(Object.keys(facets.bySubject).length, 1);
  assert.ok(facets.byType.fill >= 8);
  assert.ok(facets.byType.multiple >= 6);

  // 未传 taxonomyIndex 时带 books 筛选安全返回空数组
  assert.equal(filterPoolItems(pool, { books: ['必修第一册'] }).length, 0);
});

test('questionPool.ts：sampleDrillQueue 支持薄弱优先、跳过已熟练、近两年重庆优先与确定性随机', () => {
  const { papers, lookup } = loadRealPapersWithQuestions();
  const bankQuestions = loadRealBankQuestions();
  const pool = buildQuestionPool(bankQuestions, papers, lookup);

  // 同种子确定性复现
  const runA = sampleDrillQueue(pool, { subjectIds: ['math'], count: 12, seed: 'drill-1' });
  const runB = sampleDrillQueue(pool, { subjectIds: ['math'], count: 12, seed: 'drill-1' });
  assert.deepEqual(runA.queue, runB.queue);
  assert.equal(runA.queue.length, 12);
  assert.equal(runA.paperCount + runA.bankCount, 12);
  assert.equal(
    Object.values(runA.breakdownByType).reduce((s, n) => s + n, 0),
    12,
  );

  // count 夹紧到 1..50
  assert.equal(sampleDrillQueue(pool, { count: 200, seed: 'cap' }).queue.length, 50);
  assert.equal(sampleDrillQueue(pool, { count: 0, seed: 'min' }).queue.length, 1);

  // 真题模式下，近两年重庆卷与全国 II 卷排在旧卷之前
  const paperDrill = sampleDrillQueue(pool, {
    source: 'paper',
    types: ['single'],
    count: 20,
    preferRecent: true,
    preferChongqing: true,
    seed: 'recent-cq',
  });
  assert.ok(paperDrill.items.every((item) => item.paperMeta.year >= 2025));
  assert.equal(paperDrill.items[0].paperMeta.region, '重庆');
  assert.equal(paperDrill.items[0].paperMeta.year, 2026);

  // preferPaper 优先抽真题
  const preferPaperRes = sampleDrillQueue(pool, {
    subjectIds: ['physics'],
    types: ['single'],
    count: 10,
    preferPaper: true,
    seed: 'pp',
  });
  assert.equal(preferPaperRes.paperCount, 10);

  // 薄弱优先 + 跳过已熟练（>=0.85 或近期刚做对）
  const kpStats = new Map([
    ['phy-interaction', { kpId: 'phy-interaction', attempts: 5, correct: 1, mastery: 0.2, lastAt: 1, questionCount: 5, attemptedQuestions: 3 }],
    ['phy-ohm', { kpId: 'phy-ohm', attempts: 10, correct: 10, mastery: 0.92, lastAt: 2, questionCount: 5, attemptedQuestions: 5 }],
  ]);
  const weakItems = filterPoolItems(pool, { kpIds: ['phy-interaction'] });
  const masteredItems = filterPoolItems(pool, { kpIds: ['phy-ohm'] }).filter(
    (item) => item.kpIds.length === 1 && item.kpIds[0] === 'phy-ohm',
  );
  assert.ok(weakItems.length > 0 && masteredItems.length > 0);

  const weakRes = sampleDrillQueue(pool, {
    kpIds: ['phy-interaction', 'phy-ohm'],
    kpStats,
    weakFirst: true,
    excludeMastered: true,
    recentCorrectIds: new Set([weakItems[0].id]),
    count: 50,
    seed: 'weak-test',
  });
  assert.ok(!weakRes.queue.includes(weakItems[0].id), '近期做对题应被跳过');
  for (const mItem of masteredItems) {
    assert.ok(!weakRes.queue.includes(mItem.id), `纯已熟练 KP 题 ${mItem.id} 应被跳过`);
  }
  assert.ok(weakRes.items[0].kpIds.includes('phy-interaction'), '低掌握度 KP 题应排在最前');
});

/* ------------------------------------------------------------------ */
/* 3. taxonomy.ts：四级目录树 + 无 book 科目回退 + 聚合与 O(1) 筛选     */
/* ------------------------------------------------------------------ */

test('taxonomy.ts：四级树 book→unit→topic→kp 构建、去重计数、掌握度聚合与 O(1) 筛选', () => {
  const subject = { id: 'physics', name: '物理', color: '#4f9', order: 1 };
  const kps = [
    { id: 'phy-t1', subjectId: 'physics', name: '匀变速', book: '必修第一册', unit: '第二章', topic: '运动学', order: 2, parents: [] },
    { id: 'phy-t2', subjectId: 'physics', name: '自由落体', book: '必修第一册', unit: '第二章', topic: '运动学', order: 1, parents: ['phy-t1'] },
    { id: 'phy-t3', subjectId: 'physics', name: '打点计时器', book: '必修第一册', unit: '第二章', order: 3, parents: [] },
    { id: 'phy-t4', subjectId: 'physics', name: '牛顿第一定律', book: '必修第一册', unit: '第四章', order: 10, parents: [] },
    { id: 'phy-t5', subjectId: 'physics', name: '共点力平衡', book: '必修第二册', unit: '第一章', topic: '静力学', order: 20, parents: [] },
  ];
  const kpStats = new Map([
    ['phy-t1', { kpId: 'phy-t1', attempts: 4, correct: 4, mastery: 0.8, lastAt: 1, questionCount: 0, attemptedQuestions: 0 }],
    ['phy-t2', { kpId: 'phy-t2', attempts: 2, correct: 1, mastery: 0.4, lastAt: 2, questionCount: 0, attemptedQuestions: 0 }],
    ['phy-t4', { kpId: 'phy-t4', attempts: 3, correct: 3, mastery: 0.7, lastAt: 3, questionCount: 0, attemptedQuestions: 0 }],
  ]);

  const fakeBank = [
    // 同时关联 phy-t1 和 phy-t2：在同一专题/单元/册下只能计数 1 次！
    { id: 'bq1', subjectId: 'physics', type: 'single', kpIds: ['phy-t1', 'phy-t2'], stem: 'q1', options: [{ key: 'A', text: '1' }], answer: 'A', difficulty: 2 },
    { id: 'bq2', subjectId: 'physics', type: 'fill', kpIds: ['phy-t4'], stem: 'q2', blanks: [{ accept: ['1'] }], difficulty: 3 },
  ];
  const fakePaper = {
    id: 'fp1',
    title: '测试真题',
    shortTitle: '测试真题',
    subjectId: 'physics',
    subjectName: '物理',
    region: '重庆',
    year: 2026,
    score: 6,
    durationMinutes: 30,
    assetBase: '',
    source: { publisher: 'test', type: 'text-latex', note: '' },
    sections: [],
    questionIds: ['fp1-q1'],
    reviewStatus: 'draft',
    notes: [],
  };
  const fakePaperQs = [
    {
      id: 'fp1-q1',
      paperId: 'fp1',
      number: 1,
      section: '单选',
      type: 'single',
      score: 6,
      stemText: '真题题干',
      options: [{ key: 'A', text: '1' }],
      answer: 'A',
      answerKind: 'official',
      sourcePage: '',
      analysisPage: '',
      reviewStatus: 'crop-ok',
      tags: ['测试'],
      kpIds: ['phy-t1', 'phy-t2'],
    },
  ];

  const pool = buildQuestionPool(fakeBank, [fakePaper], () => fakePaperQs);
  const index = buildTaxonomyIndex(kps);
  const tree = buildSubjectTaxonomyTree(subject, kps, kpStats, pool);

  assert.equal(tree.level, 'subject');
  assert.equal(tree.totalKpCount, 5);
  assert.equal(tree.attemptedKpCount, 3);
  assert.equal(tree.masteredKpCount, 1); // 0.8 (>= 0.75，与已熟练 ≥75 口径一致)
  assert.equal(tree.weakKpCount, 1); // 0.4 (< 0.55，与薄弱优先 <55 口径一致)
  assert.equal(Math.round(tree.mastery * 1000) / 1000, Math.round(((0.8 + 0.4 + 0.7) / 3) * 1000) / 1000);
  assert.equal(tree.score, Math.round(((0.8 + 0.4 + 0.7) / 3) * 100));
  assert.equal(tree.questionCount, 3, '多 KP 题目不应在父节点重复计数');
  assert.equal(tree.paperQuestionCount, 1);

  // book 层按最小 order 排序
  assert.deepEqual(tree.children.map((n) => n.label), ['必修第一册', '必修第二册']);
  const book1 = tree.children[0];
  assert.equal(book1.level, 'book');
  assert.deepEqual(book1.children.map((n) => n.label), ['第二章', '第四章']);

  // 第二章混合了有 topic 与无 topic 的 KP -> 无 topic 归入「通用专题」
  const ch2 = book1.children[0];
  assert.equal(ch2.level, 'unit');
  assert.deepEqual(ch2.children.map((n) => n.label), ['运动学', '通用专题']);
  const motionTopic = ch2.children[0];
  assert.equal(motionTopic.level, 'topic');
  assert.equal(motionTopic.questionCount, 2);
  assert.equal(motionTopic.paperQuestionCount, 1);
  assert.equal(motionTopic.score, 60); // (0.8 + 0.4) / 2
  assert.deepEqual(motionTopic.children.map((n) => n.kpId), ['phy-t2', 'phy-t1'], '同专题内按 order 升序');

  // 第四章全部 KP 均无 topic -> 直挂 kp 叶节点
  const ch4 = book1.children[1];
  assert.equal(ch4.children.length, 1);
  assert.equal(ch4.children[0].level, 'kp');
  assert.equal(ch4.children[0].kpId, 'phy-t4');

  // 未接触的册 -> mastery / score 均为 null
  const book2 = tree.children[1];
  assert.equal(book2.mastery, null);
  assert.equal(book2.score, null);
  assert.equal(book2.questionCount, 0);

  // collectDescendantKpIds 兼容所有层级与无预填 kpIds 的合成节点
  assert.deepEqual(collectDescendantKpIds(book1).sort(), ['phy-t1', 'phy-t2', 'phy-t3', 'phy-t4']);
  assert.deepEqual(collectDescendantKpIds({ ...book1, kpIds: [] }).sort(), ['phy-t1', 'phy-t2', 'phy-t3', 'phy-t4']);
  assert.deepEqual(collectDescendantKpIds(ch4.children[0]), ['phy-t4']);

  // taxonomyIndex O(1) 配合 questionPool 筛选
  assert.deepEqual(filterPoolItems(pool, { books: ['必修第一册'], topics: ['运动学'] }, index).map((i) => i.id).sort(), ['bq1', 'fp1-q1']);
  assert.deepEqual(filterPoolItems(pool, { units: ['第四章'] }, index).map((i) => i.id), ['bq2']);
  assert.equal(filterPoolItems(pool, { books: ['必修第二册'] }, index).length, 0);
});

test('taxonomy.ts：真实无 book 科目优雅回退 group→kp，且根节点掌握度与 computeSubjectMastery 一致', () => {
  const subjects = loadRealSubjects();
  const kps = loadRealKps();
  const bankQuestions = loadRealBankQuestions();
  const { papers, lookup } = loadRealPapersWithQuestions();
  const pool = buildQuestionPool(bankQuestions, papers, lookup);

  const kpStats = new Map();
  kps.forEach((kp, i) => {
    if (i % 3 === 0) {
      kpStats.set(kp.id, {
        kpId: kp.id,
        attempts: 3,
        correct: i % 2 === 0 ? 3 : 1,
        mastery: i % 2 === 0 ? 0.85 : 0.35,
        lastAt: 1000 + i,
        questionCount: 1,
        attemptedQuestions: 1,
      });
    }
  });

  const trees = buildAllTaxonomyTrees(subjects, kps, kpStats, pool);
  assert.equal(trees.length, subjects.length);

  const populatedSubjectIds = new Set(kps.map((kp) => kp.subjectId));
  for (const tree of trees) {
    assert.equal(tree.level, 'subject');
    if (populatedSubjectIds.has(tree.subjectId)) {
      assert.ok(tree.children.length > 0, `${tree.subjectId} 应有子节点`);
    } else {
      assert.equal(tree.children.length, 0, `${tree.subjectId} 无知识点时应返回空子节点`);
    }
    for (const child of tree.children) {
      assert.ok(child.level === 'group' || child.level === 'book');
    }
    const expected = computeSubjectMastery(tree.subjectId, kps, kpStats);
    if (expected == null) {
      assert.equal(tree.mastery, null);
      assert.equal(tree.score, null);
    } else {
      assert.ok(Math.abs(tree.mastery - expected) < 1e-12, `${tree.subjectId} 掌握度应与 computeSubjectMastery 一致`);
      assert.equal(tree.score, Math.round(expected * 100));
    }
  }
});
