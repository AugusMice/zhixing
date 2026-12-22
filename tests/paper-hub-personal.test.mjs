import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  PAPER_WEAK_BELOW,
  PAPER_WEAK_WITHIN_DAYS,
  TARGETED_DEFAULT_COUNT,
  TARGETED_DEFAULT_TITLE,
  TARGETED_MAX_COUNT,
  TARGETED_MAX_DURATION,
  TARGETED_MIN_COUNT,
  TARGETED_MIN_DURATION,
  attemptScoreRatio,
  buildPersonalPaperReport,
  buildTargetedCriteria,
  computeWeakKps,
  summarizePaperRecords,
} from '../src/papers/personal.ts';
import {
  isSkeletonPaper,
  isSkeletonPaperQuestion,
} from '../src/papers/index.ts';
import {
  composePaperByTags,
  matchComposeEntries,
  previewCompose,
} from '../src/papers/composer.ts';

const ROOT = process.cwd();
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

const DAY_MS = 86_400_000;
const MIN_MS = 60_000;
const NOW = Date.UTC(2026, 5, 20, 12, 0, 0);

/* ------------------------------------------------------------------ */
/* 夹具：真实形状的 Paper / PaperExamSession / Attempt                   */
/* ------------------------------------------------------------------ */

const mathPaper = {
  id: 'p-math-2026',
  title: '2026 重庆数学真题',
  shortTitle: '2026 数学',
  subjectId: 'math',
  subjectName: '数学',
  year: 2026,
  score: 150,
  durationMinutes: 120,
  questionIds: ['q1', 'q2', 'q3', 'q4'],
  reviewStatus: 'draft',
};

const physicsPaper = {
  id: 'p-phy-2025',
  title: '2025 重庆物理真题',
  shortTitle: '2025 物理',
  subjectId: 'physics',
  subjectName: '物理',
  year: 2025,
  score: 100,
  durationMinutes: 75,
  questionIds: ['q5', 'q6'],
  reviewStatus: 'draft',
};

/** 没有 title，只有 shortTitle；也没有 .score 级别的显式 maxScore，用于测试回退口径 */
const fallbackPaper = {
  id: 'p-fallback',
  title: '',
  shortTitle: '回退标题卷',
  subjectId: 'math',
  subjectName: '数学',
  year: 2024,
  score: 100,
  durationMinutes: 60,
  questionIds: ['f1', 'f2'],
  reviewStatus: 'draft',
};

const papersById = new Map([
  [mathPaper.id, mathPaper],
  [physicsPaper.id, physicsPaper],
  [fallbackPaper.id, fallbackPaper],
]);
const getFixturePaper = (id) => papersById.get(id);

const sessionMath = {
  id: 's-math',
  paperId: mathPaper.id,
  startedAt: NOW - 30 * MIN_MS,
  endsAt: NOW + 90 * MIN_MS,
  submittedAt: NOW,
  status: 'submitted',
  durationMinutes: 120,
  answers: { q1: 'A', q2: '   ', q3: 'B' },
  questionCount: 4,
  score: 120,
  maxScore: 150,
  partialCount: 2,
};

const sessionPhysics = (() => {
  const endsAt = NOW - 5 * DAY_MS;
  return {
    id: 's-phy',
    paperId: physicsPaper.id,
    startedAt: endsAt - 50 * MIN_MS,
    endsAt,
    submittedAt: endsAt - 500,
    status: 'submitted',
    durationMinutes: 75,
    answers: { q5: 'A', q6: 'C' },
    questionCount: 2,
    score: 66,
    maxScore: 100,
    partialCount: 0,
  };
})();

const sessionFallback = {
  id: 's-fallback',
  paperId: fallbackPaper.id,
  startedAt: NOW - 2 * DAY_MS - 20 * MIN_MS,
  endsAt: NOW - 2 * DAY_MS + 40 * MIN_MS,
  submittedAt: NOW - 2 * DAY_MS,
  status: 'submitted',
  answers: { f1: 'A' },
  // 没有 questionCount / maxScore / durationMinutes，全部走 paper 回退
  score: 85,
};

function attempt(overrides = {}) {
  return {
    id: 'a-default',
    qid: 'q-default',
    ts: NOW - 1_000,
    correct: false,
    grade: 'wrong',
    elapsedMs: 10_000,
    mode: 'paper',
    sessionId: 's-fixture',
    ...overrides,
  };
}

function question(overrides = {}) {
  return {
    id: 'q-default',
    subjectId: 'math',
    type: 'single',
    stem: '题干',
    kpIds: [],
    ...overrides,
  };
}

/* ------------------------------------------------------------------ */
/* 1. 单次作答得分率：多选半对 / 自评 / 回退                              */
/* ------------------------------------------------------------------ */

test('attemptScoreRatio：多选半对按 score/maxScore 计，缺省回退 correct 0/1 并钳制 0~1', () => {
  assert.equal(attemptScoreRatio({ correct: false, score: 2, maxScore: 4 }), 0.5, '多选露选半对 = 2/4');
  assert.equal(attemptScoreRatio({ correct: true, score: 4, maxScore: 4 }), 1);
  assert.equal(attemptScoreRatio({ correct: false, score: 3, maxScore: 5 }), 3 / 5, '自评非整数得分率原样计');
  assert.equal(attemptScoreRatio({ correct: false, score: 6, maxScore: 4 }), 1, '超出满分钳到 1');
  assert.equal(attemptScoreRatio({ correct: false, score: -1, maxScore: 4 }), 0, '负分钳到 0');
  assert.equal(attemptScoreRatio({ correct: false, score: 3, maxScore: 0 }), 0, 'maxScore<=0 时回退 correct');
  assert.equal(attemptScoreRatio({ correct: true, score: 3, maxScore: 0 }), 1, 'maxScore<=0 时回退 correct');
  assert.equal(attemptScoreRatio({ correct: true, score: Number.NaN, maxScore: 4 }), 1, 'score 非有限数时回退');
  assert.equal(attemptScoreRatio({ correct: false }), 0, '无 score 字段的旧 Attempt 走 correct');
  assert.equal(PAPER_WEAK_BELOW, 0.75);
  assert.equal(PAPER_WEAK_WITHIN_DAYS, 60);
});

/* ------------------------------------------------------------------ */
/* 2. 个人真题战绩汇总                                                   */
/* ------------------------------------------------------------------ */

