/* ============================================================
 * 知星 · 数据模型
 * 这一层是「杯子」：题库、知识点、学习记录都不依赖任何 UI，
 * 后续游戏系统只需要读这些数据 + 订阅事件即可。
 * ============================================================ */

export type QuestionType = 'single' | 'multiple' | 'judge' | 'fill' | 'short';
export type Difficulty = 1 | 2 | 3 | 4 | 5;

export interface Subject {
  id: string;
  name: string;
  /** 星图与标签的主色，建议用 hsl 或 hex */
  color: string;
  order?: number;
}

/* ---------- 微讲义 StudyCard：每个知识点的「30 秒速览」 ---------- */

/** 易混辨析对：A 与 B 的区别一句话说清 */
export interface StudyConfusion {
  a: string;
  b: string;
  diff: string;
}

/** 核心公式 / 生死边界：condition 写适用前提或边界，pitfall 写最容易翻车的点 */
export interface StudyFormula {
  expr: string;
  condition: string;
  pitfall?: string;
}

/** 板块联系脉络：可跳转到另一个知识点 */
export interface StudyLink {
  targetKpId?: string;
  label: string;
  why: string;
}

export interface StudyCard {
  /** 模板：概念辨析（语/英/政等）或公式边界（数/理/化） */
  kind: 'concept' | 'math_physics' | 'chemistry';
  /** 一句话本质（支持 Markdown / LaTeX） */
  essence: string;
  /** 概念模板：易混辨析对 */
  confusions?: StudyConfusion[];
  /** 概念模板：高频陷阱词 / 秒杀词 */
  traps?: string[];
  /** 概念模板：板块联系脉络 */
  links?: StudyLink[];
  /** 公式模板：核心公式与生死边界 */
  formulas?: StudyFormula[];
  /** 公式模板：题型起手式（编号步骤） */
  steps?: string[];
  /** 公式模板：计算易爆点预警 */
  calcTraps?: string[];
  /** 5 秒口诀 */
  microTip?: string;
}

export interface KnowledgePoint {
  id: string;
  subjectId: string;
  name: string;
  description?: string;
  /** 可选：30 秒微讲义（由 content/index.ts 容错解析） */
  studyCard?: StudyCard;
  /** 板块 / 章节，例如「力学」「经济与社会」，用于图上的大板块分组 */
  group?: string;
  /** 可选：教材册别，例如「必修第一册」「选择性必修2」 */
  book?: string;
  /** 可选：单元 / 章，例如「第二章 · 匀变速直线运动的研究」 */
  unit?: string;
  /** 可选：考纲高频专题，例如「动力学综合」「导数与不等式」 */
  topic?: string;
  /** 可选：目录排序号 */
  order?: number;
  /** 前置知识点（树与星图的航道） */
  parents: string[];
  /** 高考考频先验 1~5；题库存量足够时界面会优先使用题库统计 */
  examFrequency?: Difficulty;
  /** 重难程度 1~5：重要性 */
  importance?: Difficulty;
  /** 重难程度 1~5：理解难度 */
  difficulty?: Difficulty;
  /** 跨分支的相关知识点（网状图上的虚线联系） */
  related?: string[];
  /** 可选：手动指定星图坐标 [x, y]，不填则自动布局 */
  pos?: [number, number];
}

export interface Option {
  key: string;
  text: string;
}

export interface RubricItem {
  text: string;
  score: number;
}

interface QuestionBase {
  id: string;
  subjectId: string;
  /** 关联 1~3 个知识点，掌握度按这些点累计 */
  kpIds: string[];
  /** 支持 Markdown 与 $LaTeX$ / $$LaTeX$$ */
  stem: string;
  explanation?: string;
  difficulty: Difficulty;
  source?: string;
  tags?: string[];
  /** 关联到古诗文栏目（content/texts），默写题、字词题、赏析题用它跳回原文 */
  textId?: string;
  /** 本题直接考查的原文片段，展示时会高亮 */
  quote?: string;
  /** 古诗文的考查方式，用于栏目页筛选 */
  recite?: TextReciteKind;
}

