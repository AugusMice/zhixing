/**
 * src/lib/onboarding.ts
 * 知星 · 持久跨页新手教程与备考启航清单（纯数据与纯函数逻辑，零 DOM/React 依赖）
 *
 * 设计原则：
 * 1. 不一次性灌输全站功能：首次仅弹 20 秒极轻建档卡；
 * 2. 持久陪伴：5 个备考里程碑跨页自动追踪真实进度，分几天完成都可以；
 * 3. 按需触发：首次进入某个核心页面才轻浮 1 条本页微提示，点击后才展开 2–3 步聚光灯；
 * 4. 随时可查：顶栏常驻帮助中心，任何页面都可一键重播本页导览或查快捷键。
 */

import type {
  AppData,
  ExamPresetId,
  OnboardingMilestoneId,
  OnboardingPageKey,
  OnboardingState,
} from '../types';

export const ONBOARDING_VERSION = 1;

/** 全局自定义事件：从顶栏、设置页或其它入口唤起教程中心 / 重播导览 / 欢迎建档 */
export const ONBOARDING_OPEN_EVENT = 'zx:onboarding-open';

export type OnboardingOpenAction =
  | { type: 'hub' }
  | { type: 'welcome' }
  | { type: 'page-tour'; pageKey?: OnboardingPageKey }
  | { type: 'reset' };

export interface OnboardingSpotlightStep {
  id: string;
  title: string;
  body: string;
  /** 主定位 CSS 选择器 */
  selector: string;
  /** 移动端或动态内容不存在时的备用选择器 */
  fallbackSelectors?: string[];
  placement?: 'top' | 'bottom' | 'left' | 'right' | 'center';
  tip?: string;
}

export interface OnboardingPageGuide {
  pageKey: OnboardingPageKey;
  route: string;
  title: string;
  badge: string;
  /** 首次到达该页面时的 1 句话轻量微提示 */
  bannerTip: string;
  /** 是否在首次到达该页面时自动弹出轻量微提示（首页由欢迎卡承担，不重复弹条） */
  autoHint: boolean;
  /** 浏览/完成本页导览后自动点亮的里程碑 */
  milestoneId?: OnboardingMilestoneId;
  steps: OnboardingSpotlightStep[];
}

export interface OnboardingMilestoneDef {
  id: OnboardingMilestoneId;
  order: string;
  title: string;
  desc: string;
  route: string;
  pageKey: OnboardingPageKey;
  actionLabel: string;
  autoRuleHint: string;
}

export interface OnboardingShortcutItem {
  keys: string;
  label: string;
  scope: string;
}

export interface OnboardingPresetOption {
  id: ExamPresetId;
  label: string;
  desc: string;
  selectedSubjects: string[];
  examSubjects: string[];
}

export interface OnboardingPaceOption {
  id: 'light' | 'standard' | 'sprint';
  label: string;
  desc: string;
  dailyNew: number;
  dailyReview: number;
}

export const ONBOARDING_EXAM_PRESETS: OnboardingPresetOption[] = [
  {
    id: 'phys_chem_pol',
    label: '物化政',
    desc: '语数外 + 物理 / 化学 / 政治',
    selectedSubjects: ['physics', 'chemistry', 'politics'],
    examSubjects: ['chinese', 'math', 'english', 'physics', 'chemistry', 'politics'],
  },
  {
    id: 'phys_chem_geo',
    label: '物化地',
    desc: '语数外 + 物理 / 化学 / 地理',
    selectedSubjects: ['physics', 'chemistry', 'geography'],
    examSubjects: ['chinese', 'math', 'english', 'physics', 'chemistry', 'geography'],
  },
  {
    id: 'all',
    label: '全七科',
    desc: '语数外物化政地全部纳入',
    selectedSubjects: [],
    examSubjects: ['chinese', 'math', 'english', 'physics', 'chemistry', 'politics', 'geography'],
  },
];

