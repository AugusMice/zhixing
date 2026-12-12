import type { ErrorCause } from '../../types.ts';

/** 远星勘探航行模式：巡航（1幕9节点，12~18分钟） / 远航征程（3幕完整航程） */
export type ExpeditionMode = 'patrol' | 'voyage';

/** 三大星域幕次：1 尘带 / 2 深空 / 3 视界 */
export type ActId = 1 | 2 | 3;

/** 航图节点类型 */
export type MapNodeType = 'combat' | 'elite' | 'event' | 'rest' | 'shop' | 'boss';

/** 七大学科 ID */
export type ExpeditionSubject =
  | 'chinese'
  | 'math'
  | 'english'
  | 'physics'
  | 'chemistry'
  | 'politics'
  | 'geography';

/** 算力费用档位：0费调度算子 / 1费量化算法[25s] / 2费常规算法[75s] / 3费限制算法[150s] */
export type CardCost = 0 | 1 | 2 | 3;

/** 七科 21 流派 ID */
export type FlowId =
  | 'rhythm'
  | 'prose'
  | 'flaw'
  | 'function'
  | 'geometry'
  | 'probability'
  | 'affix'
  | 'syntax'
  | 'retrieval'
  | 'motion'
  | 'energy'
  | 'field'
  | 'reversal'
  | 'etch'
  | 'polymer'
  | 'planning'
  | 'dialectic'
  | 'verdict'
  | 'circulation'
  | 'landform'
  | 'location';

export interface FlowSpec {
  id: FlowId;
  subject: ExpeditionSubject;
  name: string;
  groups: readonly string[];
  effect: string;
}

/** 算法卡定义 */
export interface AlgorithmCard {
  id: string;
  templateId: string;
  name: string;
  cost: CardCost;
  /** 建议限时（秒）：0费=0s，1费=25s，2费=75s，3费=150s */
  timeLimitSec: number;
  power: number;
  shieldGain: number;
  drawCount: number;
  subject?: ExpeditionSubject;
  flowId?: FlowId;
  upgraded: boolean;
  description: string;
}

/** 6 件核心星域造物 */
export type ArtifactId =
  | 'metronome' // 等时节拍器
  | 'autopsy' // 战损解剖仪
  | 'cinnabar_mirror' // 朱砂映镜
  | 'entanglement_core' // 纠缠核
  | 'overload_lens' // 过载观测镜
  | 'le_chatelier_scale'; // 勒夏特列天平

export interface ArtifactSpec {
  id: ArtifactId;
  name: string;
  description: string;
  price: number;
}

/** 3 个待定事件档 */
export type ExpeditionEventId =
  | 'lost_fragment' // 失落真题残片
  | 'sisters_bench' // 姐妹的实验台
  | 'silent_archive'; // 寂静典籍舱

export interface ExpeditionEventOption {
  id: string;
  label: string;
  detail: string;
}

export interface ExpeditionEventSpec {
  id: ExpeditionEventId;
  title: string;
  subtitle: string;
  narrative: string;
  options: ExpeditionEventOption[];
}

/** 编队预设 */
export interface SquadPreset {
  id: string;
  name: string;
  badge: string;
  subjects: ExpeditionSubject[];
  description: string;
}

/** 航图节点（9 节点递进拓扑） */
export interface MapNode {
  id: string;
  act: ActId;
  /** 航层序号 0 ~ 8 */
  step: number;
  /** 同层分支索引 */
  lane: number;
  type: MapNodeType;
  label: string;
  nextIds: string[];
  eventId?: ExpeditionEventId;
}

/** 出牌后触发的待答题载荷 */
export interface PendingQuestionChallenge {
  card: AlgorithmCard;
  questionId: string;
  subjectId: ExpeditionSubject;
  timeLimitSec: number;
  /** 关联知识点有效负熵或掌握度 < 0.6 时激活「突破前沿 +30%」 */
  isFrontier: boolean;
  /** 命中错题本旧错题，答对触发「正向涌现」真伤 */
  isRevenge: boolean;
  kpRetention: number | null;
  reciteFilterApplied: boolean;
}

/** 算法卡答题结算结果 */
export interface AlgorithmResolution {
  cardId: string;
  cardName: string;
  cost: CardCost;
  subject?: ExpeditionSubject;
  correct: boolean;
  damageDealt: number;
  trueDamageDealt: number;
  shieldGained: number;
  counterDamageTaken: number;
  hullHealed: number;
  isFrontier: boolean;
  frontierBonusMultiplier: number;
  isRevenge: boolean;
  /** 旧错题答对触发「正向涌现」 */
  triggeredEmergence: boolean;
  /** 3 费限制算法答对触发角色立绘 Cut-in */
  triggeredCutIn: boolean;
  cutInCrewId?: string;
  /** 同回合跨科答对触发「场域共振」 */
  triggeredResonance: boolean;
  /** 答对 1.0，答错「算式误差」0.35 */
  powerRatio: number;
  errorCause?: ErrorCause;
  summaryText: string;
}

/** 遭遇战状态 */
export interface EncounterState {
  nodeId: string;
  nodeType: 'combat' | 'elite' | 'boss';
  enemyName: string;
  enemyCode: string;
  enemyHp: number;
  enemyMaxHp: number;
  enemyShield: number;
  enemyIntentDamage: number;
  playerShield: number;
  turn: number;
  energy: number;
  maxEnergy: number;
  hand: AlgorithmCard[];
  drawPile: AlgorithmCard[];
  discardPile: AlgorithmCard[];
  subjectsPlayedThisTurn: ExpeditionSubject[];
  resonatedThisTurn: boolean;
  flowStacks: Partial<Record<FlowId, number>>;
  pendingQuestion: PendingQuestionChallenge | null;
  lastResolution: AlgorithmResolution | null;
  /** 答错后是否等待点选 5 项战损归因 */
  awaitingErrorCause: boolean;
  errorCauseApplied: boolean;
}

/** 科考站商品清单 */
export interface ShopOfferState {
  cards: Array<{ card: AlgorithmCard; price: number; sold: boolean }>;
  artifacts: Array<{ id: ArtifactId; price: number; sold: boolean }>;
  removePrice: number;
  removedInShop: boolean;
}

/** 远星勘探整局状态结构 */
export interface ExpeditionRun {
  version: 1;
  runId: string;
  mode: ExpeditionMode;
  act: ActId;
  actName: string;
  squad: ExpeditionSubject[];
  seed: number;
  hull: number;
  maxHull: number;
  /** 测算比特 */
  bits: number;
  deck: AlgorithmCard[];
  artifacts: ArtifactId[];
  nodes: MapNode[];
  currentNodeId: string | null;
  visitedNodeIds: string[];
  availableNodeIds: string[];
  activeNodeType: MapNodeType | null;
  activeEventId: ExpeditionEventId | null;
  encounter: EncounterState | null;
  shopOffers: ShopOfferState | null;
  seenQuestionIds: string[];
  lastEventMessage: string | null;
  stats: {
    answered: number;
    correct: number;
    frontierTriggers: number;
    emergenceTriggers: number;
    resonanceTriggers: number;
  };
  status: 'in_progress' | 'victory' | 'defeat';
  startedAt: number;
  updatedAt: number;
}