test('summarizePaperRecords：只计已交卷且能找回试卷的会话，汇总得分/用时/超时/部分得分/空题', () => {
  const sessions = [
    sessionMath,
    sessionPhysics,
    sessionFallback,
    { id: 's-doing', paperId: mathPaper.id, status: 'doing', startedAt: NOW, endsAt: NOW, submittedAt: NOW, score: 150, maxScore: 150 },
    { id: 's-gone', paperId: 'p-deleted', status: 'submitted', startedAt: NOW, endsAt: NOW, submittedAt: NOW - DAY_MS, score: 90, maxScore: 100 },
    { id: 's-nosubmit', paperId: mathPaper.id, status: 'submitted', startedAt: NOW, endsAt: NOW, score: 100, maxScore: 150 },
  ];
  const summary = summarizePaperRecords(sessions, getFixturePaper);

  assert.equal(summary.totalAttempts, 3, 'doing / 找不到试卷 / 无 submittedAt 的会话全部忽略');
  assert.equal(summary.totalScore, 120 + 66 + 85);
  assert.equal(summary.totalMaxScore, 150 + 100 + 100);
  assert.ok(Math.abs(summary.averageRatio - 271 / 350) < 1e-12);
  assert.equal(summary.bestRatio, 0.85);
  assert.equal(summary.totalElapsedMs, 1_800_000 + 2_999_500 + 1_200_000);
  assert.equal(summary.averageElapsedMs, Math.round((1_800_000 + 2_999_500 + 1_200_000) / 3));
  assert.equal(summary.timeoutCount, 1);
  assert.equal(summary.partialCount, 2);

  assert.equal(summary.recent.length, 3);
  assert.deepEqual(summary.recent.map((row) => row.sessionId), ['s-math', 's-fallback', 's-phy'], '按提交时间降序');

  const [mathRow, fallbackRow, phyRow] = summary.recent;
  assert.equal(mathRow.paperId, mathPaper.id);
  assert.equal(mathRow.title, '2026 重庆数学真题');
  assert.equal(mathRow.subjectId, 'math');
  assert.equal(mathRow.subjectName, '数学');
  assert.equal(mathRow.ratio, 0.8);
  assert.equal(mathRow.durationMinutes, 120);
  assert.equal(mathRow.elapsedMs, 1_800_000);
  assert.equal(mathRow.timeout, false);
  assert.equal(mathRow.answeredCount, 2, '空白字符串答案不算已答');
  assert.equal(mathRow.blankCount, 2);
  assert.equal(mathRow.questionCount, 4);
  assert.equal(mathRow.partialCount, 2);

  assert.equal(fallbackRow.title, '回退标题卷', '无 title 时回退 shortTitle');
  assert.equal(fallbackRow.maxScore, 100, 'session 无 maxScore 时回退 paper.score');
  assert.equal(fallbackRow.ratio, 0.85);
  assert.equal(fallbackRow.durationMinutes, 60, 'session 无 durationMinutes 时回退 paper.durationMinutes');
  assert.equal(fallbackRow.questionCount, 2, 'session 无 questionCount 时回退 paper.questionIds.length');
  assert.equal(fallbackRow.answeredCount, 1);
  assert.equal(fallbackRow.blankCount, 1);
  assert.equal(fallbackRow.elapsedMs, 20 * MIN_MS);
  assert.equal(fallbackRow.partialCount, 0);

  assert.equal(phyRow.title, '2025 重庆物理真题');
  assert.equal(phyRow.ratio, 0.66);
  assert.equal(phyRow.timeout, true, '压线交卷（submittedAt >= endsAt - 1500）与 Advisor 口径一致');
  assert.equal(phyRow.elapsedMs, 2_999_500);
  assert.equal(phyRow.answeredCount, 2);
  assert.equal(phyRow.blankCount, 0);
  assert.equal(phyRow.partialCount, 0);

  assert.equal(summary.bySubject.length, 2);
  assert.deepEqual(summary.bySubject.map((row) => row.subjectId), ['math', 'physics'], '按交卷次数降序');
  const [mathSubject, physicsSubject] = summary.bySubject;
  assert.equal(mathSubject.attempts, 2);
  assert.equal(mathSubject.score, 205);
  assert.equal(mathSubject.maxScore, 250);
  assert.ok(Math.abs(mathSubject.averageRatio - 0.82) < 1e-12);
  assert.equal(mathSubject.bestRatio, 0.85);
  assert.equal(mathSubject.totalElapsedMs, 3_000_000);
  assert.equal(mathSubject.timeoutCount, 0);
  assert.equal(mathSubject.partialCount, 2);
  assert.equal(mathSubject.lastAt, NOW);

  assert.equal(physicsSubject.attempts, 1);
  assert.equal(physicsSubject.score, 66);
  assert.equal(physicsSubject.maxScore, 100);
  assert.equal(physicsSubject.averageRatio, 0.66);
  assert.equal(physicsSubject.bestRatio, 0.66);
  assert.equal(physicsSubject.totalElapsedMs, 2_999_500);
  assert.equal(physicsSubject.timeoutCount, 1);
  assert.equal(physicsSubject.lastAt, sessionPhysics.submittedAt);
});

test('summarizePaperRecords：空数据与 limit 边界', () => {
  const empty = summarizePaperRecords([], getFixturePaper);
  assert.equal(empty.totalAttempts, 0);
  assert.equal(empty.averageRatio, null);
  assert.equal(empty.bestRatio, null);
  assert.equal(empty.totalElapsedMs, 0);
  assert.equal(empty.averageElapsedMs, 0);
  assert.equal(empty.timeoutCount, 0);
  assert.deepEqual(empty.bySubject, []);
  assert.deepEqual(empty.recent, []);

  const limited = summarizePaperRecords([sessionMath, sessionPhysics], getFixturePaper, { limit: 1 });
  assert.equal(limited.totalAttempts, 2, 'limit 只裁最近列表，不影响汇总');
  assert.deepEqual(limited.recent.map((row) => row.sessionId), ['s-math']);

  const none = summarizePaperRecords([sessionMath], getFixturePaper, { limit: 0 });
  assert.equal(none.totalAttempts, 1);
  assert.deepEqual(none.recent, []);
});

/* ------------------------------------------------------------------ */
/* 3. 薄弱考点：多选半对不再当全错                                        */
/* ------------------------------------------------------------------ */

const weakKps = [
  { id: 'kpA', name: '集合', subjectId: 'math', group: '集合与逻辑', parents: [] },
  { id: 'kpB', name: '导数', subjectId: 'math', parents: [] },
  { id: 'kpC', name: '电磁感应', subjectId: 'physics', parents: [] },
];

const weakQuestions = [
  question({ id: 'q-multi', type: 'multi', subjectId: 'math', kpIds: ['kpA', 'kpB'], stem: '多选：函数性质' }),
  question({ id: 'q-single', type: 'single', subjectId: 'physics', kpIds: ['kpC'], stem: '单选：电磁感应' }),
  question({ id: 'q-ghost', type: 'fill', subjectId: 'physics', kpIds: ['ghost'], stem: '填空：未登记知识点' }),
];