export const ONBOARDING_PACE_OPTIONS: OnboardingPaceOption[] = [
  { id: 'light', label: '轻松起步', desc: '新题 5 · 复习 20', dailyNew: 5, dailyReview: 20 },
  { id: 'standard', label: '标准备考', desc: '新题 10 · 复习 40', dailyNew: 10, dailyReview: 40 },
  { id: 'sprint', label: '考前冲刺', desc: '新题 20 · 复习 60', dailyNew: 20, dailyReview: 60 },
];

export const ONBOARDING_MILESTONES: OnboardingMilestoneDef[] = [
  {
    id: 'profile',
    order: '01',
    title: '设定备考档案',
    desc: '选定选科组合、考试倒计时与每日题量，让计划贴合你的节奏。',
    route: '/',
    pageKey: 'home',
    actionLabel: '配置档案',
    autoRuleHint: '保存建档或设置倒计时后自动完成',
  },
  {
    id: 'practice',
    order: '02',
    title: '完成第一道刷题',
    desc: '用「专项快刷」按章节挑题，或在首页开启「每日练习」体验刷题闭环。',
    route: '/drill',
    pageKey: 'drill',
    actionLabel: '去专项快刷',
    autoRuleHint: '提交任意 1 道练习题后自动完成',
  },
  {
    id: 'wrongbook',
    order: '03',
    title: '认识错题本机制',
    desc: '答错的题会自动收录，必须连续答对 2 次才会自动移出，杜绝假会。',
    route: '/wrong',
    pageKey: 'wrong',
    actionLabel: '前往错题本',
    autoRuleHint: '访问错题本并查看提示后完成',
  },
  {
    id: 'starmap',
    order: '04',
    title: '在知识图谱找盲区',
    desc: '切换「掌握 / 劣势 / 考频」视角，一眼定位薄弱知识点并定向练 5 题。',
    route: '/star',
    pageKey: 'star',
    actionLabel: '打开知识图谱',
    autoRuleHint: '探索知识图谱后完成',
  },
  {
    id: 'papers',
    order: '05',
    title: '逛逛真题与古诗文',
    desc: '去真题中心限时刷整卷（自动回流掌握度），或在古诗文库用遮罩自测背诵。',
    route: '/papers',
    pageKey: 'papers',
    actionLabel: '去真题中心',
    autoRuleHint: '访问真题中心或古诗文库后完成',
  },
];

