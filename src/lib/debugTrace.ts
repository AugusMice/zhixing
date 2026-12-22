/**
 * 知星 (ZHISTAR) · 实时调试、音效遥测与元素追溯引擎
 * ---------------------------------------------------------------------------
 * 零依赖纯 TypeScript 模块：100% Node-safe（所有 DOM/window 访问均带环境守卫）。
 * 负责：
 * - 音效触发实时环形缓冲（上限 80 条，最新在前）与订阅通知
 * - 设置 / 主题 / 路由操作追溯环形缓冲（上限 60 条，含 undoPatch）
 * - 全站页面级设置与主题令牌画像（PageInspectProfile）
 * - 页面元素拾取启发式映射（inspectDomElement）
 * - 一键诊断快照生成器（buildDiagnosticsSummary）
 */

export interface DebugAudioEvent {
  id: string;
  ts: number;
  route: string;
  kind: 'cue' | 'warp' | 'preview';
  cue: string;
  cueLabel: string;
  resolvedSlot: string;
  resolvedSlotLabel: string;
  pack: string;
  tactileStyle?: string;
  source: 'local_clip' | 'synth' | 'warp_synth';
  clipName?: string;
  volume: number;
  fadeIn: boolean;
  fadeOut: boolean;
  streak?: number;
  difficulty?: number;
  status: 'played' | 'muted' | 'blocked' | 'fallback_synth';
  reason?: string;
}

export interface DebugActionEvent {
  id: string;
  ts: number;
  kind: 'setting' | 'route' | 'theme';
  label: string;
  detail: string;
  route: string;
  settingKey?: string;
  undoPatch?: Record<string, unknown>;
}

export type PageSettingControlId =
  | 'theme'
  | 'fontSize'
  | 'customThemeEnabled'
  | 'applyToHomeHud'
  | 'fontStyle'
  | 'paperTone'
  | 'observatoryScene'
  | 'workspaceMode'
  | 'audioPack'
  | 'tactileStyle'
  | 'muted'
  | 'audioFadeIn'
  | 'audioFadeOut'
  | 'showTimer'
  | 'autoNext'
  | 'autoNextDelaySec'
  | 'dailyNew'
  | 'dailyReview'
  | 'selectedSubjects';

export type DebugTokenTab = 'surface' | 'typography' | 'accent' | 'semantic' | 'material';

export interface DebugTokenHint {
  key: string;
  label: string;
  tab: DebugTokenTab;
  kind: 'color' | 'slider';
  why?: string;
}

export interface PageInspectProfile {
  id: string;
  title: string;
  subtitle: string;
  route: string;
  settings: PageSettingControlId[];
  themeTokens: DebugTokenHint[];
  quickLinks: Array<{ label: string; to: string }>;
}

export interface PickedElementInfo {
  tag: string;
  label: string;
  selector: string;
  classes: string[];
  computed: {
    bg: string;
    color: string;
    border: string;
    radius: string;
    backdrop: string;
    fontFamily: string;
  };
  suggestedTokens: DebugTokenHint[];
}

export interface DiagnosticsSummaryContext {
  route?: string;
  theme?: string;
  resolvedTheme?: string;
  fontSize?: string;
  customThemeEnabled?: boolean;
  customThemePreset?: string;
  applyToHomeHud?: boolean;
  audioPack?: string;
  tactileStyle?: string;
  muted?: boolean;
  audioFadeIn?: boolean;
  audioFadeOut?: boolean;
  observatoryScene?: string;
  workspaceMode?: string;
  pickedElement?: PickedElementInfo | null;
}

/* ============================================================================
   1. 环形遥测缓冲与发布订阅
   ============================================================================ */

export const MAX_AUDIO_TRACES = 80;
export const MAX_ACTION_TRACES = 60;

let seqCounter = 0;
let audioTraces: readonly DebugAudioEvent[] = [];
let actionTraces: readonly DebugActionEvent[] = [];
const listeners = new Set<() => void>();

function nextTraceId(prefix: 'aud' | 'act', ts: number): string {
  seqCounter += 1;
  return `${prefix}-${seqCounter.toString(36)}-${ts.toString(36)}`;
}

