import type { Question } from '../types';

export type MathFlowId = 'function' | 'geometry' | 'probability' | 'calculus';
export type MathCardKind = 'attack' | 'guard' | 'draw' | 'hybrid';

export interface MathCard {
  id: string;
  name: string;
  flow: MathFlowId | 'common';
  kind: MathCardKind;
  cost: number;
  attack?: number;
  guard?: number;
  draw?: number;
  text: string;
}

export interface MathFlow {
  id: MathFlowId;
  name: string;
  motto: string;
  passive: string;
  color: string;
  starter: string[];
}

/** 卡牌内容集中在此，平衡修改优先改数值/文案，不碰界面与状态机。 */
export const MATH_CARDS: MathCard[] = [
  { id: 'm-common-strike', name: '基础运算', flow: 'common', kind: 'attack', cost: 1, attack: 6, text: '造成 6 点伤害。' },
  { id: 'm-common-guard', name: '辅助线', flow: 'common', kind: 'guard', cost: 1, guard: 6, text: '获得 6 点格挡。' },
  { id: 'm-common-focus', name: '审题', flow: 'common', kind: 'hybrid', cost: 1, attack: 3, guard: 3, text: '造成 3 点伤害，获得 3 点格挡。' },
  { id: 'm-common-revise', name: '验算', flow: 'common', kind: 'draw', cost: 0, draw: 1, text: '抽 1 张牌。' },

  { id: 'f-substitute', name: '代入', flow: 'function', kind: 'attack', cost: 1, attack: 5, text: '造成 5 点伤害。' },
  { id: 'f-domain', name: '定义域', flow: 'function', kind: 'guard', cost: 1, guard: 5, text: '获得 5 点格挡。' },
  { id: 'f-compose', name: '复合映射', flow: 'function', kind: 'hybrid', cost: 1, attack: 4, guard: 2, text: '造成 4 点伤害，获得 2 点格挡。' },
  { id: 'f-sequence', name: '连续函数', flow: 'function', kind: 'attack', cost: 2, attack: 13, text: '造成 13 点伤害。' },
  { id: 'f-transform', name: '图像平移', flow: 'function', kind: 'draw', cost: 1, draw: 2, text: '抽 2 张牌。' },

  { id: 'g-auxiliary', name: '作辅助线', flow: 'geometry', kind: 'guard', cost: 1, guard: 8, text: '获得 8 点格挡。' },
  { id: 'g-similar', name: '相似比', flow: 'geometry', kind: 'attack', cost: 1, attack: 7, text: '造成 7 点伤害。' },
  { id: 'g-vector', name: '向量投影', flow: 'geometry', kind: 'hybrid', cost: 1, attack: 3, guard: 6, text: '造成 3 点伤害，获得 6 点格挡。' },
  { id: 'g-solid', name: '空间截面', flow: 'geometry', kind: 'guard', cost: 2, guard: 15, text: '获得 15 点格挡。' },
  { id: 'g-proof', name: '反证法', flow: 'geometry', kind: 'attack', cost: 2, attack: 15, text: '造成 15 点伤害。' },

  { id: 'p-sample', name: '随机抽样', flow: 'probability', kind: 'draw', cost: 0, draw: 2, text: '抽 2 张牌。' },
  { id: 'p-count', name: '分类计数', flow: 'probability', kind: 'attack', cost: 1, attack: 6, text: '造成 6 点伤害。' },
  { id: 'p-conditional', name: '条件概率', flow: 'probability', kind: 'hybrid', cost: 1, attack: 5, guard: 4, text: '造成 5 点伤害，获得 4 点格挡。' },
  { id: 'p-expect', name: '期望值', flow: 'probability', kind: 'attack', cost: 2, attack: 14, text: '造成 14 点伤害。' },
  { id: 'p-replace', name: '有放回', flow: 'probability', kind: 'draw', cost: 1, draw: 3, text: '抽 3 张牌。' },

  { id: 'd-derivative', name: '求导', flow: 'calculus', kind: 'attack', cost: 1, attack: 8, text: '造成 8 点伤害。' },
  { id: 'd-tangent', name: '切线斜率', flow: 'calculus', kind: 'hybrid', cost: 1, attack: 5, guard: 3, text: '造成 5 点伤害，获得 3 点格挡。' },
  { id: 'd-extreme', name: '极值点', flow: 'calculus', kind: 'attack', cost: 2, attack: 16, text: '造成 16 点伤害。' },
  { id: 'd-monotone', name: '单调区间', flow: 'calculus', kind: 'guard', cost: 1, guard: 6, text: '获得 6 点格挡。' },
  { id: 'd-integral', name: '定积分', flow: 'calculus', kind: 'hybrid', cost: 2, attack: 9, guard: 8, text: '造成 9 点伤害，获得 8 点格挡。' },
];