const weakAttempts = [
  attempt({ id: 'a1', qid: 'q-multi', score: 2, maxScore: 4, correct: false, ts: NOW - 1 * DAY_MS }),
  attempt({ id: 'a2', qid: 'q-multi', score: 4, maxScore: 4, correct: true, ts: NOW - 2 * DAY_MS }),
  attempt({ id: 'a3', qid: 'q-single', correct: false, ts: NOW - 3 * DAY_MS }),
  attempt({ id: 'a4', qid: 'q-single', score: 3, maxScore: 5, correct: false, ts: NOW - 4 * DAY_MS }),
  attempt({ id: 'a5', qid: 'q-single', correct: true, mode: 'drill', ts: NOW - 5 * DAY_MS }),
  attempt({ id: 'a6', qid: 'q-single', correct: false, ts: NOW - 90 * DAY_MS }),
  attempt({ id: 'a7', qid: 'q-ghost', correct: false, ts: NOW - 6 * DAY_MS }),
  attempt({ id: 'a8', qid: 'missing-question', correct: false, ts: NOW - 7 * DAY_MS }),
];

test('computeWeakKps：默认只统计最近 60 天 paper 作答，得分率恰好 75% 不算薄弱', () => {
  const rows = computeWeakKps(weakAttempts, weakQuestions, weakKps, { now: NOW });
  assert.deepEqual(rows.map((row) => row.kpId), ['ghost', 'kpC'], 'kpA/kpB .75 未低于阈值；drill/90 天前/找不到题目的作答均忽略');

  const ghost = rows[0];
  assert.equal(ghost.name, 'ghost', '未登记知识点回退 kpId 作为名字');
  assert.equal(ghost.subjectId, 'physics', 'subjectId 回退题目学科');
  assert.equal(ghost.attempts, 1);
  assert.equal(ghost.fullCreditCount, 0);
  assert.equal(ghost.partialCount, 0);
  assert.equal(ghost.wrongCount, 1);
  assert.equal(ghost.accuracy, 0);
  assert.equal(ghost.group, undefined);

  const em = rows[1];
  assert.equal(em.name, '电磁感应');
  assert.equal(em.subjectId, 'physics');
  assert.equal(em.attempts, 2);
  assert.equal(em.fullCreditCount, 0);
  assert.equal(em.partialCount, 1, '自评 3/5 部分得分计一笔');
  assert.equal(em.wrongCount, 1);
  assert.ok(Math.abs(em.accuracy - 0.3) < 1e-12, '(0 + 0.6) / 2');
  assert.equal(em.lastAt, NOW - 3 * DAY_MS);
});

test('computeWeakKps：多选半对按得分率计入 partialCount，weakBelow 可调', () => {
  const rows = computeWeakKps(weakAttempts, weakQuestions, weakKps, { now: NOW, weakBelow: 0.8 });
  assert.deepEqual(rows.map((row) => row.kpId), ['ghost', 'kpC', 'kpA', 'kpB']);
  const kpA = rows.find((row) => row.kpId === 'kpA');
  const kpB = rows.find((row) => row.kpId === 'kpB');
  assert.equal(kpA.name, '集合');
  assert.equal(kpA.group, '集合与逻辑');
  assert.equal(kpA.attempts, 2);
  assert.equal(kpA.fullCreditCount, 1);
  assert.equal(kpA.partialCount, 1, '多选半对 2/4 计入部分得分而非全错');
  assert.equal(kpA.wrongCount, 0);
  assert.ok(Math.abs(kpA.accuracy - 0.75) < 1e-12);
  assert.equal(kpB.name, '导数');
  assert.equal(kpB.attempts, 2);
  assert.equal(kpB.partialCount, 1);
  assert.equal(kpB.fullCreditCount, 1);
  assert.ok(Math.abs(kpB.accuracy - 0.75) < 1e-12);

  const limited = computeWeakKps(weakAttempts, weakQuestions, weakKps, { now: NOW, weakBelow: 0.8, limit: 2 });
  assert.deepEqual(limited.map((row) => row.kpId), ['ghost', 'kpC']);

  const multiOnly = computeWeakKps(weakAttempts, weakQuestions, weakKps, { now: NOW, minAttempts: 2 });
  assert.deepEqual(multiOnly.map((row) => row.kpId), ['kpC']);

  assert.deepEqual(computeWeakKps(weakAttempts, weakQuestions, weakKps, { now: NOW, weakBelow: 0 }), []);
});

test('computeWeakKps：mode / withinDays 可调，Map 与数组题目入参等价', () => {
  const baseline = computeWeakKps(weakAttempts, weakQuestions, weakKps, { now: NOW });
  const viaMap = computeWeakKps(weakAttempts, new Map(weakQuestions.map((q) => [q.id, q])), weakKps, { now: NOW });
  assert.deepEqual(viaMap, baseline, 'Map 与 Question[] 结果一致');

  const allModes = computeWeakKps(weakAttempts, weakQuestions, weakKps, { now: NOW, mode: null, weakBelow: 0.8 });
  assert.deepEqual(allModes.map((row) => row.kpId), ['ghost', 'kpC', 'kpA', 'kpB']);
  const emAll = allModes.find((row) => row.kpId === 'kpC');
  assert.equal(emAll.attempts, 3, 'mode:null 纳入 drill 满分作答');
  assert.equal(emAll.fullCreditCount, 1);
  assert.equal(emAll.partialCount, 1);
  assert.equal(emAll.wrongCount, 1);
  assert.ok(Math.abs(emAll.accuracy - 1.6 / 3) < 1e-12);

  const drillOnly = computeWeakKps(weakAttempts, weakQuestions, weakKps, { now: NOW, mode: 'drill', weakBelow: 0.9 });
  assert.deepEqual(drillOnly.map((row) => row.kpId), [], 'drill 只有 a5 满分，没有薄弱点');

  const wider = computeWeakKps(weakAttempts, weakQuestions, weakKps, { now: NOW, withinDays: 120 });
  const emWider = wider.find((row) => row.kpId === 'kpC');
  assert.equal(emWider.attempts, 3, '放宽到 120 天后纳入 90 天前的错题');
  assert.equal(emWider.wrongCount, 2);
  assert.ok(Math.abs(emWider.accuracy - 0.2) < 1e-12);

  const nameless = computeWeakKps(weakAttempts, weakQuestions, [], { now: NOW });
  assert.equal(nameless.find((row) => row.kpId === 'kpC').name, 'kpC', '缺知识点元数据时回退 id');
});

/* ------------------------------------------------------------------ */
/* 4. 个人真题报告：战绩 + 时间黑洞 + 薄弱考点同一入口                    */
/* ------------------------------------------------------------------ */

const reportKps = [
  { id: 'kpA', name: '集合', subjectId: 'math', parents: [] },
  { id: 'kpC', name: '电磁感应', subjectId: 'physics', parents: [] },
];

