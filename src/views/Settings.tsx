import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from 'react';
import { useApp } from '../state/AppState';
import { computeCivilization } from '../engine/game';
import {
  exportJson,
  importJson,
  resetProgress,
  updateSettings,
} from '../engine/store';
import { AUDIO_PACK_META, normalizeAudioPack } from '../engine/audio';
import { THEME_PRESETS } from '../lib/themeStudio';
import { dispatchOnboardingOpen, getOnboardingProgress } from '../lib/onboarding';
import { CREW, crewAsset, type PoseKey } from '../data/crew';
import { dateKey, pct, relativeTime } from '../lib/format';
import { navigate } from '../lib/router';
import { Icon, type IconName } from '../components/Icon';
import { PageHeader, Ring, Sheet } from '../components/ui';
import { CompanionBar } from '../components/CompanionBar';
import { AudioWorkshop } from '../components/AudioWorkshop';
import { ThemeStudio } from '../components/ThemeStudio';
import type { Settings as SettingsType } from '../types';

type SettingsCategoryId = 'overview' | 'study' | 'appearance' | 'audio' | 'system';

const VALID_CATEGORIES = new Set<SettingsCategoryId>([
  'overview',
  'study',
  'appearance',
  'audio',
  'system',
]);

const CATEGORY_SHORT_LABEL: Record<SettingsCategoryId, string> = {
  overview: '常规与账号',
  study: '学习与刷题',
  appearance: '外观与主题',
  audio: '形象与音效',
  system: '数据与高级',
};

const GITHUB_REPO_URL = 'https://github.com/AugusMice/zhixing';

const AUDIO_PACK_LABEL_OVERRIDE: Record<string, string> = {
  meme_cn: '中文网梗',
  meme_global: '外国网梗',
};

interface SettingCatalogItem {
  id: string;
  title: string;
  hint: string;
  keywords: string;
  category: SettingsCategoryId;
  sub?: string;
  focus?: string;
  slot?: string;
}

const SETTINGS_CATALOG: SettingCatalogItem[] = [
  {
    id: 'accountSync',
    title: '账号与云端同步',
    hint: '登录 wris.me 账号，开启多设备自动合并同步',
    keywords: '账号 登录 同步 云端 wris.me 多设备 sync',
    category: 'overview',
    focus: 'accountSync',
  },
  {
    id: 'examCountdown',
    title: '考试倒计时设置',
    hint: '自定义首页显示的目标考试名称与日期',
    keywords: '倒计时 考试 目标日期 高考 一诊 countdown exam',
    category: 'overview',
    focus: 'examCountdown',
  },
  {
    id: 'onboardingGuide',
    title: '新手教程与启航清单',
    hint: '打开备考启航手册、重播首次建档或重置各页微提示',
    keywords: '新手 教程 引导 启航 手册 帮助 提示 重播 tutorial onboarding guide help',
    category: 'overview',
    focus: 'onboardingGuide',
  },
  {
    id: 'selectedSubjects',
    title: '选科筛选与抽题范围',
    hint: '限定每日练习与错题本中出现的备考科目',
    keywords: '选科 科目 物理 化学 政治 地理 筛选 范围 subjects',
    category: 'study',
    focus: 'selectedSubjects',
  },
  {
    id: 'dailyNew',
    title: '每日新题上限',
    hint: '控制每天最多安排的新题数量（5 ~ 50）',
    keywords: '每日新题 新题 题量 计划 刷题 dailyNew',
    category: 'study',
    focus: 'dailyNew',
  },
  {
    id: 'dailyReview',
    title: '每日复习上限',
    hint: '控制每天到期记忆卡片的复习上限（10 ~ 120）',
    keywords: '每日复习 复习 到期卡片 记忆曲线 dailyReview',
    category: 'study',
    focus: 'dailyReview',
  },
  {
    id: 'showTimer',
    title: '答题计时',
    hint: '记录每题作答用时并参与熟练度评估',
    keywords: '计时 时间 用时 专注 timer',
    category: 'study',
    focus: 'showTimer',
  },
  {
    id: 'autoNext',
    title: '答对自动下一题与等待时间',
    hint: '即时反馈模式下答对后自动切题，可设停顿秒数',
    keywords: '自动切题 下一题 延迟 等待 秒数 autoNext',
    category: 'study',
    focus: 'autoNext',
  },
  {
    id: 'favorites',
    title: '收藏题目练习',
    hint: '开启一组已收藏题目的专项练习',
    keywords: '收藏 星标 收藏练习 favorite',
    category: 'study',
    focus: 'favorites',
  },
  {
    id: 'theme',
    title: '主题模式（浅色 / 深色）',
    hint: '跟随时间自动切换，或固定浅色 / 深色界面',
    keywords: '主题 自动 浅色 深色 晨曦 空夜 暗黑 白天 护眼 theme dark light',
    category: 'appearance',
    focus: 'theme',
  },
  {
    id: 'fontSize',
    title: '界面字号',
    hint: '小 / 中 / 大三档正文与题干阅读字号',
    keywords: '字号 字体大小 小 中 大 阅读 fontsize',
    category: 'appearance',
    focus: 'fontSize',
  },
  {
    id: 'diy-surface',
    title: '页面底色与卡片层级',
    hint: '自定义背景底色、卡片底色、边框与区分度',
    keywords: '底色 背景 卡片 面板 边框 分层 区分度 护眼 颜色 配色 diy surface bg',
    category: 'appearance',
    sub: 'surface',
    focus: 'surface',
  },
  {
    id: 'diy-bg',
    title: '页面主底色',
    hint: '自定义页面最底层的画布背景颜色',
    keywords: '主底色 画布 背景色 bg background',
    category: 'appearance',
    sub: 'surface',
    focus: 'bg',
  },
  {
    id: 'diy-typography',
    title: '文字颜色与对比度',
    hint: '调整正文、次级文字颜色及 WCAG 可读性检测',
    keywords: '文字 颜色 对比度 可读性 正文 text ink',
    category: 'appearance',
    sub: 'typography',
    focus: 'text',
  },
  {
    id: 'diy-fontStyle',
    title: '字体风格（无衬线 / 宋体 / 混排）',
    hint: '切换现代无衬线、衬线宋体或题干混排',
    keywords: '字体 衬线 宋体 无衬线 混排 排版 font',
    category: 'appearance',
    sub: 'typography',
    focus: 'fontStyle',
  },
  {
    id: 'diy-paperTone',
    title: '试卷与长文护眼纸色',
    hint: '真题阅读与古诗文区域的护眼底纸色调',
    keywords: '纸面 护眼纸 暖黄 宣白 试卷 古诗文 长文 paper',
    category: 'appearance',
    sub: 'typography',
    focus: 'paperTone',
  },
  {
    id: 'diy-accent',
    title: '强调色与主按钮配色',
    hint: '定制高亮强调色、焦点环与主按钮颜色',
    keywords: '强调色 按钮 主色 高亮 accent button',
    category: 'appearance',
    sub: 'accent',
    focus: 'accent',
  },
  {
    id: 'diy-semantic',
    title: '学习状态配色（正确 / 预警 / 薄弱 / 精通）',
    hint: '自定义答对、提醒、错题与掌握状态色',
    keywords: '正确 错误 动摇 薄弱 精通 状态色 语义色 ok warn bad mastered',
    category: 'appearance',
    sub: 'semantic',
    focus: 'ok',
  },
  {
    id: 'diy-material',
    title: '磨砂玻璃、圆角与光晕',
    hint: '调整卡片透明度、模糊强度、圆角与背景光晕',
    keywords: '磨砂 玻璃 模糊 透明 圆角 阴影 光晕 材质 hud blur glass radius',
    category: 'appearance',
    sub: 'material',
    focus: 'glassBlur',
  },
  {
    id: 'diy-library',
    title: '主题方案库与分享码',
    hint: '保存自定义配色方案，或通过分享码/JSON 导入导出',
    keywords: '方案库 保存主题 分享码 导入主题 导出主题 预设 library',
    category: 'appearance',
    sub: 'library',
  },
  {
    id: 'activeCrew',
    title: '主页与答题角色选择',
    hint: '选择在首页和刷题页面展示的学科角色形象',
    keywords: '形象 角色 立绘 换人 星伴 crew avatar character',
    category: 'audio',
    focus: 'activeCrew',
  },
  {
    id: 'workspaceMode',
    title: '答题陪伴模式',
    hint: '切换「简洁模式」低干扰或「陪伴模式」角色立绘陪练',
    keywords: '陪伴 形象 星伴 联合观测 常规测算 简洁模式 陪伴模式 立绘 台词 workspace companion',
    category: 'audio',
    focus: 'workspaceMode',
  },
  {
    id: 'audioPack',
    title: '答题音效包与手感风格',
    hint: '在静谧、仪表、FPS 手感组、中/外网梗与自定义间切换',
    keywords: '音效 声音 声学 静谧 战术 手感 瓦罗兰特 cs2 网梗 热梗 audio pack',
    category: 'audio',
    focus: 'audioPack',
  },
  {
    id: 'muted',
    title: '答题音效总开关',
    hint: '开启或关闭答题反馈音效（试听按钮仍可发声）',
    keywords: '静音 闭麦 声音开关 音效开关 mute',
    category: 'audio',
    focus: 'muted',
  },
  {
    id: 'audioFade',
    title: '音效渐入与渐出',
    hint: '柔和起音防突兀，切题时尾音平滑淡出',
    keywords: '渐入 渐出 淡入 淡出 包络 fade',
    category: 'audio',
    focus: 'audioFade',
  },
  {
    id: 'audioPool',
    title: '本地音频上传与音效包导入',
    hint: '上传本地短音频替换任意反馈音效，或导入导出 .zxpack',
    keywords: '上传音频 本地音频 挂载 替换音效 zxpack 槽位 自定义音效',
    category: 'audio',
    focus: 'audioPool',
  },
  {
    id: 'dataBackup',
    title: '导出 / 导入 / 清空学习数据',
    hint: '本地 JSON 备份迁移或清空当前学习记录',
    keywords: '导出 导入 备份 json 清空 重置 数据 backup export import',
    category: 'system',
    focus: 'dataBackup',
  },
  {
    id: 'debugInspector',
    title: '页面调试悬浮窗',
    hint: '全站悬浮查看当前页设置、点选元素改色与追踪音效（Alt+I）',
    keywords: '调试 悬浮窗 调试仪 星站 debug inspector alt+i 点选 改色 音效追踪',
    category: 'system',
    focus: 'debugInspector',
  },
  {
    id: 'debugShowMutedAudio',
    title: '记录静默与被跳过音效',
    hint: '在调试工具的音效流水里保留静音或回退记录，便于排查无声原因',
    keywords: '静音日志 调试音效 排查 没响 muted audio log',
    category: 'system',
    focus: 'debugShowMutedAudio',
  },
  {
    id: 'portholeDebug',
    title: '3D 背景渲染调试',
    hint: '调试首页 WebGL 背景着色器与渲染视口参数',
    keywords: '3d 背景 舷窗 webgl 着色器 渲染 实验室 porthole',
    category: 'system',
    focus: 'portholeDebug',
  },
];