const ids = (...values: string[]) => values;
export const MATH_FLOWS: MathFlow[] = [
  { id: 'function', name: '函数连携', motto: '连续出牌，滚起伤害雪球', passive: '每回合第 2 张及之后的攻击牌额外 +3 伤害。', color: '#5ca8e8', starter: ids('m-common-strike', 'm-common-strike', 'm-common-guard', 'm-common-focus', 'm-common-revise', 'f-substitute', 'f-domain', 'f-compose') },
  { id: 'geometry', name: '几何构筑', motto: '稳住防线，再用重牌反击', passive: '每回合开始获得 4 点格挡；格挡牌额外 +2 格挡。', color: '#52bda7', starter: ids('m-common-strike', 'm-common-guard', 'm-common-guard', 'm-common-focus', 'm-common-revise', 'g-auxiliary', 'g-similar', 'g-vector') },
  { id: 'probability', name: '概率循环', motto: '多抽牌，找出最佳组合', passive: '每回合第一次抽牌额外抽 1 张。', color: '#d29d42', starter: ids('m-common-strike', 'm-common-guard', 'm-common-focus', 'm-common-revise', 'm-common-revise', 'p-sample', 'p-count', 'p-conditional') },
  { id: 'calculus', name: '导数爆发', motto: '积累算力，用高费牌打出峰值', passive: '每回合第一次打出费用 ≥2 的牌额外 +5 伤害。', color: '#ab83db', starter: ids('m-common-strike', 'm-common-strike', 'm-common-guard', 'm-common-focus', 'm-common-revise', 'd-derivative', 'd-tangent', 'd-monotone') },
];

export interface ClimbState {
  flow: MathFlowId;
  floor: number;
  hp: number;
  maxHp: number;
  enemyHp: number;
  enemyMaxHp: number;
  turn: number;
  energy: number;
  hand: string[];
  drawPile: string[];
  discard: string[];
  played: string[];
  attack: number;
  block: number;
  combo: number;
  score: number;
  status: 'playing' | 'reward' | 'won' | 'lost';
  rewardChoices: string[];
  log: string[];
};

export const START_HP = 45;
export const FLOOR_HP = [35, 44, 54];
export const TURN_ENERGY = 3;
export const CARDS_PER_TURN = 5;
export const MAX_TURNS = 4;
const byId = new Map(MATH_CARDS.map((card) => [card.id, card]));
export const mathCardById = (id: string) => byId.get(id);
export const mathChallengePool = (questions: Question[]) => questions.filter((q) => q.subjectId === 'math' && q.type !== 'short' && !q.stem.trimStart().startsWith('!['));

export function makeClimb(flow: MathFlowId, random: () => number = Math.random): ClimbState {
  const selected = MATH_FLOWS.find((item) => item.id === flow) ?? MATH_FLOWS[0];
  const deck = [...selected.starter];
  return {
    flow: selected.id, floor: 1, hp: START_HP, maxHp: START_HP,
    enemyHp: FLOOR_HP[0], enemyMaxHp: FLOOR_HP[0], turn: 0, energy: 0,
    hand: [], drawPile: shuffle(deck, random), discard: [], played: [],
    attack: 0, block: 0, combo: 0, score: 0, status: 'playing', rewardChoices: [],
    log: [`選定流派：${selected.name}`],
  };
}

export function shuffle<T>(items: T[], random: () => number = Math.random): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function draw(state: ClimbState, count: number, random: () => number): ClimbState {
  const next = { ...state, hand: [...state.hand], drawPile: [...state.drawPile], discard: [...state.discard], log: [...state.log] };
  for (let i = 0; i < count; i++) {
    if (!next.drawPile.length && next.discard.length) {
      next.drawPile = shuffle(next.discard, random);
      next.discard = [];
    }
    const card = next.drawPile.pop();
    if (card) next.hand.push(card);
  }
  return next;
}

export function startTurn(state: ClimbState, random: () => number = Math.random): ClimbState {
  const flow = MATH_FLOWS.find((item) => item.id === state.flow)!;
  let next: ClimbState = { ...state, turn: state.turn + 1, energy: TURN_ENERGY, attack: 0, block: state.block, combo: 0, played: [], log: [...state.log] };
  if (flow.id === 'geometry') next.block += 4;
  next = draw(next, Math.max(0, CARDS_PER_TURN - next.hand.length), random);
  next.log.push(`第 ${next.turn} 回合：${flow.id === 'geometry' ? '幾何架势 +4 格挡。' : '抽牌并获得 3 点能量。'}`);
  return next;
}

