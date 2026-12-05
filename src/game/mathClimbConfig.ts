export type MathFlowId = 'function' | 'geometry' | 'probability';

export interface MathCard {
  id: string;
  name: string;
  flow: MathFlowId | 'common';
  cost: number;
  attack?: number;
  guard?: number;
  draw?: number;
}

export interface MathFlow {
  id: MathFlowId;
  name: string;
  motto: string;
  groups: string[];
  starter: string[];
}

/** 改牌面数字、关卡和流派参数都从这里下手。牌面文案由数字自动生成。 */
export const RULES = {
  maxHp: 45,
  energy: 3,
  handSize: 5,
  maxTurns: 4,
  healAfterFloor: 6,
  correctMultiplier: 1.25,
  wrongMultiplier: 0.55,
  functionChain: 3,
  geometryGuard: 3,
  geometryRiposte: 4,
  probabilityDraw: 1,
  probabilityAttack: 4,
};

export const FLOORS = [
  { name: '热身', hp: 33, attack: 7 },
  { name: '检验', hp: 40, attack: 9 },
  { name: '守关', hp: 48, attack: 12 },
];

export const MATH_CARDS: MathCard[] = [
  { id: 'op', name: '基础运算', flow: 'common', cost: 1, attack: 6 },
  { id: 'check', name: '审查条件', flow: 'common', cost: 1, guard: 6 },
  { id: 'split', name: '分步求解', flow: 'common', cost: 1, attack: 4, guard: 3 },
  { id: 'review', name: '验算', flow: 'common', cost: 0, draw: 1 },

  { id: 'f-sub', name: '代入求值', flow: 'function', cost: 1, attack: 6 },
  { id: 'f-shift', name: '图像平移', flow: 'function', cost: 1, attack: 4, draw: 1 },
  { id: 'f-series', name: '递推关系', flow: 'function', cost: 1, attack: 4, guard: 4 },
  { id: 'f-domain', name: '定义域约束', flow: 'function', cost: 0, guard: 3, attack: 2 },
  { id: 'f-extreme', name: '导数极值', flow: 'function', cost: 2, attack: 15 },
  { id: 'f-compose', name: '复合映射', flow: 'function', cost: 1, attack: 6, draw: 1 },

  { id: 'g-line', name: '辅助线', flow: 'geometry', cost: 1, guard: 8 },
  { id: 'g-proj', name: '向量投影', flow: 'geometry', cost: 1, attack: 5, guard: 4 },
  { id: 'g-coord', name: '坐标化', flow: 'geometry', cost: 1, attack: 7 },
  { id: 'g-section', name: '空间截面', flow: 'geometry', cost: 1, guard: 11 },
  { id: 'g-conic', name: '圆锥曲线', flow: 'geometry', cost: 2, attack: 13, guard: 5 },
  { id: 'g-sine', name: '余弦定理', flow: 'geometry', cost: 1, attack: 8, guard: 3 },

  { id: 'p-sample', name: '随机抽样', flow: 'probability', cost: 0, draw: 2 },
  { id: 'p-count', name: '分类计数', flow: 'probability', cost: 1, attack: 7 },
  { id: 'p-cond', name: '条件概率', flow: 'probability', cost: 1, attack: 5, guard: 4 },
  { id: 'p-expect', name: '期望值', flow: 'probability', cost: 2, attack: 16 },
  { id: 'p-replace', name: '有放回抽样', flow: 'probability', cost: 0, draw: 3 },
  { id: 'p-var', name: '控制方差', flow: 'probability', cost: 1, guard: 7, draw: 1 },
];

const COMMON_STARTER = ['op', 'op', 'check', 'split', 'review'];
export const MATH_FLOWS: Record<MathFlowId, MathFlow> = {
  function: { id: 'function', name: '函数连携', motto: '用低费攻击牌连打。', groups: ['集合、逻辑与不等式', '函数与导数', '数列'], starter: [...COMMON_STARTER, 'f-sub', 'f-shift', 'f-series'] },
  geometry: { id: 'geometry', name: '几何构筑', motto: '一边格挡，一边进攻。', groups: ['三角函数与解三角形', '平面向量与复数', '立体几何', '解析几何'], starter: [...COMMON_STARTER, 'g-line', 'g-proj', 'g-coord'] },
  probability: { id: 'probability', name: '概率循环', motto: '先过牌，再挑最合适的组合。', groups: ['概率统计与计数原理'], starter: [...COMMON_STARTER, 'p-sample', 'p-count', 'p-cond'] },
};

export function passiveText(flow: MathFlowId): string {
  switch (flow) {
    case 'function': return `每回合从第 2 张攻击牌起，每张额外 +${RULES.functionChain} 攻击。`;
    case 'geometry': return `回合开始 +${RULES.geometryGuard} 格挡；首张格挡牌额外 +${RULES.geometryRiposte} 攻击。`;
    case 'probability': return `每回合首张抽牌牌额外抽 ${RULES.probabilityDraw} 张，并 +${RULES.probabilityAttack} 攻击。`;
  }
}

export function cardText(card: MathCard): string {
  return [card.attack && `攻击 ${card.attack}`, card.guard && `格挡 ${card.guard}`, card.draw && `抽 ${card.draw} 张`].filter(Boolean).join(' · ');
}

const byId = new Map(MATH_CARDS.map((card) => [card.id, card]));
export function mathCardById(id: string): MathCard {
  const card = byId.get(id);
  if (!card) throw new Error(`Unknown math climb card: ${id}`);
  return card;
}
