import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ARTIFACTS,
  CARD_TIME_LIMIT_SEC,
  createAlgorithmCard,
  createOperatorCard,
  EXPEDITION_EVENTS,
  FLOW_BY_ID,
  SQUAD_PRESETS,
} from '../src/game/expedition/cards.ts';
import {
  applyErrorCauseInBattle,
  beginCardQuestion,
  createExpeditionRun,
  endEncounterTurn,
  generateActMap,
  pickQuestionForCard,
  playOperatorCard,
  resolveAlgorithmAnswer,
  resolveEventNode,
  resolveRestNode,
  resolveShopNode,
  startNodeEncounter,
} from '../src/game/expedition/engine.ts';

const sampleQuestions = [
  {
    id: 'chn-poem-enabled',
    subjectId: 'chinese',
    kpIds: ['kp-chn-recite'],
    difficulty: 1,
    type: 'fill',
    textId: 'text-chibi',
    recite: 'context',
    stem: '《赤壁赋》中写江面开阔迷蒙的两句是：______，______。',
    blanks: [{ accept: ['白露横江'] }, { accept: ['水光接天'] }],
  },
  {
    id: 'chn-poem-disabled',
    subjectId: 'chinese',
    kpIds: ['kp-chn-recite'],
    difficulty: 1,
    type: 'fill',
    textId: 'text-disabled-01',
    recite: 'direct',
    stem: '已停用古诗文抽句题',
    blanks: [{ accept: ['略'] }],
  },
  {
    id: 'phys-light-1',
    subjectId: 'physics',
    kpIds: ['kp-phys-low-entropy'],
    difficulty: 1,
    type: 'single',
    stem: '匀变速直线运动位移公式',
    options: [
      { key: 'A', text: 'x = v0t + 1/2at^2' },
      { key: 'B', text: 'x = vt' },
    ],
    answer: 'A',
  },
  {
    id: 'chem-med-2',
    subjectId: 'chemistry',
    kpIds: ['kp-chem-high-entropy'],
    difficulty: 2,
    type: 'single',
    stem: '勒夏特列原理平衡移动判断',
    options: [
      { key: 'A', text: '正向移动' },
      { key: 'B', text: '逆向移动' },
    ],
    answer: 'A',
  },
  {
    id: 'pol-hard-3',
    subjectId: 'politics',
    kpIds: ['kp-pol-dialectic'],
    difficulty: 4,
    type: 'single',
    stem: '矛盾普遍性与特殊性辩证关系压轴辨析',
    options: [
      { key: 'A', text: '共性寓于个性之中' },
      { key: 'B', text: '个性包含于共性之中' },
    ],
    answer: 'A',
  },
];

const sampleKpStats = new Map([
  ['kp-chn-recite', { kpId: 'kp-chn-recite', attempts: 4, correct: 3, mastery: 0.75, lastAt: 1, questionCount: 2, attemptedQuestions: 2 }],
  ['kp-phys-low-entropy', { kpId: 'kp-phys-low-entropy', attempts: 3, correct: 1, mastery: 0.35, lastAt: 1, questionCount: 1, attemptedQuestions: 1 }],
  ['kp-chem-high-entropy', { kpId: 'kp-chem-high-entropy', attempts: 6, correct: 5, mastery: 0.85, lastAt: 1, questionCount: 1, attemptedQuestions: 1 }],
  ['kp-pol-dialectic', { kpId: 'kp-pol-dialectic', attempts: 2, correct: 0, mastery: 0.25, lastAt: 1, questionCount: 1, attemptedQuestions: 1 }],
]);

test('1. 航图与编队预设：1幕9节点巡航拓扑与物化政/语政/物化地编队', () => {
  const map = generateActMap(1, 202609);
  assert.strictEqual(map.length, 9);
  const types = new Set(map.map((n) => n.type));
  assert.ok(types.has('combat'));
  assert.ok(types.has('elite'));
  assert.ok(types.has('event'));
  assert.ok(types.has('rest'));
  assert.ok(types.has('shop'));
  assert.strictEqual(map[8].type, 'boss');

  const presetIds = SQUAD_PRESETS.map((p) => p.id);
  assert.deepStrictEqual(presetIds, ['phys_chem_pol', 'chn_pol', 'phys_chem_geo', 'math_phys']);
  assert.strictEqual(Object.keys(ARTIFACTS).length, 6);
  assert.strictEqual(Object.keys(EXPEDITION_EVENTS).length, 3);
  assert.deepStrictEqual(CARD_TIME_LIMIT_SEC, { 0: 0, 1: 25, 2: 75, 3: 150 });
});