export type PlayResult = { ok: true; state: ClimbState } | { ok: false; reason: string };
export function playCard(state: ClimbState, handIndex: number, random: () => number = Math.random): PlayResult {
  const id = state.hand[handIndex];
  const card = id ? byId.get(id) : undefined;
  if (!card) return { ok: false, reason: '这张牌不在手牌中。' };
  if (card.cost > state.energy) return { ok: false, reason: '能量不足。' };
  const flow = MATH_FLOWS.find((item) => item.id === state.flow)!;
  const hand = [...state.hand];
  hand.splice(handIndex, 1);
  let attack = state.attack + (card.attack ?? 0);
  let block = state.block + (card.guard ?? 0);
  let energy = state.energy - card.cost;
  let log = [...state.log, `打出「${card.name}」。`];
  if (flow.id === 'function' && card.attack) {
    const attackCount = state.played.filter((playedId) => (byId.get(playedId)?.attack ?? 0) > 0).length;
    if (attackCount > 0) attack += 3;
  }
  if (flow.id === 'geometry' && card.guard) block += 2;
  if (flow.id === 'calculus' && card.cost >= 2 && !state.played.some((playedId) => (byId.get(playedId)?.cost ?? 0) >= 2)) {
    attack += 5;
  }
  let drawCount = card.draw ?? 0;
  if (flow.id === 'probability' && drawCount > 0 && state.played.every((playedId) => (byId.get(playedId)?.draw ?? 0) === 0)) drawCount += 1;
  let next: ClimbState = { ...state, hand, energy, attack, block, played: [...state.played, id], log };
  if (drawCount > 0) {
    next = draw(next, drawCount, random);
    log = [...next.log, `抽到 ${Math.min(drawCount, next.hand.length - hand.length + 1)} 张牌。`];
    next.log = log;
  }
  return { ok: true, state: next };
}

export function resolveTurn(state: ClimbState, correct: boolean, random: () => number = Math.random): ClimbState {
  const multiplier = correct ? 1.25 : 0.55;
  const damage = Math.max(0, Math.round(state.attack * multiplier));
  const enemyHp = Math.max(0, state.enemyHp - damage);
  const log = [...state.log, `${correct ? '演算正确' : '演算错误'}：攻击 ${damage}。`];
  if (enemyHp === 0) {
    if (state.floor >= 3) return { ...state, enemyHp, score: state.score + damage, status: 'won', log: [...log, '通关：三层演算塔已完成。'] };
    const pool = MATH_CARDS.filter((card) => card.flow === state.flow && !state.drawPile.includes(card.id) && !state.hand.includes(card.id));
    const offers = shuffle(pool.length ? pool : MATH_CARDS.filter((card) => card.flow === state.flow), random).slice(0, 3).map((card) => card.id);
    return { ...state, enemyHp, score: state.score + damage, status: 'reward', rewardChoices: offers, log: [...log, '守关者被击破。选择一张牌加入牌组。'] };
  }
  const incoming = [6, 8, 10][state.floor - 1] ?? 10;
  const blocked = Math.min(state.block, incoming);
  const hp = Math.max(0, state.hp - (incoming - blocked));
  const next: ClimbState = {
    ...state, enemyHp, hp, score: state.score + damage,
    hand: [], discard: [...state.discard, ...state.hand, ...state.played],
    played: [], attack: 0, block: Math.max(0, state.block - blocked),
    energy: 0, combo: correct ? state.combo + 1 : 0,
    log: [...log, `守关者反击 ${incoming}（格挡 ${blocked}）。`],
    status: hp <= 0 ? 'lost' : 'playing',
  };
  return hp <= 0 ? { ...next, log: [...next.log, '生命值归零，演算中止。'] } : startTurn(next, random);
}

export function takeReward(state: ClimbState, cardId: string, random: () => number = Math.random): ClimbState {
  if (state.status !== 'reward' || !state.rewardChoices.includes(cardId)) return state;
  const enemyMaxHp = FLOOR_HP[state.floor] ?? FLOOR_HP[2];
  const flow = MATH_FLOWS.find((item) => item.id === state.flow)!;
  const starter = [...flow.starter];
  const drawPile = shuffle([...state.drawPile, cardId], random);
  return startTurn({
    ...state, floor: state.floor + 1, enemyHp: enemyMaxHp, enemyMaxHp,
    hp: Math.min(state.maxHp, state.hp + 6), drawPile,
    hand: [], discard: [...state.discard, ...state.hand, ...state.played],
    played: [], attack: 0, block: 0, energy: 0, rewardChoices: [], status: 'playing',
    log: [...state.log, `获得「${byId.get(cardId)?.name ?? cardId}」，恢复 6 点生命。`],
  }, random);
}

export function beginClimb(state: ClimbState, random: () => number = Math.random): ClimbState {
  return startTurn(state, random);
}

export function endRun(state: ClimbState): ClimbState {
  return { ...state, status: 'lost', log: [...state.log, '主动结束本次试跑。'] };
}
