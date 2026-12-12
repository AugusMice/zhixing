import type { ErrorCause } from '../../types.ts';
import type {
  ActId,
  AlgorithmCard,
  ArtifactId,
  ArtifactSpec,
  CardCost,
  ExpeditionEventId,
  ExpeditionEventSpec,
  ExpeditionSubject,
  FlowId,
  FlowSpec,
  MapNodeType,
  SquadPreset,
} from './types.ts';

export const SUBJECT_LABELS: Record<ExpeditionSubject, string> = {
  chinese: '语文',
  math: '数学',
  english: '英语',
  physics: '物理',
  chemistry: '化学',
  politics: '政治',
  geography: '地理',
};

export const ALL_EXPEDITION_SUBJECTS: ExpeditionSubject[] = [
  'chinese',
  'math',
  'english',
  'physics',
  'chemistry',
  'politics',
  'geography',
];

export const ACT_NAMES: Record<ActId, string> = {
  1: '尘带',
  2: '深空',
  3: '视界',
};

export const NODE_TYPE_LABELS: Record<MapNodeType, string> = {
  combat: '未声明区',
  elite: '兽群聚居地',
  event: '待定事件档',
  rest: '泊驿港',
  shop: '科考站',
  boss: '神性构造体',
};

export const CARD_COST_LABELS: Record<CardCost, string> = {
  0: '调度算子',
  1: '量化算法',
  2: '常规算法',
  3: '限制算法',
};

/** 0费免答题，1费25s，2费75s，3费150s */
export const CARD_TIME_LIMIT_SEC: Record<CardCost, number> = {
  0: 0,
  1: 25,
  2: 75,
  3: 150,
};

export const BASE_POWER_BY_COST: Record<CardCost, number> = {
  0: 0,
  1: 14,
  2: 26,
  3: 44,
};

/** 内置编队预设 */
export const SQUAD_PRESETS: readonly SquadPreset[] = [
  {
    id: 'phys_chem_pol',
    name: '物化政主力',
    badge: '默认推荐',
    subjects: ['physics', 'chemistry', 'politics'],
    description: '秦弦·苏璃·周衡联合值守，兼顾物理电磁推导、化学平衡逆转与政治辩证护航。',
  },
  {
    id: 'chn_pol',
    name: '语政记忆',
    badge: '高频抽背',
    subjects: ['chinese', 'politics'],
    description: '沈砚·周衡高频快刷，1费优先抽取已启用古诗文名句默写与政治核心概念。',
  },
  {
    id: 'phys_chem_geo',
    name: '物化地',
    badge: '理科全图',
    subjects: ['physics', 'chemistry', 'geography'],
    description: '秦弦·苏璃·江岚编队，叠加物理磁场、化学蚀刻与地理环流护盾。',
  },
  {
    id: 'math_phys',
    name: '数理攻坚',
    badge: '高难推演',
    subjects: ['math', 'physics'],
    description: '陆微·秦弦高维攻坚，专注函数导数、解析几何与电磁力学压轴限制算法。',
  },
];

