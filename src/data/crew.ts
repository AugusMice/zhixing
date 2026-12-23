/**
 * src/data/crew.ts
 * 知星测算局 · 席位官档案
 * 所有角色数据集中在此；UI 只读，不内联任何资产路径。
 * 换立绘、加皮肤、接 Live2D：只改这里。
 */

export type PoseKey =
  | 'base'
  | 'pose_praise'
  | 'pose_guide'
  | 'pose_focus'
  | 'pose_rest'
  | 'pose_ult'
  | 'chibi_idle'
  | 'chibi_cheer'
  | 'cg_room'
  | 'expr_grid'
  | 'sheet';

export interface CrewSkin {
  id: string;
  label: string;
  /** 资产目录，相对 /assets/characters/ */
  dir: string;
}

export interface CrewMember {
  id: string;
  code: string;
  name: string;
  subjectId: string | null;
  color: string;
  colorDim: string;
  title: string;
  trait: string;
  skins: CrewSkin[];
  defaultSkin: string;
  idleLines: string[];
  clickLines: string[];
  praiseLines: string[];
  guideLines: string[];
  warningLines: string[];
}

export interface StarEntity {
  id: 'star';
  code: 'ZS-00';
  name: string;
  color: string;
  revealLines: string[];
  whisperLines: (hour: number, todayCount: number, litSystems: number) => string;
}

export function crewAsset(member: CrewMember, pose: PoseKey, skinId?: string): string {
  const skin = member.skins.find((s) => s.id === (skinId ?? member.defaultSkin)) ?? member.skins[0];
  return `/assets/characters/${skin.dir}/${pose}.webp`;
}

export function crewChibi(member: CrewMember, skinId?: string): string {
  return crewAsset(member, 'chibi_idle', skinId);
}

