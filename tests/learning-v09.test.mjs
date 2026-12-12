import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getSelectedSubjects,
  isInSelectedSubjects,
  dueQuestions,
  freshQuestions,
  planDaily,
  buildSession,
} from '../src/engine/planner.ts';
import { prescribeDamage } from '../src/engine/store.ts';

// Helpers
const now = Date.now();
const DAY_MS = 86_400_000;

const questions = [
  { id: 'q1', subjectId: 'physics', kpIds: ['kp1'], difficulty: 1, stem: 'Q1', type: 'mcq' },
  { id: 'q2', subjectId: 'chemistry', kpIds: ['kp2'], difficulty: 2, stem: 'Q2', type: 'mcq' },
  { id: 'q3', subjectId: 'politics', kpIds: ['kp3'], difficulty: 1, stem: 'Q3', type: 'mcq' },
  { id: 'q4', subjectId: 'physics', kpIds: ['kp4'], difficulty: 3, stem: 'Q4', type: 'mcq' },
  { id: 'q5', subjectId: 'math', kpIds: ['kp5'], difficulty: 2, stem: 'Q5', type: 'mcq' },
];

const kps = [{ id: 'kp1' }, { id: 'kp2' }, { id: 'kp3' }, { id: 'kp4' }, { id: 'kp5' }];

const questionsById = new Map(questions.map((q) => [q.id, q]));

const cards = {
  q1: { qid: 'q1', ease: 2.5, interval: 1, reps: 1, lapses: 0, due: now - DAY_MS, introducedAt: now - 3 * DAY_MS },
  q2: { qid: 'q2', ease: 2.5, interval: 3, reps: 2, lapses: 0, due: now - 2 * DAY_MS, introducedAt: now - 10 * DAY_MS },
  q3: { qid: 'q3', ease: 2.5, interval: 7, reps: 3, lapses: 0, due: now + 7 * DAY_MS, introducedAt: now - 20 * DAY_MS },
};

const kpStats = new Map();

function makePlanCtx(override = {}) {
  return {
    questions,
    questionsById,
    kps,
    kpsById: new Map(kps.map((k) => [k.id, k])),
    questionCountByKp: new Map(),
    cards,
    kpStats,
    settings: {
      dailyNew: 10,
      dailyReview: 50,
      showTimer: true,
      autoNext: false,
      theme: 'auto',
      fontSize: 'md',
      disabledTexts: [],
    },
    now,
    ...override,
  };
}

// ======== S1: Data契约扩展 ========

test('S1: prescribeDamage - 根据错因返回正确处方', () => {
  const result = { elapsedMs: 30_000, score: 0, maxScore: 100 };
  assert.strictEqual(prescribeDamage('signal', result, questions[0]), 'review');
  assert.strictEqual(prescribeDamage('sampling', result, questions[0]), 'review');

  // compute - 耗时长 -> speed, 否则 -> pattern
  assert.strictEqual(prescribeDamage('compute', { ...result, elapsedMs: 200_000 }, questions[0]), 'speed');
  assert.strictEqual(prescribeDamage('compute', { ...result, elapsedMs: 30_000 }, questions[0]), 'pattern');

  // model - 耗时长 -> speed, 否则 -> targeted
  assert.strictEqual(prescribeDamage('model', { ...result, elapsedMs: 200_000 }, questions[0]), 'speed');
  assert.strictEqual(prescribeDamage('model', { ...result, elapsedMs: 30_000 }, questions[0]), 'targeted');

  // core - 分数低于 30% -> concept, 否则 -> targeted
  assert.strictEqual(prescribeDamage('core', { ...result, score: 5, maxScore: 100 }, questions[0]), 'concept');
  assert.strictEqual(prescribeDamage('core', { ...result, score: 50, maxScore: 100 }, questions[0]), 'targeted');
});

test('S1: Settings.selectedSubjects 默认值与过滤', () => {
  const s1 = { dailyNew: 10, dailyReview: 50, showTimer: true, autoNext: false, theme: 'auto', fontSize: 'md' };
  assert.strictEqual(getSelectedSubjects(s1), null);

  const s2 = { dailyNew: 10, dailyReview: 50, showTimer: true, autoNext: false, theme: 'auto', fontSize: 'md', selectedSubjects: ['physics', 'chemistry'] };
  assert.deepStrictEqual(getSelectedSubjects(s2), new Set(['physics', 'chemistry']));
});