/** 古诗文题目类型 */
export type TextReciteKind = 'direct' | 'context' | 'word' | 'culture' | 'appreciation';

export interface SingleQuestion extends QuestionBase {
  type: 'single';
  options: Option[];
  /** 正确选项的 key */
  answer: string;
}

export interface MultipleQuestion extends QuestionBase {
  type: 'multiple';
  options: Option[];
  /** 正确选项 key 的集合，顺序无关 */
  answer: string[];
}

export interface JudgeQuestion extends QuestionBase {
  type: 'judge';
  answer: boolean;
}

export interface FillBlank {
  /** 可接受的答案，任意一个匹配即算对 */
  accept: string[];
  hint?: string;
}

export interface FillQuestion extends QuestionBase {
  type: 'fill';
  blanks: FillBlank[];
}

export interface ShortQuestion extends QuestionBase {
  type: 'short';
  /** 评分细则，学生答完后逐条自评 */
  rubric: RubricItem[];
  /** 参考答案 / 解析 */
  reference?: string;
  maxScore?: number;
}

export type Question =
  | SingleQuestion
  | MultipleQuestion
  | JudgeQuestion
  | FillQuestion
  | ShortQuestion;

/* ---------------------------- 古诗文栏目 ---------------------------- */

export type TextGenre = '诗' | '词' | '曲' | '文' | '赋' | '辞';

export interface TextNote {
  /** 原文中的词或短语，必须能在原文里找到 */
  term: string;
  /** 释义 */
  gloss: string;
}

export interface TextHardChar {
  /** 易错字，单个字或词 */
  text: string;
  /** 为什么易错 / 正确写法提示 */
  note: string;
}

export interface TextItem {
  id: string;
  subjectId: string;
  title: string;
  author?: string;
  dynasty?: string;
  genre: TextGenre;
  /** 出处，如「《荀子》」「《全宋词》」 */
  source?: string;
  /** 是否为节选（长文背诵通常只考节选） */
  excerpt?: boolean;
  /** 原文段落，按自然段或诗句行分组 */
  paragraphs: string[];
  /** 注释 */
  notes: TextNote[];
  /** 译文，与 paragraphs 对应的段落 */
  translation?: string[];
  /** 赏析，支持 Markdown */
  appreciation: string;
  /** 名句，必须逐字出现在原文中 */
  famousLines: string[];
  /** 易错字 */
  hardChars?: TextHardChar[];
  /** 主题标签，如「送别」「怀古」「劝学」 */
  themes?: string[];
  /** 高考考查提示 */
  examNote?: string;
}

export interface TextBundle {
  texts: TextItem[];
  byId: Map<string, TextItem>;
  byGenre: Map<TextGenre, TextItem[]>;
  questionCountByText: Map<string, number>;
  errors: string[];
}

/* ---------------------------- 学习记录 ---------------------------- */

export type ErrorCause = 'signal' | 'core' | 'compute' | 'model' | 'sampling';

/** 战损归因处方类型（5 项） */
export type DamageCause = 'signal' | 'core' | 'compute' | 'model' | 'sampling';
export type DamagePrescription = 'review' | 'targeted' | 'concept' | 'pattern' | 'speed';

/** 记忆轨抽题标记：是否通过记忆稳定性召回 */
export type RecallSource = 'memory' | 'planner';

/** v0.9: 双态陪伴与声学预设、选科预设 */
export type WorkspaceMode = 'routine' | 'joint';
export type AudioPackId =
  | 'quiet'
  | 'tactical'
  | 'tactile'
  | 'meme_cn'
  | 'meme_global'
  | 'meme'
  | 'custom';
export type TactileStyleId = 'valorant' | 'cs2' | 'battlefield' | 'cod';
export type ExamPresetId = 'phys_chem_pol' | 'phys_chem_geo' | 'all' | 'custom';