function getCurrentHashRoute(): string {
  if (typeof window === 'undefined' || !window.location) return '/';
  const raw = String(window.location.hash || '')
    .replace(/^#/, '')
    .split('?')[0]
    .trim();
  if (!raw) return '/';
  return raw.startsWith('/') ? raw : `/${raw}`;
}

function notifySubscribers(): void {
  if (listeners.size === 0) return;
  for (const listener of [...listeners]) {
    try {
      listener();
    } catch {
      // Single subscriber failure must never disrupt telemetry pipeline.
    }
  }
}

export function recordAudioTrace(
  entry: Omit<DebugAudioEvent, 'id' | 'ts' | 'route'> & { ts?: number; route?: string },
): DebugAudioEvent {
  const ts = typeof entry.ts === 'number' && Number.isFinite(entry.ts) ? entry.ts : Date.now();
  const route = entry.route ?? getCurrentHashRoute();
  const event: DebugAudioEvent = {
    ...entry,
    id: nextTraceId('aud', ts),
    ts,
    route,
  };
  audioTraces = [event, ...audioTraces].slice(0, MAX_AUDIO_TRACES);
  notifySubscribers();
  return event;
}

export function recordActionTrace(
  entry: Omit<DebugActionEvent, 'id' | 'ts' | 'route'> & { ts?: number; route?: string },
): DebugActionEvent {
  const ts = typeof entry.ts === 'number' && Number.isFinite(entry.ts) ? entry.ts : Date.now();
  const route = entry.route ?? getCurrentHashRoute();
  const event: DebugActionEvent = {
    ...entry,
    id: nextTraceId('act', ts),
    ts,
    route,
  };
  actionTraces = [event, ...actionTraces].slice(0, MAX_ACTION_TRACES);
  notifySubscribers();
  return event;
}

export function getAudioTraces(): readonly DebugAudioEvent[] {
  return audioTraces;
}

export function getActionTraces(): readonly DebugActionEvent[] {
  return actionTraces;
}

export function clearAudioTraces(): void {
  if (audioTraces.length === 0) return;
  audioTraces = [];
  notifySubscribers();
}

export function clearActionTraces(): void {
  if (actionTraces.length === 0) return;
  actionTraces = [];
  notifySubscribers();
}

export function subscribeDebugTrace(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/* ============================================================================
   2. 主题令牌目录与页面检查画像（PageInspectProfile）
   ============================================================================ */

const TOKEN_CATALOG: Record<string, DebugTokenHint> = {
  bg: {
    key: 'bg',
    label: '页面主底色',
    tab: 'surface',
    kind: 'color',
    why: '页面最底层画布颜色，与卡片形成底卡对比',
  },
  bgSoft: {
    key: 'bgSoft',
    label: '凹槽与公式底色',
    tab: 'surface',
    kind: 'color',
    why: '公式块、滑道凹槽与次级嵌套区底色',
  },
  surface: {
    key: 'surface',
    label: '卡片与面板底色',
    tab: 'surface',
    kind: 'color',
    why: '题目卡片、统计面板与主容器表面色',
  },
  surfaceElevated: {
    key: 'surfaceElevated',
    label: '顶栏与浮层底色',
    tab: 'surface',
    kind: 'color',
    why: '顶栏、底栏、弹层与下拉菜单表面色',
  },
  border: {
    key: 'border',
    label: '边框描边基色',
    tab: 'surface',
    kind: 'color',
    why: '卡片、选项与按钮边界发丝线基色',
  },
  text: {
    key: 'text',
    label: '主文字色',
    tab: 'typography',
    kind: 'color',
    why: '标题、题干与核心数值高对比主字色',
  },
  text2: {
    key: 'text2',
    label: '次级正文色',
    tab: 'typography',
    kind: 'color',
    why: '解析说明、译文与副标题文字色',
  },
  text3: {
    key: 'text3',
    label: '弱提示文字色',
    tab: 'typography',
    kind: 'color',
    why: '辅助标签、时间戳与元数据弱字色',
  },
  accent: {
    key: 'accent',
    label: '主强调色',
    tab: 'accent',
    kind: 'color',
    why: '激活态、焦点环、进度条与高亮指示色',
  },
  accent2: {
    key: 'accent2',
    label: '辅助强调色',
    tab: 'accent',
    kind: 'color',
    why: '次级高亮与渐层装饰色',
  },
  btnPrimaryBg: {
    key: 'btnPrimaryBg',
    label: '主按钮底色',
    tab: 'accent',
    kind: 'color',
    why: '确认、开始刷题与核心 CTA 按钮背景色',
  },
  btnPrimaryInk: {
    key: 'btnPrimaryInk',
    label: '主按钮字色',
    tab: 'accent',
    kind: 'color',
    why: '主按钮文字与图标反差色',
  },
  ok: {
    key: 'ok',
    label: '正确 / 良好',
    tab: 'semantic',
    kind: 'color',
    why: '答对反馈、正向掌握与良好指标色',
  },
  warn: {
    key: 'warn',
    label: '警示 / 动摇',
    tab: 'semantic',
    kind: 'color',
    why: '到期复习、半对与记忆动摇预警色',
  },
  bad: {
    key: 'bad',
    label: '错误 / 薄弱',
    tab: 'semantic',
    kind: 'color',
    why: '答错高亮、薄弱点与错题警示色',
  },
  mastered: {
    key: 'mastered',
    label: '已精通星辰',
    tab: 'semantic',
    kind: 'color',
    why: '高掌握度星辰与稳定长时记忆状态色',
  },
  untouched: {
    key: 'untouched',
    label: '未接触',
    tab: 'semantic',
    kind: 'color',
    why: '尚未作答的知识点节点与中性灰阶',
  },
  surfaceAlpha: {
    key: 'surfaceAlpha',
    label: '面板不透明度',
    tab: 'material',
    kind: 'slider',
    why: '调高至接近 100% 可获得实色清晰卡片，避免透底发糊',
  },
  glassBlur: {
    key: 'glassBlur',
    label: '磨砂模糊强度',
    tab: 'material',
    kind: 'slider',
    why: '0px 关闭玻璃模糊更清爽，拉高增强磨砂景深',
  },
  borderStrength: {
    key: 'borderStrength',
    label: '边框清晰度',
    tab: 'material',
    kind: 'slider',
    why: '拉高让卡片与页面底色边界更锋利分明',
  },
  shadowStrength: {
    key: 'shadowStrength',
    label: '阴影与立体深度',
    tab: 'material',
    kind: 'slider',
    why: '0.0× 纯粹扁平，调高增强卡片浮起层级',
  },
  radiusScale: {
    key: 'radiusScale',
    label: '圆角几何比例',
    tab: 'material',
    kind: 'slider',
    why: '统一调节卡片、输入框与按钮圆角弧度',
  },
  auraIntensity: {
    key: 'auraIntensity',
    label: '氛围光晕浓度',
    tab: 'material',
    kind: 'slider',
    why: '调节页面顶角与底角环境漫射光强度',
  },
  auraColor1: {
    key: 'auraColor1',
    label: '自定义氛围光 1',
    tab: 'material',
    kind: 'color',
    why: '天顶主氛围漫射光颜色',
  },
  auraColor2: {
    key: 'auraColor2',
    label: '自定义氛围光 2',
    tab: 'material',
    kind: 'color',
    why: '地平副氛围漫射光颜色',
  },
};

function makeTokenHint(key: string, whyOverride?: string): DebugTokenHint {
  const base = TOKEN_CATALOG[key];
  if (!base) {
    return {
      key,
      label: key,
      tab: 'surface',
      kind: 'color',
      ...(whyOverride ? { why: whyOverride } : {}),
    };
  }
  return {
    ...base,
    why: whyOverride ?? base.why,
  };
}

function makeTokens(keys: readonly string[]): DebugTokenHint[] {
  return keys.map((k) => makeTokenHint(k));
}

function normalizeRoutePath(rawPath: string): string {
  const cleaned = String(rawPath || '/')
    .replace(/^#/, '')
    .split('?')[0]
    .trim();
  if (!cleaned || cleaned === '/') return '/';
  const withSlash = cleaned.startsWith('/') ? cleaned : `/${cleaned}`;
  return withSlash.length > 1 && withSlash.endsWith('/') ? withSlash.slice(0, -1) : withSlash;
}

export function getPageInspectProfile(path: string, segments?: string[]): PageInspectProfile {
  const route = normalizeRoutePath(path);
  const segs =
    Array.isArray(segments) && segments.length > 0
      ? segments
      : route.split('/').filter(Boolean);
  const head = segs[0] ?? '';

  if (route === '/') {
    return {
      id: 'home',
      title: '观测大厅',
      subtitle: '3D 天体舷窗、空间跃迁与主界 HUD 总控台',
      route,
      settings: ['observatoryScene', 'theme', 'customThemeEnabled', 'applyToHomeHud', 'muted'],
      themeTokens: makeTokens(['bg', 'surface', 'accent', 'btnPrimaryBg', 'surfaceAlpha', 'glassBlur']),
      quickLinks: [
        { label: '主界面 HUD 同步', to: '/settings?tab=appearance&sub=material&focus=applyToHomeHud' },
        { label: '声学工坊', to: '/settings?tab=audio' },
        { label: '舷窗调试台', to: '/porthole-debug' },
      ],
    };
  }

  if (route === '/session') {
    return {
      id: 'session',
      title: '刷题工作台',
      subtitle: '沉浸作答、实时连杀音效、自动切题与草稿板',
      route,
      settings: [
        'showTimer',
        'autoNext',
        'autoNextDelaySec',
        'workspaceMode',
        'audioPack',
        'tactileStyle',
        'muted',
        'audioFadeIn',
        'audioFadeOut',
        'theme',
        'fontSize',
        'customThemeEnabled',
      ],
      themeTokens: makeTokens([
        'bg',
        'surface',
        'bgSoft',
        'border',
        'text',
        'accent',
        'ok',
        'bad',
        'surfaceAlpha',
        'borderStrength',
      ]),
      quickLinks: [
        { label: '学习节奏与切题', to: '/settings?tab=study' },
        { label: '声学与手感工坊', to: '/settings?tab=audio' },
        { label: '底色与卡片分层', to: '/settings?tab=appearance&sub=surface' },
      ],
    };
  }

  if (route === '/drill') {
    return {
      id: 'drill',
      title: '专项快刷',
      subtitle: '统一题池筛选、教材四级目录树与定向抽题',
      route,
      settings: ['selectedSubjects', 'dailyNew', 'theme', 'fontSize', 'customThemeEnabled'],
      themeTokens: makeTokens([
        'bg',
        'surface',
        'bgSoft',
        'accent',
        'ok',
        'warn',
        'bad',
        'surfaceAlpha',
        'borderStrength',
      ]),
      quickLinks: [
        { label: '选科与刷题目标', to: '/settings?tab=study' },
        { label: '底色与卡片分层', to: '/settings?tab=appearance&sub=surface' },
      ],
    };
  }

  if (route === '/star') {
    return {
      id: 'star',
      title: '知识星图',
      subtitle: '知识点关联拓扑与熟练度星辰着色',
      route,
      settings: ['theme', 'customThemeEnabled', 'selectedSubjects'],
      themeTokens: makeTokens([
        'bg',
        'surface',
        'accent',
        'ok',
        'warn',
        'bad',
        'mastered',
        'untouched',
      ]),
      quickLinks: [
        { label: '学情状态色精调', to: '/settings?tab=appearance&sub=semantic' },
        { label: '底色与卡片分层', to: '/settings?tab=appearance&sub=surface' },
      ],
    };
  }

  if (route === '/subjects' || head === 'subject') {
    const isDetail = head === 'subject';
    return {
      id: isDetail ? 'subject_detail' : 'subjects',
      title: isDetail ? '科目详情' : '科目总览',
      subtitle: isDetail
        ? '教材四级进度树、专题目录与单科冲刺入口'
        : '全学科进度概览、选科聚焦与专题跳转',
      route,
      settings: ['selectedSubjects', 'theme', 'fontSize', 'customThemeEnabled', 'fontStyle'],
      themeTokens: makeTokens([
        'bg',
        'surface',
        'bgSoft',
        'border',
        'text',
        'accent',
        'ok',
        'mastered',
      ]),
      quickLinks: [
        { label: '选科与学习目标', to: '/settings?tab=study' },
        { label: '底色与卡片分层', to: '/settings?tab=appearance&sub=surface' },
      ],
    };
  }

  if (head === 'kp') {
    return {
      id: 'kp_detail',
      title: '知识点详情与微讲义',
      subtitle: '30 秒微讲义、公式生死边界与专项巩固',
      route,
      settings: ['theme', 'fontSize', 'fontStyle', 'customThemeEnabled', 'audioPack'],
      themeTokens: makeTokens([
        'bg',
        'surface',
        'bgSoft',
        'text',
        'text2',
        'accent',
        'ok',
        'warn',
        'surfaceAlpha',
        'glassBlur',
      ]),
      quickLinks: [
        { label: '文字与排版精调', to: '/settings?tab=appearance&sub=typography' },
        { label: '底色与公式槽色', to: '/settings?tab=appearance&sub=surface' },
      ],
    };
  }

  if (route === '/stats') {
    return {
      id: 'stats',
      title: '学习统计',
      subtitle: '刷题热力、正确率曲线与知识掌握分布',
      route,
      settings: ['theme', 'customThemeEnabled', 'dailyNew', 'dailyReview'],
      themeTokens: makeTokens([
        'bg',
        'surface',
        'bgSoft',
        'border',
        'accent',
        'ok',
        'warn',
        'bad',
        'mastered',
        'surfaceAlpha',
      ]),
      quickLinks: [
        { label: '学情状态色精调', to: '/settings?tab=appearance&sub=semantic' },
        { label: '底色与卡片分层', to: '/settings?tab=appearance&sub=surface' },
      ],
    };
  }

  if (route === '/wrong') {
    return {
      id: 'wrong',
      title: '错题本',
      subtitle: '错因归档、战损处方与错题回炉复仇',
      route,
      settings: ['selectedSubjects', 'theme', 'fontSize', 'customThemeEnabled'],
      themeTokens: makeTokens([
        'bg',
        'surface',
        'border',
        'text',
        'accent',
        'ok',
        'bad',
        'surfaceAlpha',
      ]),
      quickLinks: [
        { label: '学情警示色设置', to: '/settings?tab=appearance&sub=semantic' },
        { label: '选科与学习偏好', to: '/settings?tab=study' },
      ],
    };
  }

  if (route === '/papers' || route === '/paper-import' || head === 'paper') {
    const mode = segs[2];
    const title =
      route === '/paper-import'
        ? '试卷导入'
        : head === 'paper'
          ? mode === 'take'
            ? '真题模拟作答'
            : mode === 'result'
              ? '真题阅卷报告'
              : '真题试卷预览'
          : '真题中心';
    const subtitle =
      head === 'paper' && mode === 'take'
        ? '全真限时作答、纸面色调与答题卡排版'
        : head === 'paper' && mode === 'result'
          ? '得分拆解、知识点掌握度变化与薄弱复训'
          : '历年真题库、标签组卷与纸面阅读体验';
    return {
      id: head === 'paper' ? `paper_${mode || 'preview'}` : 'papers',
      title,
      subtitle,
      route,
      settings: ['paperTone', 'fontStyle', 'fontSize', 'theme', 'customThemeEnabled'],
      themeTokens: makeTokens([
        'bg',
        'surface',
        'bgSoft',
        'text',
        'accent',
        'ok',
        'bad',
        'surfaceAlpha',
      ]),
      quickLinks: [
        { label: '纸面色调与排版', to: '/settings?tab=appearance&sub=typography' },
        { label: '底色与卡片分层', to: '/settings?tab=appearance&sub=surface' },
      ],
    };
  }

  if (route === '/texts' || head === 'text') {
    const isDetail = head === 'text';
    return {
      id: isDetail ? 'text_detail' : 'texts',
      title: isDetail ? '古诗文精读' : '古诗文典藏',
      subtitle: '名句默写、字词释义、译文赏析与护眼纸面',
      route,
      settings: ['paperTone', 'fontStyle', 'fontSize', 'theme', 'customThemeEnabled'],
      themeTokens: makeTokens([
        'bg',
        'surface',
        'bgSoft',
        'text',
        'text2',
        'accent',
        'ok',
        'bad',
      ]),
      quickLinks: [
        { label: '纸面与衬线字体', to: '/settings?tab=appearance&sub=typography' },
        { label: '底色与卡片分层', to: '/settings?tab=appearance&sub=surface' },
      ],
    };
  }

  if (route === '/advisor') {
    return {
      id: 'advisor',
      title: '策略顾问',
      subtitle: '薄弱环节诊断、复习优先级与提分建议',
      route,
      settings: ['selectedSubjects', 'theme', 'customThemeEnabled'],
      themeTokens: makeTokens([
        'bg',
        'surface',
        'bgSoft',
        'accent',
        'ok',
        'warn',
        'bad',
        'surfaceAlpha',
      ]),
      quickLinks: [
        { label: '学情状态色精调', to: '/settings?tab=appearance&sub=semantic' },
        { label: '选科与学习偏好', to: '/settings?tab=study' },
      ],
    };
  }

  if (route === '/battle') {
    return {
      id: 'battle',
      title: '远星勘探',
      subtitle: '模拟对决、连杀声学反馈与沉浸战斗视觉',
      route,
      settings: [
        'audioPack',
        'tactileStyle',
        'muted',
        'audioFadeIn',
        'audioFadeOut',
        'theme',
        'customThemeEnabled',
      ],
      themeTokens: makeTokens(['bg', 'surface', 'accent', 'ok', 'bad']),
      quickLinks: [
        { label: '声学与手感工坊', to: '/settings?tab=audio' },
        { label: 'DIY 主题工坊', to: '/settings?tab=appearance' },
      ],
    };
  }

  if (route === '/settings') {
    return {
      id: 'settings',
      title: '设置中心',
      subtitle: 'DIY 主题工坊、声学工坊、学习节奏与数据同步',
      route,
      settings: ['theme', 'fontSize', 'customThemeEnabled', 'audioPack', 'muted'],
      themeTokens: makeTokens([
        'bg',
        'surface',
        'bgSoft',
        'border',
        'text',
        'accent',
        'surfaceAlpha',
        'glassBlur',
        'borderStrength',
      ]),
      quickLinks: [
        { label: '设置总览', to: '/settings?tab=overview' },
        { label: 'DIY 主题工坊', to: '/settings?tab=appearance' },
        { label: '声学工坊', to: '/settings?tab=audio' },
      ],
    };
  }

  if (route === '/porthole-debug') {
    return {
      id: 'porthole_debug',
      title: '舷窗调试台',
      subtitle: 'WebGL 天体场景参数与空间跃迁光轴校准',
      route,
      settings: ['observatoryScene', 'theme', 'muted'],
      themeTokens: makeTokens(['bg', 'surface', 'accent', 'surfaceAlpha', 'glassBlur']),
      quickLinks: [
        { label: '返回观测大厅', to: '/' },
        { label: 'DIY 主题工坊', to: '/settings?tab=appearance' },
      ],
    };
  }

  return {
    id: 'generic',
    title: '当前页面',
    subtitle: `通用视图检查 · ${route}`,
    route,
    settings: ['theme', 'fontSize', 'customThemeEnabled', 'audioPack', 'muted'],
    themeTokens: makeTokens(['bg', 'surface', 'border', 'text', 'accent', 'surfaceAlpha']),
    quickLinks: [
      { label: '设置总览', to: '/settings?tab=overview' },
      { label: 'DIY 主题工坊', to: '/settings?tab=appearance' },
      { label: '声学工坊', to: '/settings?tab=audio' },
    ],
  };
}

/* ============================================================================
   3. DOM 元素拾取启发式映射（inspectDomElement）
   ============================================================================ */

interface SemanticElementRule {
  label: string;
  classes: readonly string[];
  tokens: ReadonlyArray<[key: string, why: string]>;
}

// Ordered from highest specificity (interactive controls / leaf widgets) to broad containers.
const SEMANTIC_RULES: readonly SemanticElementRule[] = [
  {
    label: '观测大厅主行动按钮',
    classes: ['hl-cta'],
    tokens: [
      ['btnPrimaryBg', '大厅核心 CTA 按钮填充色（需开启主界面 HUD 同步）'],
      ['btnPrimaryInk', '主按钮文字与图标反差色'],
      ['accent', '按钮焦点光环与激活装饰'],
      ['radiusScale', '统一按钮圆角弧度'],
      ['shadowStrength', '悬浮按钮立体深度'],
    ],
  },
  {
    label: '主操作按钮',
    classes: ['obs-btn--primary', 'btn--primary', 'ts-harmony-go', 'primary-btn'],
    tokens: [
      ['btnPrimaryBg', '主按钮填充背景色'],
      ['btnPrimaryInk', '主按钮文字与图标色'],
      ['accent', '焦点轮廓与强调装饰'],
      ['radiusScale', '按钮圆角几何比例'],
      ['shadowStrength', '立体阴影与按压质感'],
    ],
  },
  {
    label: '数学公式区块',
    classes: ['katex-display', 'katex', 'math-block'],
    tokens: [
      ['bgSoft', '公式块与凹槽衬底色'],
      ['text', '公式符号与变量主字色'],
      ['border', '公式容器发丝线描边'],
      ['accent', '重点符号高亮强调色'],
    ],
  },
  {
    label: '状态徽章与标签',
    classes: ['badge', 'kp-delta', 'ts-diag-badge', 'status-pill', 'pill', 'tag'],
    tokens: [
      ['ok', '正确 / 良好徽章状态色'],
      ['warn', '警示 / 动摇徽章状态色'],
      ['bad', '错误 / 薄弱徽章状态色'],
      ['mastered', '已精通星辰徽章色'],
      ['accent', '常规高亮标签强调色'],
    ],
  },
  {
    label: '题目选项条目',
    classes: ['option', 'obs-opt', 'choice'],
    tokens: [
      ['surface', '选项默认卡片底色'],
      ['border', '选项边界发丝线'],
      ['text', '选项正文主文字色'],
      ['accent', '已选中项高亮色'],
      ['ok', '答对反馈高亮色'],
      ['bad', '答错反馈警示色'],
    ],
  },
  {
    label: '次级操作按钮',
    classes: ['obs-btn--ghost', 'obs-btn', 'btn', 'topbar-btn', 'segmented', 'ts-tool-btn'],
    tokens: [
      ['surfaceElevated', '次级按钮与分段器底色'],
      ['border', '按钮描边基色'],
      ['text', '按钮文字色'],
      ['accent', '激活分段与悬停强调色'],
      ['borderStrength', '边界线清晰度'],
      ['radiusScale', '按钮圆角比例'],
    ],
  },
  {
    label: '观测大厅 HUD 卡片',
    classes: ['hl-card', 'hl-dock', 'hl-hud', 'hl-status', 'hl-scene-bar', 'home-hud'],
    tokens: [
      ['surface', 'HUD 卡片背景色（开启主界面 HUD 同步生效）'],
      ['accent', '指示灯与激活态强调色'],
      ['btnPrimaryBg', '主入口行动按钮色'],
      ['surfaceAlpha', 'HUD 半透明浓度'],
      ['glassBlur', 'HUD 玻璃磨砂模糊度'],
      ['borderStrength', 'HUD 边缘发丝线强度'],
    ],
  },
  {
    label: '顶部导航栏',
    classes: ['topbar'],
    tokens: [
      ['surfaceElevated', '顶栏浮层底色'],
      ['border', '顶栏底边分隔线'],
      ['text', '顶栏标题与图标色'],
      ['accent', '当前激活导航高亮'],
      ['surfaceAlpha', '顶栏不透明度'],
      ['glassBlur', '顶栏磨砂模糊度'],
    ],
  },
  {
    label: '底部导航栏',
    classes: ['bottom-nav', 'nav-pill'],
    tokens: [
      ['surfaceElevated', '底栏胶囊浮层底色'],
      ['border', '底栏外框发丝线'],
      ['accent', '当前标签页激活色'],
      ['surfaceAlpha', '底栏不透明度'],
      ['glassBlur', '底栏磨砂模糊强度'],
    ],
  },
  {
    label: '题目主卡片',
    classes: ['obs-q-card', 'question-card', 'q-card'],
    tokens: [
      ['surface', '题目主卡片表面底色'],
      ['bg', '页面底层画布（拉开底卡分离度）'],
      ['border', '题卡外边框基色'],
      ['text', '题干正文主字色'],
      ['surfaceAlpha', '题卡不透明度'],
      ['borderStrength', '题卡边框清晰度'],
    ],
  },
  {
    label: '微讲义与知识点面板',
    classes: ['studycard', 'obs-kp-drawer', 'kp-card'],
    tokens: [
      ['surface', '微讲义主面板底色'],
      ['bgSoft', '公式边界与易混辨析凹槽色'],
      ['text', '讲义主字色'],
      ['text2', '解析与辨析次级文字色'],
      ['accent', '要点高亮强调色'],
      ['glassBlur', '抽屉磨砂模糊度'],
    ],
  },
  {
    label: '错题卡片',
    classes: ['wrong-card', 'wrong-item'],
    tokens: [
      ['surface', '错题卡片底色'],
      ['bad', '错因与战损警示高亮'],
      ['ok', '复仇答对回炉通过色'],
      ['border', '卡片边界发丝线'],
      ['surfaceAlpha', '卡片不透明度'],
    ],
  },
  {
    label: '统计指标与图表卡片',
    classes: ['stats-kpi', 'kpi', 'stat-card', 'heatmap'],
    tokens: [
      ['surface', '统计面板底色'],
      ['accent', '图表曲线与主指标强调色'],
      ['ok', '正向达成指标色'],
      ['warn', '动摇 / 提醒色'],
      ['mastered', '已精通星辰色'],
      ['surfaceAlpha', '面板不透明度'],
    ],
  },
  {
    label: '试卷与古诗文纸面区',
    classes: ['paper-card', 'paper-text', 'paper-sheet', 'text-scroll-card', 'text-body'],
    tokens: [
      ['surface', '阅读纸面主底色'],
      ['bgSoft', '题干引文与注释槽底色'],
      ['text', '正文阅读主字色'],
      ['text2', '注释与译文次级字色'],
      ['accent', '名句与考点高亮强调色'],
    ],
  },
  {
    label: '草稿板悬浮面板',
    classes: ['scratch__panel', 'scratch__tools', 'scratch__head'],
    tokens: [
      ['surfaceElevated', '悬浮工具面板底色'],
      ['border', '面板边框描边'],
      ['accent', '当前工具与形态激活色'],
      ['glassBlur', '悬浮窗磨砂模糊度'],
    ],
  },
  {
    label: '声学工坊 / 星伴栏',
    classes: ['audio-ws', 'companion-dock', 'companion-bar'],
    tokens: [
      ['surface', '工作台与星伴栏底色'],
      ['bgSoft', '槽位与音频条凹槽底色'],
      ['accent', '播放进度与当前预设高亮'],
      ['border', '容器边框描边'],
      ['surfaceAlpha', '面板不透明度'],
    ],
  },
  {
    label: '知识星图工具栏与画布',
    classes: ['starmap-toolbar', 'kmap', 'starmap'],
    tokens: [
      ['bg', '星图深空背景底色'],
      ['mastered', '已精通星辰节点色'],
      ['ok', '掌握良好节点色'],
      ['warn', '动摇待复习节点色'],
      ['bad', '薄弱知识点节点色'],
      ['untouched', '未接触知识点节点色'],
    ],
  },
  {
    label: '内容面板 / 卡片容器',
    classes: [
      'obs-panel',
      'panel',
      'card',
      'settings-card',
      'settings-group',
      'sheet',
      'drawer',
      'ts-root',
      'ts-subcard',
      'drill-card',
    ],
    tokens: [
      ['surface', '卡片与面板主表面色'],
      ['bg', '页面主底色（决定底卡分离度）'],
      ['border', '卡片边界发丝线基色'],
      ['surfaceAlpha', '不透明度（调高更实色清晰）'],
      ['borderStrength', '边框清晰度倍率'],
      ['shadowStrength', '立体阴影深度'],
    ],
  },
];

interface ElementLike {
  tagName?: string;
  id?: string;
  className?: string | { baseVal?: string };
  classList?: Iterable<string> | ArrayLike<string>;
  parentElement?: ElementLike | null;
  style?: Partial<Record<string, string>>;
}

function readClasses(el: ElementLike | null | undefined): string[] {
  if (!el) return [];
  if (el.classList) {
    const out: string[] = [];
    if (typeof (el.classList as ArrayLike<string>).length === 'number') {
      const list = el.classList as ArrayLike<string>;
      for (let i = 0; i < list.length; i += 1) {
        const cls = String(list[i] || '').trim();
        if (cls) out.push(cls);
      }
    } else if (typeof (el.classList as Iterable<string>)[Symbol.iterator] === 'function') {
      for (const item of el.classList as Iterable<string>) {
        const cls = String(item || '').trim();
        if (cls) out.push(cls);
      }
    }
    if (out.length > 0) return out;
  }
  const raw =
    typeof el.className === 'string'
      ? el.className
      : el.className && typeof el.className.baseVal === 'string'
        ? el.className.baseVal
        : '';
  return raw
    .split(/\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

function readTag(el: ElementLike | null | undefined): string {
  return String(el?.tagName || 'div').toLowerCase();
}

function buildCompactSelector(el: ElementLike, classes: string[]): string {
  const tag = readTag(el);
  const idPart = typeof el.id === 'string' && el.id.trim() ? `#${el.id.trim()}` : '';
  const informative = classes.filter(
    (c) => !c.startsWith('is-') && !c.startsWith('has-') && c.length <= 40,
  );
  const picked = (informative.length > 0 ? informative : classes).slice(0, 2);
  const clsPart = picked.length > 0 ? `.${picked.join('.')}` : '';
  return `${tag}${idPart}${clsPart}`;
}

function matchRuleForNode(classes: string[]): SemanticElementRule | null {
  if (classes.length === 0) return null;
  const classSet = new Set(classes);
  for (const rule of SEMANTIC_RULES) {
    for (const cls of rule.classes) {
      if (classSet.has(cls)) return rule;
    }
  }
  return null;
}

function fallbackByTag(tag: string): { label: string; tokens: ReadonlyArray<[string, string]> } {
  if (tag === 'button') {
    return {
      label: '交互按钮',
      tokens: [
        ['btnPrimaryBg', '主按钮背景填充色'],
        ['surfaceElevated', '次级按钮背景色'],
        ['accent', '按钮焦点与激活强调色'],
        ['border', '按钮边框描边基色'],
        ['radiusScale', '按钮圆角比例'],
      ],
    };
  }
  if (tag === 'a') {
    return {
      label: '导航链接',
      tokens: [
        ['accent', '链接高亮强调色'],
        ['text', '常规文字主色'],
        ['text2', '次级链接文字色'],
      ],
    };
  }
  if (tag === 'input' || tag === 'textarea' || tag === 'select') {
    return {
      label: '输入控件',
      tokens: [
        ['bgSoft', '输入框凹槽底色'],
        ['border', '输入框边界描边'],
        ['text', '输入文本主色'],
        ['accent', '聚焦状态焦点环色'],
      ],
    };
  }
  if (/^h[1-6]$/.test(tag) || tag === 'p' || tag === 'span' || tag === 'strong') {
    return {
      label: /^h[1-6]$/.test(tag) ? '标题文本' : '正文文本',
      tokens: [
        ['text', '标题与核心正文主字色'],
        ['text2', '副标题与解析次级字色'],
        ['text3', '辅助说明弱提示字色'],
        ['surface', '文本所在的卡片衬底色'],
      ],
    };
  }
  return {
    label: '页面画布与容器',
    tokens: [
      ['bg', '页面主底色'],
      ['surface', '卡片与面板底色'],
      ['border', '边界发丝线基色'],
      ['surfaceAlpha', '面板不透明度'],
      ['auraIntensity', '页面氛围光晕浓度'],
    ],
  };
}

function readComputedSnapshot(el: Element): PickedElementInfo['computed'] {
  const inline = (el as unknown as ElementLike)?.style;
  const fallback: PickedElementInfo['computed'] = {
    bg: inline?.backgroundColor || 'transparent',
    color: inline?.color || 'inherit',
    border: inline?.border || 'none',
    radius: inline?.borderRadius || '0px',
    backdrop: inline?.backdropFilter || 'none',
    fontFamily: inline?.fontFamily || 'inherit',
  };

  if (typeof window === 'undefined' || typeof window.getComputedStyle !== 'function') {
    return fallback;
  }

  try {
    const cs = window.getComputedStyle(el);
    if (!cs) return fallback;
    const borderTop =
      cs.borderTopWidth && cs.borderTopWidth !== '0px' && cs.borderTopStyle !== 'none'
        ? `${cs.borderTopWidth} ${cs.borderTopStyle} ${cs.borderTopColor}`
        : cs.border || 'none';
    const rawBackdrop =
      cs.backdropFilter ||
      (cs as unknown as { webkitBackdropFilter?: string }).webkitBackdropFilter ||
      'none';
    const rawFont = (cs.fontFamily || '').split(',')[0]?.trim() || 'inherit';
    return {
      bg: cs.backgroundColor || fallback.bg,
      color: cs.color || fallback.color,
      border: borderTop || fallback.border,
      radius: cs.borderRadius || fallback.radius,
      backdrop: rawBackdrop || 'none',
      fontFamily: rawFont,
    };
  } catch {
    return fallback;
  }
}

export function inspectDomElement(el: Element): PickedElementInfo {
  const rawEl = el as unknown as ElementLike;
  const directClasses = readClasses(rawEl);
  let matchedNode: ElementLike = rawEl;
  let matchedRule: SemanticElementRule | null = null;

  let cursor: ElementLike | null | undefined = rawEl;
  for (let depth = 0; depth < 6 && cursor; depth += 1) {
    const cls = depth === 0 ? directClasses : readClasses(cursor);
    const rule = matchRuleForNode(cls);
    if (rule) {
      matchedNode = cursor;
      matchedRule = rule;
      break;
    }
    cursor = cursor.parentElement;
  }

  const targetClasses = matchedNode === rawEl ? directClasses : readClasses(matchedNode);
  const tag = readTag(matchedNode);
  const selector = buildCompactSelector(matchedNode, targetClasses);
  const computed = readComputedSnapshot(matchedNode as unknown as Element);

  if (matchedRule) {
    return {
      tag,
      label: matchedRule.label,
      selector,
      classes: targetClasses,
      computed,
      suggestedTokens: matchedRule.tokens.map(([key, why]) => makeTokenHint(key, why)),
    };
  }

  const fb = fallbackByTag(readTag(rawEl));
  return {
    tag: readTag(rawEl),
    label: fb.label,
    selector: buildCompactSelector(rawEl, directClasses),
    classes: directClasses,
    computed: readComputedSnapshot(el),
    suggestedTokens: fb.tokens.map(([key, why]) => makeTokenHint(key, why)),
  };
}

/* ============================================================================
   4. 一键诊断快照（buildDiagnosticsSummary）
   ============================================================================ */

function formatTraceClock(ts: number): string {
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return '--:--:--';
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const ss = String(d.getSeconds()).padStart(2, '0');
  return `${hh}:${mm}:${ss}`;
}

export function buildDiagnosticsSummary(ctx: DiagnosticsSummaryContext = {}): string {
  const route = normalizeRoutePath(ctx.route ?? getCurrentHashRoute());
  const profile = getPageInspectProfile(route);
  const recentAudio = audioTraces.slice(0, 5);
  const recentActions = actionTraces.slice(0, 5);

  const lines: string[] = [
    '# 知星 (ZHISTAR) 实时诊断快照',
    `生成时间：${new Date().toISOString()}`,
    `当前路由：${route}（${profile.title}）`,
    '',
    '## 外观与主题状态',
    `- 主题设置：${ctx.theme ?? 'unknown'}（当前生效：${ctx.resolvedTheme ?? 'unknown'}）`,
    `- DIY 主题：${ctx.customThemeEnabled ? '已启用' : '未启用'}${ctx.customThemePreset ? ` · 预设 ${ctx.customThemePreset}` : ''}`,
    `- 主界面 HUD 同步：${ctx.applyToHomeHud ? '开启' : '关闭'}`,
    `- 字号：${ctx.fontSize ?? 'md'} · 天体场景：${ctx.observatoryScene ?? 'planet_orbit'}`,
    '',
    '## 声学与工作台状态',
    `- 音效包：${ctx.audioPack ?? 'quiet'}${ctx.tactileStyle ? `（手感：${ctx.tactileStyle}）` : ''} · 静音：${ctx.muted ? '是' : '否'}`,
    `- 淡入 / 淡出：${ctx.audioFadeIn ? '开' : '关'} / ${ctx.audioFadeOut ? '开' : '关'} · 工作台：${ctx.workspaceMode ?? 'joint'}`,
  ];

  if (ctx.pickedElement) {
    const picked = ctx.pickedElement;
    lines.push(
      '',
      '## 当前拾取元素',
      `- 语义识别：${picked.label}（\`${picked.selector}\`）`,
      `- 实时样式：bg=${picked.computed.bg} | color=${picked.computed.color} | radius=${picked.computed.radius} | backdrop=${picked.computed.backdrop}`,
      `- 推荐调整令牌：${picked.suggestedTokens.map((t) => `${t.label}(${t.key})`).join('、')}`,
    );
  }

  lines.push('', `## 最近音效触发（${recentAudio.length} / ${audioTraces.length}）`);
  if (recentAudio.length === 0) {
    lines.push('- （暂无音效记录）');
  } else {
    for (const ev of recentAudio) {
      const slotInfo =
        ev.cue === ev.resolvedSlot
          ? `${ev.cueLabel}(${ev.cue})`
          : `${ev.cueLabel}→${ev.resolvedSlotLabel}(${ev.resolvedSlot})`;
      const srcInfo = ev.clipName ? `${ev.source}:${ev.clipName}` : ev.source;
      const reasonPart = ev.reason ? ` · ${ev.reason}` : '';
      lines.push(
        `- [${formatTraceClock(ev.ts)}] [${ev.status}] ${slotInfo} | pack=${ev.pack} | ${srcInfo} | route=${ev.route}${reasonPart}`,
      );
    }
  }

  lines.push('', `## 最近设置与操作记录（${recentActions.length} / ${actionTraces.length}）`);
  if (recentActions.length === 0) {
    lines.push('- （暂无操作记录）');
  } else {
    for (const act of recentActions) {
      lines.push(
        `- [${formatTraceClock(act.ts)}] [${act.kind}] ${act.label}：${act.detail}（${act.route}）`,
      );
    }
  }

  return lines.join('\n');
}