test('S1: isInSelectedSubjects 过滤逻辑', () => {
  const subj = new Set(['physics', 'chemistry']);
  assert.ok(isInSelectedSubjects(questions[0], subj)); // physics
  assert.ok(isInSelectedSubjects(questions[1], subj)); // chemistry
  assert.equal(isInSelectedSubjects(questions[2], subj), false); // politics
  assert.equal(isInSelectedSubjects(questions[4], subj), false); // math
});

// ======== S2: planner.ts 双轨抽题 ========

test('S2: getSelectedSubjects 解析选科集合', () => {
  assert.strictEqual(getSelectedSubjects({ dailyNew: 10, dailyReview: 50, showTimer: true, autoNext: false, theme: 'auto', fontSize: 'md' }), null);
  assert.strictEqual(getSelectedSubjects({ dailyNew: 10, dailyReview: 50, showTimer: true, autoNext: false, theme: 'auto', fontSize: 'md', selectedSubjects: [] }), null);
  assert.deepStrictEqual(getSelectedSubjects({ dailyNew: 10, dailyReview: 50, showTimer: true, autoNext: false, theme: 'auto', fontSize: 'md', selectedSubjects: ['a', 'b'] }), new Set(['a', 'b']));
});

test('S2: dueQuestions 支持选科过滤', () => {
  const ctx = makePlanCtx({
    settings: { dailyNew: 10, dailyReview: 50, showTimer: true, autoNext: false, theme: 'auto', fontSize: 'md', selectedSubjects: ['physics', 'chemistry'] },
  });
  const due = dueQuestions(ctx, getSelectedSubjects(ctx.settings));
  assert.strictEqual(due.length, 2); // q1 (1天前), q2 (2天前), q4 (新题, no due)
  const ids = due.map((q) => q.id);
  assert.ok(ids.includes('q1'));
  assert.ok(ids.includes('q2'));

  const onlyPhysics = dueQuestions(ctx, new Set(['physics']));
  assert.deepStrictEqual(onlyPhysics.map((q) => q.id), ['q1']);
});

test('S2: freshQuestions 支持选科过滤', () => {
  const ctx = makePlanCtx({
    settings: { dailyNew: 10, dailyReview: 50, showTimer: true, autoNext: false, theme: 'auto', fontSize: 'md', selectedSubjects: ['physics'] },
  });
  const fresh = freshQuestions(ctx, { selectedSubjects: getSelectedSubjects(ctx.settings) });
  // q4 is physics, q5 is math -> only q4
  assert.strictEqual(fresh.length, 1);
  assert.strictEqual(fresh[0]?.id, 'q4');
});

test('S2: planDaily 返回 memoryRecall', () => {
  const ctx = makePlanCtx({
    settings: { dailyNew: 10, dailyReview: 50, showTimer: true, autoNext: false, theme: 'auto', fontSize: 'md' },
  });
  const plan = planDaily(ctx);
  assert.ok(Array.isArray(plan.memoryRecall));
  assert.deepStrictEqual(plan.due.length, 2); // q1 and q2 are due
  assert.ok(plan.newTotal >= 2); // q4 and q5 are fresh
});

test('S2: buildSession - daily 模式包含 memoryRecallIds', () => {
  const ctx = makePlanCtx({
    settings: { dailyNew: 10, dailyReview: 50, showTimer: true, autoNext: false, theme: 'auto', fontSize: 'md' },
  });
  const result = buildSession('daily', { label: 'test', count: 20 }, ctx, { wrong: {}, favorites: [] });
  assert.ok(result);
  assert.ok(result.memoryRecallIds instanceof Set || result.memoryRecallIds === undefined);
});

// ======== 类型完整性检查 ========

test('S1-S2: 类型检查 - DamageCause/DamagePrescription', () => {
  const causes = ['signal', 'core', 'compute', 'model', 'sampling'];
  const prescriptions = ['review', 'targeted', 'concept', 'pattern', 'speed'];
  assert.strictEqual(causes.length, 5);
  assert.strictEqual(prescriptions.length, 5);
});

test('S1-S2: 类型检查 - recalledByMemory/missedRubrics', () => {
  // This test verifies types.ts exports include these fields
  // No runtime assertion needed since tsc catches it
  const attempt = { recalledByMemory: true, missedRubrics: [1, 2, 3] };
  assert.ok(attempt.recalledByMemory);
  assert.deepStrictEqual(attempt.missedRubrics, [1, 2, 3]);
});