/** 七科 21 流派定义 */
export const FLOW_SPECS: readonly FlowSpec[] = [
  {
    id: 'rhythm',
    subject: 'chinese',
    name: '韵律流',
    groups: ['名篇名句默写', '古代诗歌阅读'],
    effect: '古诗文抽句命中时叠加韵律，恢复舰体与护盾。',
  },
  {
    id: 'prose',
    subject: 'chinese',
    name: '脉涌流',
    groups: ['现代文阅读 I（信息类文本）', '现代文阅读 II（文学类文本）', '文言文阅读'],
    effect: '蓄积文脉层数，提升常规与限制算法穿透威力。',
  },
  {
    id: 'flaw',
    subject: 'chinese',
    name: '破绽流',
    groups: ['语言文字运用', '写作'],
    effect: '识破语病破绽，击碎敌方护盾并附加易伤。',
  },
  {
    id: 'function',
    subject: 'math',
    name: '函数流',
    groups: ['函数与导数', '三角函数与解三角形', '数列', '集合、逻辑与不等式'],
    effect: '每次命中递增导数阶数，后续函数算法伤害阶梯放大。',
  },
  {
    id: 'geometry',
    subject: 'math',
    name: '几何流',
    groups: ['立体几何', '解析几何', '平面向量与复数'],
    effect: '构建空间护盾，3费限制算法可无视敌盾。',
  },
  {
    id: 'probability',
    subject: 'math',
    name: '概率流',
    groups: ['概率统计与计数原理', '集合、逻辑与不等式'],
    effect: '命中后触发期望抽牌与暴击增益。',
  },
  {
    id: 'affix',
    subject: 'english',
    name: '形缀流',
    groups: ['词汇与构词', '完形填空'],
    effect: '1费轻题快速连发，每次命中追加额外弹幕。',
  },
  {
    id: 'syntax',
    subject: 'english',
    name: '嵌套流',
    groups: ['语法', '语法填空'],
    effect: '从句嵌套蓄势，提升当回合护盾与输出。',
  },
  {
    id: 'retrieval',
    subject: 'english',
    name: '检索流',
    groups: ['阅读理解', '七选五', '完形填空', '应用文写作', '读后续写'],
    effect: '精准定位语篇信息，命中后额外检索抽牌。',
  },
  {
    id: 'motion',
    subject: 'physics',
    name: '动力流',
    groups: ['力学', '振动与波'],
    effect: '动量守恒冲击，答对削减敌方本回合意图伤害。',
  },
  {
    id: 'energy',
    subject: 'physics',
    name: '功能流',
    groups: ['力学', '热学', '近代物理'],
    effect: '将当前护盾势能转化为额外动能伤害。',
  },
  {
    id: 'field',
    subject: 'physics',
    name: '电磁流',
    groups: ['静电场与电路', '磁场与电磁感应', '光学'],
    effect: '铺设洛伦兹场，每次命中按电磁层数触发连锁电弧。',
  },
  {
    id: 'reversal',
    subject: 'chemistry',
    name: '逆转流',
    groups: ['化学反应与能量', '化学反应速率与平衡', '水溶液中的离子平衡'],
    effect: '动态平衡移动，敌方意图越高反推伤害越强。',
  },
  {
    id: 'etch',
    subject: 'chemistry',
    name: '蚀刻流',
    groups: ['物质分类与化学计量', '电化学', '无机工艺流程'],
    effect: '电化学腐蚀敌方装甲，限制算法引爆全部蚀刻层数。',
  },
  {
    id: 'polymer',
    subject: 'chemistry',
    name: '聚合流',
    groups: ['物质结构与元素周期律', '有机化学基础'],
    effect: '小分子单体聚合蓄能，高费卡催化倍增。',
  },
  {
    id: 'planning',
    subject: 'politics',
    name: '统筹流',
    groups: [
      '必修1《中国特色社会主义》',
      '必修2《经济与社会》',
      '必修3《政治与法治》',
      '选择性必修1《当代国际政治与经济》',
    ],
    effect: '宏观调控统筹全局，命中获得高额护盾并转化伤害。',
  },
  {
    id: 'dialectic',
    subject: 'politics',
    name: '辩证流',
    groups: ['必修4《哲学与文化》'],
    effect: '矛盾转化：降低算式误差反伤，并将战损转化为护盾。',
  },
  {
    id: 'verdict',
    subject: 'politics',
    name: '裁决流',
    groups: ['选择性必修2《法律与生活》', '选择性必修3《逻辑与思维》'],
    effect: '三段论严密推演，累积层数触发真实伤害裁决。',
  },
  {
    id: 'circulation',
    subject: 'geography',
    name: '环流流',
    groups: ['地球与地图', '大气与天气', '水文与地貌'],
    effect: '大气洋流循环，命中后抽牌并修复轻微舰体损耗。',
  },
  {
    id: 'landform',
    subject: 'geography',
    name: '地貌流',
    groups: ['水文与地貌', '自然环境整体性'],
    effect: '地质构造隆起，生成稳固护盾并削平敌方护甲。',
  },
  {
    id: 'location',
    subject: 'geography',
    name: '区位流',
    groups: ['人口聚落与城市', '农业工业交通', '区域发展与国土', '地理图表与实践'],
    effect: '聚合区位因子，跨科协同时大幅提升输出。',
  },
];

export const FLOW_BY_ID = new Map<FlowId, FlowSpec>(FLOW_SPECS.map((f) => [f.id, f]));

/** 6 件核心星域造物 */
export const ARTIFACTS: Record<ArtifactId, ArtifactSpec> = {
  metronome: {
    id: 'metronome',
    name: '等时节拍器',
    description: '在建议时限内稳定答对算法题，算法威力额外 +25%。',
    price: 75,
  },
  autopsy: {
    id: 'autopsy',
    name: '战损解剖仪',
    description: '答错后点选 5 项战损归因时，立即获得 8 点护盾并抽 1 张牌。',
    price: 70,
  },
  cinnabar_mirror: {
    id: 'cinnabar_mirror',
    name: '朱砂映镜',
    description: '错题本旧题答对触发「正向涌现」时，真伤翻倍并额外修复 6 点舰体。',
    price: 85,
  },
  entanglement_core: {
    id: 'entanglement_core',
    name: '纠缠核',
    description: '同回合跨科出牌触发「场域共振」时，恢复 1 点算力并额外抽 1 张牌。',
    price: 90,
  },
  overload_lens: {
    id: 'overload_lens',
    name: '过载观测镜',
    description: '每场遭遇战算力上限 +1，但算法卡建议作答时限缩短 20%。',
    price: 95,
  },
  le_chatelier_scale: {
    id: 'le_chatelier_scale',
    name: '勒夏特列天平',
    description: '当舰体低于 60% 或敌方意图高于 15 时，自动抵消 35% 反击并提升 20% 威力。',
    price: 80,
  },
};