/** v0.9: 大题自评漏采规范词库条目 */
export interface MissedRubricItem {
  id: string;
  qid: string;
  subjectId: string;
  kpIds: string[];
  text: string;
  score?: number;
  missedCount: number;
  lastMissedAt: number;
  resolved?: boolean;
}

export interface Attempt {
  id: string;
  qid: string;
  ts: number;
  correct: boolean;
  /** Optional self-attributed cause for an incorrect response. */
  errorCause?: ErrorCause;
  /** 大题自评得分 */
  score?: number;
  maxScore?: number;
  /** SM-2 评分：1 忘记 / 3 困难 / 4 良好 / 5 轻松 */
  grade: number;
  elapsedMs: number;
  mode: string;
  sessionId: string;
  answer?: unknown;
  /** v0.9: 旧档重测标记 */
  isOldRecheck?: boolean;
  /** v0.9: 本次作答经记忆轨（真实遗忘曲线召回）召回，或仅靠记住原题选项 */
  recalledByMemory?: boolean;
  /** v0.9: 该题作答漏采的评分细则条目编号（short 大题自评漏掉的 rubric 行） */
  missedRubrics?: number[];
  /** v0.9: 该题作答漏采的评分细则文本 */
  missedRubricTexts?: string[];
}

export interface CardState {
  qid: string;
  /** 难度因子 1.3 ~ 3.0 */
  ease: number;
  /** 当前间隔（天），0 表示学习中 */
  interval: number;
  reps: number;
  lapses: number;
  /** 下次到期时间戳 */
  due: number;
  /** 首次学习时间，用于统计「今日新题」 */
  introducedAt: number;
  lastReview?: number;
  lastGrade?: number;
}

export interface WrongEntry {
  qid: string;
  count: number;
  lastAt: number;
  /** 连续答对次数，达到 2 次自动移出错题本 */
  streak: number;
  /** v0.9: 战损处方（5 项中选一）*/
  prescription?: DamagePrescription;
  /** v0.9: 归因分析摘要，存储自动分析的战损类型 */
  damageCause?: DamageCause;
  /** v0.9: 漏采词库：本题历史作答漏采的 rubric 细则编号集合 */
  missedRubrics?: number[];
}

export interface DailyEntry {
  count: number;
  correct: number;
  ms: number;
  newCount: number;
}

export type ObservatoryWarpPreset =
  | 'screen_center'
  | 'behind_crew'
  | 'sky_center'
  | 'celestial_focus'
  | 'custom';

export interface ObservatoryWarpConfig {
  /** 预设标识；拖动自定义点位时自动切为 custom */
  preset: ObservatoryWarpPreset;
  /** 跃迁中心归一化 X（0.08 ~ 0.92，默认 0.50） */
  x: number;
  /** 跃迁中心归一化 Y（0.08 ~ 0.88，默认 0.50） */
  y: number;
  /** 跃迁光轴倾角（度，-90 ~ 90，默认 0） */
  angle: number;
  /** 跃迁涡流自转强度（-1 ~ 1，0 为直跃，正为顺旋，负为逆旋） */
  spin: number;
}

export type ThemeFontStyle = 'sans' | 'serif' | 'editorial';
export type ThemePaperTone = 'auto' | 'ivory' | 'warm' | 'dark';

export interface ThemeModeTokens {
  bg: string;
  bgSoft: string;
  surface: string;
  surfaceElevated: string;
  border: string;

  text: string;
  text2: string;
  text3: string;

  accent: string;
  accent2: string;
  btnPrimaryBg: string;
  btnPrimaryInk: string;

  ok: string;
  warn: string;
  bad: string;
  mastered: string;
  untouched: string;

  surfaceAlpha: number;
  glassBlur: number;
  borderStrength: number;
  shadowStrength: number;
  radiusScale: number;
  followSceneAura: boolean;
  auraIntensity: number;
  auraColor1: string;
  auraColor2: string;
}