const reportQuestions = [
  question({ id: 'h-single', type: 'single', subjectId: 'physics', kpIds: ['kpC'], stem: '如图，一质量为 m 的滑块沿斜面下滑，求……' }),
  question({ id: 'h-multi', type: 'multi', subjectId: 'physics', kpIds: ['kpC', 'ghostKp'], stem: '多选：关于电磁感应，下列说法正确的是' }),
  question({ id: 'h-ok', type: 'single', subjectId: 'physics', kpIds: ['kpC'], stem: '单选：未超时的错题' }),
  question({ id: 'q-kpA', type: 'single', subjectId: 'math', kpIds: ['kpA'], stem: '已知集合 A，求交集' }),
];

const reportAttempts = [
  // h-single：单选阈值 150s，200s / 240s 两次慢错，另有一次未超时与一次 drill 慢错
  attempt({ id: 'hs1', qid: 'h-single', elapsedMs: 200_000, correct: false, ts: NOW - 1 * DAY_MS }),
  attempt({ id: 'hs2', qid: 'h-single', elapsedMs: 240_000, correct: false, ts: NOW - 2 * DAY_MS }),
  attempt({ id: 'hs3', qid: 'h-single', elapsedMs: 100_000, correct: false, ts: NOW - 1 * DAY_MS }),
  // h-multi：多选阈值 210s，200s 不算，300s 才算；答对不记
  attempt({ id: 'hm1', qid: 'h-multi', elapsedMs: 200_000, correct: false, ts: NOW - 1 * DAY_MS }),
  attempt({ id: 'hm2', qid: 'h-multi', elapsedMs: 300_000, correct: false, ts: NOW - 3 * DAY_MS }),
  attempt({ id: 'hm3', qid: 'h-multi', elapsedMs: 500_000, correct: true, ts: NOW - 1 * DAY_MS }),
  // h-ok：paper 模式 140s 未过 150s；旧记录 40 天前超 30 天窗口；drill 慢错不在默认范围
  attempt({ id: 'hok', qid: 'h-ok', elapsedMs: 140_000, correct: false, ts: NOW - 1 * DAY_MS }),
  attempt({ id: 'hold', qid: 'h-ok', elapsedMs: 400_000, correct: false, ts: NOW - 40 * DAY_MS }),
  attempt({ id: 'hdrill', qid: 'h-ok', elapsedMs: 400_000, correct: false, mode: 'drill', ts: NOW - 4 * DAY_MS }),
  // kpA：paper 错一次 + drill 对一次
  attempt({ id: 'weak-wrong', qid: 'q-kpA', elapsedMs: 20_000, correct: false, ts: NOW - 1 * DAY_MS }),
  attempt({ id: 'weak-drill', qid: 'q-kpA', elapsedMs: 10_000, correct: true, mode: 'drill', ts: NOW - 2 * DAY_MS }),
];

test('buildPersonalPaperReport：时间黑洞复用 Advisor 阈值（单选150s / 多选210s），薄弱考点按 paper 作答', () => {
  const report = buildPersonalPaperReport({
    sessions: [sessionMath],
    getPaperById: getFixturePaper,
    attempts: reportAttempts,
    questions: reportQuestions,
    kps: reportKps,
    now: NOW,
  });

  assert.equal(report.records.totalAttempts, 1, '交卷战绩与作答来自同一批数据');
  assert.equal(report.records.recent[0].sessionId, 's-math');

  assert.deepEqual(report.sinkHoles.map((hole) => hole.qid), ['h-single', 'h-multi'], '按浪费时长降序');
  const [singleHole, multiHole] = report.sinkHoles;
  assert.equal(singleHole.subjectId, 'physics');
  assert.equal(singleHole.stem, reportQuestions[0].stem);
  assert.deepEqual(singleHole.kpIds, ['kpC']);
  assert.equal(singleHole.thresholdMs, 150_000);
  assert.equal(singleHole.worstMs, 240_000);
  assert.equal(singleHole.wastedMs, (200_000 - 150_000) + (240_000 - 150_000), '浪费 = 每次超时部分累加');
  assert.equal(singleHole.slowWrongCount, 2);
  assert.equal(singleHole.lastAt, NOW - 1 * DAY_MS);

  assert.equal(multiHole.subjectId, 'physics');
  assert.deepEqual(multiHole.kpIds, ['kpC', 'ghostKp']);
  assert.equal(multiHole.thresholdMs, 210_000);
  assert.equal(multiHole.worstMs, 300_000);
  assert.equal(multiHole.wastedMs, 300_000 - 210_000);
  assert.equal(multiHole.slowWrongCount, 1, '200s 未越过 210s，答对与超 30 天的不计');
  assert.equal(multiHole.lastAt, NOW - 3 * DAY_MS);

  // 薄弱考点：kpA 两次作答里 paper 一次 0 分（drill 满分不计）→ 0%
  // h-single 三次错、h-multi 两次错一次满分、h-ok 一次未超时错 + 一次 40 天前错（60 天窗口内，仅不进 30 天时间黑洞）→ kpC 1/8；ghostKp 1/3
  assert.deepEqual(report.weakKps.map((row) => row.kpId), ['kpA', 'kpC', 'ghostKp']);
  const [kpA, kpC, ghostKp] = report.weakKps;
  assert.equal(kpA.name, '集合');
  assert.equal(kpA.attempts, 1);
  assert.equal(kpA.wrongCount, 1);
  assert.equal(kpA.accuracy, 0);
  assert.equal(kpC.attempts, 8);
  assert.equal(kpC.fullCreditCount, 1);
  assert.equal(kpC.wrongCount, 7);
  assert.ok(Math.abs(kpC.accuracy - 1 / 8) < 1e-12);
  assert.equal(ghostKp.name, 'ghostKp');
  assert.equal(ghostKp.subjectId, 'physics');
  assert.equal(ghostKp.attempts, 3);
  assert.equal(ghostKp.fullCreditCount, 1);
  assert.equal(ghostKp.wrongCount, 2);
  assert.ok(Math.abs(ghostKp.accuracy - 1 / 3) < 1e-12);
});

