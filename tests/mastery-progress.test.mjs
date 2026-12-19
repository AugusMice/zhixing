import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MASTERY_HALF_LIFE_DAYS,
  SCORE_BAND_META,
  computeAttemptKpDeltas,
  computeKpStats,
  computeSessionKpDeltas,
  computeSubjectMastery,
  coverage,
  diffKpMastery,
  masteredCount,
  masteryBand,
  masteryToScore,
  scoreBand,
  weakKps,
} from '../src/engine/mastery.ts';
import {
  emptyTombstones,
  mergeSyncSnapshots,
  normalizeSnapshot,
  snapshotsContentEqual,
} from '../src/engine/sync.ts';

const DAY_MS = 86_400_000;
const BASE_NOW = 1_760_000_000_000;

const KPS = [
  {
    id: 'phys-kin',
    subjectId: 'physics',
    name: '匀变速直线运动',
    book: '必修第一册',
    unit: '第二章',
    topic: '运动学',
    group: '力学',
    parents: [],
  },
  {
    id: 'phys-dyn',
    subjectId: 'physics',
    name: '牛顿第二定律',
    book: '必修第一册',
    unit: '第四章',
    topic: '动力学',
    group: '力学',
    parents: ['phys-kin'],
  },
  {
    id: 'math-der',
    subjectId: 'math',
    name: '导数与单调性',
    book: '选择性必修二',
    unit: '第五章',
    topic: '导数',
    group: '函数',
    parents: [],
  },
];

const QUESTIONS = [
  { id: 'q-d1', subjectId: 'physics', kpIds: ['phys-kin'], difficulty: 1, type: 'single', stem: 'D1', options: [], answer: 'A' },
  { id: 'q-d3', subjectId: 'physics', kpIds: ['phys-kin'], difficulty: 3, type: 'single', stem: 'D3', options: [], answer: 'A' },
  { id: 'q-d5', subjectId: 'physics', kpIds: ['phys-kin'], difficulty: 5, type: 'single', stem: 'D5', options: [], answer: 'A' },
  { id: 'q-dyn', subjectId: 'physics', kpIds: ['phys-dyn'], difficulty: 3, type: 'short', stem: 'Dyn', rubric: [] },
  { id: 'q-multi', subjectId: 'physics', kpIds: ['phys-kin', 'phys-dyn'], difficulty: 2, type: 'multiple', stem: 'Multi', options: [], answer: ['A', 'B'] },
  { id: 'q-dup', subjectId: 'math', kpIds: ['math-der', 'math-der'], difficulty: 3, type: 'single', stem: 'Dup', options: [], answer: 'A' },
];

const DEFAULT_SETTINGS = {
  dailyNew: 10,
  dailyReview: 40,
  theme: 'dark',
  fontSize: 'md',
  showTimer: true,
  autoNext: false,
};

function makeAttempt(id, qid, offsetDays, correct, extra = {}) {
  return {
    id,
    qid,
    ts: BASE_NOW - offsetDays * DAY_MS,
    correct,
    grade: correct ? 4 : 1,
    elapsedMs: 5000,
    mode: 'drill',
    sessionId: extra.sessionId ?? 's1',
    ...extra,
  };
}

test('untouched KP returns null mastery/score and untouched band', () => {
  const stats = computeKpStats(KPS, QUESTIONS, [], BASE_NOW);
  const s = stats.get('phys-kin');
  assert.equal(s.mastery, null);
  assert.equal(s.attempts, 0);
  assert.equal(masteryToScore(s.mastery), null);
  assert.equal(scoreBand(null), 'untouched');
  assert.equal(SCORE_BAND_META[scoreBand(null)].label, '未接触');
  assert.equal(masteryBand(null).tone, 'none');
});