export const ARTIFACT_LIST: readonly ArtifactSpec[] = Object.values(ARTIFACTS);

/** 3 个待定事件档 */
export const EXPEDITION_EVENTS: Record<ExpeditionEventId, ExpeditionEventSpec> = {
  lost_fragment: {
    id: 'lost_fragment',
    title: '失落真题残片',
    subtitle: '尘带漂流信标 · 编号 E-01',
    narrative:
      '勘探艇在碎石带捕获一枚尚有余温的真题记忆晶片。信号正在衰减，你可以立即解析晶片提取测算比特，或将其熔铸进现有算法卡组。',
    options: [
      {
        id: 'salvage_bits',
        label: '解析残片频谱',
        detail: '获得 45 测算比特，并记录该区域星图坐标。',
      },
      {
        id: 'overclock_card',
        label: '熔铸超频算法',
        detail: '损耗 8 点舰体，随机升级卡组中 1 张算法卡。',
      },
    ],
  },
  sisters_bench: {
    id: 'sisters_bench',
    title: '姐妹的实验台',
    subtitle: '秦弦与苏璃的临时联调舱 · 编号 E-02',
    narrative:
      '物理席秦弦与化学席苏璃在废弃观测站架起了联调实验台。「受力平衡和化学平衡其实是一回事——要试试我们刚调好的耦合装置吗？」',
    options: [
      {
        id: 'take_artifact',
        label: '接入手工造物',
        detail: '获得未持有的核心造物（优先【战损解剖仪】或【勒夏特列天平】）。',
      },
      {
        id: 'patch_hull',
        label: '纳米焊补装甲',
        detail: '恢复 25% 舰体耐久，并获得 20 测算比特。',
      },
    ],
  },
  silent_archive: {
    id: 'silent_archive',
    title: '寂静典籍舱',
    subtitle: '沈砚与周衡的文献阵列 · 编号 E-03',
    narrative:
      '静默的环状书库悬浮在微重力场中，古诗文竹简与辩证法手稿在全息投影中交织。沈砚轻声提示：「把冗余的算式精简掉，思维会更敏捷。」',
    options: [
      {
        id: 'purify_deck',
        label: '精简冗余算式',
        detail: '移除卡组中 1 张未升级的基础 1 费卡，并升级 1 张主力卡。',
      },
      {
        id: 'draw_scroll',
        label: '拓印高阶算法',
        detail: '为当前编队主科新增 1 张已升级的 2 费常规算法。',
      },
    ],
  },
};

export const EVENT_LIST: readonly ExpeditionEventSpec[] = Object.values(EXPEDITION_EVENTS);

/** 5 项战损归因选项 */
export const ERROR_CAUSE_OPTIONS: ReadonlyArray<{
  id: ErrorCause;
  label: string;
  desc: string;
}> = [
  { id: 'signal', label: '审题信号偏航', desc: '看错题干条件、漏看限制词或选反“正确/不正确”' },
  { id: 'core', label: '核心概念断层', desc: '定理、方程式、古诗文默写或政治核心表述记错' },
  { id: 'compute', label: '推演运算失误', desc: '公式列对但计算、配平或符号变换出错' },
  { id: 'model', label: '模型建构受阻', desc: '没识别出题型切入点，受力/平衡/逻辑链未建立' },
  { id: 'sampling', label: '节律超时采样', desc: '思路犹豫超时，靠直觉盲猜导致偏差' },
];

/** 0 费调度算子模板 */
export const OPERATOR_TEMPLATES: ReadonlyArray<Omit<AlgorithmCard, 'id'>> = [
  {
    templateId: 'op-calibration',
    name: '校准阵列 · 调度算子',
    cost: 0,
    timeLimitSec: 0,
    power: 0,
    shieldGain: 4,
    drawCount: 1,
    upgraded: false,
    description: '0费免答题：立即抽 1 张算法卡，获得 4 点护盾并激活流派协同。',
  },
  {
    templateId: 'op-bulkhead',
    name: '护航力场 · 调度算子',
    cost: 0,
    timeLimitSec: 0,
    power: 0,
    shieldGain: 9,
    drawCount: 0,
    upgraded: false,
    description: '0费免答题：立即展开 9 点偏导护盾并叠加 1 层主科流派。',
  },
];

let cardSeq = 1;