export const CREW: CrewMember[] = [
  {
    id: 'chinese',
    code: 'ZS-01',
    name: '沈砚',
    subjectId: 'chinese',
    color: '#DF8293',
    colorDim: 'rgba(223,130,147,0.15)',
    title: '语文星域测算官',
    trait: '沉静，每个字都落到实处。',
    skins: [{ id: 'v1', label: 'V1 基准', dir: 'final/01_shenyan' }],
    defaultSkin: 'v1',
    idleLines: [
      '文字是人和世界之间最轻盈的桥梁。',
      '那首诗背完了吗？',
      '赏析不是凑字数，是真的看见了什么。',
    ],
    clickLines: ['嗯，我在。', '专注是最快的路。', '觉得难的地方，才是值得停留的地方。'],
    praiseLines: ['这道题答得很准，词句选得也好。', '节奏稳了，继续。', '很好，思路完全对。'],
    guideLines: ['回去看一眼原文，答案就在里面。', '不要靠感觉，先找到关键词。', '这种错法挺常见的，记下来。'],
    warningLines: ['这个知识点好久没动了，今天复习一下吧。', '记忆在流失——但只需一题，就能减缓它。'],
  },
  {
    id: 'math',
    code: 'ZS-02',
    name: '陆微',
    subjectId: 'math',
    color: '#6C9FF2',
    colorDim: 'rgba(108,159,242,0.15)',
    title: '数学星域测算官',
    trait: '逻辑严密，推导干净利落。',
    skins: [{ id: 'v1', label: 'V1 基准', dir: 'final/02_luwei' }],
    defaultSkin: 'v1',
    idleLines: ['每个定理背后都有一个更简单的真理。', '你上次求导求得很好。', '不要跳步——中间过程本身也是分。'],
    clickLines: ['有问题的话就继续做，答案自会浮现。', '先试试最简单的情形。', '对，我注意到了。'],
    praiseLines: ['推导无误，很整洁。', '又对了，连招在继续。', '完美——思路和落笔都准。'],
    guideLines: ['回头检查一下符号。', '这步跳得有点快，补上中间过程。', '不是不会，是没有看清楚题意。'],
    warningLines: ['函数这块有点生疏了，回去看看。', '此坐标有熵增迹象——抽一组题刷新一下。'],
  },
  {
    id: 'geography',
    code: 'ZS-07',
    name: '江岚',
    subjectId: 'geography',
    color: '#5CB88A',
    colorDim: 'rgba(92,184,138,0.15)',
    title: '地理星域测算官',
    trait: '视野宏观，细节照顾得也好。',
    skins: [{ id: 'v1', label: 'V1 基准', dir: 'final/03_jianglan' }],
    defaultSkin: 'v1',
    idleLines: ['地球表面发生的一切，都有理可循。', '风从哪里来，就会往哪里去。', '等高线密的地方，坡就越陡。'],
    clickLines: ['找到规律，地图就会说话。', '先从宏观看，再落到细节。', '嗯，很好的问题。'],
    praiseLines: ['成因分析得清楚。', '这道地图题读对了。', '逻辑链完整，好。'],
    guideLines: ['先判断季节，再推气候。', '看清比例尺和图例。', '这里原因需要再拆细一层。'],
    warningLines: ['自然地理这块记忆在流失，要补一下。', '人文地理的题型最近没怎么练——回来看看。'],
  },
  {
    id: 'politics',
    code: 'ZS-06',
    name: '周衡',
    subjectId: 'politics',
    color: '#D86A5B',
    colorDim: 'rgba(216,106,91,0.15)',
    title: '政治星域测算官',
    trait: '逻辑清晰，说理有力。',
    skins: [{ id: 'v1', label: 'V1 基准', dir: 'final/04_zhouheng' }],
    defaultSkin: 'v1',
    idleLines: ['辩证法不是绕圈子，是真正看到矛盾。', '政治的本质是关于人怎么在一起生活。', '材料的关键词很重要。'],
    clickLines: ['找到立场，然后展开论证。', '先看题型，再决定怎么答。', '嗯，有逻辑。'],
    praiseLines: ['论点清晰，论据有力。', '答得有层次。', '这道主观题打分点全中了。'],
    guideLines: ['材料里有提示，回去找。', '多角度展开，别只答一个方面。', '术语用得准确。'],
    warningLines: ['哲学部分有点模糊了，需要巩固。', '这个知识点上次答错了——今天再试一次。'],
  },
  {
    id: 'physics',
    code: 'ZS-04',
    name: '秦弦',
    subjectId: 'physics',
    color: '#4EC9C2',
    colorDim: 'rgba(78,201,194,0.15)',
    title: '物理星域测算官',
    trait: '精密，对任何推导都一丝不苟。',
    skins: [{ id: 'v1', label: 'V1 基准', dir: 'final/05_qinxian' }],
    defaultSkin: 'v1',
    idleLines: ['力的分解一定要画图，不要靠想。', '物理的美在于守恒。', '公式背后是物理图像——先把图像建起来。'],
    clickLines: ['先受力分析，再建方程。', '单位统一了吗？', '继续推，答案在前面等。'],
    praiseLines: ['受力分析准确，方程列对了。', '物理图像建得好。', '解题路径很清晰。'],
    guideLines: ['这步受力少了一个。', '先画图，再分析。', '注意矢量方向。'],
    warningLines: ['电磁感应这块好像有点卡——补一下。', '这个定律上次用错了，今天再看看。'],
  },
  {
    id: 'chemistry',
    code: 'ZS-05',
    name: '苏璃',
    subjectId: 'chemistry',
    color: '#A87CE8',
    colorDim: 'rgba(168,124,232,0.15)',
    title: '化学星域测算官',
    trait: '细腻，对反应机理有近乎直觉的感知。',
    skins: [{ id: 'v1', label: 'V1 基准', dir: 'final/06_suli' }],
    defaultSkin: 'v1',
    idleLines: ['电子转移是化学的本质语言。', '方程式配平一定要双检。', '实验结论要有现象支撑，不能跳步。'],
    clickLines: ['有机方程式记住反应类型就不乱。', '先判断氧化还原，再看转移电子数。', '嗯，你思路对了。'],
    praiseLines: ['方程式写对了，电子守恒。', '判断氧化还原准确。', '实验题答得很完整。'],
    guideLines: ['先写出参与反应的离子。', '状态符号漏了。', '这里看一下反应条件。'],
    warningLines: ['有机这块记忆在消退，回来刷几道。', '这个知识点快到警戒线了——今天复习一次。'],
  },
  {
    id: 'english',
    code: 'ZS-03',
    name: '林语',
    subjectId: 'english',
    color: '#E8B949',
    colorDim: 'rgba(232,185,73,0.15)',
    title: '英语星域测算官',
    trait: '轻盈，把语言当作乐谱来读。',
    skins: [{ id: 'v1', label: 'V1 基准', dir: 'final/07_linyu' }],
    defaultSkin: 'v1',
    idleLines: ['语感靠积累，不靠背规则。', '长难句先找主干，再看修饰。', '单词在上下文里背，才记得住。'],
    clickLines: ['先读题，再找文中定位。', '语法点弄清楚了，分就稳了。', '嗯，感觉到了吗？'],
    praiseLines: ['完形填空全对，很强。', '时态全准了。', '这段阅读抓住关键了。'],
    guideLines: ['回原文定位，不要凭感觉。', '时态要跟上下文一致。', '注意词性转换。'],
    warningLines: ['语法这块上次错了几道——今天补一遍。', '单词组的记忆在流失，做几道题刷一下。'],
  },
];

export const STAR: StarEntity = {
  id: 'star',
  code: 'ZS-00',
  name: '星',
  color: '#ffffff',
  revealLines: [
    '九道光谱，今日已有几束归位。',
    '终点不遥远——只需保持方向。',
    '我一直在中心等候。',
    '光谱全部汇聚之时，你会认出那道白光。',
  ],
  whisperLines: (hour, todayCount, litSystems) => {
    if (todayCount === 0 && (hour >= 23 || hour < 5)) return '夜已深。只需落下一题，确认坐标仍在。';
    if (todayCount >= 30) return '多束频段今日已合流。收束心神，留余力与明日。';
    if (litSystems >= 20) return '散落的光谱正在向中心收拢。';
    if (todayCount > 0) return '每一次落笔，都在让远处的白光更清晰一分。';
    return '梦之不妄之，达之愿命之。';
  },
};