export const ONBOARDING_PAGE_GUIDES: Record<OnboardingPageKey, OnboardingPageGuide> = {
  home: {
    pageKey: 'home',
    route: '/',
    title: '首页观测大厅',
    badge: 'HOME',
    bannerTip: '右侧「专项快刷」与「每日练习」是每天最常用的起手入口，右上角可随时唤起草稿板。',
    autoHint: false,
    steps: [
      {
        id: 'home-hero',
        title: '专项快刷 · 精准突破薄弱章节',
        body: '想专门刷某个学科、题型或课本单元时，直接点这里；右上角「理论进度」可按教材目录查看每个知识点的 0–100 掌握分。',
        selector: '.hl-hero',
        fallbackSelectors: ['.hl-command'],
        placement: 'left',
      },
      {
        id: 'home-triad',
        title: '每日练习 · 勘探演练 · 真题中心',
        body: '「每日练习」会按遗忘曲线自动混合到期复习与新题；「真题中心」用来限时刷整卷；学累了可以进「勘探演练」用卡牌刷题换换脑子。',
        selector: '.hl-triad',
        fallbackSelectors: ['.hl-command'],
        placement: 'left',
      },
      {
        id: 'home-drawer-and-tools',
        title: '学习总览与全站草稿板',
        body: '点底部「学习总览与更多」可展开各科进度、薄弱点与 7 日节律；做题时随时点顶栏画笔或按 Alt+D 就能唤起悬浮草稿板。',
        selector: '.hl-drawer-trigger',
        fallbackSelectors: ['.topbar-btn[aria-label*="草稿板"]', '.bottom-nav'],
        placement: 'top',
        tip: '首页按 [ / ] 可切天体背景，按 H 进入全屏沉浸模式。',
      },
    ],
  },
  drill: {
    pageKey: 'drill',
    route: '/drill',
    title: '专项快刷工作台',
    badge: 'DRILL',
    bannerTip: '按「选科 → 题源/题型 → 教材四级目录 → 题量策略」自由组题，右侧实时预览命中题量。',
    autoHint: true,
    steps: [
      {
        id: 'drill-tabs',
        title: '双视图切换：刷题 × 理论进度',
        body: '「专项快刷」用来定制题目清单；切到「理论知识进度」可沿着教材→单元→专题查看掌握分，哪块发红点哪块开刷。',
        selector: '.qd-tabs',
        fallbackSelectors: ['.qd-header'],
        placement: 'bottom',
      },
      {
        id: 'drill-steps',
        title: '四步精准筛题',
        body: '先选科目，再勾真题/题库与题型，必要时在下方课本目录树里精确勾选某一章，并开启「薄弱知识点优先」。',
        selector: '.qd-card',
        fallbackSelectors: ['.qd-steps'],
        placement: 'right',
      },
      {
        id: 'drill-preview',
        title: '实时预览并一键开刷',
        body: '右侧会实时统计命中题数、真题占比与预计耗时，确认无误直接点下方主按钮即可进入专注刷题。',
        selector: '.qd-preview',
        fallbackSelectors: ['.qd-preview-wrap'],
        placement: 'left',
      },
    ],
  },
  session: {
    pageKey: 'session',
    route: '/session',
    title: '专注刷题页',
    badge: 'SESSION',
    bannerTip: '新考点上方藏着可展开的「30 秒前置微讲义」，随时按 Alt+D 开草稿板，答错可选错因归因。',
    autoHint: true,
    steps: [
      {
        id: 'session-card',
        title: '题干、微讲义与知识点掌握度',
        body: '遇到没学过的新考点时，题卡上方会折叠收纳「前置微讲义」供 30 秒速览；点击题干上的 KP 标签也能随时查理论解析。',
        selector: '.study-intro',
        fallbackSelectors: ['.obs-q-card', '.q-card'],
        placement: 'bottom',
        tip: '选好答案按 Enter 键即可快速提交。',
      },
      {
        id: 'session-scratchpad',
        title: '内置草稿板（Alt+D）',
        body: '遇到数学、物理、化学需要列式推导时，点右上角草稿板或按 Alt+D 直接在题面上演算，支持悬浮、停靠和透明叠层三种模式。',
        selector: '.obs-scratch-trigger',
        fallbackSelectors: ['.session-top', '.obs-q-card'],
        placement: 'bottom',
        tip: '答错后勾选「错因归因」还能帮你区分审题、计算还是概念漏洞。',
      },
    ],
  },
  wrong: {
    pageKey: 'wrong',
    route: '/wrong',
    title: '错题本',
    badge: 'WRONG',
    bannerTip: '错题不是收藏夹：每道错题需要「连续答对 2 次」才会自动移出，防止看解析以为会了。',
    autoHint: true,
    milestoneId: 'wrongbook',
    steps: [
      {
        id: 'wrong-kpi',
        title: '连对两次才毕业',
        body: '答错的题会自动收录，这里会统计「待消灭」和「只差一次」的题目。连对 1 次进入待毕业，再答对 1 次自动清出。',
        selector: '.wrong-kpi-grid',
        fallbackSelectors: ['.wrong-view'],
        placement: 'bottom',
      },
      {
        id: 'wrong-action',
        title: '按科分诊与一键重练',
        body: '有错题后可以按科目筛选、查看每道题的错因处方，并点击右上角「重练错题」集中清仓。',
        selector: '.wrong-practice-btn',
        fallbackSelectors: ['.wrong-empty-card', '.wrong-filter-bar'],
        placement: 'bottom',
      },
    ],
  },
  star: {
    pageKey: 'star',
    route: '/star',
    title: '知识图谱（星图）',
    badge: 'STARMAP',
    bannerTip: '顶部可切换「掌握 / 劣势 / 考频 / 重难」5 种视角与树状/原子图布局，点任意节点就能定向练 5 题。',
    autoHint: true,
    milestoneId: 'starmap',
    steps: [
      {
        id: 'star-tools',
        title: '五种透视视角 + 搜索 + 布局切换',
        body: '考前查漏优先切到「劣势」或「考频」；想理清前后置关系切「树状」，想看跨章联系切「原子图」，也可以直接搜知识点名字。',
        selector: '.kmap-tools',
        fallbackSelectors: ['.kmap-view'],
        placement: 'bottom',
      },
      {
        id: 'star-canvas',
        title: '点击星体查看记忆曲线与定向练题',
        body: '拖拽平移、滚轮/双指缩放；点击任意知识节点会弹出详情卡，直接查看遗忘曲线并点击「开始练习」定向刷 5 题。',
        selector: '.kmap-stage-wrap',
        fallbackSelectors: ['.kmap-hint'],
        placement: 'top',
      },
    ],
  },
  papers: {
    pageKey: 'papers',
    route: '/papers',
    title: '真题中心',
    badge: 'PAPERS',
    bannerTip: '支持近两年真题整卷限时模考与按标签随机组卷，交卷后自动判分并同步回流掌握度与错题本。',
    autoHint: true,
    milestoneId: 'papers',
    steps: [
      {
        id: 'papers-tabs',
        title: '整卷模考 × 按标签随机组卷',
        body: '「整卷真题库」还原限时考试节奏；切到「按标签随机组卷」可自定义科目、难度档位与时长，生成自己的限时小卷。',
        selector: '.paper-hub-tabs',
        fallbackSelectors: ['.paper-hub-filters'],
        placement: 'bottom',
      },
      {
        id: 'papers-list',
        title: '交卷即回流学习系统',
        body: '模考交卷后客观题自动判分、大题支持按评分细则自评，所有结果都会写入间隔复习队列、错题本和知识图谱。',
        selector: '.paper-hub-section',
        fallbackSelectors: ['.paper-hub-grid'],
        placement: 'top',
      },
    ],
  },
  texts: {
    pageKey: 'texts',
    route: '/texts',
    title: '古诗文库',
    badge: 'TEXTS',
    bannerTip: '77 篇高考必背古诗文支持原文「背诵遮罩」自测与默写专项，可按本轮考纲单独开关启用篇目。',
    autoHint: true,
    milestoneId: 'papers',
    steps: [
      {
        id: 'texts-drill',
        title: '默写专项随机抽句',
        body: '直接点「开始默写」，系统会从已启用篇目中随机抽 20 道直接默写与情境默写题，练完自动计入复习记录。',
        selector: '.text-drill-hero',
        fallbackSelectors: ['.text-view'],
        placement: 'bottom',
      },
      {
        id: 'texts-filter',
        title: '按篇目筛选与开关启用范围',
        body: '可按篇名、作者、体裁筛选；本轮考试暂不考的篇目可以关闭「启用」，点进篇目详情还能开启「背诵遮罩」逐行自查。',
        selector: '.text-filter-desk',
        fallbackSelectors: ['.text-view'],
        placement: 'bottom',
      },
    ],
  },
  battle: {
    pageKey: 'battle',
    route: '/battle',
    title: '远星勘探（卡牌刷题）',
    badge: 'BATTLE',
    bannerTip: '把刷题变成轻肉鸽卡牌对决：出牌需要答对对应学科题目，薄弱知识点更容易被抽到。',
    autoHint: true,
    steps: [
      {
        id: 'battle-main',
        title: '选好小队，答对即命中',
        body: '选择你想练的学科小队出发，在航路节点遭遇敌方构造体时打出战术卡并作答——答对触发攻击或护盾，答错同样支持记录错因。',
        selector: '.exp-hangar',
        fallbackSelectors: ['.exp-shell', '.bt-view'],
        placement: 'center',
        tip: '战斗过程中也可按 Alt+D 唤起草稿板辅助计算。',
      },
    ],
  },
  advisor: {
    pageKey: 'advisor',
    route: '/advisor',
    title: '备考分析',
    badge: 'ADVISOR',
    bannerTip: '根据你的真实作答和真题成绩，自动排定最高性价比的提分板块与失分原因。',
    autoHint: false,
    steps: [
      {
        id: 'advisor-main',
        title: '用数据找最划算的提分点',
        body: '做过几组题或真题卷后，这里会汇总各科估分、主要错因维度和优先补强板块，点击任意建议即可直达定向练习。',
        selector: '.page-head',
        fallbackSelectors: ['.obs-view'],
        placement: 'bottom',
      },
    ],
  },
};