function escapeAttrValue(value: string): string {
  return value.replace(/["\\]/g, '\\$&');
}

function Stepper({
  settingId,
  label,
  hint,
  value,
  min,
  max,
  step,
  formatValue,
  dimmed,
  onChange,
}: {
  settingId?: string;
  label: string;
  hint?: string;
  value: number;
  min: number;
  max: number;
  step: number;
  formatValue?: (value: number) => string;
  dimmed?: boolean;
  onChange: (value: number) => void;
}) {
  const clampRound = (next: number) => {
    const clamped = Math.max(min, Math.min(max, next));
    return Math.round(clamped * 100) / 100;
  };
  return (
    <div
      data-setting-id={settingId}
      className={`settings-row settings-row--static${dimmed ? ' settings-row--dimmed' : ''}`}
    >
      <div className="settings-row-main">
        <strong className="settings-row-title">{label}</strong>
        {hint && <span className="settings-row-hint">{hint}</span>}
      </div>
      <div className="stepper">
        <button
          type="button"
          className="stepper-btn"
          aria-label={`减少${label}`}
          disabled={value <= min}
          onClick={() => onChange(clampRound(value - step))}
        >
          −
        </button>
        <span className={`stepper-value${formatValue ? ' stepper-value--wide' : ''}`}>
          {formatValue ? formatValue(value) : value}
        </span>
        <button
          type="button"
          className="stepper-btn"
          aria-label={`增加${label}`}
          disabled={value >= max}
          onClick={() => onChange(clampRound(value + step))}
        >
          +
        </button>
      </div>
    </div>
  );
}

function Toggle({
  settingId,
  label,
  hint,
  value,
  onChange,
}: {
  settingId?: string;
  label: string;
  hint?: string;
  value: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <div data-setting-id={settingId} className="settings-row settings-row--static">
      <div className="settings-row-main">
        <strong className="settings-row-title">{label}</strong>
        {hint && <span className="settings-row-hint">{hint}</span>}
      </div>
      <button
        type="button"
        className={`switch ${value ? 'is-on' : ''}`}
        role="switch"
        aria-checked={value}
        aria-label={label}
        onClick={() => onChange(!value)}
      >
        <i />
      </button>
    </div>
  );
}

function Segmented<T extends string>({
  settingId,
  label,
  hint,
  value,
  options,
  onChange,
}: {
  settingId?: string;
  label: string;
  hint?: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
}) {
  return (
    <div data-setting-id={settingId} className="settings-row settings-row--static settings-row--wrap">
      <div className="settings-row-main">
        <strong className="settings-row-title">{label}</strong>
        {hint && <span className="settings-row-hint">{hint}</span>}
      </div>
      <div className="segmented">
        {options.map((option) => (
          <button
            type="button"
            key={option.value}
            className={value === option.value ? 'is-on' : ''}
            onClick={() => onChange(option.value)}
          >
            {option.label}
          </button>
        ))}
      </div>
    </div>
  );
}

function SubjectMultiSelect({
  settingId,
  label,
  hint,
  value,
  options,
  onChange,
}: {
  settingId?: string;
  label: string;
  hint?: string;
  value: string[];
  options: { value: string; label: string; color?: string }[];
  onChange: (values: string[]) => void;
}) {
  const toggle = (id: string) => {
    const exists = value.includes(id);
    if (exists) onChange(value.filter((v) => v !== id));
    else onChange([...value, id]);
  };
  return (
    <div data-setting-id={settingId} className="settings-row settings-row--static settings-row--wrap">
      <div className="settings-row-main">
        <strong className="settings-row-title">{label}</strong>
        {hint && <span className="settings-row-hint">{hint}</span>}
      </div>
      <div className="segmented segmented--wrap segmented--subjects">
        {options.map((opt) => (
          <button
            type="button"
            key={opt.value}
            className={value.includes(opt.value) ? 'is-on' : ''}
            style={{ ['--subject' as string]: opt.color ?? 'var(--obs-brass)' }}
            onClick={() => toggle(opt.value)}
          >
            {opt.label}
          </button>
        ))}
      </div>
    </div>
  );
}

function SettingsSearchBox({
  value,
  onChange,
  results,
  onSelect,
  placeholder,
}: {
  value: string;
  onChange: (next: string) => void;
  results: SettingCatalogItem[];
  onSelect: (item: SettingCatalogItem) => void;
  placeholder: string;
}) {
  const [focused, setFocused] = useState(false);
  const [activeIdx, setActiveIdx] = useState(0);
  const trimmed = value.trim();
  const showDropdown = focused && trimmed.length > 0;

  useEffect(() => {
    setActiveIdx(0);
  }, [trimmed]);

  return (
    <div className="settings-search">
      <div className={`settings-search-field${focused ? ' is-focused' : ''}`}>
        <Icon name="search" size={14} className="settings-search-icon" />
        <input
          type="search"
          className="settings-search-input"
          value={value}
          placeholder={placeholder}
          aria-label="搜索设置项"
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              onChange('');
              (e.target as HTMLInputElement).blur();
              return;
            }
            if (!showDropdown || results.length === 0) return;
            if (e.key === 'ArrowDown') {
              e.preventDefault();
              setActiveIdx((i) => (i + 1) % results.length);
            } else if (e.key === 'ArrowUp') {
              e.preventDefault();
              setActiveIdx((i) => (i - 1 + results.length) % results.length);
            } else if (e.key === 'Enter') {
              e.preventDefault();
              const chosen = results[activeIdx] ?? results[0];
              if (chosen) {
                onSelect(chosen);
                setFocused(false);
              }
            }
          }}
        />
        {value.length > 0 && (
          <button
            type="button"
            className="settings-search-clear"
            aria-label="清空搜索"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => onChange('')}
          >
            <Icon name="close" size={12} />
          </button>
        )}
      </div>

      {showDropdown && (
        <div className="settings-search-results" role="listbox" aria-label="设置搜索结果">
          {results.length === 0 ? (
            <div className="settings-search-empty">
              未找到匹配项，可尝试搜索「选科」「字号」「音效」或「备份」
            </div>
          ) : (
            results.map((item, idx) => (
              <button
                key={item.id}
                type="button"
                role="option"
                aria-selected={idx === activeIdx}
                className={`settings-search-item${idx === activeIdx ? ' is-active' : ''}`}
                onMouseDown={(e) => e.preventDefault()}
                onMouseEnter={() => setActiveIdx(idx)}
                onClick={() => {
                  onSelect(item);
                  setFocused(false);
                }}
              >
                <div className="settings-search-item-main">
                  <strong>{item.title}</strong>
                  <span>{item.hint}</span>
                </div>
                <span className="settings-search-cat">{CATEGORY_SHORT_LABEL[item.category]}</span>
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
}

export function Settings({ query }: { query?: URLSearchParams } = {}) {
  const {
    data,
    resolvedTheme,
    questions,
    kpStats,
    content,
    update,
    toast,
    startSession,
    sync,
    syncNow,
    logout: doLogout,
  } = useApp();
  const civ = computeCivilization(data, questions, kpStats);
  const [confirmReset, setConfirmReset] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [logoutBusy, setLogoutBusy] = useState(false);
  const [logoutError, setLogoutError] = useState('');

  const [isCategoryPending, startCategoryTransition] = useTransition();
  const [activeCategory, setActiveCategory] = useState<SettingsCategoryId>(() => {
    const tab = query?.get('tab') as SettingsCategoryId | null;
    if (tab && VALID_CATEGORIES.has(tab)) return tab;
    if (query?.get('slot')) return 'audio';
    if (query?.get('sub')) return 'appearance';
    return 'overview';
  });
  const [switchingCategory, setSwitchingCategory] = useState<SettingsCategoryId | null>(null);
  const switchCatTimerRef = useRef<number | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [themeFocus, setThemeFocus] = useState<{
    tab?: string;
    token?: string;
    nonce: number;
  } | null>(null);
  const [audioFocus, setAudioFocus] = useState<{
    slot: string;
    nonce: number;
  } | null>(null);

  const jumpScrollTimerRef = useRef<number | null>(null);
  const jumpClearTimerRef = useRef<number | null>(null);
  const highlightedElRef = useRef<HTMLElement | null>(null);

  const account = sync.user;
  const authBusy = !sync.authChecked || logoutBusy;
  const authError = logoutError || sync.authError;

  const workspaceMode = data.settings.workspaceMode ?? 'joint';
  const onboardingProgress = useMemo(() => getOnboardingProgress(data), [data]);
  const activeCrewId = data.settings.activeCrewId ?? 'math';
  const activeCrew = useMemo(
    () => CREW.find((c) => c.id === activeCrewId) ?? CREW[0],
    [activeCrewId],
  );
  const [previewPose, setPreviewPose] = useState<Extract<PoseKey, 'base' | 'pose_praise' | 'pose_guide'>>('base');
  const previewSrc = crewAsset(activeCrew, previewPose);
  const previewImgRef = useRef<HTMLImageElement | null>(null);
  const [previewLoadedSrc, setPreviewLoadedSrc] = useState<string>('');
  const [previewImgError, setPreviewImgError] = useState(false);
  const previewLoading = !previewImgError && previewLoadedSrc !== previewSrc;
  const audioPack = data.settings.audioPack ?? 'quiet';
  const tactileStyle = data.settings.tactileStyle ?? 'valorant';
  const audioFadeIn = data.settings.audioFadeIn === true;
  const audioFadeOut = data.settings.audioFadeOut === true;
  const autoNextDelaySec = Math.max(0.5, Math.min(10, data.settings.autoNextDelaySec ?? 1));
  const muted = data.settings.muted === true;

  useEffect(() => {
    setPreviewImgError(false);
    const img = previewImgRef.current;
    if (img && img.complete && img.naturalWidth > 0 && img.getAttribute('src') === previewSrc) {
      setPreviewLoadedSrc(previewSrc);
    }
  }, [previewSrc]);

  useEffect(() => {
    return () => {
      if (switchCatTimerRef.current !== null) window.clearTimeout(switchCatTimerRef.current);
    };
  }, []);

  const debugInspector = data.settings.debugInspector === true;
  const debugShowMutedAudio = data.settings.debugShowMutedAudio !== false;

  const canonicalPack = normalizeAudioPack(audioPack);
  const audioPackLabel =
    AUDIO_PACK_LABEL_OVERRIDE[canonicalPack] ?? AUDIO_PACK_META[canonicalPack].label;
  const themeLabel =
    data.settings.theme === 'auto' ? '自动' : data.settings.theme === 'light' ? '浅色' : '深色';
  const customEnabled = data.settings.customTheme?.enabled === true;
  const activePresetName = useMemo(() => {
    const presetId = data.settings.customTheme?.activePresetId;
    if (!presetId) return null;
    return THEME_PRESETS.find((p) => p.id === presetId)?.name ?? null;
  }, [data.settings.customTheme?.activePresetId]);
  const selectedSubjectsCount = data.settings.selectedSubjects?.length ?? 0;

  const clearSettingHighlight = useCallback(() => {
    if (jumpScrollTimerRef.current !== null) {
      window.clearTimeout(jumpScrollTimerRef.current);
      jumpScrollTimerRef.current = null;
    }
    if (jumpClearTimerRef.current !== null) {
      window.clearTimeout(jumpClearTimerRef.current);
      jumpClearTimerRef.current = null;
    }
    if (highlightedElRef.current) {
      highlightedElRef.current.classList.remove('is-jump-highlight');
      highlightedElRef.current = null;
    }
  }, []);

  useEffect(() => clearSettingHighlight, [clearSettingHighlight]);

  const triggerSettingJump = useCallback(
    (targetId: string) => {
      clearSettingHighlight();
      jumpScrollTimerRef.current = window.setTimeout(() => {
        const safe = escapeAttrValue(targetId);
        const el = containerRef.current?.querySelector<HTMLElement>(`[data-setting-id="${safe}"]`);
        if (!el) return;
        el.classList.remove('is-jump-highlight');
        void el.offsetWidth;
        el.classList.add('is-jump-highlight');
        highlightedElRef.current = el;
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        jumpClearTimerRef.current = window.setTimeout(() => {
          el.classList.remove('is-jump-highlight');
          if (highlightedElRef.current === el) {
            highlightedElRef.current = null;
          }
        }, 2200);
      }, 75);
    },
    [clearSettingHighlight],
  );

  // URL query deep-link synchronization (for Debug Inspector & external jumps)
  const queryString = query?.toString() ?? '';
  useEffect(() => {
    if (!queryString) return;
    const params = new URLSearchParams(queryString);
    const tabParam = params.get('tab') as SettingsCategoryId | null;
    const subParam = params.get('sub') ?? undefined;
    const focusParam = params.get('focus') ?? undefined;
    const slotParam = params.get('slot') ?? undefined;
    const nonceParam = params.get('n');
    const parsedNonce = nonceParam ? Number(nonceParam) : Number.NaN;
    const nonce = Number.isFinite(parsedNonce) ? parsedNonce : Date.now();

    let resolvedCategory: SettingsCategoryId | null = null;
    if (tabParam && VALID_CATEGORIES.has(tabParam)) {
      resolvedCategory = tabParam;
    } else if (slotParam) {
      resolvedCategory = 'audio';
    } else if (subParam) {
      resolvedCategory = 'appearance';
    }

    if (resolvedCategory) {
      setActiveCategory(resolvedCategory);
    }

    const effectiveCategory = resolvedCategory ?? activeCategory;

    if (effectiveCategory === 'appearance') {
      const isBaseDisplayRow = focusParam === 'theme' || focusParam === 'fontSize';
      if (subParam || (focusParam && !isBaseDisplayRow)) {
        setThemeFocus({
          tab: subParam,
          token: isBaseDisplayRow ? undefined : focusParam,
          nonce,
        });
      }
      if (isBaseDisplayRow && focusParam) {
        triggerSettingJump(focusParam);
      }
    } else if (effectiveCategory === 'audio') {
      if (slotParam) {
        setAudioFocus({ slot: slotParam, nonce });
      }
      if (focusParam) {
        triggerSettingJump(focusParam);
      }
    } else if (focusParam) {
      triggerSettingJump(focusParam);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [queryString, triggerSettingJump]);

  const selectCategory = useCallback(
    (category: SettingsCategoryId) => {
      if (category === activeCategory && !switchingCategory) return;
      clearSettingHighlight();
      setThemeFocus(null);
      setAudioFocus(null);
      if (switchCatTimerRef.current !== null) {
        window.clearTimeout(switchCatTimerRef.current);
        switchCatTimerRef.current = null;
      }
      const reducedMotion =
        typeof window !== 'undefined' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (reducedMotion) {
        setSwitchingCategory(null);
        setActiveCategory(category);
      } else {
        setSwitchingCategory(category);
        switchCatTimerRef.current = window.setTimeout(() => {
          startCategoryTransition(() => {
            setActiveCategory(category);
          });
          setSwitchingCategory(null);
          switchCatTimerRef.current = null;
        }, 210);
      }
      if (window.scrollY > 180) {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    },
    [activeCategory, switchingCategory, clearSettingHighlight],
  );

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    const terms = q.split(/\s+/).filter(Boolean);
    return SETTINGS_CATALOG.filter((item) => {
      const haystack = `${item.title} ${item.hint} ${item.keywords} ${CATEGORY_SHORT_LABEL[item.category]}`.toLowerCase();
      return terms.every((t) => haystack.includes(t));
    }).slice(0, 8);
  }, [searchQuery]);

  const handleSelectSearchItem = useCallback(
    (item: SettingCatalogItem) => {
      const nonce = Date.now();
      setSearchQuery('');
      setActiveCategory(item.category);

      if (item.category === 'appearance' && item.sub) {
        setAudioFocus(null);
        setThemeFocus({ tab: item.sub, token: item.focus, nonce });
        return;
      }
      if (item.category === 'audio' && item.slot) {
        setThemeFocus(null);
        setAudioFocus({ slot: item.slot, nonce });
        return;
      }

      setThemeFocus(null);
      setAudioFocus(null);
      if (item.focus) {
        triggerSettingJump(item.focus);
      }
    },
    [triggerSettingJump],
  );

  const logout = async () => {
    setLogoutBusy(true);
    setLogoutError('');
    try {
      await doLogout();
      toast('已退出登录');
    } catch {
      setLogoutError('退出失败，请重试。');
    } finally {
      setLogoutBusy(false);
    }
  };

  const handleManualSync = async () => {
    const res = await syncNow();
    if (!res.ok) {
      toast(res.error || '同步失败');
      return;
    }
    if (res.pulled && res.pushed) {
      toast('已与云端双向合并同步');
    } else if (res.pulled) {
      toast('已拉取并合并云端最新进度');
    } else if (res.pushed) {
      toast('本地进度已同步到云端');
    } else {
      toast('已是最新，无需更新');
    }
  };

  const syncHint = (() => {
    if (sync.status === 'syncing') return '正在与云端合并同步…';
    if (sync.status === 'error') return sync.message || '同步失败，本机数据不受影响';
    if (sync.dirty) return '有本地改动，等待自动上传';
    if (sync.lastSyncedAt > 0) return `已自动同步 · ${relativeTime(sync.lastSyncedAt)}`;
    return '已开启多设备自动合并同步';
  })();

  const patch = (value: Partial<SettingsType>) => {
    update((d) => updateSettings(d, value));
  };

  const toggleDebugInspector = (next: boolean) => {
    patch({ debugInspector: next });
    toast(
      next
        ? '已开启页面调试悬浮窗（按 Alt+I 可随时展开或收起）'
        : '已关闭页面调试悬浮窗',
    );
  };

  const handleStartFavorites = () => {
    const ok = startSession('favorite', {
      label: '收藏练习',
      count: Math.min(10, data.favorites.length),
      reveal: 'immediate',
    });
    if (!ok) toast('还没有收藏题目');
  };

  const doExport = () => {
    const blob = new Blob([exportJson(data)], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `知星进度-${dateKey(Date.now())}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast('进度已导出');
  };

  const doImport = async (file: File | undefined) => {
    if (!file) return;
    try {
      const text = await file.text();
      const imported = importJson(text);
      update(() => imported);
      toast('进度已导入');
      navigate('/');
    } catch (err) {
      toast(err instanceof Error ? err.message : '导入失败');
    }
  };

  // 符合使用频率与直觉的顺序：常规与账号 → 学习与刷题 → 外观与主题 → 形象与音效 → 数据与高级
  const navItems: {
    id: SettingsCategoryId;
    title: string;
    shortTitle: string;
    icon: IconName;
    status: string;
  }[] = [
    {
      id: 'overview',
      title: '常规与账号',
      shortTitle: '常规',
      icon: 'user',
      status: account ? '已登录 · 自动同步' : '未登录 · 倒计时与档案',
    },
    {
      id: 'study',
      title: '学习与刷题',
      shortTitle: '学习',
      icon: 'target',
      status: `新题 ${data.settings.dailyNew} · 复习 ${data.settings.dailyReview}`,
    },
    {
      id: 'appearance',
      title: '外观与主题',
      shortTitle: '外观',
      icon: 'palette',
      status: `${themeLabel} · ${customEnabled ? activePresetName ?? '自定义' : '默认'}`,
    },
    {
      id: 'audio',
      title: '形象与音效',
      shortTitle: '形象音效',
      icon: 'volume',
      status: `${workspaceMode === 'joint' ? '陪伴模式' : '简洁模式'} · ${muted ? '静音' : audioPackLabel}`,
    },
    {
      id: 'system',
      title: '数据与高级',
      shortTitle: '数据高级',
      icon: 'sliders',
      status: debugInspector ? '备份 · 调试已开' : '备份、调试与关于',
    },
  ];

  const searchPlaceholder = '搜索设置：选科、字号、音效、倒计时、备份…';

  return (
    <div className="obs-view settings-view settings-view--guided" ref={containerRef}>
      <PageHeader title="设置" subtitle="管理账号同步、学习计划、外观主题、形象音效与本地数据" />

      {/* Mobile Search + Scrollable Category Pill Rail (< 880px) */}
      <div className="settings-mobile-bar">
        <SettingsSearchBox
          value={searchQuery}
          onChange={setSearchQuery}
          results={searchResults}
          onSelect={handleSelectSearchItem}
          placeholder={searchPlaceholder}
        />
        <nav className="settings-mobile-nav" aria-label="设置分类" data-no-swipe="true">
          {navItems.map((item) => {
            const isActive = (switchingCategory ?? activeCategory) === item.id;
            const isLoadingItem = switchingCategory === item.id;
            return (
              <button
                key={item.id}
                type="button"
                className={`settings-mobile-pill${isActive ? ' is-active' : ''}${isLoadingItem ? ' is-loading' : ''}`}
                aria-current={isActive ? 'page' : undefined}
                onClick={() => selectCategory(item.id)}
              >
                {isLoadingItem ? (
                  <span className="settings-mini-spinner" aria-hidden="true" />
                ) : (
                  <Icon name={item.icon} size={14} />
                )}
                <span>{item.shortTitle}</span>
                {item.id === 'system' && debugInspector && (
                  <span className="settings-mobile-pill-dot" aria-hidden="true" />
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* 2-Column Preferences Control Center Shell */}
      <div className="settings-shell">
        {/* Left Sticky Navigation Rail (Desktop >= 880px) */}
        <aside className="settings-rail" aria-label="设置分类导航">
          <SettingsSearchBox
            value={searchQuery}
            onChange={setSearchQuery}
            results={searchResults}
            onSelect={handleSelectSearchItem}
            placeholder="搜索设置项…"
          />

          <nav className="settings-nav-list">
            {navItems.map((item) => {
              const isActive = (switchingCategory ?? activeCategory) === item.id;
              const isLoadingItem = switchingCategory === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  className={`settings-nav-btn${isActive ? ' is-active' : ''}${isLoadingItem ? ' is-loading' : ''}`}
                  aria-current={isActive ? 'page' : undefined}
                  onClick={() => selectCategory(item.id)}
                >
                  <span className="settings-nav-icon" aria-hidden="true">
                    {isLoadingItem ? (
                      <span className="settings-mini-spinner" />
                    ) : (
                      <Icon name={item.icon} size={16} />
                    )}
                  </span>
                  <span className="settings-nav-copy">
                    <strong className="settings-nav-title">{item.title}</strong>
                    <span className="settings-nav-sub">{item.status}</span>
                  </span>
                </button>
              );
            })}
          </nav>
        </aside>

        {/* Right Focused Content Stage */}
        <div
          className={`settings-stage${isCategoryPending || switchingCategory ? ' is-switching' : ''}`}
          key={switchingCategory ? `loading-${switchingCategory}` : activeCategory}
        >
          {(isCategoryPending || switchingCategory) ? (
            <div className="settings-stage-loading-view" role="status" aria-live="polite">
              <div className="settings-stage-loader" aria-hidden="true" />
              <div className="settings-loading-banner">
                <span className="settings-loading-ring" aria-hidden="true" />
                <div className="settings-loading-copy">
                  <strong>
                    正在切换到「{CATEGORY_SHORT_LABEL[switchingCategory ?? activeCategory]}」
                  </strong>
                  <span>加载配置项与实时预览…</span>
                </div>
              </div>
              <div className="settings-loading-skel-card" aria-hidden="true">
                <span className="settings-skel-line settings-skel-line--title" />
                <span className="settings-skel-line settings-skel-line--body" />
                <span className="settings-skel-line settings-skel-line--short" />
              </div>
              <div className="settings-loading-skel-card" aria-hidden="true">
                <span className="settings-skel-line settings-skel-line--title" />
                <span className="settings-skel-line settings-skel-line--body" />
              </div>
            </div>
          ) : (
            <>
          {/* ==================== 1. 常规与账号 ==================== */}
          {activeCategory === 'overview' && (
            <>
              <header className="settings-stage-head">
                <h2>常规与账号</h2>
                <p>管理云端同步账号、首页考试倒计时与个人学习概况。</p>
              </header>

              {/* 账号与云端同步 */}
              <section className="settings-group" data-setting-id="accountSync">
                <h3 className="settings-group-title">账号与云端同步</h3>
                <div className="obs-panel">
                  <div className="obs-table">
                    <div className="settings-row settings-row--static">
                      <div className="settings-row-main">
                        <span className="settings-row-title-line">
                          <span
                            className={`settings-status-dot${account ? ' is-online' : ''}`}
                            aria-hidden="true"
                          />
                          <strong className="settings-row-title">
                            {!sync.authChecked
                              ? '正在检查登录状态…'
                              : account
                                ? account.name || account.login || '已登录'
                                : '未登录'}
                          </strong>
                        </span>
                        <span className="settings-row-hint">
                          {account
                            ? '已通过 wris.me 账号登录，学习数据自动云端备份'
                            : '登录 wris.me 账号后，可在多台设备间自动同步学习进度与错题本。'}
                        </span>
                      </div>
                      {account ? (
                        <button
                          type="button"
                          className="obs-btn obs-btn--ghost settings-action-btn"
                          disabled={authBusy}
                          onClick={() => void logout()}
                        >
                          退出登录
                        </button>
                      ) : (
                        <a
                          className={`obs-btn obs-btn--primary settings-action-btn${
                            authBusy ? ' is-disabled' : ''
                          }`}
                          href={authBusy ? undefined : '/api/auth/login'}
                          aria-disabled={authBusy}
                        >
                          使用 wris.me 登录
                        </a>
                      )}
                    </div>
                    {account && (
                      <div className="settings-row settings-row--static">
                        <div className="settings-row-main">
                          <strong className="settings-row-title">同步状态</strong>
                          <span className="settings-row-hint">{syncHint}</span>
                        </div>
                        <button
                          type="button"
                          className="obs-btn obs-btn--ghost settings-action-btn"
                          disabled={sync.status === 'syncing'}
                          onClick={() => void handleManualSync()}
                        >
                          {sync.status === 'syncing' ? '同步中…' : '立即同步'}
                        </button>
                      </div>
                    )}
                    {authError && (
                      <div className="settings-auth-error">
                        <p className="auth-note" role="status">
                          {authError}
                        </p>
                      </div>
                    )}
                  </div>
                </div>
              </section>

              {/* 目标考试倒计时 */}
              <section className="settings-group" data-setting-id="examCountdown">
                <h3 className="settings-group-title">考试倒计时</h3>
                <div className="obs-panel">
                  <div className="obs-table">
                    <Toggle
                      label="在首页显示倒计时"
                      hint="在首页左上角展示距离目标考试的剩余天数"
                      value={data.settings.showCountdown !== false}
                      onChange={(showCountdown) => patch({ showCountdown })}
                    />
                    <div
                      className={`settings-row settings-row--static settings-row--wrap${
                        data.settings.showCountdown === false ? ' settings-row--dimmed' : ''
                      }`}
                    >
                      <div className="settings-row-main">
                        <strong className="settings-row-title">目标考试与日期</strong>
                        <span className="settings-row-hint">
                          填写考试名称（如“一诊”“高考”）与考试日期
                        </span>
                      </div>
                      <div className="settings-inline-inputs">
                        <input
                          type="text"
                          className="settings-input settings-input--sm"
                          value={data.settings.examTargetLabel ?? '一诊'}
                          placeholder="考试名称"
                          aria-label="目标考试名称"
                          maxLength={16}
                          onChange={(e) => patch({ examTargetLabel: e.target.value })}
                        />
                        <input
                          type="date"
                          className="settings-input"
                          value={data.settings.examTargetDate ?? ''}
                          aria-label="目标考试日期"
                          onChange={(e) => patch({ examTargetDate: e.target.value })}
                        />
                      </div>
                    </div>
                  </div>
                </div>
              </section>

              {/* 新手教程与启航清单 */}
              <section className="settings-group" data-setting-id="onboardingGuide">
                <h3 className="settings-group-title">新手教程与启航清单</h3>
                <div className="obs-panel">
                  <div className="obs-table">
                    <div className="settings-row settings-row--static settings-row--wrap">
                      <div className="settings-row-main">
                        <strong className="settings-row-title">
                          备考启航进度 · {onboardingProgress.completed}/{onboardingProgress.total}
                        </strong>
                        <span className="settings-row-hint">
                          随时打开启航手册查看各页聚光灯导览、快捷键速查，或重置首次来访提示。
                        </span>
                      </div>
                      <div className="settings-inline-inputs">
                        <button
                          type="button"
                          className="obs-btn obs-btn--primary settings-action-btn"
                          onClick={() => dispatchOnboardingOpen({ type: 'hub' })}
                        >
                          打开启航手册
                        </button>
                        <button
                          type="button"
                          className="obs-btn obs-btn--ghost settings-action-btn"
                          onClick={() => dispatchOnboardingOpen({ type: 'welcome' })}
                        >
                          重新建档
                        </button>
                        <button
                          type="button"
                          className="obs-btn obs-btn--ghost settings-action-btn"
                          onClick={() => dispatchOnboardingOpen({ type: 'reset' })}
                        >
                          重置全部提示
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </section>

              {/* 学习概况 */}
              <section className="settings-group">
                <h3 className="settings-group-title">学习概况</h3>
                <div className="obs-panel settings-civ-panel">
                  <div className="settings-civ-body">
                    <div className="settings-civ-head">
                      <div className="settings-civ-ring">
                        <Ring
                          value={civ.levelNeed === 0 ? 0 : civ.levelInto / civ.levelNeed}
                          size={78}
                          stroke={6}
                          label={`Lv.${civ.level}`}
                          sub={`${civ.levelInto}/${civ.levelNeed}`}
                          color="var(--obs-brass)"
                        />
                      </div>
                      <div className="settings-civ-info">
                        <h3 className="settings-civ-title">当前学习等级</h3>
                        <p className="settings-civ-sub">
                          累计作答 {civ.totalAnswered} 题 · 综合正确率 {pct(civ.accuracy)}
                        </p>
                        <div className="settings-civ-pills">
                          <span className="settings-civ-pill">
                            <Icon name="star" size={12} /> 已掌握学科 {civ.litSystems}/
                            {civ.totalSystems}
                          </span>
                          <span className="settings-civ-pill">
                            <Icon name="target" size={12} /> 已收藏 {data.favorites.length} 题
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </section>
            </>
          )}

          {/* ==================== 2. 学习与刷题 ==================== */}
          {activeCategory === 'study' && (
            <>
              <header className="settings-stage-head">
                <h2>学习与刷题</h2>
                <p>先确认备考科目，再按需调整每日题量与答题交互节奏。</p>
              </header>

              {/* 第一步：选科范围 */}
              <section className="settings-group">
                <h3 className="settings-group-title">选科范围</h3>
                <div className="obs-panel">
                  <div className="obs-table">
                    <Toggle
                      settingId="selectedSubjects"
                      label="仅练习已选科目"
                      hint="开启后，每日练习与错题本将只包含下方勾选的科目"
                      value={selectedSubjectsCount > 0}
                      onChange={(enabled) => {
                        const current = data.settings.selectedSubjects ?? [
                          'physics',
                          'chemistry',
                          'politics',
                        ];
                        patch({ selectedSubjects: enabled ? current : [] });
                      }}
                    />
                    {selectedSubjectsCount > 0 ? (
                      <SubjectMultiSelect
                        settingId="selectedSubjectsList"
                        label="已选科目"
                        hint="可多选；关闭上方开关即可恢复全部科目"
                        value={data.settings.selectedSubjects!}
                        options={content.subjects.map((s) => ({
                          value: s.id,
                          label: s.name,
                          color: s.color,
                        }))}
                        onChange={(vals) => patch({ selectedSubjects: vals })}
                      />
                    ) : null}
                  </div>
                </div>
              </section>

              {/* 第二步：每日题量 */}
              <section className="settings-group">
                <h3 className="settings-group-title">每日题量目标</h3>
                <div className="obs-panel">
                  <div className="obs-table">
                    <Stepper
                      settingId="dailyNew"
                      label="每日新题上限"
                      hint="每天最多安排的未做过新题数量（5 ~ 50 题）"
                      value={data.settings.dailyNew}
                      min={5}
                      max={50}
                      step={5}
                      onChange={(dailyNew) => patch({ dailyNew })}
                    />
                    <Stepper
                      settingId="dailyReview"
                      label="每日复习上限"
                      hint="每天到期记忆卡片的最大复习量（10 ~ 120 题）"
                      value={data.settings.dailyReview}
                      min={10}
                      max={120}
                      step={10}
                      onChange={(dailyReview) => patch({ dailyReview })}
                    />
                  </div>
                </div>
              </section>

              {/* 第三步：答题交互 */}
              <section className="settings-group">
                <h3 className="settings-group-title">答题交互</h3>
                <div className="obs-panel">
                  <div className="obs-table">
                    <Toggle
                      settingId="showTimer"
                      label="显示并记录答题计时"
                      hint="统计每题作答用时，用于评估知识点熟练度"
                      value={data.settings.showTimer}
                      onChange={(showTimer) => patch({ showTimer })}
                    />
                    <Toggle
                      settingId="autoNext"
                      label="答对后自动进入下一题"
                      hint={`仅在即时反馈模式下生效，答对后等待 ${autoNextDelaySec.toFixed(1)} 秒自动切题`}
                      value={data.settings.autoNext}
                      onChange={(autoNext) => patch({ autoNext })}
                    />
                    <Stepper
                      settingId="autoNextDelaySec"
                      label="自动切题等待时间"
                      hint={
                        data.settings.autoNext
                          ? '留出时间浏览答案解析与反馈音效（0.5 ~ 10 秒）'
                          : '开启「答对后自动进入下一题」后生效'
                      }
                      value={autoNextDelaySec}
                      min={0.5}
                      max={10}
                      step={0.5}
                      dimmed={!data.settings.autoNext}
                      formatValue={(v) => `${v.toFixed(1)}s`}
                      onChange={(nextSec) => patch({ autoNextDelaySec: nextSec })}
                    />
                  </div>
                </div>
              </section>

              {/* 收藏专项 */}
              <section className="settings-group">
                <h3 className="settings-group-title">题库收藏</h3>
                <div className="obs-panel">
                  <div className="obs-table">
                    <button
                      type="button"
                      data-setting-id="favorites"
                      className="settings-row settings-row--action"
                      disabled={data.favorites.length === 0}
                      onClick={handleStartFavorites}
                    >
                      <div className="settings-row-main">
                        <strong className="settings-row-title">练习已收藏题目</strong>
                        <span className="settings-row-hint">
                          {data.favorites.length > 0
                            ? `当前共收藏 ${data.favorites.length} 题，点击立即开始一组 ${Math.min(10, data.favorites.length)} 题练习`
                            : '在刷题或科目题库中点击星标即可收藏题目'}
                        </span>
                      </div>
                      <Icon name="star" className="settings-row-icon settings-row-icon--accent" />
                    </button>
                  </div>
                </div>
              </section>
            </>
          )}

          {/* ==================== 3. 外观与主题 ==================== */}
          {activeCategory === 'appearance' && (
            <>
              <header className="settings-stage-head">
                <h2>外观与主题</h2>
                <p>切换明暗模式与阅读字号，或展开下方主题工坊自定义界面配色与材质。</p>
              </header>

              <section className="settings-group">
                <h3 className="settings-group-title">基础显示</h3>
                <div className="obs-panel">
                  <div className="obs-table">
                    <Segmented
                      settingId="theme"
                      label="主题模式"
                      hint="自动模式按时段切换：06:00–18:00 为浅色，18:00–06:00 为深色"
                      value={data.settings.theme}
                      options={[
                        { value: 'auto', label: '跟随时间' },
                        { value: 'light', label: '浅色' },
                        { value: 'dark', label: '深色' },
                      ]}
                      onChange={(theme) => patch({ theme })}
                    />
                    <Segmented
                      settingId="fontSize"
                      label="界面字号"
                      hint="统一调整正文、题干与选项的阅读字体大小"
                      value={data.settings.fontSize}
                      options={[
                        { value: 'sm', label: '小' },
                        { value: 'md', label: '中' },
                        { value: 'lg', label: '大' },
                      ]}
                      onChange={(fontSize) => patch({ fontSize })}
                    />
                  </div>
                </div>
              </section>

              <section className="settings-group">
                <h3 className="settings-group-title">高级自定义主题</h3>
                <div className="obs-panel theme-studio-panel">
                  <ThemeStudio
                    themeSetting={data.settings.theme}
                    resolvedTheme={resolvedTheme}
                    value={data.settings.customTheme}
                    onChange={(customTheme) => patch({ customTheme })}
                    onSwitchThemeMode={(theme) => patch({ theme })}
                    onToast={toast}
                    focusTab={themeFocus?.tab}
                    focusToken={themeFocus?.token}
                    focusNonce={themeFocus?.nonce}
                  />
                </div>
              </section>
            </>
          )}

          {/* ==================== 4. 形象与音效 ==================== */}
          {activeCategory === 'audio' && (
            <>
              <header className="settings-stage-head">
                <h2>形象与音效</h2>
                <p>选择主页与答题角色形象，调整陪伴栏样式，并自定义答对、连击与错题反馈音效。</p>
              </header>

              <section className="settings-group">
                <h3 className="settings-group-title">角色形象与陪伴模式</h3>
                <div className="obs-panel settings-companion-panel">
                  <div className="obs-table">
                    <div
                      data-setting-id="activeCrew"
                      className="settings-row settings-row--static settings-row--wrap"
                    >
                      <div className="settings-row-main">
                        <strong className="settings-row-title">当前展示角色</strong>
                        <span className="settings-row-hint">
                          选择首页展示的默认角色（单科练习时会自动匹配对应学科角色）
                        </span>
                      </div>
                      <div className="settings-crew-grid" role="radiogroup" aria-label="选择角色">
                        {CREW.map((c) => {
                          const on = c.id === activeCrewId;
                          const chipLoading = on && previewLoading;
                          return (
                            <button
                              key={c.id}
                              type="button"
                              role="radio"
                              aria-checked={on}
                              className={`settings-crew-chip${on ? ' is-on' : ''}${chipLoading ? ' is-loading' : ''}`}
                              style={{ ['--crew-color' as string]: c.color }}
                              onClick={() => patch({ activeCrewId: c.id })}
                            >
                              {chipLoading ? (
                                <span className="settings-crew-chip-spin" aria-hidden="true" />
                              ) : (
                                <span className="settings-crew-dot" aria-hidden="true" />
                              )}
                              <span>{c.name}</span>
                            </button>
                          );
                        })}
                      </div>

                      <div
                        className={`settings-crew-preview${previewLoading ? ' is-loading' : ''}`}
                        style={{ ['--crew-color' as string]: activeCrew.color }}
                        aria-live="polite"
                        aria-busy={previewLoading}
                      >
                        <div className="settings-crew-preview__stage" aria-hidden={previewImgError ? undefined : 'true'}>
                          {previewLoadedSrc && previewLoadedSrc !== previewSrc && !previewImgError && (
                            <img
                              className="settings-crew-preview__img settings-crew-preview__img--ghost"
                              src={previewLoadedSrc}
                              alt=""
                              draggable={false}
                            />
                          )}
                          {!previewImgError && (
                            <img
                              ref={previewImgRef}
                              key={previewSrc}
                              className={`settings-crew-preview__img${previewLoading ? ' is-pending' : ' is-ready'}`}
                              src={previewSrc}
                              alt={`${activeCrew.name}立绘预览`}
                              draggable={false}
                              onLoad={() => setPreviewLoadedSrc(previewSrc)}
                              onError={() => setPreviewImgError(true)}
                            />
                          )}
                          {previewLoading && (
                            <div className="settings-crew-preview__loader" role="status">
                              <span className="settings-crew-preview__shimmer" aria-hidden="true" />
                              <span className="settings-crew-preview__spinner" aria-hidden="true" />
                              <span className="settings-crew-preview__loader-text">立绘加载中…</span>
                            </div>
                          )}
                          {previewImgError && (
                            <div className="settings-crew-preview__fallback">
                              <Icon name="user" size={26} />
                              <span>立绘加载失败</span>
                            </div>
                          )}
                        </div>
                        <div className="settings-crew-preview__info" key={activeCrew.id}>
                          <div className="settings-crew-preview__head">
                            <span className="settings-crew-preview__code">{activeCrew.code}</span>
                            <strong className="settings-crew-preview__name">{activeCrew.name}</strong>
                            <span className="settings-crew-preview__title">{activeCrew.title}</span>
                          </div>
                          <p className="settings-crew-preview__trait">{activeCrew.trait}</p>
                          <blockquote className="settings-crew-preview__quote">
                            「{previewPose === 'pose_praise'
                              ? activeCrew.praiseLines[0]
                              : previewPose === 'pose_guide'
                                ? activeCrew.guideLines[0]
                                : activeCrew.idleLines[0]}」
                          </blockquote>
                          <div className="settings-crew-preview__poses" role="group" aria-label="立绘姿态预览">
                            {(
                              [
                                { id: 'base', label: '站姿' },
                                { id: 'pose_praise', label: '称赞' },
                                { id: 'pose_guide', label: '引导' },
                              ] as const
                            ).map((pose) => {
                              const poseOn = previewPose === pose.id;
                              const poseLoading = poseOn && previewLoading;
                              return (
                                <button
                                  key={pose.id}
                                  type="button"
                                  className={`settings-crew-pose-btn${poseOn ? ' is-on' : ''}${poseLoading ? ' is-loading' : ''}`}
                                  aria-pressed={poseOn}
                                  onClick={() => setPreviewPose(pose.id)}
                                >
                                  {poseLoading && (
                                    <span className="settings-mini-spinner settings-mini-spinner--crew" aria-hidden="true" />
                                  )}
                                  <span>{pose.label}</span>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      </div>
                    </div>

                    <Segmented
                      settingId="workspaceMode"
                      label="答题陪伴模式"
                      hint="简洁模式：低干扰，仅保留紧凑提示；陪伴模式：展示角色立绘、鼓励台词与连击反馈"
                      value={workspaceMode}
                      options={[
                        { value: 'routine', label: '简洁模式' },
                        { value: 'joint', label: '陪伴模式' },
                      ]}
                      onChange={(nextMode) => patch({ workspaceMode: nextMode })}
                    />
                  </div>
                  <div className="companion-preview">
                    <CompanionBar
                      subjectId={null}
                      activeCrewId={activeCrewId}
                      workspaceMode={workspaceMode}
                      onToggleWorkspaceMode={() =>
                        patch({ workspaceMode: workspaceMode === 'routine' ? 'joint' : 'routine' })
                      }
                      audioPack={audioPack}
                      muted={muted}
                      onToggleMute={() => patch({ muted: !muted })}
                      mood="praise"
                      streak={3}
                    />
                    <p className="companion-preview__hint">
                      实时预览：刷题页顶部的陪伴栏效果，随上方角色、模式与下方音效配置同步变化。
                    </p>
                  </div>
                </div>
              </section>

              <section className="settings-group">
                <h3 className="settings-group-title">答题音效设置</h3>
                <div className="obs-panel settings-audio-panel">
                  <AudioWorkshop
                    audioPack={audioPack}
                    tactileStyle={tactileStyle}
                    muted={muted}
                    fadeIn={audioFadeIn}
                    fadeOut={audioFadeOut}
                    onChangePack={(nextPack) => patch({ audioPack: nextPack })}
                    onChangeTactileStyle={(nextStyle) => patch({ tactileStyle: nextStyle })}
                    onChangeMuted={(nextMuted) => patch({ muted: nextMuted })}
                    onChangeFadeIn={(nextFadeIn) => patch({ audioFadeIn: nextFadeIn })}
                    onChangeFadeOut={(nextFadeOut) => patch({ audioFadeOut: nextFadeOut })}
                    onToast={toast}
                    focusSlot={audioFocus?.slot}
                    focusNonce={audioFocus?.nonce}
                  />
                </div>
              </section>
            </>
          )}

          {/* ==================== 5. 数据与高级 ==================== */}
          {activeCategory === 'system' && (
            <>
              <header className="settings-stage-head">
                <h2>数据与高级</h2>
                <p>管理本地数据备份与重置、高级调试工具及应用版本信息。</p>
              </header>

              {/* 1. 数据备份与重置（放在最前，最常用） */}
              <section className="settings-group" data-setting-id="dataBackup">
                <h3 className="settings-group-title">数据备份与重置</h3>
                <div className="obs-panel">
                  <div className="obs-table">
                    <button
                      type="button"
                      className="settings-row settings-row--action"
                      onClick={doExport}
                    >
                      <div className="settings-row-main">
                        <strong className="settings-row-title">导出学习数据</strong>
                        <span className="settings-row-hint">
                          将当前学习进度、错题本与设置导出为本地 JSON 文件
                        </span>
                      </div>
                      <Icon name="download" className="settings-row-icon" />
                    </button>
                    <button
                      type="button"
                      className="settings-row settings-row--action"
                      onClick={() => fileRef.current?.click()}
                    >
                      <div className="settings-row-main">
                        <strong className="settings-row-title">导入学习数据</strong>
                        <span className="settings-row-hint">
                          从 JSON 备份文件恢复（会覆盖当前设备上的记录）
                        </span>
                      </div>
                      <Icon name="upload" className="settings-row-icon" />
                    </button>
                    <button
                      type="button"
                      className="settings-row settings-row--action settings-row--danger"
                      onClick={() => setConfirmReset(true)}
                    >
                      <div className="settings-row-main">
                        <strong className="settings-row-title settings-row-title--danger">
                          清空学习记录
                        </strong>
                        <span className="settings-row-hint">
                          删除复习卡片、作答记录与错题本，保留自定义题目与偏好设置
                        </span>
                      </div>
                      <Icon name="trash" className="settings-row-icon settings-row-icon--danger" />
                    </button>
                    <input
                      ref={fileRef}
                      type="file"
                      accept="application/json,.json"
                      hidden
                      onChange={(e) => {
                        void doImport(e.target.files?.[0]);
                        e.target.value = '';
                      }}
                    />
                  </div>
                </div>
              </section>

              {/* 2. 开发者与页面调试工具 */}
              <section className="settings-group">
                <div className="settings-group-head">
                  <h3 className="settings-group-title">调试工具</h3>
                  <span className={`settings-stage-pill${debugInspector ? ' is-live' : ''}`}>
                    {debugInspector ? '运行中 · Alt+I' : '快捷键 Alt+I'}
                  </span>
                </div>
                <div className="obs-panel">
                  <div className="obs-table">
                    <Toggle
                      settingId="debugInspector"
                      label="开启页面调试悬浮窗"
                      hint="在任意页面悬浮查看可用设置、点选元素检查配色并追踪音效日志（Alt+I 切换）"
                      value={debugInspector}
                      onChange={toggleDebugInspector}
                    />
                    <Toggle
                      settingId="debugShowMutedAudio"
                      label="记录静默与被跳过音效"
                      hint="在调试工具的音效流水里保留静音或回退记录，便于排查无声原因"
                      value={debugShowMutedAudio}
                      onChange={(next) => patch({ debugShowMutedAudio: next })}
                    />
                    <button
                      type="button"
                      data-setting-id="portholeDebug"
                      className="settings-row settings-row--action"
                      onClick={() => navigate('/porthole-debug')}
                    >
                      <div className="settings-row-main">
                        <strong className="settings-row-title">3D 背景渲染调试</strong>
                        <span className="settings-row-hint">
                          预览并调试首页 WebGL 着色器与视口渲染参数
                        </span>
                      </div>
                      <Icon name="chevron-right" className="settings-row-icon" />
                    </button>
                  </div>
                </div>
              </section>

              {/* 3. 关于知星 */}
              <section className="settings-group">
                <h3 className="settings-group-title">关于知星</h3>
                <div className="obs-panel">
                  <div className="obs-table">
                    <div className="settings-row settings-row--static">
                      <div className="settings-row-main">
                        <strong className="settings-row-title">题库规模</strong>
                        <span className="settings-row-hint">
                          {content.subjects.length} 个科目 · {content.kps.length} 个知识点 ·{' '}
                          {questions.length} 道题
                        </span>
                      </div>
                      <span className="settings-row-meta">内置题库</span>
                    </div>
                    <div className="settings-row settings-row--static">
                      <div className="settings-row-main">
                        <strong className="settings-row-title">内容说明</strong>
                        <span className="settings-row-hint">
                          知识体系为 AI 辅助整理，请以教材与课标为准；历年真题持续补充中。
                        </span>
                      </div>
                    </div>
                    <div className="settings-row settings-row--static">
                      <div className="settings-row-main">
                        <strong className="settings-row-title">版本信息</strong>
                        <span className="settings-row-hint">
                          离线优先 · 支持 wris.me 账号登录与多端进度同步
                        </span>
                      </div>
                      <span className="settings-row-meta">v0.9</span>
                    </div>
                    <a
                      href={GITHUB_REPO_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="settings-row settings-row--action settings-row--link"
                    >
                      <div className="settings-row-main">
                        <strong className="settings-row-title">GitHub 开源仓库</strong>
                        <span className="settings-row-hint">github.com/AugusMice/zhixing</span>
                      </div>
                      <Icon name="external-link" size={16} className="settings-row-icon" />
                    </a>
                  </div>
                </div>
              </section>
            </>
          )}
            </>
          )}
        </div>
      </div>

      <Sheet
        open={confirmReset}
        onClose={() => setConfirmReset(false)}
        title="清空学习记录？"
        centered
        footer={
          <div className="sheet-actions">
            <button
              type="button"
              className="obs-btn obs-btn--ghost"
              onClick={() => setConfirmReset(false)}
            >
              取消
            </button>
            <button
              type="button"
              className="btn btn--danger"
              onClick={() => {
                update(resetProgress);
                setConfirmReset(false);
                toast('学习记录已清空');
                navigate('/');
              }}
            >
              确认清空
            </button>
          </div>
        }
      >
        <p className="sheet-text">
          此操作将删除所有复习卡片、作答记录、错题本和学习统计，且无法恢复。自定义题目和偏好设置会保留。
        </p>
        <p className="sheet-text quiet">建议先点击「导出学习数据」做好备份。</p>
      </Sheet>
    </div>
  );
}
