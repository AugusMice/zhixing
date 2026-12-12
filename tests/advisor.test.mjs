import test from 'node:test';
import assert from 'node:assert/strict';
import {
  checkEstimateGate,
  estimateSubjectScore,
  targetGap,
  detectSinkHoles,
  topUpgrades,
  buildAdvisorReport,
  analyzeErrorCauses,
} from '../src/engine/advisor.ts';

const D = 86_400_000;
const NOW = 100 * D;

const kp = (id, subjectId, extra = {}) => ({
  id, subjectId, name: id, parents: [], examFrequency: 3, importance: 3, difficulty: 3, ...extra,
});
const stat = (kpId, mastery) => ({ kpId, attempts: 4, correct: 2, mastery, lastAt: NOW - D, questionCount: 4, attemptedQuestions: 2 });
const counts = (ids) => new Map(ids.map((id) => [id, 4]));
const run = (over = {}) => ({
  paperId: 'p1', subjectId: 's1', score: 70, maxScore: 100, durationMinutes: 60,
  elapsedMs: 60 * 60_000, submittedAt: NOW - D, ...over,
});

test('gate locks until a genuinely timed full run exists', () => {
  const kps = [kp('k1', 's1')];
  assert.equal(checkEstimateGate([], 's1').unlocked, false);
  assert.match(checkEstimateGate([], 's1').reason, /没做过/);
  assert.equal(checkEstimateGate([run({ elapsedMs: 10 * 60_000 })], 's1').unlocked, false);
  assert.match(checkEstimateGate([run({ elapsedMs: 10 * 60_000 })], 's1').reason, /一半/);
  assert.equal(checkEstimateGate([run({ timedOut: true, elapsedMs: 60 * 60_000 })], 's1').unlocked, true);
  assert.equal(checkEstimateGate([run()], 's2').unlocked, false, 'other subjects stay locked');
  assert.equal(kps.length, 1);
});

test('unlocked estimate blends chassis with real runs and stays inside the mark scale', () => {
  const kps = [kp('k1', 's1'), kp('k2', 's1')];
  const stats = new Map([['k1', stat('k1', 0.9)], ['k2', stat('k2', 0.1)]]);
  const res = estimateSubjectScore('s1', kps, stats, counts(['k1', 'k2']), [run({ score: 80 })], { now: NOW });
  assert.equal(res.gate.unlocked, true);
  assert.equal(res.fullMark, 100);
  assert.ok(res.score > 0 && res.score <= 100);
  assert.ok(res.low <= res.score && res.score <= res.high);
  assert.ok(res.high <= 100 && res.low >= 0);
});

test('locked estimate reports null score but keeps chassis diagnostics', () => {
  const kps = [kp('k1', 's1')];
  const stats = new Map([['k1', stat('k1', 0.5)]]);
  const res = estimateSubjectScore('s1', kps, stats, counts(['k1']), [], { now: NOW });
  assert.equal(res.score, null);
  assert.equal(res.low, null);
  assert.equal(res.confidence, null);
  assert.ok(Math.abs(res.chassis - 0.5) < 1e-9);
});

test('weaker chassis cannot estimate higher than stronger chassis at the same result', () => {
  const kps = [kp('k1', 's1'), kp('k2', 's1')];
  const mk = (m1, m2) => new Map([['k1', stat('k1', m1)], ['k2', stat('k2', m2)]]);
  const weak = estimateSubjectScore('s1', kps, mk(0.2, 0.2), counts(['k1', 'k2']), [run({ score: 60 })], { now: NOW });
  const strong = estimateSubjectScore('s1', kps, mk(0.9, 0.9), counts(['k1', 'k2']), [run({ score: 60 })], { now: NOW });
  assert.ok(strong.score > weak.score);
});

test('running out of time with blanks costs score through pacing', () => {
  const kps = [kp('k1', 's1')];
  const stats = new Map([['k1', stat('k1', 0.6)]]);
  const clean = estimateSubjectScore('s1', kps, stats, counts(['k1']), [run({ score: 70 })], { now: NOW });
  const rushed = estimateSubjectScore(
    's1', kps, stats, counts(['k1']),
    [run({ score: 70, timedOut: true, elapsedMs: 60 * 60_000, blankCount: 6 })],
    { now: NOW },
  );
  assert.ok(rushed.pacing < clean.pacing);
  assert.ok(rushed.score < clean.score);
});