test('buildPersonalPaperReport：mode 切换只影响作答类统计，交卷战绩照常；可下传 limit 选项', () => {
  const drillOnly = buildPersonalPaperReport({
    sessions: [],
    getPaperById: getFixturePaper,
    attempts: reportAttempts,
    questions: reportQuestions,
    kps: reportKps,
    now: NOW,
    mode: 'drill',
  });
  assert.equal(drillOnly.records.totalAttempts, 0);
  assert.deepEqual(drillOnly.sinkHoles.map((hole) => hole.qid), ['h-ok'], 'drill 范围只剩 drill 慢错');
  assert.equal(drillOnly.sinkHoles[0].thresholdMs, 150_000);
  assert.equal(drillOnly.sinkHoles[0].wastedMs, 250_000);
  assert.equal(drillOnly.sinkHoles[0].slowWrongCount, 1);
  assert.deepEqual(drillOnly.weakKps.map((row) => row.kpId), ['kpC'], 'drill 慢错仍计入 drill 范围薄弱考点；kpA 满分不算薄弱');
  assert.equal(drillOnly.weakKps[0].attempts, 1);
  assert.equal(drillOnly.weakKps[0].wrongCount, 1);
  assert.equal(drillOnly.weakKps[0].accuracy, 0);

  const allModes = buildPersonalPaperReport({
    sessions: [sessionMath, sessionFallback],
    getPaperById: getFixturePaper,
    attempts: reportAttempts,
    questions: reportQuestions,
    kps: reportKps,
    now: NOW,
    mode: null,
  });
  assert.equal(allModes.records.totalAttempts, 2);
  assert.deepEqual(allModes.sinkHoles.map((hole) => hole.qid), ['h-ok', 'h-single', 'h-multi'], 'drill 的 h-ok 400s 排最前');
  assert.equal(allModes.sinkHoles[0].wastedMs, 400_000 - 150_000);
  const emAll = allModes.weakKps.find((row) => row.kpId === 'kpC');
  assert.equal(emAll.attempts, 9, '纳入 drill 的错题');
  assert.equal(emAll.wrongCount, 8);
  assert.ok(Math.abs(emAll.accuracy - 1 / 9) < 1e-12);
  const kpAAll = allModes.weakKps.find((row) => row.kpId === 'kpA');
  assert.equal(kpAAll.attempts, 2);
  assert.equal(kpAAll.fullCreditCount, 1);
  assert.equal(kpAAll.wrongCount, 1);
  assert.ok(Math.abs(kpAAll.accuracy - 0.5) < 1e-12);

  const tuned = buildPersonalPaperReport({
    sessions: [sessionMath, sessionFallback, sessionPhysics],
    getPaperById: getFixturePaper,
    attempts: reportAttempts,
    questions: reportQuestions,
    kps: reportKps,
    now: NOW,
    recordLimit: 2,
    sinkOptions: { limit: 1 },
    weakOptions: { limit: 1 },
  });
  assert.equal(tuned.records.totalAttempts, 3);
  assert.equal(tuned.records.recent.length, 2);
  assert.deepEqual(tuned.sinkHoles.map((hole) => hole.qid), ['h-single']);
  assert.deepEqual(tuned.weakKps.map((row) => row.kpId), ['kpA']);
});

/* ------------------------------------------------------------------ */
/* 5. 定向组卷条件                                                       */
/* ------------------------------------------------------------------ */

test('buildTargetedCriteria：默认值、去重、题型过滤与上下界钳制', () => {
  const defaults = buildTargetedCriteria();
  assert.deepEqual(defaults.kpIds, []);
  assert.deepEqual(defaults.subjectIds, []);
  assert.deepEqual(defaults.types, ['single', 'multi', 'fill']);
  assert.deepEqual(defaults.tiers, []);
  assert.equal(defaults.count, TARGETED_DEFAULT_COUNT);
  assert.equal(defaults.count, 6);
  assert.equal(defaults.durationMinutes, 15, '默认 6 × 2.5 = 15 分钟');
  assert.equal(defaults.title, TARGETED_DEFAULT_TITLE);
  assert.equal(defaults.title, '定向补强 · 智能组卷');
  assert.equal(defaults.seed, 'targeted|||single+multi+fill|6');
  assert.equal(defaults.preferRecentYears, true);
  assert.equal(defaults.preferChongqing, true);

  const kpInput = [' kpA ', 'kpA', '', 'kpB'];
  const subjectInput = ['physics', 'physics', '  '];
  const typeInput = ['multi', 'judge', 'essay', 'single', 'multi'];
  const explicit = buildTargetedCriteria({
    kpIds: kpInput,
    subjectIds: subjectInput,
    types: typeInput,
    tiers: ['finale', 'nope', 'basic', 'finale'],
    count: 1000,
    durationMinutes: 999,
    title: '  时间黑洞补强 · 电磁感应  ',
    preferRecentYears: false,
    preferChongqing: false,
  });
  assert.deepEqual(explicit.kpIds, ['kpA', 'kpB'], '知识点去空白去重');
  assert.deepEqual(explicit.subjectIds, ['physics']);
  assert.deepEqual(explicit.types, ['multi', 'single'], '只保留客观题题型，不受入参顺序以外的过滤污染');
  assert.deepEqual(explicit.tiers, ['finale', 'basic']);
  assert.equal(explicit.count, TARGETED_MAX_COUNT);
  assert.equal(explicit.count, 30);
  assert.equal(explicit.durationMinutes, TARGETED_MAX_DURATION);
  assert.equal(explicit.durationMinutes, 120);
  assert.equal(explicit.title, '时间黑洞补强 · 电磁感应');
  assert.equal(explicit.seed, 'targeted|kpA+kpB|physics|multi+single|30');
  assert.equal(explicit.preferRecentYears, false);
  assert.equal(explicit.preferChongqing, false);
  assert.deepEqual(kpInput, [' kpA ', 'kpA', '', 'kpB'], '不改写入参数组');
  assert.deepEqual(subjectInput, ['physics', 'physics', '  ']);
  assert.deepEqual(typeInput, ['multi', 'judge', 'essay', 'single', 'multi']);

  const low = buildTargetedCriteria({ count: -5, durationMinutes: -1, types: ['short'] });
  assert.equal(low.count, TARGETED_MIN_COUNT);
  assert.equal(low.durationMinutes, TARGETED_MIN_DURATION);
  assert.deepEqual(low.types, ['single', 'multi', 'fill'], '全是非客观题型时回退默认三种');

  assert.equal(buildTargetedCriteria({ count: 1 }).durationMinutes, 10, '1 × 2.5 不足 10，取 10');
  assert.equal(buildTargetedCriteria({ count: 4 }).durationMinutes, 10);
  assert.equal(buildTargetedCriteria({ count: 5 }).durationMinutes, 13, '12.5 四舍五入到 13');
  assert.equal(buildTargetedCriteria({ count: 10 }).durationMinutes, 25);
  assert.equal(buildTargetedCriteria({ count: 30 }).durationMinutes, 75);
  assert.equal(buildTargetedCriteria({ count: 30, durationMinutes: 4 }).durationMinutes, 5, '显式时长也受下界约束');
  assert.equal(buildTargetedCriteria({ count: Number.NaN, durationMinutes: Number.NaN }).count, 6);
  assert.equal(buildTargetedCriteria({ count: Number.NaN, durationMinutes: Number.NaN }).durationMinutes, 15);
  assert.equal(buildTargetedCriteria({ title: '   ' }).title, TARGETED_DEFAULT_TITLE);
  assert.equal(buildTargetedCriteria({ seed: '  my-seed  ' }).seed, 'my-seed');
});

/* ------------------------------------------------------------------ */
/* 6. 真实语料：t51 骨架卷隔离 + 组卷不泄漏                               */
/* ------------------------------------------------------------------ */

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