export const ONBOARDING_SHORTCUTS: OnboardingShortcutItem[] = [
  { keys: 'Enter', label: '提交当前答案', scope: '做题页' },
  { keys: 'Alt + D', label: '开合全站悬浮草稿板', scope: '全站（非首页）' },
  { keys: 'Alt + ← / →', label: '返回上一页 / 前进', scope: '全站' },
  { keys: '[ / ]', label: '切换首页天体背景场景', scope: '首页' },
  { keys: 'H / Esc', label: '切换 / 退出首页全屏沉浸', scope: '首页' },
];

const VALID_MILESTONES = new Set<OnboardingMilestoneId>(
  ONBOARDING_MILESTONES.map((m) => m.id),
);
const VALID_PAGES = new Set<OnboardingPageKey>(
  Object.keys(ONBOARDING_PAGE_GUIDES) as OnboardingPageKey[],
);

export function createInitialOnboarding(): OnboardingState {
  return {
    version: ONBOARDING_VERSION,
    welcomeDone: false,
    completedMilestones: [],
    dismissedPages: [],
  };
}

export function normalizeOnboarding(raw?: Partial<OnboardingState> | null): OnboardingState {
  if (!raw || typeof raw !== 'object') return createInitialOnboarding();
  const completedMilestones = Array.isArray(raw.completedMilestones)
    ? Array.from(
        new Set(
          raw.completedMilestones.filter((id): id is OnboardingMilestoneId =>
            VALID_MILESTONES.has(id as OnboardingMilestoneId),
          ),
        ),
      )
    : [];
  const dismissedPages = Array.isArray(raw.dismissedPages)
    ? Array.from(
        new Set(
          raw.dismissedPages.filter((p): p is OnboardingPageKey =>
            VALID_PAGES.has(p as OnboardingPageKey),
          ),
        ),
      )
    : [];
  return {
    version: typeof raw.version === 'number' && Number.isFinite(raw.version) ? raw.version : ONBOARDING_VERSION,
    welcomeDone: raw.welcomeDone === true,
    completedMilestones,
    dismissedPages,
    ...(typeof raw.completedAt === 'number' && Number.isFinite(raw.completedAt)
      ? { completedAt: raw.completedAt }
      : {}),
  };
}