test('full-mark scale follows the paper, so a 150-mark paper is not capped at 100', () => {
  const kps = [kp('k1', 's1')];
  const stats = new Map([['k1', stat('k1', 0.8)]]);
  const res = estimateSubjectScore('s1', kps, stats, counts(['k1']), [run({ maxScore: 150, score: 120 })], { now: NOW });
  assert.equal(res.fullMark, 150);
  assert.ok(res.score > 100);
});

test('confidence rises with more runs and coverage, never above the sample size', () => {
  const kps = [kp('k1', 's1'), kp('k2', 's1')];
  const stats = new Map([['k1', stat('k1', 0.5)], ['k2', stat('k2', 0.5)]]);
  const one = estimateSubjectScore('s1', kps, stats, counts(['k1', 'k2']), [run()], { now: NOW });
  const three = estimateSubjectScore(
    's1', kps, stats, counts(['k1', 'k2']),
    [run({ paperId: 'a' }), run({ paperId: 'b' }), run({ paperId: 'c' })],
    { now: NOW },
  );
  assert.equal(one.confidence, 'medium');
  assert.equal(three.confidence, 'high');
});

test('target gap is target minus score and null-safe', () => {
  assert.equal(targetGap(72, 90), 18);
  assert.equal(targetGap(95, 90), -5);
  assert.equal(targetGap(null, 90), null);
  assert.equal(targetGap(72, null), null);
});

test('sink holes only count slow wrong answers, with per-type thresholds', () => {
  const questions = new Map([
    ['q1', { id: 'q1', subjectId: 's1', type: 'single', stem: 'slow single', kpIds: ['k1'] }],
    ['q2', { id: 'q2', subjectId: 's1', type: 'single', stem: 'fast single', kpIds: ['k1'] }],
    ['q3', { id: 'q3', subjectId: 's1', type: 'short', stem: 'slow short', kpIds: ['k1'] }],
    ['q4', { id: 'q4', subjectId: 's1', type: 'single', stem: 'slow but right', kpIds: ['k1'] }],
  ]);
  const attempts = [
    { id: 'a1', qid: 'q1', ts: NOW - D, correct: false, elapsedMs: 400_000 },
    { id: 'a2', qid: 'q2', ts: NOW - D, correct: false, elapsedMs: 30_000 },
    { id: 'a3', qid: 'q3', ts: NOW - D, correct: false, elapsedMs: 180_000 },
    { id: 'a4', qid: 'q4', ts: NOW - D, correct: true, elapsedMs: 400_000 },
    { id: 'a5', qid: 'q1', ts: NOW - 2 * D, correct: false, elapsedMs: 300_000 },
  ];
  const holes = detectSinkHoles(attempts, questions, { now: NOW });
  assert.equal(holes.length, 1);
  assert.equal(holes[0].qid, 'q1');
  assert.equal(holes[0].slowWrongCount, 2);
  assert.equal(holes[0].worstMs, 400_000);
  assert.equal(holes[0].wastedMs, (400_000 - 150_000) + (300_000 - 150_000));
});

test('sink holes ignore stale attempts and honour the limit', () => {
  const questions = [{ id: 'q1', subjectId: 's1', type: 'single', stem: 'x', kpIds: [] }];
  const old = [{ id: 'a', qid: 'q1', ts: NOW - 200 * D, correct: false, elapsedMs: 900_000 }];
  assert.equal(detectSinkHoles(old, questions, { now: NOW }).length, 0);

  const many = Array.from({ length: 5 }, (_, i) => ({ id: `a${i}`, qid: `q${i}`, ts: NOW, correct: false, elapsedMs: 200_000 }));
  const qs = many.map((a) => ({ id: a.qid, subjectId: 's1', type: 'single', stem: a.qid, kpIds: [] }));
  assert.equal(detectSinkHoles(many, qs, { now: NOW, limit: 3 }).length, 3);
});