test('2. 0费调度算子：免答题直接结算抽牌、护盾与流派层数', () => {
  const baseRun = createExpeditionRun({ mode: 'patrol', squad: ['physics', 'chemistry', 'politics'], seed: 42 });
  const inBattle = startNodeEncounter(baseRun, baseRun.nodes[0].id);
  assert.ok(inBattle.encounter);

  // 确保手牌中放入一张 0 费校准阵列
  const opCard = createOperatorCard(0, 'test-op-0');
  inBattle.encounter.hand = [opCard, ...inBattle.encounter.hand.slice(0, 3)];
  const beforeHandCount = inBattle.encounter.hand.length;
  const beforeShield = inBattle.encounter.playerShield;

  const afterOp = playOperatorCard(inBattle, 'test-op-0');
  assert.ok(afterOp.encounter);
  assert.strictEqual(afterOp.encounter.pendingQuestion, null);
  assert.strictEqual(afterOp.encounter.playerShield, beforeShield + opCard.shieldGain);
  // 打出1张 + 抽1张，手牌数保持不变
  assert.strictEqual(afterOp.encounter.hand.length, beforeHandCount);
  assert.ok((afterOp.encounter.flowStacks.field ?? 0) >= 1);
});

test('3. 1~3费智能抽题：语文1费过滤 disabledTexts 优先抽已启用古诗文抽句题', () => {
  const chnCard = createAlgorithmCard('chinese', 1, FLOW_BY_ID.get('rhythm'));
  const picked = pickQuestionForCard(chnCard, {
    questions: sampleQuestions,
    kpStats: sampleKpStats,
    settings: { disabledTexts: ['text-disabled-01'] },
  });

  assert.ok(picked);
  assert.strictEqual(picked.question.id, 'chn-poem-enabled');
  assert.strictEqual(picked.challenge.reciteFilterApplied, true);
  assert.strictEqual(picked.challenge.timeLimitSec, 25);
});

test('4. 突破前沿 +30%、正向涌现真伤、3费立绘 Cut-in 与跨科场域共振', () => {
  let run = createExpeditionRun({
    mode: 'patrol',
    squad: ['physics', 'politics'],
    seed: 88,
    initialArtifacts: ['cinnabar_mirror', 'entanglement_core'],
  });
  run = startNodeEncounter(run, run.nodes[0].id);
  assert.ok(run.encounter);
  run.encounter.enemyHp = 200;
  run.encounter.enemyMaxHp = 200;
  run.encounter.enemyShield = 20;
  run.encounter.energy = 6;
  run.hull = 80;

  const physCard = createAlgorithmCard('physics', 1, FLOW_BY_ID.get('motion'), false, 'c-phys-1');
  const polCard3 = createAlgorithmCard('politics', 3, FLOW_BY_ID.get('dialectic'), false, 'c-pol-3');
  run.encounter.hand = [physCard, polCard3];

  // 第1张：物理1费卡，关联 kp-phys-low-entropy (mastery 0.35 < 0.6)，激活突破前沿 +30%
  run = beginCardQuestion(run, 'c-phys-1', {
    questions: sampleQuestions,
    kpStats: sampleKpStats,
    wrong: {},
  });
  assert.ok(run.encounter?.pendingQuestion);
  assert.strictEqual(run.encounter.pendingQuestion.isFrontier, true);

  run = resolveAlgorithmAnswer(run, { correct: true, elapsedMs: 12_000 });
  const res1 = run.encounter?.lastResolution;
  assert.ok(res1);
  assert.strictEqual(res1.isFrontier, true);
  assert.strictEqual(res1.frontierBonusMultiplier, 1.3);
  assert.strictEqual(res1.damageDealt, Math.round(physCard.power * 1.3));

  // 第2张：政治3费卡，标记在错题本中 (isRevenge=true) + 低掌握度 (isFrontier=true) + 跨科 (physics -> politics)
  run = beginCardQuestion(run, 'c-pol-3', {
    questions: sampleQuestions,
    kpStats: sampleKpStats,
    wrong: {
      'pol-hard-3': { qid: 'pol-hard-3', count: 2, lastAt: 100, streak: 0 },
    },
  });
  assert.ok(run.encounter?.pendingQuestion);
  assert.strictEqual(run.encounter.pendingQuestion.isRevenge, true);
  assert.strictEqual(run.encounter.pendingQuestion.isFrontier, true);

  run = resolveAlgorithmAnswer(run, { correct: true, elapsedMs: 60_000 });
  const res2 = run.encounter?.lastResolution;
  assert.ok(res2);
  assert.strictEqual(res2.triggeredEmergence, true);
  assert.ok(res2.trueDamageDealt > 0);
  assert.strictEqual(res2.triggeredCutIn, true);
  assert.strictEqual(res2.cutInCrewId, 'politics');
  assert.strictEqual(res2.triggeredResonance, true);
  // 朱砂映镜回复 6 点舰体
  assert.strictEqual(run.hull, 86);
});