/** 判断用户是否为已有学习记录的老用户（避免突然弹新手引导打扰） */
export function isExistingStudent(
  data: Pick<AppData, 'attempts' | 'cards' | 'dailyLog'>,
): boolean {
  return (
    data.attempts.length > 0 ||
    Object.keys(data.cards).length > 0 ||
    Object.keys(data.dailyLog).length > 0
  );
}

/** 是否应在首页自动弹出极轻欢迎建档卡 */
export function shouldAutoShowWelcome(
  data: Pick<AppData, 'attempts' | 'cards' | 'dailyLog' | 'settings'>,
): boolean {
  const ob = data.settings.onboarding;
  if (ob?.welcomeDone) return false;
  // 若已有学习进度且未显式重置/开启新手引导，不打扰老用户
  if (!ob && isExistingStudent(data)) return false;
  return true;
}

export function resolveOnboardingPageKey(path: string): OnboardingPageKey | null {
  if (path === '/') return 'home';
  if (path === '/drill') return 'drill';
  if (path === '/session') return 'session';
  if (path === '/wrong') return 'wrong';
  if (path === '/star') return 'star';
  if (path === '/papers') return 'papers';
  if (path === '/texts') return 'texts';
  if (path === '/battle') return 'battle';
  if (path === '/advisor') return 'advisor';
  return null;
}