export interface CustomThemeSlot {
  id: string;
  name: string;
  updatedAt: number;
  dark: ThemeModeTokens;
  light: ThemeModeTokens;
  fontStyle: ThemeFontStyle;
  paperTone: ThemePaperTone;
  applyToHomeHud: boolean;
}

export interface CustomThemeSettings {
  enabled: boolean;
  activePresetId?: string;
  dark: ThemeModeTokens;
  light: ThemeModeTokens;
  fontStyle: ThemeFontStyle;
  paperTone: ThemePaperTone;
  applyToHomeHud: boolean;
  savedSlots?: CustomThemeSlot[];
}

export interface Settings {
  dailyNew: number;
  dailyReview: number;
  theme: 'dark' | 'light' | 'auto';
  fontSize: 'sm' | 'md' | 'lg';
  showTimer: boolean;
  autoNext: boolean;
  /** 答对自动下一题延迟（秒，0.5 ~ 10，默认 1.0） */
  autoNextDelaySec?: number;
  /** 暂时不复习的古诗文（存「未启用」的 id，缺省=全部启用） */
  disabledTexts?: string[];
  /** 观测大厅当前值守角色 id（CREW.id 或 'star'） */
  activeCrewId?: string;
  /** 观测大厅舷窗天体场景 */
  observatoryScene?: 'planet_orbit' | 'stellar_corona' | 'asteroid_belt' | 'nebula_core' | 'event_horizon';
  /** 观测大厅星舰跃迁 DIY 微调（中心坐标、光轴倾角与涡流自转） */
  observatoryWarp?: ObservatoryWarpConfig;
  /** 自定义主题工坊（双主题令牌、材质层次、排版与预设方案） */
  customTheme?: CustomThemeSettings;
  /** v0.9: 默认选科（用于科目筛选与双轨抽题） */
  selectedSubjects?: string[];
  /** v0.9: 当前聚焦备考科目 */
  examSubjects?: string[];
  examPreset?: ExamPresetId;
  workspaceMode?: WorkspaceMode;
  audioPack?: AudioPackId;
  tactileStyle?: TactileStyleId;
  /** 音效独立渐入开关（默认关闭，开启后柔和起音） */
  audioFadeIn?: boolean;
  /** 音效独立渐出开关（默认关闭，开启后自然淡出收尾与切题淡出） */
  audioFadeOut?: boolean;
  muted?: boolean;
  entropyAlertThreshold?: number;
  examTargetLabel?: string;
  examTargetDate?: string;
  showCountdown?: boolean;
  /** 开启全站实时调试与追溯悬浮窗（Alt+I 快捷开合） */
  debugInspector?: boolean;
  /** 调试悬浮窗是否同时记录被静音或跳过的音效触发 */
  debugShowMutedAudio?: boolean;
  /** 持久新手教程、启航清单与分页微提示状态 */
  onboarding?: OnboardingState;
}

export type OnboardingMilestoneId =
  | 'profile'
  | 'practice'
  | 'wrongbook'
  | 'starmap'
  | 'papers';

export type OnboardingPageKey =
  | 'home'
  | 'drill'
  | 'session'
  | 'wrong'
  | 'star'
  | 'papers'
  | 'texts'
  | 'battle'
  | 'advisor';

export interface OnboardingState {
  version: number;
  /** 是否已完成或跳过首次极轻欢迎建档 */
  welcomeDone: boolean;
  /** 已明确完成的启航里程碑 */
  completedMilestones: OnboardingMilestoneId[];
  /** 已看/已关闭的各页面首次微提示 */
  dismissedPages: OnboardingPageKey[];
  /** 全部启航清单完成的时间戳 */
  completedAt?: number;
}

export type SessionMode =
  | 'daily'
  | 'subject'
  | 'kp'
  | 'wrong'
  | 'favorite'
  | 'random'
  | 'exam'
  | 'drill';