const T51_PAPER_IDS = [
  't51-ah-2025-chemistry',
  't51-ah-2025-physics',
  't51-bj-2025-politics',
  't51-cq-2025-math',
  't51-cq-2026-math',
  't51-gd-2025-chemistry',
  't51-ha-2025-chemistry',
  't51-ha-2025-physics',
  't51-he-2025-politics',
  't51-hn-2025-physics',
  't51-jl-2025-politics',
  't51-js-2025-chemistry',
  't51-js-2025-physics',
  't51-ln-2025-politics',
  't51-sh-2025-math',
  't51-shx-2026-chemistry',
  't51-shx-2026-physics',
  't51-shx-2026-politics',
  't51-sx-2026-politics',
  't51-tj-2025-math',
];

test('真实语料：20 套 t51 整页图骨架卷全部识别为 needs-review，108 道 unknown 题全判骨架', () => {
  const realPapers = loadRealPapers();
  const skeletons = realPapers.filter(({ paper }) => isSkeletonPaper(paper));
  assert.deepEqual(skeletons.map(({ paper }) => paper.id).sort(), [...T51_PAPER_IDS].sort());
  let skeletonQuestionCount = 0;
  for (const { paper, questions } of skeletons) {
    assert.equal(paper.reviewStatus, 'needs-review');
    assert.equal(questions.length, ['t51-cq-2025-math', 't51-cq-2026-math', 't51-shx-2026-physics', 't51-shx-2026-politics'].includes(paper.id) ? 7 : 5);
    for (const q of questions) {
      assert.equal(q.type, 'unknown');
      assert.equal(q.answerKind, 'missing');
      assert.equal(q.answer, null);
      assert.equal(isSkeletonPaperQuestion(q, paper), true);
      assert.equal(isSkeletonPaperQuestion(q), true, '仅凭题型 unknown 也判骨架');
      assert.equal(isSkeletonPaperQuestion(q, { reviewStatus: 'draft' }), true, '题型 unknown 优先于整卷草稿');
      skeletonQuestionCount += 1;
    }
  }
  assert.equal(skeletonQuestionCount, 108);

  // 单题 needs-review（如 cq-2026-chem 的 5 道待复核题）不属于「整页骨架卷」，不改变既有可作答口径
  const chem = realPapers.find(({ paper }) => paper.id === 'cq-2026-chem');
  const chemNeedsReview = chem.questions.filter((q) => q.reviewStatus === 'needs-review');
  assert.equal(chemNeedsReview.length, 5);
  assert.equal(isSkeletonPaper(chem.paper), false);
  for (const q of chemNeedsReview) {
    assert.equal(isSkeletonPaperQuestion(q, chem.paper), false, '只按既有骨架口径（unknown / 整卷 needs-review / 待人工核验标签）');
  }

  // 单题级判定分支
  assert.equal(isSkeletonPaper({ reviewStatus: 'needs-review' }), true);
  assert.equal(isSkeletonPaper({ reviewStatus: 'draft' }), false);
  assert.equal(isSkeletonPaperQuestion({ type: 'single', tags: ['待人工核验'] }), true, '标签命中即骨架');
  assert.equal(isSkeletonPaperQuestion({ type: 'single', tags: ['待人工核验'] }, { reviewStatus: 'draft' }), true);
  assert.equal(isSkeletonPaperQuestion({ type: 'single', tags: ['集合'] }, { reviewStatus: 'needs-review' }), true, '所属整卷 needs-review 即骨架');
  assert.equal(isSkeletonPaperQuestion({ type: 'multi', tags: [] }, { reviewStatus: 'draft' }), false);
  assert.equal(isSkeletonPaperQuestion({ type: 'single', tags: undefined }, null), false);
});

test('真实语料：伪造的骨架题（标签 / 整卷状态）连同 108 道 t51 全部被 matchComposeEntries 拒绝', () => {
  const realPapers = loadRealPapers();
  const realEntries = realPapers.flatMap(({ paper, questions }) => questions.map((question) => ({ paper, question })));
  const cleanEntries = realEntries.filter(({ paper, question }) => !isSkeletonPaperQuestion(question, paper));

  assert.equal(realEntries.length, 514);
  assert.equal(realEntries.length - cleanEntries.length, 108, '真实骨架条目恰好 108 条');
  assert.ok(cleanEntries.every(({ paper, question }) => paper.reviewStatus !== 'needs-review' && question.type !== 'unknown'));
  assert.ok(cleanEntries.every(({ question }) => ['single', 'multi', 'fill', 'short'].includes(question.type)));
  assert.ok(cleanEntries.some(({ question }) => question.id === 'cq2026-chem-q06'), '单题 needs-review 仍保持可作答');

  const base = cleanEntries.find(({ question }) => question.type === 'single');
  assert.ok(base);
  const polluted = [
    ...realEntries,
    // 伪造 A：整卷草稿 + 题型 single，只靠「待人工核验」标签标识骨架
    {
      paper: { ...base.paper, id: 'forge-paper-tag', title: '伪造标签骨架卷', reviewStatus: 'draft' },
      question: { ...base.question, id: 'forge-tag-q1', paperId: 'forge-paper-tag', type: 'single', tags: ['待人工核验'] },
    },
    // 伪造 B：整卷 needs-review，题目本身看起来完全正常
    {
      paper: { ...base.paper, id: 'forge-paper-status', title: '伪造状态骨架卷', reviewStatus: 'needs-review' },
      question: { ...base.question, id: 'forge-status-q1', paperId: 'forge-paper-status', type: 'single', tags: [] },
    },
    // 伪造 C：multi 版本，确保不是只挡单选
    {
      paper: { ...base.paper, id: 'forge-paper-multi', title: '伪造多选骨架卷', reviewStatus: 'needs-review' },
      question: { ...base.question, id: 'forge-multi-q1', paperId: 'forge-paper-multi', type: 'multi', tags: ['待人工核验'] },
    },
  ];
  const cleanObjective = cleanEntries.filter(({ question }) => ['single', 'multi', 'fill'].includes(question.type));

  const criteria = { types: ['single', 'multi', 'fill'], count: 30, seed: 'p6-isolation' };
  const matched = matchComposeEntries(criteria, polluted);
  assert.equal(matched.length, cleanObjective.length, '可组卷池 = 干净客观题数，伪造的 3 条 + 108 条 t51 一条不进');
  for (const { paper, question } of matched) {
    assert.ok(!question.id.startsWith('forge-'));
    assert.ok(!question.id.startsWith('t51-'));
    assert.ok(!paper.id.startsWith('t51-'));
    assert.ok(!paper.id.startsWith('forge-'));
    assert.notEqual(question.type, 'unknown');
    assert.notEqual(paper.reviewStatus, 'needs-review');
    assert.ok(!(question.tags ?? []).includes('待人工核验'));
  }

  const preview = previewCompose(criteria, polluted);
  assert.equal(preview.totalMatched, cleanObjective.length);
  assert.equal(preview.totalCount, 30);
  assert.equal(preview.shortfall, 0);

  const composed = composePaperByTags(criteria, polluted);
  assert.equal(composed.totalCount, 30);
  assert.equal(composed.shortfall, 0);
  assert.equal(composed.questions.length, 30);
  assert.equal(new Set(composed.questions.map((q) => q.id)).size, 30);
  assert.ok(composed.questions.every((q) => !q.id.startsWith('forge-') && !q.id.startsWith('t51-')));
  assert.ok(composed.questions.every((q) => ['single', 'multi', 'fill'].includes(q.type)));
  assert.ok(composed.questions.every((q) => q.paperId === composed.paper.id));
  assert.equal(composed.paper.examTier, 'custom');
});