test('upgrades favour high-frequency weak blocks and penalise mastered ones', () => {
  const kps = [
    kp('a1', 's1', { group: '弱高频', examFrequency: 5, importance: 5 }),
    kp('a2', 's1', { group: '弱高频', examFrequency: 5, importance: 5 }),
    kp('a3', 's1', { group: '弱高频', examFrequency: 5, importance: 5 }),
    kp('b1', 's1', { group: '已精通低频', examFrequency: 2, importance: 2 }),
    kp('b2', 's1', { group: '已精通低频', examFrequency: 2, importance: 2 }),
    kp('b3', 's1', { group: '已精通低频', examFrequency: 2, importance: 2 }),
  ];
  const stats = new Map([
    ['a1', stat('a1', 0.2)], ['a2', stat('a2', 0.2)], ['a3', stat('a3', 0.2)],
    ['b1', stat('b1', 0.95)], ['b2', stat('b2', 0.95)], ['b3', stat('b3', 0.95)],
  ]);
  const out = topUpgrades(kps, stats, null, counts(kps.map((k) => k.id)));
  assert.equal(out.length, 2);
  assert.equal(out[0].block, '弱高频');
  assert.ok(out[0].score > out[1].score);
  assert.equal(out[0].kpIds.length, 3);
});

test('upgrades skip thin blocks and blocks without questions', () => {
  const kps = [
    kp('a1', 's1', { group: '薄板块' }),
    kp('b1', 's1', { group: '无题板块' }),
  ];
  const qc = new Map([['a1', 1], ['b1', 0]]);
  assert.equal(topUpgrades(kps, new Map(), null, qc).length, 0);
  assert.equal(topUpgrades(kps, new Map(), null, qc, { minQuestions: 1 })[0].block, '薄板块');
});

test('upgrades prefer live entropy evidence over stale mastery', () => {
  const kps = [
    kp('a1', 's1', { group: '漏得快' }), kp('a2', 's1', { group: '漏得快' }), kp('a3', 's1', { group: '漏得快' }),
    kp('b1', 's1', { group: '很稳' }), kp('b2', 's1', { group: '很稳' }), kp('b3', 's1', { group: '很稳' }),
  ];
  const stats = new Map(kps.map((k) => [k.id, stat(k.id, 0.6)]));
  const memory = new Map(kps.map((k) => [k.id, { kpId: k.id, retention: k.id.startsWith('a') ? 0.2 : 0.95 }]));
  const out = topUpgrades(kps, stats, memory, counts(kps.map((k) => k.id)));
  assert.equal(out[0].block, '漏得快');
  assert.ok(out[0].decay > out[1].decay);
});

test('upgrade ranking is deterministic for equal scores', () => {
  const kps = ['b', 'a', 'c'].map((g) => [kp(`${g}1`, 's1', { group: g }), kp(`${g}2`, 's1', { group: g }), kp(`${g}3`, 's1', { group: g })]).flat();
  const qc = counts(kps.map((k) => k.id));
  const first = topUpgrades(kps, new Map(), null, qc).map((u) => u.block);
  const second = topUpgrades([...kps].reverse(), new Map(), null, qc).map((u) => u.block);
  assert.deepEqual(first, second);
});

test('report counts locked subjects and mirrors the sub-reports', () => {
  const kps = [kp('a1', 's1'), kp('a2', 's2')];
  const out = buildAdvisorReport({
    kps,
    kpStats: new Map([['a1', stat('a1', 0.4)]]),
    memory: null,
    questionCountByKp: counts(['a1', 'a2']),
    questions: [{ id: 'q1', subjectId: 's1', type: 'single', stem: 'x', kpIds: ['a1'] }],
    attempts: [{ id: 'x', qid: 'q1', ts: NOW, correct: false, elapsedMs: 500_000 }],
    runs: [run()],
    subjectIds: ['s1', 's2'],
  }, { now: NOW, minQuestions: 1 });
  assert.equal(out.lockedCount, 1);
  assert.equal(out.allUnlocked, false);
  assert.equal(out.estimates.length, 2);
  assert.equal(out.sinkHoles.length, 1);
  assert.ok(out.upgrades.length >= 1);
});