export type QuestionSourceKind = 'paper' | 'bank';
export type QuestionSourceFilter = 'all' | 'paper' | 'bank';

export interface DrillFilterMeta {
  source?: QuestionSourceFilter;
  types?: QuestionType[];
  books?: string[];
  units?: string[];
  topics?: string[];
  kpIds?: string[];
  preferRecent?: boolean;
  preferChongqing?: boolean;
  weakFirst?: boolean;
  excludeMastered?: boolean;
}

export interface SessionConfig {
  label: string;
  subjectId?: string;
  /** 组卷模式下参与抽题的科目 */
  subjectIds?: string[];
  kpId?: string;
  count: number;
  reveal: 'immediate' | 'end';
  timeLimitMin?: number;
  /** 专项快刷筛选元数据 */
  drillMeta?: DrillFilterMeta;
}

export interface SessionAnswer {
  correct: boolean;
  errorCause?: ErrorCause;
  score?: number;
  maxScore?: number;
  elapsedMs: number;
  /** 原始作答，便于回看错题 */
  answer?: unknown;
  /** v0.9: 旧档重测标记 */
  isOldRecheck?: boolean;
  /** v0.9: 本次作答经记忆轨（真实遗忘曲线召回）召回，或仅凭记忆选项 */
  recalledByMemory?: boolean;
  /** v0.9: 该题作答漏采的评分细则条目编号（short 大题自评漏掉的 rubric 行） */
  missedRubrics?: number[];
  /** v0.9: 该题作答漏采的评分细则文本列表 */
  missedRubricTexts?: string[];
}

export interface SessionState {
  id: string;
  mode: SessionMode;
  startedAt: number;
  config: SessionConfig;
  queue: string[];
  index: number;
  answers: Record<string, SessionAnswer>;
  requeued: Record<string, number>;
  finishedAt?: number;
}

export interface AppData {
  version: number;
  cards: Record<string, CardState>;
  attempts: Attempt[];
  favorites: string[];
  wrong: Record<string, WrongEntry>;
  dailyLog: Record<string, DailyEntry>;
  settings: Settings;
  session: SessionState | null;
  userQuestions: Question[];
  /** v0.9: 大题漏采规范词库 */
  missedRubrics?: Record<string, MissedRubricItem>;
  /** v0.9: 远星勘探当前航次 */
  expeditionRun?: unknown | null;
  /** v0.9: 远星勘探历史航次 */
  expeditionHistory?: Array<{ runId: string; mode: string; squad: string[]; cleared: boolean; finishedAt: number }>;
  createdAt: number;
  updatedAt: number;
}

/* ---------------------------- 派生视图 ---------------------------- */

export interface KpStat {
  kpId: string;
  attempts: number;
  correct: number;
  /** 0~1，加权掌握度；null 表示未接触 */
  mastery: number | null;
  lastAt: number | null;
  questionCount: number;
  attemptedQuestions: number;
}

export interface KpMasteryDelta {
  kpId: string;
  name: string;
  subjectId: string;
  /** 作答前 0~100 掌握分；null 表示作答前未接触 */
  before: number | null;
  /** 作答后 0~100 掌握分 */
  after: number;
  /** 分值变化（相对作答前；首次接触按与基准 50 的差值计） */
  delta: number;
  /** 是否首次接触该知识点 */
  isNew: boolean;
  book?: string;
  unit?: string;
  topic?: string;
  group?: string;
  /** 本次若触发旧题复核防虚涨机制，标注提示 */
  recalledByMemory?: boolean;
  /** 若为部分得分（如多选半对/大题），记录 0~1 得分率 */
  partialRatio?: number;
}

export interface AnswerResult {
  correct: boolean;
  errorCause?: ErrorCause;
  score?: number;
  maxScore?: number;
  elapsedMs: number;
  answer?: unknown;
}