test('真实语料：按 t51 涉及的知识点（math-set / phy-kinematics / pol-m1）定向组卷，只取到干净原题', () => {
  const realEntries = loadRealPapers().flatMap(({ paper, questions }) => questions.map((question) => ({ paper, question })));
  const targetedTypes = { types: ['single', 'multi', 'fill'] };
  const matchedMath = matchComposeEntries({ ...targetedTypes, kpIds: ['math-set'] }, realEntries);
  assert.deepEqual(matchedMath.map(({ question }) => question.id).sort(), ['gb-2010-math-q01', 'gb-2014-math-q01', 'gb-2017-math-q02', 'gb-2019-math-q01', 'gk-2020-math-q01', 'gk-2025-math-q03', 'gk-2026-math-q02']);

  const matchedPhysics = matchComposeEntries({ ...targetedTypes, kpIds: ['phy-kinematics'] }, realEntries);
  assert.deepEqual(matchedPhysics.map(({ question }) => question.id).sort(), ['cq-2025-phy-q03', 'gb-2011-physics-q02', 'gb-2016-physics-q05', 'gb-2020-physics-q05'], 't51 物理 27 道 phy-kinematics 不混入；干净题里仅 4 道客观题');
  assert.ok(matchedPhysics.every(({ question }) => !question.id.startsWith('t51-')));

  const matchedPolitics = matchComposeEntries({ ...targetedTypes, kpIds: ['pol-m1'] }, realEntries);
  assert.deepEqual(matchedPolitics.map(({ question }) => question.id).sort(), ['gb-2010-politics-q06', 'gb-2014-politics-q04', 'gb-2014-politics-q06', 'gb-2014-politics-q09', 'gb-2014-politics-q12', 'gb-2018-politics-q08', 'gb-2018-politics-q10']);

  const targeted = buildTargetedCriteria({ kpIds: ['math-set'], subjectIds: ['math'], count: 6, title: '补强 · 集合', seed: 'p6-real-targeted' });
  const preview = previewCompose(targeted, realEntries);
  assert.equal(preview.totalMatched, 7, '若骨架未隔离，这里会混入 24 道 t51 数学题');
  assert.equal(preview.totalCount, 6);
  assert.equal(preview.shortfall, 0);

  const composed = composePaperByTags(targeted, realEntries);
  assert.equal(composed.totalCount, 6);
  assert.equal(composed.shortfall, 0);
  assert.equal(composed.paper.title, '补强 · 集合');
  assert.equal(composed.paper.examTier, 'custom');
  assert.equal(composed.paper.durationMinutes, 15);
  assert.deepEqual(composed.questions.map((q) => q.id).sort(), ['gb-2014-math-q01', 'gb-2017-math-q02', 'gb-2019-math-q01', 'gk-2020-math-q01', 'gk-2025-math-q03', 'gk-2026-math-q02']);
  assert.ok(composed.questions.every((q) => q.kpIds.includes('math-set')));
  assert.ok(composed.questions.every((q) => !q.id.startsWith('t51-')));
});

/* ------------------------------------------------------------------ */
/* 7. 静态契约：/papers UI 接线 + 双主题/移动端 CSS                        */
/* ------------------------------------------------------------------ */