test('correct adds and wrong subtracts with difficulty weighting and intuitive first-attempt gain', () => {
  // Fresh KP, difficulty 1 correct -> ~61 (+11)
  const d1Right = computeKpStats(KPS, QUESTIONS, [makeAttempt('a1', 'q-d1', 0, true)], BASE_NOW).get('phys-kin');
  assert.equal(masteryToScore(d1Right.mastery), 61);

  // Fresh KP, difficulty 5 correct > difficulty 3 > difficulty 1
  const d3Right = computeKpStats(KPS, QUESTIONS, [makeAttempt('a2', 'q-d3', 0, true)], BASE_NOW).get('phys-kin');
  const d5Right = computeKpStats(KPS, QUESTIONS, [makeAttempt('a3', 'q-d5', 0, true)], BASE_NOW).get('phys-kin');
  assert.ok(d5Right.mastery > d3Right.mastery);
  assert.ok(d3Right.mastery > d1Right.mastery);
  assert.equal(masteryToScore(d3Right.mastery), 64);

  // Fresh KP, wrong lowers score symmetrically
  const d3Wrong = computeKpStats(KPS, QUESTIONS, [makeAttempt('a4', 'q-d3', 0, false)], BASE_NOW).get('phys-kin');
  assert.equal(masteryToScore(d3Wrong.mastery), 36);
  assert.ok(Math.abs(d3Right.mastery + d3Wrong.mastery - 1) < 1e-12);

  // Stay strictly in [0, 1] / [0, 100] even with many attempts
  const many = Array.from({ length: 50 }, (_, i) => makeAttempt(`m${i}`, 'q-d5', 0, true));
  const high = computeKpStats(KPS, QUESTIONS, many, BASE_NOW).get('phys-kin');
  assert.ok(high.mastery > 0.9 && high.mastery <= 1);
  assert.ok(masteryToScore(high.mastery) <= 100);
});

test('partial credit score/maxScore scales weighted contribution accurately', () => {
  // Half-right multiple choice -> stays at baseline 0.50 (50)
  const half = computeKpStats(
    KPS,
    QUESTIONS,
    [makeAttempt('p1', 'q-d3', 0, false, { score: 5, maxScore: 10 })],
    BASE_NOW,
  ).get('phys-kin');
  assert.ok(Math.abs(half.mastery - 0.5) < 1e-12);
  assert.equal(masteryToScore(half.mastery), 50);

  // 8/10 short answer > 5/10 > 0/10 and < 10/10
  const s0 = computeKpStats(KPS, QUESTIONS, [makeAttempt('e0', 'q-dyn', 0, false, { score: 0, maxScore: 10 })], BASE_NOW).get('phys-dyn');
  const s8 = computeKpStats(KPS, QUESTIONS, [makeAttempt('e8', 'q-dyn', 0, true, { score: 8, maxScore: 10 })], BASE_NOW).get('phys-dyn');
  const s10 = computeKpStats(KPS, QUESTIONS, [makeAttempt('e10', 'q-dyn', 0, true, { score: 10, maxScore: 10 })], BASE_NOW).get('phys-dyn');
  assert.ok(s0.mastery < half.mastery);
  assert.ok(s8.mastery > half.mastery && s8.mastery < s10.mastery);

  // Invalid maxScore === 0 falls back safely to attempt.correct
  const fallback = computeKpStats(
    KPS,
    QUESTIONS,
    [makeAttempt('fb', 'q-d3', 0, true, { score: 0, maxScore: 0 })],
    BASE_NOW,
  ).get('phys-kin');
  assert.equal(masteryToScore(fallback.mastery), 64);
});

test('recalledByMemory suppresses inflation on correct answers only', () => {
  const normal = computeKpStats(KPS, QUESTIONS, [makeAttempt('n1', 'q-d3', 0, true)], BASE_NOW).get('phys-kin');
  const memRight = computeKpStats(
    KPS,
    QUESTIONS,
    [makeAttempt('r1', 'q-d3', 0, true, { recalledByMemory: true })],
    BASE_NOW,
  ).get('phys-kin');
  assert.ok(memRight.mastery > 0.5);
  assert.ok(memRight.mastery < normal.mastery);
  assert.ok(masteryToScore(memRight.mastery) - 50 <= 4);

  // Wrong answer with recalledByMemory must NOT get softened
  const wrongNormal = computeKpStats(KPS, QUESTIONS, [makeAttempt('wn', 'q-d3', 0, false)], BASE_NOW).get('phys-kin');
  const wrongMem = computeKpStats(
    KPS,
    QUESTIONS,
    [makeAttempt('wm', 'q-d3', 0, false, { recalledByMemory: true })],
    BASE_NOW,
  ).get('phys-kin');
  assert.equal(wrongMem.mastery, wrongNormal.mastery);
});