export function createAlgorithmCard(
  subject: ExpeditionSubject,
  cost: Exclude<CardCost, 0>,
  flow?: FlowSpec,
  upgraded = false,
  customId?: string,
): AlgorithmCard {
  const basePower = BASE_POWER_BY_COST[cost] + (upgraded ? (cost === 3 ? 12 : 6) : 0);
  const shieldGain =
    (flow?.id === 'geometry' ||
    flow?.id === 'planning' ||
    flow?.id === 'landform' ||
    flow?.id === 'dialectic'
      ? 6 * cost
      : cost === 2
        ? 4
        : 0) + (upgraded ? 3 : 0);
  const drawCount =
    flow?.id === 'probability' || flow?.id === 'retrieval' || flow?.id === 'circulation' ? 1 : 0;
  const costLabel = CARD_COST_LABELS[cost];
  const timeLimitSec = CARD_TIME_LIMIT_SEC[cost];
  const prefix = flow ? flow.name : SUBJECT_LABELS[subject];
  const name = `${prefix} · ${costLabel}${upgraded ? '+' : ''}`;
  const templateId = `${subject}-${flow?.id ?? 'core'}-c${cost}`;
  const id = customId ?? `${templateId}-${cardSeq++}`;

  return {
    id,
    templateId,
    name,
    cost,
    timeLimitSec,
    power: basePower,
    shieldGain,
    drawCount,
    subject,
    flowId: flow?.id,
    upgraded,
    description: flow
      ? `[${SUBJECT_LABELS[subject]}·${timeLimitSec}s] 基础威力 ${basePower}${shieldGain ? ` / 护盾 +${shieldGain}` : ''}。${flow.effect}`
      : `[${SUBJECT_LABELS[subject]}·${timeLimitSec}s] 基础威力 ${basePower}${shieldGain ? ` / 护盾 +${shieldGain}` : ''}。`,
  };
}

export function createOperatorCard(templateIndex = 0, customId?: string): AlgorithmCard {
  const tpl = OPERATOR_TEMPLATES[templateIndex % OPERATOR_TEMPLATES.length];
  return {
    ...tpl,
    id: customId ?? `${tpl.templateId}-${cardSeq++}`,
  };
}

export function upgradeCard(card: AlgorithmCard): AlgorithmCard {
  if (card.upgraded) return card;
  if (card.cost === 0) {
    return {
      ...card,
      name: `${card.name}+`,
      shieldGain: card.shieldGain + 4,
      drawCount: Math.max(1, card.drawCount),
      upgraded: true,
      description: `${card.description}（超频强化）`,
    };
  }
  const flow = card.flowId ? FLOW_BY_ID.get(card.flowId) : undefined;
  return createAlgorithmCard(card.subject ?? 'physics', card.cost, flow, true, card.id);
}

/** 根据所选科目编队生成初始卡组（含 0 费调度算子 + 1/2/3 费各科流派算法卡） */
export function buildStarterDeck(squad: readonly ExpeditionSubject[]): AlgorithmCard[] {
  const subjects: ExpeditionSubject[] =
    squad.length > 0 ? [...squad] : ['physics', 'chemistry', 'politics'];
  const deck: AlgorithmCard[] = [
    createOperatorCard(0, 'starter-op-1'),
    createOperatorCard(1, 'starter-op-2'),
  ];

  let idx = 1;
  for (const subject of subjects) {
    const flows = FLOW_SPECS.filter((f) => f.subject === subject);
    const primaryFlow = flows[0];
    const secondaryFlow = flows[1] ?? flows[0];
    const tertiaryFlow = flows[2] ?? flows[0];

    deck.push(createAlgorithmCard(subject, 1, primaryFlow, false, `starter-${subject}-1-${idx++}`));
    deck.push(
      createAlgorithmCard(subject, 1, secondaryFlow, false, `starter-${subject}-1-${idx++}`),
    );
    deck.push(
      createAlgorithmCard(subject, 2, secondaryFlow, false, `starter-${subject}-2-${idx++}`),
    );
    deck.push(
      createAlgorithmCard(subject, 3, tertiaryFlow, false, `starter-${subject}-3-${idx++}`),
    );
  }

  return deck;
}

/** 生成科考站与奖励卡池 */
export function buildRewardCardPool(squad: readonly ExpeditionSubject[]): AlgorithmCard[] {
  const subjects: ExpeditionSubject[] =
    squad.length > 0 ? [...squad] : ['physics', 'chemistry', 'politics'];
  const pool: AlgorithmCard[] = [];
  for (const subject of subjects) {
    const flows = FLOW_SPECS.filter((f) => f.subject === subject);
    for (const flow of flows) {
      pool.push(createAlgorithmCard(subject, 1, flow));
      pool.push(createAlgorithmCard(subject, 2, flow));
      pool.push(createAlgorithmCard(subject, 3, flow));
    }
  }
  return pool;
}