test('PaperHub：个人战绩面板接线完整，骨架卷折叠默认闭合并排在普通真题之后', () => {
  const hub = read('src/views/PaperHub.tsx');

  assert.match(hub, /import\s*\{[\s\S]*?buildPersonalPaperReport,[\s\S]*?buildTargetedCriteria,[\s\S]*?\}\s*from '\.\.\/papers\/personal';/);
  assert.match(hub, /const personalReport = useMemo\(/);
  assert.match(hub, /buildPersonalPaperReport\(\{[\s\S]*?sessions: Object\.values\(exams\),[\s\S]*?getPaperById: getPaper,[\s\S]*?attempts: data\.attempts,[\s\S]*?questions,[\s\S]*?kps: content\.kps,[\s\S]*?now: Date\.now\(\),/);
  assert.match(hub, /const off = onPaperExamMutation\(reload\);/);
  assert.match(hub, /off\(\);/, 'effect 清理时取消考试存档订阅');
  assert.match(hub, /<PersonalPaperPanel report=\{personalReport\} kpNameOf=\{kpNameOf\} onTargeted=\{handleTargeted\} \/>/);

  // 面板三块内容与一键补强入口
  assert.ok(hub.includes('PERSONAL · 战绩 / 时间黑洞 / 薄弱考点'));
  assert.ok(hub.includes('<h2>个人真题战绩</h2>'));
  assert.ok(hub.includes('时间黑洞 <em>耗时超阈值却答错</em>'));
  assert.ok(hub.includes('薄弱考点 <em>得分率 &lt; 75%</em>'));
  assert.ok(hub.includes('最近战绩'));
  assert.ok(hub.includes('一键补强'));
  assert.ok(hub.includes('薄弱考点一键组卷（Top {topWeak.length}）'));
  assert.ok(hub.includes('定向组卷'));
  assert.match(hub, /const handleTargeted = \(spec: TargetedComposeSpec\) => \{/);
  assert.match(hub, /composePaperByTags\(buildTargetedCriteria\(spec\)\)/);
  assert.match(hub, /kpIds: \[\], title: `\$\{baseTitle\}（同科补位）`/, '指定知识点无题时先清空 kpIds 同科补位');
  assert.match(hub, /registerCustomPaper\(result\.paper, result\.questions\);/);
  assert.match(hub, /navigate\(`\/paper\/\$\{result\.paper\.id\}\/take`\);/);

  // 骨架卷识别与隔离
  assert.match(hub, /const playablePapers = useMemo\(\(\) => PAPERS\.filter\(\(paper\) => !paperIsSkeleton\(paper\)\), \[\]\);/);
  assert.match(hub, /const skeletonPapers = useMemo\(\(\) => PAPERS\.filter\(\(paper\) => paperIsSkeleton\(paper\)\), \[\]\);/);
  assert.match(hub, /const canTake = !skeleton && objective\.length > 0;/);
  assert.ok(hub.includes('骨架卷 · 待人工核验'));
  assert.ok(hub.includes('骨架卷已折叠隔离：不参与组卷、个人战绩与知识点统计'));
  assert.ok(hub.includes('骨架卷 · 待人工核验（{visibleSkeletonPapers.length} 套）'));
  assert.ok(hub.includes('整页图片抓取、题型与答案尚未人工核验的卷子：已折叠隔离，不参与随机组卷、个人战绩与知识点统计，也不支持自动判分，仅可查看原卷。'));
  assert.match(hub, /<details className="paper-hub-older paper-hub-skeleton">/);
  assert.ok(!/<details className="paper-hub-older paper-hub-skeleton" open/.test(hub), '骨架卷默认折叠');
  assert.match(hub, /\{visibleSkeletonPapers\.map\(\(paper\) => \(\s*<PaperCard key=\{paper\.id\} paper=\{paper\} skeleton \/>/);
  assert.match(hub, /skeleton \? '待人工核验' : submitted \? '查看成绩'/, '骨架卷主按钮禁用并改为待核验文案');

  // 顶部统计只数可作答整卷
  assert.match(hub, /<span>整卷<\/span>\s*<strong>\{playablePapers\.length\}<\/strong>/);
  assert.match(hub, /<span>近两年<\/span>\s*<strong>\{playablePapers\.filter\(\(paper\) => isRecentPaper\(paper\)\)\.length\}<\/strong>/);
  assert.ok(!hub.includes('<strong>{PAPERS.length}</strong>'));
  assert.ok(!hub.includes('{PAPERS.filter((paper) => isRecentPaper(paper)).length}'));

  // 渲染顺序：筛选 → 个人战绩 → 近两年 → 历年母题库 → 骨架卷折叠 → 我的智能组卷
  const iFilters = hub.indexOf('className="paper-hub-filters"');
  const iPersonal = hub.indexOf('<PersonalPaperPanel report={personalReport}');
  const iRecent = hub.indexOf('aria-label="近两年真题"');
  const iOlder = hub.indexOf('<details className="paper-hub-older" open={recentPapers.length === 0}>');
  const iSkeleton = hub.indexOf('<details className="paper-hub-older paper-hub-skeleton">');
  const iCustom = hub.indexOf('aria-label="我的智能组卷"');
  assert.ok(iFilters > 0 && iPersonal > iFilters, '个人战绩面板在科目筛选之后');
  assert.ok(iPersonal < iRecent && iRecent < iOlder && iOlder < iSkeleton && iSkeleton < iCustom, '骨架卷折叠位于历年题之后、自定义组卷之前');
});

test('样式：个人战绩 / 时间黑洞 / 薄弱考点 / 骨架卷折叠具备双主题、移动端与减弱动效适配', () => {
  const css = read('src/styles-exam.css');
  const requiredRules = [
    '.paper-hub-skeleton {',
    '.paper-hub-skeleton-hint {',
    '.paper-hub-skeleton > summary {',
    '.paper-card--skeleton {',
    '.paper-card--skeleton:hover {',
    '.paper-chip--skeleton {',
    '.paper-personal {',
    '.paper-personal-stats {',
    '.paper-personal-subjects {',
    '.paper-personal-subject-chip {',
    '.paper-personal-cols {',
    '.paper-personal-block {',
    '.paper-personal-block > h3 {',
    '.paper-personal-empty {',
    '.paper-personal-records {',
    '.paper-personal-record {',
    '.paper-personal-record:hover {',
    '.paper-personal-record-main {',
    '.paper-personal-score {',
    '.paper-personal-score.is-low {',
    '.paper-personal-tags {',
    '.paper-personal-tag {',
    '.paper-personal-tag.is-warn {',
    '.paper-personal-holes {',
    '.paper-personal-hole {',
    '.paper-personal-hole-head {',
    '.paper-personal-hole-meta {',
    '.paper-personal-hole-foot {',
    '.paper-personal-hole-kps {',
    '.paper-personal-kp {',
    '.paper-personal-mini-btn {',
    '.paper-personal-weak-list {',
    '.paper-personal-weak-chip {',
    '.paper-personal-weak-chip:hover {',
    '.paper-personal-weak-actions {',
    '.paper-personal-weak-hint {',
  ];
  for (const rule of requiredRules) {
    assert.ok(css.includes(rule), `styles-exam.css 缺少 ${rule}`);
  }
  assert.equal((css.match(/\{/g) ?? []).length, (css.match(/\}/g) ?? []).length, 'CSS 花括号配平');

  // 浅色主题：底板/按钮/文字全部使用或覆写为浅色可用值
  for (const selector of [
    ":root[data-theme='light'] .paper-personal {",
    ":root[data-theme='light'] .paper-personal-block {",
    ":root[data-theme='light'] .paper-personal-record,",
    ":root[data-theme='light'] .paper-personal-weak-chip:hover {",
    ":root[data-theme='light'] .paper-personal-score {",
    ":root[data-theme='light'] .paper-personal-score.is-low {",
    ":root[data-theme='light'] .paper-personal-hole {",
    ":root[data-theme='light'] .paper-card--skeleton,",
    ":root[data-theme='light'] .paper-personal-record-main strong,",
  ]) {
    assert.ok(css.includes(selector), `styles-exam.css 缺少浅色主题适配 ${selector}`);
  }
  assert.match(css, /:root\[data-theme='light'\] \.paper-personal-score \{\s*color: #8a6416;\s*\}/);
  assert.match(css, /:root\[data-theme='light'\] \.paper-personal-score\.is-low \{\s*color: #b3402f;\s*\}/);

  // 移动端（<=719px）单列堆叠
  const mobileStart = css.lastIndexOf('@media (max-width: 719px) {');
  assert.ok(mobileStart > 0);
  const mobile = css.slice(mobileStart);
  assert.ok(mobile.includes('.paper-personal-cols {\n    grid-template-columns: 1fr;'), '移动端个人战绩双列改单列');
  assert.ok(/\.paper-personal-stats \{\s*grid-template-columns: 1fr;\s*\}/.test(mobile), '移动端统计卡单列');
  assert.ok(/\.paper-personal-record \{\s*flex-wrap: wrap;/.test(mobile), '移动端战绩行允许换行');
  assert.ok(/\.paper-personal-weak-actions \.obs-btn \{\s*width: 100%;/.test(mobile), '移动端一键合卷按钮通栏');
  assert.ok(/\.paper-personal-holes \{\s*max-height: none;\s*\}/.test(mobile), '移动端时间黑洞不内嵌滚动');

  // 减弱动效
  const reduced = css.slice(css.lastIndexOf('@media (prefers-reduced-motion: reduce)'));
  assert.ok(reduced.includes('.paper-personal-record,'));
  assert.ok(reduced.includes('.paper-personal-weak-chip'));
  assert.ok(reduced.includes('transition: none;'));
});