test('errorCause softens careless slips (signal/compute) compared to core/model', () => {
  const core = computeKpStats(KPS, QUESTIONS, [makeAttempt('c1', 'q-d3', 0, false, { errorCause: 'core' })], BASE_NOW).get('phys-kin');
  const model = computeKpStats(KPS, QUESTIONS, [makeAttempt('c2', 'q-d3', 0, false, { errorCause: 'model' })], BASE_NOW).get('phys-kin');
  const none = computeKpStats(KPS, QUESTIONS, [makeAttempt('c3', 'q-d3', 0, false)], BASE_NOW).get('phys-kin');
  const signal = computeKpStats(KPS, QUESTIONS, [makeAttempt('c4', 'q-d3', 0, false, { errorCause: 'signal' })], BASE_NOW).get('phys-kin');
  const compute = computeKpStats(KPS, QUESTIONS, [makeAttempt('c5', 'q-d3', 0, false, { errorCause: 'compute' })], BASE_NOW).get('phys-kin');

  assert.equal(core.mastery, model.mastery);
  assert.equal(core.mastery, none.mastery);
  assert.equal(signal.mastery, compute.mastery);
  assert.ok(signal.mastery > core.mastery && signal.mastery < 0.5);
});

test('21-day half-life decay pulls stale evidence back toward 50', () => {
  const fresh = computeKpStats(KPS, QUESTIONS, [makeAttempt('f1', 'q-d3', 0, true)], BASE_NOW).get('phys-kin');
  const halfLife = computeKpStats(
    KPS,
    QUESTIONS,
    [makeAttempt('h1', 'q-d3', MASTERY_HALF_LIFE_DAYS, true)],
    BASE_NOW,
  ).get('phys-kin');
  const twoHalfLives = computeKpStats(
    KPS,
    QUESTIONS,
    [makeAttempt('h2', 'q-d3', MASTERY_HALF_LIFE_DAYS * 2, true)],
    BASE_NOW,
  ).get('phys-kin');

  assert.ok(fresh.mastery > halfLife.mastery);
  assert.ok(halfLife.mastery > twoHalfLives.mastery);
  assert.ok(twoHalfLives.mastery > 0.5);
});

test('duplicate kpIds on a single question are deduplicated', () => {
  const dupStat = computeKpStats(KPS, QUESTIONS, [makeAttempt('dp1', 'q-dup', 0, true)], BASE_NOW).get('math-der');
  assert.equal(dupStat.attempts, 1);
  assert.equal(dupStat.questionCount, 1);
  assert.equal(masteryToScore(dupStat.mastery), 64);
});

test('scoreBand and legacy helpers remain consistent and backward-compatible', () => {
  assert.equal(scoreBand(null), 'untouched');
  assert.equal(scoreBand(20), 'weak');
  assert.equal(scoreBand(34), 'weak');
  assert.equal(scoreBand(35), 'shaky');
  assert.equal(scoreBand(54), 'shaky');
  assert.equal(scoreBand(55), 'fair');
  assert.equal(scoreBand(74), 'fair');
  assert.equal(scoreBand(75), 'good');
  assert.equal(scoreBand(89), 'good');
  assert.equal(scoreBand(90), 'mastered');
  assert.equal(scoreBand(100), 'mastered');

  const attempts = [
    makeAttempt('a1', 'q-d3', 0, true),
    makeAttempt('a2', 'q-d3', 0, true),
    makeAttempt('a3', 'q-dyn', 0, false),
  ];
  const stats = computeKpStats(KPS, QUESTIONS, attempts, BASE_NOW);
  assert.ok(computeSubjectMastery('physics', KPS, stats) !== null);
  assert.equal(computeSubjectMastery('math', KPS, stats), null);
  assert.equal(weakKps(KPS, stats).map((k) => k.id).join(','), 'phys-dyn');
  assert.deepEqual(coverage(KPS, stats), { attempted: 2, total: 3, ratio: 2 / 3 });
  assert.equal(masteredCount(stats), 1); // phys-kin >= 0.7
});