/** 结合显式记录与真实学习行为，派生当前已完成的启航里程碑集合 */
export function deriveCompletedMilestones(
  data: Pick<AppData, 'attempts' | 'settings'>,
): Set<OnboardingMilestoneId> {
  const ob = normalizeOnboarding(data.settings.onboarding);
  const done = new Set<OnboardingMilestoneId>(ob.completedMilestones);

  if (data.settings.examTargetDate && data.settings.examTargetDate.trim().length > 0) {
    done.add('profile');
  }
  if (data.attempts.length > 0) {
    done.add('practice');
  }
  if (ob.dismissedPages.includes('wrong')) {
    done.add('wrongbook');
  }
  if (ob.dismissedPages.includes('star')) {
    done.add('starmap');
  }
  if (ob.dismissedPages.includes('papers') || ob.dismissedPages.includes('texts')) {
    done.add('papers');
  }

  return done;
}

export interface OnboardingProgress {
  completed: number;
  total: number;
  remaining: number;
  percent: number;
  allDone: boolean;
  completedSet: Set<OnboardingMilestoneId>;
}

export function getOnboardingProgress(
  data: Pick<AppData, 'attempts' | 'settings'>,
): OnboardingProgress {
  const completedSet = deriveCompletedMilestones(data);
  const total = ONBOARDING_MILESTONES.length;
  const completed = ONBOARDING_MILESTONES.filter((m) => completedSet.has(m.id)).length;
  const remaining = Math.max(0, total - completed);
  return {
    completed,
    total,
    remaining,
    percent: total > 0 ? Math.round((completed / total) * 100) : 100,
    allDone: remaining === 0,
    completedSet,
  };
}

/**
 * 判断当前路由是否应自动浮出「本页首次微提示」：
 * - 仅在配置了 autoHint 的核心页面生效
 * - 老用户未显式进入新手教程体系前不打扰
 * - 已看过/关闭过该页提示后不再自动弹出（仍可从顶栏随时重播）
 */
export function shouldShowPageHint(
  data: Pick<AppData, 'attempts' | 'cards' | 'dailyLog' | 'settings'>,
  path: string,
): boolean {
  const pageKey = resolveOnboardingPageKey(path);
  if (!pageKey) return false;
  const guide = ONBOARDING_PAGE_GUIDES[pageKey];
  if (!guide || !guide.autoHint) return false;

  const rawOb = data.settings.onboarding;
  if (!rawOb && isExistingStudent(data)) return false;

  const ob = normalizeOnboarding(rawOb);
  return !ob.dismissedPages.includes(pageKey);
}

/** 纯状态更新辅助：标记某页微提示已阅，并顺带点亮关联里程碑 */
export function markPageDismissed(
  current: OnboardingState | undefined,
  pageKey: OnboardingPageKey,
): OnboardingState {
  const ob = normalizeOnboarding(current);
  const dismissedPages = ob.dismissedPages.includes(pageKey)
    ? ob.dismissedPages
    : [...ob.dismissedPages, pageKey];
  const milestoneId = ONBOARDING_PAGE_GUIDES[pageKey]?.milestoneId;
  const completedMilestones =
    milestoneId && !ob.completedMilestones.includes(milestoneId)
      ? [...ob.completedMilestones, milestoneId]
      : ob.completedMilestones;
  return {
    ...ob,
    dismissedPages,
    completedMilestones,
  };
}

/** 纯状态更新辅助：标记指定里程碑完成 */
export function markMilestoneCompleted(
  current: OnboardingState | undefined,
  milestoneId: OnboardingMilestoneId,
): OnboardingState {
  const ob = normalizeOnboarding(current);
  if (ob.completedMilestones.includes(milestoneId)) return ob;
  return {
    ...ob,
    completedMilestones: [...ob.completedMilestones, milestoneId],
  };
}

/** 派发全局新手引导控制事件（客户端安全封装） */
export function dispatchOnboardingOpen(action: OnboardingOpenAction): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent<OnboardingOpenAction>(ONBOARDING_OPEN_EVENT, { detail: action }));
}