test('5. 答错算式误差（35%威力+受反击）与【战损解剖仪】5项战损归因护盾+抽牌', () => {
  let run = createExpeditionRun({
    mode: 'patrol',
    squad: ['chemistry', 'physics'],
    seed: 123,
    initialArtifacts: ['autopsy'],
  });
  run = startNodeEncounter(run, run.nodes[0].id);
  assert.ok(run.encounter);

  const chemCard = createAlgorithmCard('chemistry', 2, FLOW_BY_ID.get('reversal'), false, 'c-chem-2');
  run.encounter.hand = [chemCard];

  run = beginCardQuestion(run, 'c-chem-2', {
    questions: sampleQuestions,
    kpStats: sampleKpStats,
  });
  const beforeHull = run.hull;
  run = resolveAlgorithmAnswer(run, { correct: false, elapsedMs: 30_000 });
  const resWrong = run.encounter?.lastResolution;
  assert.ok(resWrong);
  assert.strictEqual(resWrong.correct, false);
  assert.strictEqual(resWrong.powerRatio, 0.35);
  assert.strictEqual(resWrong.damageDealt, Math.round(chemCard.power * 0.35));
  assert.ok(resWrong.counterDamageTaken > 0);
  assert.ok(run.hull < beforeHull);
  assert.strictEqual(run.encounter?.awaitingErrorCause, true);

  const shieldBeforeCause = run.encounter?.playerShield ?? 0;
  const handBeforeCause = run.encounter?.hand.length ?? 0;
  run = applyErrorCauseInBattle(run, 'model');
  assert.strictEqual(run.encounter?.awaitingErrorCause, false);
  assert.strictEqual(run.encounter?.lastResolution?.errorCause, 'model');
  assert.strictEqual(run.encounter?.playerShield, shieldBeforeCause + 8);
  assert.strictEqual(run.encounter?.hand.length, handBeforeCause + 1);

  // 回合结束正常轮转
  const afterTurn = endEncounterTurn(run);
  assert.strictEqual(afterTurn.encounter?.turn, 2);
});

test('6. 泊驿港修整/超频、科考站买卡/造物/删牌与待定事件档结算', () => {
  let run = createExpeditionRun({ mode: 'patrol', squad: ['physics', 'chemistry', 'politics'], seed: 555 });
  run.hull = 50;

  // 泊驿港（节点5，step=4）修整 +30% HP
  const restNode = run.nodes.find((n) => n.type === 'rest');
  run = startNodeEncounter(run, restNode.id);
  assert.strictEqual(run.activeNodeType, 'rest');
  run = resolveRestNode(run, { action: 'repair' });
  assert.strictEqual(run.hull, 80);

  // 泊驿港超频升级卡牌
  run = startNodeEncounter(run, restNode.id);
  const targetCardId = run.deck.find((c) => !c.upgraded).id;
  run = resolveRestNode(run, { action: 'overclock', cardId: targetCardId });
  assert.strictEqual(run.deck.find((c) => c.id === targetCardId)?.upgraded, true);

  // 科考站（节点7，step=6）买卡、买造物、删牌
  const shopNode = run.nodes.find((n) => n.type === 'shop');
  run.bits = 300;
  run = startNodeEncounter(run, shopNode.id);
  assert.strictEqual(run.activeNodeType, 'shop');
  assert.ok(run.shopOffers);

  const offerCard = run.shopOffers.cards[0];
  const deckBeforeBuy = run.deck.length;
  run = resolveShopNode(run, { action: 'buy_card', cardId: offerCard.card.id });
  assert.strictEqual(run.deck.length, deckBeforeBuy + 1);

  const offerArt = run.shopOffers.artifacts[0];
  run = resolveShopNode(run, { action: 'buy_artifact', artifactId: offerArt.id });
  assert.ok(run.artifacts.includes(offerArt.id));

  const cardToRemove = run.deck[0].id;
  run = resolveShopNode(run, { action: 'remove_card', cardId: cardToRemove });
  assert.ok(!run.deck.some((c) => c.id === cardToRemove));

  run = resolveShopNode(run, { action: 'leave' });
  assert.strictEqual(run.activeNodeType, null);

  // 待定事件档结算
  const eventNode = run.nodes.find((n) => n.type === 'event');
  const bitsBeforeEvent = run.bits;
  run = startNodeEncounter(run, eventNode.id);
  run.activeEventId = 'lost_fragment';
  run = resolveEventNode(run, 'salvage_bits');
  assert.strictEqual(run.bits, bitsBeforeEvent + 45);
});