test('diffKpMastery uses baseline 50 for new KPs, attaches metadata, and sorts by |delta| desc', () => {
  const before = computeKpStats(KPS, QUESTIONS, [makeAttempt('b1', 'q-d3', 1, true)], BASE_NOW);
  const after = computeKpStats(
    KPS,
    QUESTIONS,
    [
      makeAttempt('b1', 'q-d3', 1, true),
      makeAttempt('b2', 'q-multi', 0, true, { recalledByMemory: true, score: 1, maxScore: 2 }),
    ],
    BASE_NOW,
  );
  const kpsById = new Map(KPS.map((k) => [k.id, k]));
  const deltas = diffKpMastery(before, after, ['phys-kin', 'phys-dyn'], kpsById, {
    recalledByMemory: true,
    partialRatio: 0.5,
  });

  assert.equal(deltas.length, 2);
  const dyn = deltas.find((d) => d.kpId === 'phys-dyn');
  const kin = deltas.find((d) => d.kpId === 'phys-kin');
  assert.equal(dyn.before, null);
  assert.equal(dyn.isNew, true);
  assert.equal(dyn.delta, dyn.after - 50);
  assert.equal(dyn.book, '必修第一册');
  assert.equal(dyn.unit, '第四章');
  assert.equal(dyn.topic, '动力学');
  assert.equal(dyn.recalledByMemory, true);
  assert.equal(dyn.partialRatio, 0.5);
  assert.equal(kin.isNew, false);
  assert.equal(kin.delta, kin.after - kin.before);
  assert.ok(Math.abs(deltas[0].delta) >= Math.abs(deltas[1].delta));
});

test('computeAttemptKpDeltas replays chronologically regardless of input order', () => {
  const a1 = makeAttempt('a1', 'q-d3', 2, true);
  const a2 = makeAttempt('a2', 'q-d3', 1, true);
  const a3 = makeAttempt('a3', 'q-d3', 0, false, { errorCause: 'core' });

  // Unsorted input order
  const deltasFirst = computeAttemptKpDeltas([a3, a1, a2], QUESTIONS, KPS, 'a1', BASE_NOW);
  assert.equal(deltasFirst.length, 1);
  assert.equal(deltasFirst[0].isNew, true);
  assert.equal(deltasFirst[0].before, null);
  assert.ok(deltasFirst[0].delta > 0);

  const deltasThird = computeAttemptKpDeltas([a3, a1, a2], QUESTIONS, KPS, 'a3', BASE_NOW);
  assert.equal(deltasThird.length, 1);
  assert.equal(deltasThird[0].isNew, false);
  assert.ok(deltasThird[0].delta < 0);

  assert.deepEqual(computeAttemptKpDeltas([a1], QUESTIONS, KPS, 'missing', BASE_NOW), []);

  // Partial score & memory recall flags propagate
  const aMem = makeAttempt('am', 'q-d3', 0, true, { recalledByMemory: true });
  const memDeltas = computeAttemptKpDeltas([aMem], QUESTIONS, KPS, 'am', BASE_NOW);
  assert.equal(memDeltas[0].recalledByMemory, true);

  const aPart = makeAttempt('ap', 'q-dyn', 0, false, { score: 4, maxScore: 10 });
  const partDeltas = computeAttemptKpDeltas([aPart], QUESTIONS, KPS, 'ap', BASE_NOW);
  assert.equal(partDeltas[0].partialRatio, 0.4);
});

test('computeSessionKpDeltas diffs excluding sessionId against full attempts', () => {
  const prior = makeAttempt('pre', 'q-d3', 3, true, { sessionId: 'old' });
  const s1 = makeAttempt('s-1', 'q-d3', 1, true, { sessionId: 'target' });
  const s2 = makeAttempt('s-2', 'q-dyn', 1, false, { sessionId: 'target' });
  const s3 = makeAttempt('s-3', 'q-dup', 0, true, { sessionId: 'target', recalledByMemory: true });

  const deltas = computeSessionKpDeltas([prior, s1, s2, s3], QUESTIONS, KPS, 'target', BASE_NOW);
  assert.equal(deltas.length, 3);

  const kin = deltas.find((d) => d.kpId === 'phys-kin');
  const dyn = deltas.find((d) => d.kpId === 'phys-dyn');
  const der = deltas.find((d) => d.kpId === 'math-der');

  assert.equal(kin.isNew, false);
  assert.ok(kin.delta > 0);
  assert.equal(kin.recalledByMemory, undefined);

  assert.equal(dyn.isNew, true);
  assert.ok(dyn.delta < 0);

  assert.equal(der.isNew, true);
  assert.equal(der.recalledByMemory, true);

  assert.deepEqual(computeSessionKpDeltas([prior], QUESTIONS, KPS, 'empty-session', BASE_NOW), []);
});