export const CREW_BY_ID = new Map<string, CrewMember>(CREW.map((c) => [c.id, c]));
export const CREW_BY_SUBJECT = new Map<string, CrewMember>(
  CREW.filter((c) => c.subjectId).map((c) => [c.subjectId!, c]),
);

export function crewForSubject(subjectId: string): CrewMember | null {
  return CREW_BY_SUBJECT.get(subjectId) ?? null;
}

export type ObservatoryScene =
  | 'planet_orbit'
  | 'stellar_corona'
  | 'asteroid_belt'
  | 'nebula_core'
  | 'event_horizon';

export type WarpPresetId =
  | 'screen_center'
  | 'behind_crew'
  | 'sky_center'
  | 'celestial_focus'
  | 'custom';

export interface WarpOriginInput {
  preset?: WarpPresetId;
  x?: number;
  y?: number;
  angle?: number;
  spin?: number;
}

export interface ResolvedWarpOrigin {
  preset: WarpPresetId;
  x: number;
  y: number;
  angle: number;
  spin: number;
}

export interface SceneMeta {
  id: ObservatoryScene;
  index: string;
  label: string;
  hint: string;
  sector: string;
  swatch: string;
  /** 该场景主天体在视窗中的归一化焦点 [x, y] */
  celestialCenter: [number, number];
}

export const OBSERVATORY_SCENES: SceneMeta[] = [
  {
    id: 'planet_orbit',
    index: '01',
    label: '行星轨道',
    hint: '行星弧面 · 晨昏线 · 星尘',
    sector: 'ORBIT · 3.4 AU',
    swatch: '#7fb8ff',
    celestialCenter: [0.74, 0.515],
  },
  {
    id: 'stellar_corona',
    index: '02',
    label: '恒星日冕',
    hint: '日珥脉动 · 等离子流 · 耀斑',
    sector: 'CORONA · 0.18 AU',
    swatch: '#f6ba67',
    celestialCenter: [0.5, 0.41],
  },
  {
    id: 'asteroid_belt',
    index: '03',
    label: '小行星带',
    hint: '碎岩视差 · 航标闪烁',
    sector: 'RING · 9.5 AU',
    swatch: '#d6c3a1',
    celestialCenter: [0.65, 0.43],
  },
  {
    id: 'nebula_core',
    index: '04',
    label: '星云深处',
    hint: '多层色带 · 暗尘遮挡',
    sector: 'NEBULA · 1.4 kLY',
    swatch: '#b695f8',
    celestialCenter: [0.5, 0.41],
  },
  {
    id: 'event_horizon',
    index: '05',
    label: '黑洞视界',
    hint: '引力透镜 · 吸积盘',
    sector: 'SINGULARITY · 4.2 Rs',
    swatch: '#f49c5a',
    celestialCenter: [0.5, 0.41],
  },
];

export const DEFAULT_WARP_ORIGIN: ResolvedWarpOrigin = {
  preset: 'screen_center',
  x: 0.5,
  y: 0.5,
  angle: 0,
  spin: 0,
};

export const WARP_PRESET_COORDS: Record<Exclude<WarpPresetId, 'celestial_focus' | 'custom'>, [number, number]> = {
  screen_center: [0.5, 0.5],
  behind_crew: [0.33, 0.42],
  sky_center: [0.5, 0.39],
};

function clampNumber(value: number, min: number, max: number, fallback: number): number {
  if (!Number.isFinite(value)) return fallback;
  return Math.max(min, Math.min(max, value));
}

export function resolveWarpOrigin(
  input: WarpOriginInput | undefined,
  scene: ObservatoryScene,
): ResolvedWarpOrigin {
  const preset: WarpPresetId = input?.preset ?? DEFAULT_WARP_ORIGIN.preset;
  const angle = clampNumber(input?.angle ?? 0, -90, 90, 0);
  const spin = clampNumber(input?.spin ?? 0, -1, 1, 0);

  if (preset === 'celestial_focus') {
    const meta = OBSERVATORY_SCENES.find((s) => s.id === scene);
    const [cx, cy] = meta?.celestialCenter ?? [0.5, 0.44];
    return { preset, x: cx, y: cy, angle, spin };
  }

  if (preset !== 'custom') {
    const [px, py] = WARP_PRESET_COORDS[preset] ?? [0.5, 0.5];
    return { preset, x: px, y: py, angle, spin };
  }

  return {
    preset: 'custom',
    x: clampNumber(input?.x ?? 0.5, 0.08, 0.92, 0.5),
    y: clampNumber(input?.y ?? 0.5, 0.08, 0.88, 0.5),
    angle,
    spin,
  };
}