const att = (qid, cause, over = {}) => ({
  id: `a-${qid}-${cause}-${Math.random().toString(36).slice(2, 7)}`,
  qid,
  ts: NOW - D,
  correct: false,
  errorCause: cause,
  elapsedMs: 40_000,
  ...over,
});
const qs = (entries) => entries.map(([id, subjectId]) => ({ id, subjectId, type: 'single', stem: 'stem', kpIds: [] }));

test('cause radar counts only wrong attempts that carry a cause', () => {
  const radar = analyzeErrorCauses(
    [
      att('q1', 'compute'),
      att('q1', 'compute'),
      att('q2', 'signal'),
      att('q3', 'core', { correct: true }),
      { id: 'a9', qid: 'q2', ts: NOW - D, correct: false, elapsedMs: 1000 },
      att('q4', 'compute', { ts: NOW - 200 * D }),
    ],
    qs([['q1', 's1'], ['q2', 's1'], ['q3', 's1'], ['q4', 's1']]),
    { now: NOW },
  );
  assert.equal(radar.total, 3);
  assert.equal(radar.dims.length, 5);
  assert.equal(radar.dims.find((d) => d.cause === 'compute').count, 2);
  assert.equal(radar.dominant, 'compute');
  assert.ok(Math.abs(radar.dims.find((d) => d.cause === 'compute').share - 2 / 3) < 1e-9);
  assert.equal(radar.dims.find((d) => d.cause === 'compute').severity, 1);
});

test('cause radar honours the subject focus and the window', () => {
  const attempts = [att('q1', 'compute'), att('q2', 'signal'), att('q3', 'model', { ts: NOW - 90 * D })];
  const questions = qs([['q1', 's1'], ['q2', 's2'], ['q3', 's1']]);
  assert.equal(analyzeErrorCauses(attempts, questions, { now: NOW, subjectIds: ['s1'] }).total, 1);
  assert.equal(analyzeErrorCauses(attempts, questions, { now: NOW }).total, 2);
  assert.equal(analyzeErrorCauses(attempts, questions, { now: NOW, withinDays: 120 }).total, 3);
  assert.equal(analyzeErrorCauses(attempts, questions, { now: NOW, subjectIds: [] }).total, 2);
});

test('cause radar prescribes from the worst dimension, at most three', () => {
  const radar = analyzeErrorCauses(
    [att('q1', 'sampling'), att('q1', 'sampling'), att('q2', 'signal'), att('q3', 'core'), att('q4', 'model')],
    qs([['q1', 's1'], ['q2', 's1'], ['q3', 's1'], ['q4', 's1']]),
    { now: NOW },
  );
  assert.equal(radar.prescriptions.length, 3);
  assert.equal(radar.prescriptions[0].cause, 'sampling');
  assert.match(radar.prescriptions[0].advice, /跳过|蒙猜/);
  assert.match(radar.headline, /蒙猜与节奏/);
});

test('cause radar stays readable with no evidence', () => {
  const radar = analyzeErrorCauses([], [], { now: NOW });
  assert.equal(radar.hasEvidence, false);
  assert.equal(radar.dominant, null);
  assert.equal(radar.total, 0);
  assert.equal(radar.prescriptions.length, 0);
  assert.ok(radar.dims.every((d) => d.severity === 0 && d.share === 0));
  assert.match(radar.headline, /还没标/);
});

test('report scopes radar and upgrades to the focused subjects', () => {
  const kps = [kp('a1', 's1'), kp('a2', 's2')];
  const out = buildAdvisorReport(
    {
      kps,
      kpStats: new Map(),
      memory: null,
      questionCountByKp: counts(['a1', 'a2']),
      questions: qs([['q1', 's1'], ['q2', 's2']]),
      attempts: [att('q1', 'compute'), att('q2', 'signal')],
      runs: [],
      subjectIds: ['s1'],
    },
    { now: NOW, minQuestions: 1 },
  );
  assert.equal(out.causeRadar.total, 1);
  assert.equal(out.causeRadar.dominant, 'compute');
  assert.ok(out.upgrades.every((u) => u.subjectId === 's1'));
  assert.equal(out.estimates.length, 1);
});