test('sync normalizeSnapshot and mergeSyncSnapshots preserve missedRubrics, expeditionRun, and expeditionHistory', () => {
  const rubric1 = {
    id: 'q1:0',
    qid: 'q1',
    subjectId: 'physics',
    kpIds: ['phys-kin'],
    text: '受力分析漏重力',
    score: 2,
    missedCount: 1,
    lastMissedAt: 1000,
    resolved: false,
  };
  const rubric1Remote = {
    ...rubric1,
    missedCount: 2,
    lastMissedAt: 2000,
    resolved: false,
  };
  const rubric2 = {
    id: 'q2:1',
    qid: 'q2',
    subjectId: 'chemistry',
    kpIds: ['chem-1'],
    text: '未标明反应条件',
    missedCount: 1,
    lastMissedAt: 1500,
    resolved: true,
  };

  const activeRunLocal = { runId: 'run-active', status: 'in_progress', startedAt: 1000, updatedAt: 1500, visitedNodeIds: ['n1'] };
  const activeRunRemote = { runId: 'run-active', status: 'in_progress', startedAt: 1000, updatedAt: 2500, visitedNodeIds: ['n1', 'n2'] };
  const staleRun = { runId: 'run-done', status: 'in_progress', startedAt: 500, updatedAt: 800, visitedNodeIds: ['n0'] };

  const normalized = normalizeSnapshot(
    {
      schemaVersion: 1,
      appData: {
        missedRubrics: { 'q1:0': rubric1, bad: { id: 123 } },
        expeditionRun: activeRunLocal,
        expeditionHistory: [
          { runId: 'run-old', mode: 'standard', squad: ['physics'], cleared: true, finishedAt: 900 },
          { broken: true },
        ],
        createdAt: 100,
        updatedAt: 1500,
      },
      paperExams: {},
      paperReports: [],
      tombstones: emptyTombstones(),
    },
    DEFAULT_SETTINGS,
  );

  assert.deepEqual(Object.keys(normalized.appData.missedRubrics), ['q1:0']);
  assert.deepEqual(normalized.appData.expeditionRun, activeRunLocal);
  assert.equal(normalized.appData.expeditionHistory.length, 1);

  const remote = normalizeSnapshot(
    {
      schemaVersion: 1,
      appData: {
        missedRubrics: { 'q1:0': rubric1Remote, 'q2:1': rubric2 },
        expeditionRun: activeRunRemote,
        expeditionHistory: [
          { runId: 'run-done', mode: 'standard', squad: ['physics', 'chemistry'], cleared: false, finishedAt: 2200 },
          { runId: 'run-old', mode: 'standard', squad: ['physics'], cleared: true, finishedAt: 900 },
        ],
        createdAt: 100,
        updatedAt: 2500,
      },
      paperExams: {},
      paperReports: [],
      tombstones: emptyTombstones(),
    },
    DEFAULT_SETTINGS,
  );

  const merged = mergeSyncSnapshots(normalized, remote, 3000);
  assert.equal(merged.appData.missedRubrics['q1:0'].missedCount, 2);
  assert.equal(merged.appData.missedRubrics['q1:0'].lastMissedAt, 2000);
  assert.equal(merged.appData.missedRubrics['q2:1'].resolved, true);
  assert.deepEqual(merged.appData.expeditionRun, activeRunRemote);
  assert.deepEqual(merged.appData.expeditionHistory.map((h) => h.runId), ['run-done', 'run-old']);

  // Idempotent merge
  const mergedAgain = mergeSyncSnapshots(merged, remote, 3500);
  assert.equal(snapshotsContentEqual(merged, mergedAgain), true);

  // Stale in-progress run is dropped when already present in merged expeditionHistory
  const staleSnap = normalizeSnapshot(
    {
      schemaVersion: 1,
      appData: { expeditionRun: staleRun, expeditionHistory: [], createdAt: 100, updatedAt: 900 },
      paperExams: {},
      paperReports: [],
      tombstones: emptyTombstones(),
    },
    DEFAULT_SETTINGS,
  );
  const remoteFinished = normalizeSnapshot(
    {
      schemaVersion: 1,
      appData: {
        expeditionRun: null,
        expeditionHistory: [
          { runId: 'run-done', mode: 'standard', squad: ['physics'], cleared: true, finishedAt: 2200 },
        ],
        createdAt: 100,
        updatedAt: 2200,
      },
      paperExams: {},
      paperReports: [],
      tombstones: emptyTombstones(),
    },
    DEFAULT_SETTINGS,
  );
  const clearedMerged = mergeSyncSnapshots(staleSnap, remoteFinished, 3000);
  assert.equal(clearedMerged.appData.expeditionRun, null);
});
