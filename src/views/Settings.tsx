import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
import { dateKey, pct, relativeTime } from '../lib/format';
import { navigate } from '../lib/router';
import { Icon, type IconName } from '../components/Icon';
import { PageHeader, Ring, Sheet } from '../components/ui';
import { CompanionBar } from '../components/CompanionBar';
import { AudioWorkshop } from '../components/AudioWorkshop';
import { ThemeStudio } from '../components/ThemeStudio';
import type { Settings as SettingsType } from '../types';

type SettingsCategoryId = 'overview' | 'appearance' | 'audio' | 'study' | 'system';

const VALID_CATEGORIES = new Set<SettingsCategoryId>([
  'overview',
  'appearance',
  'audio',
  'study',
  'system',
]);

const CATEGORY_SHORT_LABEL: Record<SettingsCategoryId, string> = {
  overview: '总览',
  appearance: '外观',
  audio: '声学',
  study: '节奏',
  system: '调试与数据',
};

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
    id: 'theme',
    title: '主题明暗基调',
    hint: '自动时段、晨曦浅色或空夜深色切换',
    keywords: '主题 自动 晨曦 空夜 深色 浅色 暗黑 白天 护眼 theme dark light',
    category: 'appearance',
    focus: 'theme',
  },
  {
    id: 'fontSize',
    title: '全站字号大小',
    hint: '小 / 中 / 大三档阅读字号缩放',
    keywords: '字号 字体大小 小 中 大 阅读 fontsize',
    category: 'appearance',
    focus: 'fontSize',
  },
  {
    id: 'diy-surface',
    title: '页面底色与卡片层级',
    hint: '调整画布主底色、卡片底色、边框与层级区分度',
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
    hint: '精调正文、次级文字色与实时 WCAG 可读性检测',
    keywords: '文字 颜色 对比度 可读性 正文 text ink',
    category: 'appearance',
    sub: 'typography',
    focus: 'text',
  },
  {
    id: 'diy-fontStyle',
    title: '全站字体气质（无衬线 / 宋体 / 混排）',
    hint: '切换现代无衬线、文学衬线或题干混排典藏',
    keywords: '字体 衬线 宋体 无衬线 混排 排版 font',
    category: 'appearance',
    sub: 'typography',
    focus: 'fontStyle',
  },
  {
    id: 'diy-paperTone',
    title: '试卷与长文护眼纸面',
    hint: '真题阅读与古诗文区域的宣白/暖黄护眼底纸',
    keywords: '纸面 护眼纸 暖黄 宣白 试卷 古诗文 长文 paper',
    category: 'appearance',
    sub: 'typography',
    focus: 'paperTone',
  },
  {
    id: 'diy-accent',
    title: '强调色与主按钮配色',
    hint: '定制高亮强调色、焦点环与主操作按钮配色',
    keywords: '强调色 按钮 主色 高亮 accent button',
    category: 'appearance',
    sub: 'accent',
    focus: 'accent',
  },
  {
    id: 'diy-semantic',
    title: '学情状态色（正确 / 动摇 / 薄弱 / 精通）',
    hint: '自定义答对、预警、错题与星辰掌握状态色',
    keywords: '正确 错误 动摇 薄弱 精通 状态色 语义色 ok warn bad mastered',
    category: 'appearance',
    sub: 'semantic',
    focus: 'ok',
  },
  {
    id: 'diy-material',
    title: '磨砂玻璃、圆角与背景光晕',
    hint: '调整面板透明度、毛玻璃模糊、圆角与光晕强度',
    keywords: '磨砂 玻璃 模糊 透明 圆角 阴影 光晕 材质 hud blur glass radius',
    category: 'appearance',
    sub: 'material',
    focus: 'glassBlur',
  },
  {
    id: 'diy-library',
    title: '主题方案库与分享码',
    hint: '保存双轨自定义配色方案，或通过分享码/JSON 导入导出',
    keywords: '方案库 保存主题 分享码 导入主题 导出主题 预设 library',
    category: 'appearance',
    sub: 'library',
  },
  {
    id: 'workspaceMode',
    title: '星伴工作台模式',
    hint: '切换「常规测算」极简模式或「联合观测」全程陪跑',
    keywords: '星伴 陪伴 联合观测 常规测算 立绘 台词 workspace companion',
    category: 'audio',
    focus: 'workspaceMode',
  },
  {
    id: 'audioPack',
    title: '答题音效包与手感风格',
    hint: '在静谧、战术、FPS 手感组、中/外网梗与自定义间切换',
    keywords: '音效 声音 静谧 战术 手感 瓦罗兰特 cs2 网梗 热梗 抽象 audio pack',
    category: 'audio',
    focus: 'audioPack',
  },
  {
    id: 'muted',
    title: '全局音效静音开关',
    hint: '一键开启或静音刷题陪伴音效（试听仍可发声）',
    keywords: '静音 闭麦 声音开关 音效开关 mute',
    category: 'audio',
    focus: 'muted',
  },
  {
    id: 'audioFade',
    title: '音效渐入与渐出包络',
    hint: '柔和起音防贴脸，切题尾音平滑淡出',
    keywords: '渐入 渐出 淡入 淡出 包络 fade',
    category: 'audio',
    focus: 'audioFade',
  },
  {
    id: 'audioPool',
    title: '本地真音频工坊（上传 / .zxpack）',
    hint: '拖拽上传本地短音频至任意槽位，或导入导出音效包',
    keywords: '上传音频 本地音频 挂载 替换音效 zxpack 槽位 自定义音效',
    category: 'audio',
    focus: 'audioPool',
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
    hint: '记录每题作答用时并参与复习熟练度评分',
    keywords: '计时 时间 用时 专注 timer',
    category: 'study',
    focus: 'showTimer',
  },
  {
    id: 'autoNext',
    title: '答对自动下一题与等待秒数',
    hint: '即时反馈模式下答对后自动切题并可设停顿秒数',
    keywords: '自动切题 下一题 延迟 等待 秒数 autoNext',
    category: 'study',
    focus: 'autoNext',
  },
  {
    id: 'selectedSubjects',
    title: '选科筛选与抽题范围',
    hint: '限定双轨抽题与错题本中出现的备考科目',
    keywords: '选科 科目 物理 化学 政治 地理 筛选 范围 subjects',
    category: 'study',
    focus: 'selectedSubjects',
  },
  {
    id: 'favorites',
    title: '收藏练习',
    hint: '直接开启一组已加星标收藏题目的专项练习',
    keywords: '收藏 星标 收藏练习 favorite',
    category: 'study',
    focus: 'favorites',
  },
  {
    id: 'debugInspector',
    title: '实时调试悬浮窗（星站调试仪）',
    hint: '全站悬浮查看本页设置、点选元素改色、追踪音效触发（Alt+I）',
    keywords: '调试 悬浮窗 调试仪 debug inspector alt+i 点选 改色 音效追踪 定位',
    category: 'system',
    focus: 'debugInspector',
  },
  {
    id: 'debugShowMutedAudio',
    title: '记录静默与被跳过音效',
    hint: '在调试仪音效流水里保留静音或回退记录，便于排查没响原因',
    keywords: '静音日志 调试音效 排查 没响 muted audio log',
    category: 'system',
    focus: 'debugShowMutedAudio',
  },
  {
    id: 'portholeDebug',
    title: '舷窗渲染实验室',
    hint: '调试观测大厅天体 WebGL 着色器与视口参数',
    keywords: '舷窗 webgl 着色器 天体 渲染 实验室 porthole',
    category: 'system',
    focus: 'portholeDebug',
  },
  {
    id: 'accountSync',
    title: 'wris.me 账号与云端同步',
    hint: '登录账号以开启多设备自动合并同步与手动同步',
    keywords: '账号 登录 同步 云端 wris.me 多设备 sync',
    category: 'overview',
    focus: 'accountSync',
  },
  {
    id: 'dataBackup',
    title: '导出 / 导入 / 清空学习数据',
    hint: '本地 JSON 备份迁移或重置学习记录',
    keywords: '导出 导入 备份 json 清空 重置 数据 backup export import',
    category: 'system',
    focus: 'dataBackup',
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
              没有找到匹配的设置，试试「底色」「音效」「自动切题」或「调试」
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

  const [activeCategory, setActiveCategory] = useState<SettingsCategoryId>(() => {
    const tab = query?.get('tab') as SettingsCategoryId | null;
    if (tab && VALID_CATEGORIES.has(tab)) return tab;
    if (query?.get('slot')) return 'audio';
    if (query?.get('sub')) return 'appearance';
    return 'overview';
  });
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

  // v0.9: 星伴工作台与声学预设
  const workspaceMode = data.settings.workspaceMode ?? 'joint';
  const audioPack = data.settings.audioPack ?? 'quiet';
  const tactileStyle = data.settings.tactileStyle ?? 'valorant';
  const audioFadeIn = data.settings.audioFadeIn === true;
  const audioFadeOut = data.settings.audioFadeOut === true;
  const autoNextDelaySec = Math.max(0.5, Math.min(10, data.settings.autoNextDelaySec ?? 1));
  const muted = data.settings.muted === true;
  const previewSubjectId = data.settings.examSubjects?.[0] ?? content.subjects[0]?.id ?? null;

  // v1.0: 星站调试悬浮窗配置
  const debugInspector = data.settings.debugInspector === true;
  const debugShowMutedAudio = data.settings.debugShowMutedAudio !== false;

  const canonicalPack = normalizeAudioPack(audioPack);
  const audioPackLabel =
    AUDIO_PACK_LABEL_OVERRIDE[canonicalPack] ?? AUDIO_PACK_META[canonicalPack].label;
  const themeLabel =
    data.settings.theme === 'auto' ? '自动' : data.settings.theme === 'light' ? '晨曦' : '空夜';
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

  // Seamless URL query deep-link synchronization (for Debug Inspector & external jumps)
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
      clearSettingHighlight();
      setThemeFocus(null);
      setAudioFocus(null);
      setActiveCategory(category);
      if (window.scrollY > 180) {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    },
    [clearSettingHighlight],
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
        ? '已开启星站调试悬浮窗（按 Alt+I 可随时收起或展开）'
        : '已关闭星站调试悬浮窗',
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

  const navItems: {
    id: SettingsCategoryId;
    title: string;
    shortTitle: string;
    icon: IconName;
    status: string;
  }[] = [
    {
      id: 'overview',
      title: '总览与引导',
      shortTitle: '总览',
      icon: 'compass',
      status: account ? '快速导航 · 已同步' : '快速导航 · 账号与档案',
    },
    {
      id: 'appearance',
      title: '外观与主题',
      shortTitle: '外观',
      icon: 'palette',
      status: `${themeLabel} · ${customEnabled ? activePresetName ?? '已开 DIY' : '原生'}`,
    },
    {
      id: 'audio',
      title: '星伴与声学',
      shortTitle: '声学',
      icon: 'volume',
      status: `${workspaceMode === 'joint' ? '联合观测' : '常规测算'} · ${muted ? '已静音' : audioPackLabel}`,
    },
    {
      id: 'study',
      title: '学习节奏',
      shortTitle: '节奏',
      icon: 'target',
      status: `新题 ${data.settings.dailyNew} · 复习 ${data.settings.dailyReview}`,
    },
    {
      id: 'system',
      title: '调试与数据',
      shortTitle: '调试与数据',
      icon: 'sliders',
      status: debugInspector ? '调试仪已开' : '备份与关于',
    },
  ];

  const searchPlaceholder = '搜索设置：底色、护眼、音效、自动切题、调试悬浮窗…';

  return (
    <div className="obs-view settings-view settings-view--guided" ref={containerRef}>
      <PageHeader title="设置中心" subtitle="外观、声学、学习节奏与实时调试工作台" />

      {/* Mobile Search + Scrollable Category Pill Rail (< 880px) */}
      <div className="settings-mobile-bar">
        <SettingsSearchBox
          value={searchQuery}
          onChange={setSearchQuery}
          results={searchResults}
          onSelect={handleSelectSearchItem}
          placeholder={searchPlaceholder}
        />
        <nav
          className="settings-mobile-nav"
          aria-label="设置分类"
          data-no-swipe="true"
        >
          {navItems.map((item) => {
            const isActive = activeCategory === item.id;
            return (
              <button
                key={item.id}
                type="button"
                className={`settings-mobile-pill${isActive ? ' is-active' : ''}`}
                aria-current={isActive ? 'page' : undefined}
                onClick={() => selectCategory(item.id)}
              >
                <Icon name={item.icon} size={14} />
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
            placeholder="搜索底色、音效、自动切题…"
          />

          <nav className="settings-nav-list">
            {navItems.map((item) => {
              const isActive = activeCategory === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  className={`settings-nav-btn${isActive ? ' is-active' : ''}`}
                  aria-current={isActive ? 'page' : undefined}
                  onClick={() => selectCategory(item.id)}
                >
                  <span className="settings-nav-icon" aria-hidden="true">
                    <Icon name={item.icon} size={16} />
                  </span>
                  <span className="settings-nav-copy">
                    <strong className="settings-nav-title">{item.title}</strong>
                    <span className="settings-nav-sub">{item.status}</span>
                  </span>
                </button>
              );
            })}
          </nav>

          {/* Compact Quick-Switch Footer: Floating Debug Inspector */}
          <div className="settings-rail-footer">
            <div className={`settings-rail-debug${debugInspector ? ' is-active' : ''}`}>
              <div className="settings-rail-debug-info">
                <span className="settings-rail-debug-icon" aria-hidden="true">
                  <Icon name="bug" size={14} />
                </span>
                <div className="settings-rail-debug-copy">
                  <strong>星站调试悬浮窗</strong>
                  <span>{debugInspector ? '全站已悬浮 · Alt+I' : '实时改色与音效追踪'}</span>
                </div>
              </div>
              <button
                type="button"
                className={`switch switch--sm ${debugInspector ? 'is-on' : ''}`}
                role="switch"
                aria-checked={debugInspector}
                aria-label="快捷开关星站调试悬浮窗"
                onClick={() => toggleDebugInspector(!debugInspector)}
              >
                <i />
              </button>
            </div>
          </div>
        </aside>

        {/* Right Focused Content Stage */}
        <div className="settings-stage" key={activeCategory}>
          {/* ==================== CATEGORY 1: OVERVIEW ==================== */}
          {activeCategory === 'overview' && (
            <>
              <section className="obs-section settings-guide-section">
                <div className="obs-section-head">
                  <div>
                    <span className="obs-section-code">QUICK START</span>
                    <h2>从这里开始 · 常用配置引导</h2>
                  </div>
                  <span className="settings-stage-pill">按需进入工作台</span>
                </div>

                <div className="settings-guide-grid">
                  {/* Card 1: Appearance */}
                  <button
                    type="button"
                    className="settings-guide-card"
                    onClick={() => selectCategory('appearance')}
                  >
                    <div className="settings-guide-top">
                      <span className="settings-guide-icon" aria-hidden="true">
                        <Icon name="palette" size={18} />
                      </span>
                      <span className={`settings-guide-badge${customEnabled ? ' is-accent' : ''}`}>
                        {themeLabel} · {customEnabled ? activePresetName ?? 'DIY 已开' : '原生'}
                      </span>
                    </div>
                    <h3 className="settings-guide-title">界面配色与护眼主题</h3>
                    <p className="settings-guide-desc">
                      调底色、卡片层级区分度、护眼预设与字体，实时预览明暗双轨。
                    </p>
                    <span className="settings-guide-cta">
                      <span>配置外观与主题</span>
                      <Icon name="chevron-right" size={14} />
                    </span>
                  </button>

                  {/* Card 2: Audio & Companion */}
                  <button
                    type="button"
                    className="settings-guide-card"
                    onClick={() => selectCategory('audio')}
                  >
                    <div className="settings-guide-top">
                      <span className="settings-guide-icon" aria-hidden="true">
                        <Icon name="volume" size={18} />
                      </span>
                      <span className={`settings-guide-badge${!muted ? ' is-accent' : ''}`}>
                        {muted ? '已静音' : audioPackLabel} ·{' '}
                        {workspaceMode === 'joint' ? '联合观测' : '常规测算'}
                      </span>
                    </div>
                    <h3 className="settings-guide-title">答题音效与星伴陪跑</h3>
                    <p className="settings-guide-desc">
                      切换静谧/手感/网梗音色，或挂载本地短音频，实时预览星伴栏。
                    </p>
                    <span className="settings-guide-cta">
                      <span>进入声学工坊</span>
                      <Icon name="chevron-right" size={14} />
                    </span>
                  </button>

                  {/* Card 3: Study Rhythm */}
                  <button
                    type="button"
                    className="settings-guide-card"
                    onClick={() => selectCategory('study')}
                  >
                    <div className="settings-guide-top">
                      <span className="settings-guide-icon" aria-hidden="true">
                        <Icon name="target" size={18} />
                      </span>
                      <span className="settings-guide-badge">
                        新题 {data.settings.dailyNew} · 复习 {data.settings.dailyReview}
                        {selectedSubjectsCount > 0 ? ` · ${selectedSubjectsCount} 科` : ''}
                      </span>
                    </div>
                    <h3 className="settings-guide-title">每日题量与选科范围</h3>
                    <p className="settings-guide-desc">
                      设定每日刷题上限、自动切题等待与选科过滤，稳步推进记忆曲线。
                    </p>
                    <span className="settings-guide-cta">
                      <span>调整学习节奏</span>
                      <Icon name="chevron-right" size={14} />
                    </span>
                  </button>

                  {/* Card 4: Floating Debug Inspector (Inline Switch) */}
                  <div
                    className={`settings-guide-card settings-guide-card--debug${
                      debugInspector ? ' is-active' : ''
                    }`}
                  >
                    <div className="settings-guide-top">
                      <span className="settings-guide-icon settings-guide-icon--debug" aria-hidden="true">
                        <Icon name="bug" size={18} />
                      </span>
                      <div className="settings-guide-debug-ctrl">
                        <span className={`settings-guide-badge${debugInspector ? ' is-live' : ''}`}>
                          {debugInspector ? '悬浮运行中' : '未开启'}
                        </span>
                        <button
                          type="button"
                          className={`switch switch--sm ${debugInspector ? 'is-on' : ''}`}
                          role="switch"
                          aria-checked={debugInspector}
                          aria-label="开启实时调试悬浮窗（星站调试仪）"
                          onClick={() => toggleDebugInspector(!debugInspector)}
                        >
                          <i />
                        </button>
                      </div>
                    </div>
                    <h3 className="settings-guide-title">实时调试悬浮窗（星站调试仪）</h3>
                    <p className="settings-guide-desc">
                      开启后在全站任意页面悬浮，可查看本页可改设置、点选元素实时改色、追踪每次触发的音效并一键定位修改（快捷键 Alt+I）。
                    </p>
                    <div className="settings-guide-debug-foot">
                      <span className="settings-kbd">Alt + I</span>
                      <button
                        type="button"
                        className="settings-guide-link"
                        onClick={() => {
                          setActiveCategory('system');
                          triggerSettingJump('debugInspector');
                        }}
                      >
                        <span>详细选项</span>
                        <Icon name="chevron-right" size={13} />
                      </button>
                    </div>
                  </div>
                </div>
              </section>

              {/* Account & Cloud Sync */}
              <section className="obs-section" data-setting-id="accountSync">
                <div className="obs-section-head">
                  <div>
                    <span className="obs-section-code">SYNC</span>
                    <h2>账号与云端同步</h2>
                  </div>
                </div>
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
                            ? '已通过 wris.me 账号登录'
                            : '登录 wris.me 账号以开启多设备云端自动同步。'}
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
                          <strong className="settings-row-title">云端同步</strong>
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

              {/* Civilization Archive + Favorite Practice Quick Entry */}
              <section className="obs-section">
                <div className="obs-section-head">
                  <div>
                    <span className="obs-section-code">ARCHIVE</span>
                    <h2>求知文明档案</h2>
                  </div>
                </div>
                <div className="obs-panel settings-civ-panel">
                  <div className="settings-civ-body">
                    <div className="settings-civ-head">
                      <div className="settings-civ-ring">
                        <Ring
                          value={civ.levelNeed === 0 ? 0 : civ.levelInto / civ.levelNeed}
                          size={84}
                          stroke={6}
                          label={`Lv.${civ.level}`}
                          sub={`${civ.levelInto}/${civ.levelNeed}`}
                          color="var(--obs-brass)"
                        />
                      </div>
                      <div className="settings-civ-info">
                        <span className="settings-civ-kicker">
                          CIVILIZATION ARCHIVE · T{civ.techTier}
                        </span>
                        <h3 className="settings-civ-title">求知文明</h3>
                        <p className="settings-civ-sub">
                          累计 {civ.totalAnswered} 次作答 · 正确率 {pct(civ.accuracy)}
                        </p>
                        <div className="settings-civ-pills">
                          <span className="settings-civ-pill">
                            <Icon name="star" size={12} /> 点亮 {civ.litSystems}/{civ.totalSystems}
                          </span>
                          <span className="settings-civ-pill">
                            <Icon name="sparkles" size={12} /> 舰队战力 {civ.fleetPower}
                          </span>
                          <span className="settings-civ-pill">
                            <Icon name="target" size={12} /> 科技 T{civ.techTier}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                  <div className="settings-archive-action">
                    <button
                      type="button"
                      className="settings-row settings-row--action"
                      disabled={data.favorites.length === 0}
                      onClick={handleStartFavorites}
                    >
                      <div className="settings-row-main">
                        <strong className="settings-row-title">收藏练习</strong>
                        <span className="settings-row-hint">
                          {data.favorites.length > 0
                            ? `${data.favorites.length} 道收藏，立刻开练一组 ${Math.min(10, data.favorites.length)} 题`
                            : '在科目题库里点星标即可收藏'}
                        </span>
                      </div>
                      <Icon name="star" className="settings-row-icon settings-row-icon--accent" />
                    </button>
                  </div>
                  <div className="obs-console-foot">
                    <span className="obs-whisper-dot" />
                    <p className="obs-whisper">
                      文明等级来自学习经验；之后接入游戏系统时，这份档案会直接变成你的势力初始状态。
                    </p>
                  </div>
                </div>
              </section>
            </>
          )}

          {/* ==================== CATEGORY 2: APPEARANCE ==================== */}
          {activeCategory === 'appearance' && (
            <>
              <header className="settings-stage-head">
                <span className="obs-section-code">APPEARANCE</span>
                <h2>外观与主题</h2>
                <p>
                  调整明暗基调、全站字号，或在下方 DIY 工坊中自由定制每一层色彩与磨砂材质。
                </p>
              </header>

              <div className="obs-panel">
                <div className="obs-table">
                  <Segmented
                    settingId="theme"
                    label="主题"
                    hint="自动模式按时间切换：06:00–18:00 为白天晨曦，18:00–06:00 为夜间空夜"
                    value={data.settings.theme}
                    options={[
                      { value: 'auto', label: '自动' },
                      { value: 'light', label: '晨曦' },
                      { value: 'dark', label: '空夜' },
                    ]}
                    onChange={(theme) => patch({ theme })}
                  />
                  <Segmented
                    settingId="fontSize"
                    label="字号"
                    hint="控制全站正文、题干与选项的舒适阅读字号"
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
            </>
          )}

          {/* ==================== CATEGORY 3: AUDIO & COMPANION ==================== */}
          {activeCategory === 'audio' && (
            <>
              <header className="settings-stage-head">
                <span className="obs-section-code">COMPANION & AUDIO</span>
                <h2>星伴与声学</h2>
                <p>
                  配置星伴工作台陪跑形式，试听并自定义每一次答对、连杀与错题反馈的声学体验。
                </p>
              </header>

              <div className="obs-panel settings-companion-panel">
                <div className="obs-table">
                  <Segmented
                    settingId="workspaceMode"
                    label="工作台模式"
                    hint="常规测算：安静低干扰，只留一个小徽章；联合观测：星伴立绘、台词与连击全程陪跑"
                    value={workspaceMode}
                    options={[
                      { value: 'routine', label: '常规测算' },
                      { value: 'joint', label: '联合观测' },
                    ]}
                    onChange={(nextMode) => patch({ workspaceMode: nextMode })}
                  />
                </div>
                <div className="companion-preview">
                  <CompanionBar
                    subjectId={previewSubjectId}
                    activeCrewId={data.settings.activeCrewId}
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
                    预览：刷题页顶部通讯栏的真实形态，随上面的模式与下方音效包即时变化。
                  </p>
                </div>
              </div>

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
            </>
          )}

          {/* ==================== CATEGORY 4: STUDY RHYTHM ==================== */}
          {activeCategory === 'study' && (
            <>
              <header className="settings-stage-head">
                <span className="obs-section-code">STUDY RHYTHM</span>
                <h2>学习节奏与选科</h2>
                <p>掌控每日新题与复习上限、自动切题停顿以及你的选科抽题范围。</p>
              </header>

              <section className="obs-section">
                <div className="obs-section-head">
                  <div>
                    <span className="obs-section-code">PACING</span>
                    <h2>题量与答题节拍</h2>
                  </div>
                </div>
                <div className="obs-panel">
                  <div className="obs-table">
                    <Stepper
                      settingId="dailyNew"
                      label="每日新题"
                      hint="没做过的题，最多安排这么多"
                      value={data.settings.dailyNew}
                      min={5}
                      max={50}
                      step={5}
                      onChange={(dailyNew) => patch({ dailyNew })}
                    />
                    <Stepper
                      settingId="dailyReview"
                      label="每日复习"
                      hint="到期卡片的复习上限"
                      value={data.settings.dailyReview}
                      min={10}
                      max={120}
                      step={10}
                      onChange={(dailyReview) => patch({ dailyReview })}
                    />
                    <Toggle
                      settingId="showTimer"
                      label="答题计时"
                      hint="记录每题用时，影响复习评分"
                      value={data.settings.showTimer}
                      onChange={(showTimer) => patch({ showTimer })}
                    />
                    <Toggle
                      settingId="autoNext"
                      label="答对自动下一题"
                      hint={`仅即时反馈模式，答对后 ${autoNextDelaySec.toFixed(1)} 秒自动切下一题`}
                      value={data.settings.autoNext}
                      onChange={(autoNext) => patch({ autoNext })}
                    />
                    <Stepper
                      settingId="autoNextDelaySec"
                      label="自动切题等待"
                      hint={
                        data.settings.autoNext
                          ? '可留足时间看清解析与听完答对音效（0.5 ~ 10 秒，步进 0.5 秒）'
                          : '开启「答对自动下一题」后生效，可提前调好等待秒数'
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

              <section className="obs-section">
                <div className="obs-section-head">
                  <div>
                    <span className="obs-section-code">SUBJECTS & FAVORITES</span>
                    <h2>选科筛选与收藏练习</h2>
                  </div>
                </div>
                <div className="obs-panel">
                  <div className="obs-table">
                    <Toggle
                      settingId="selectedSubjects"
                      label="启用选科筛选"
                      hint="开启后仅在已选科目中抽题与复习"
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
                        hint="多选：在双轨抽题与错题本中仅显示这些科目的题"
                        value={data.settings.selectedSubjects!}
                        options={content.subjects.map((s) => ({
                          value: s.id,
                          label: s.name,
                          color: s.color,
                        }))}
                        onChange={(vals) => patch({ selectedSubjects: vals })}
                      />
                    ) : null}
                    <button
                      type="button"
                      data-setting-id="favorites"
                      className="settings-row settings-row--action"
                      disabled={data.favorites.length === 0}
                      onClick={handleStartFavorites}
                    >
                      <div className="settings-row-main">
                        <strong className="settings-row-title">收藏练习</strong>
                        <span className="settings-row-hint">
                          {data.favorites.length > 0
                            ? `${data.favorites.length} 道收藏，练一组 ${Math.min(10, data.favorites.length)} 题`
                            : '在科目题库里点星标即可收藏'}
                        </span>
                      </div>
                      <Icon name="star" className="settings-row-icon settings-row-icon--accent" />
                    </button>
                  </div>
                </div>
              </section>
            </>
          )}

          {/* ==================== CATEGORY 5: SYSTEM & DEBUG ==================== */}
          {activeCategory === 'system' && (
            <>
              <header className="settings-stage-head">
                <span className="obs-section-code">SYSTEM & DEBUG</span>
                <h2>调试仪、数据与关于</h2>
                <p>管理全站实时调试悬浮窗、进度备份迁移，以及查看题库与系统信息。</p>
              </header>

              {/* Debug Inspector Dedicated Panel */}
              <section className="obs-section">
                <div className="obs-section-head">
                  <div>
                    <span className="obs-section-code">DEBUG INSPECTOR</span>
                    <h2>星站调试悬浮窗</h2>
                  </div>
                  <span className={`settings-stage-pill${debugInspector ? ' is-live' : ''}`}>
                    {debugInspector ? '运行中 · Alt+I' : '快捷键 Alt+I'}
                  </span>
                </div>
                <div className="obs-panel">
                  <div className="obs-table">
                    <Toggle
                      settingId="debugInspector"
                      label="开启全站调试悬浮窗"
                      hint="在任意界面悬浮查看本页可改设置、点选元素查配色、追踪音效触发；快捷键 Alt+I 随时收起/展开"
                      value={debugInspector}
                      onChange={toggleDebugInspector}
                    />
                    <Toggle
                      settingId="debugShowMutedAudio"
                      label="记录静默与被跳过音效"
                      hint="在音效追踪流水里保留静音或回退合成记录，便于排查为何没响"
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
                        <strong className="settings-row-title">舷窗渲染实验室</strong>
                        <span className="settings-row-hint">
                          调试观测大厅天体着色器与视口参数
                        </span>
                      </div>
                      <Icon name="chevron-right" className="settings-row-icon" />
                    </button>
                  </div>
                </div>
              </section>

              {/* Data Backup & Reset */}
              <section className="obs-section" data-setting-id="dataBackup">
                <div className="obs-section-head">
                  <div>
                    <span className="obs-section-code">DATA</span>
                    <h2>数据备份与重置</h2>
                  </div>
                </div>
                <div className="obs-panel">
                  <div className="obs-table">
                    <button
                      type="button"
                      className="settings-row settings-row--action"
                      onClick={doExport}
                    >
                      <div className="settings-row-main">
                        <strong className="settings-row-title">导出进度</strong>
                        <span className="settings-row-hint">下载一个 JSON 备份文件</span>
                      </div>
                      <Icon name="download" className="settings-row-icon" />
                    </button>
                    <button
                      type="button"
                      className="settings-row settings-row--action"
                      onClick={() => fileRef.current?.click()}
                    >
                      <div className="settings-row-main">
                        <strong className="settings-row-title">导入进度</strong>
                        <span className="settings-row-hint">会覆盖当前设备上的记录</span>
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
                        <span className="settings-row-hint">保留自定义题目与设置</span>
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

              {/* About ZHISTAR */}
              <section className="obs-section">
                <div className="obs-section-head">
                  <div>
                    <span className="obs-section-code">ABOUT</span>
                    <h2>关于知星</h2>
                  </div>
                </div>
                <div className="obs-panel">
                  <div className="obs-table">
                    <div className="settings-row settings-row--static">
                      <div className="settings-row-main">
                        <strong className="settings-row-title">题库内容</strong>
                        <span className="settings-row-hint">
                          {content.subjects.length} 个科目 · {content.kps.length} 个知识点 ·{' '}
                          {questions.length} 道题
                        </span>
                      </div>
                      <span className="settings-row-meta">内置</span>
                    </div>
                    <div className="settings-row settings-row--static">
                      <div className="settings-row-main">
                        <strong className="settings-row-title">内容校对</strong>
                        <span className="settings-row-hint">
                          知识体系为 AI 辅助整理，请以教材与课标为准；真题来源待逐步补齐。
                        </span>
                      </div>
                    </div>
                    <div className="settings-row settings-row--static">
                      <div className="settings-row-main">
                        <strong className="settings-row-title">游戏系统</strong>
                        <span className="settings-row-hint">
                          尚未接入；学习数据与文明档案已按接口预留
                        </span>
                      </div>
                      <span className="badge tone-muted">施工中</span>
                    </div>
                    <div className="settings-row settings-row--static">
                      <div className="settings-row-main">
                        <strong className="settings-row-title">知星</strong>
                        <span className="settings-row-hint">
                          离线优先 · wris.me 账号登录 · 学习进度与真题记录云端同步
                        </span>
                      </div>
                      <span className="settings-row-meta">v0.8</span>
                    </div>
                  </div>
                </div>
              </section>

              <div className="obs-console-foot settings-foot-whisper">
                <span className="obs-whisper-dot" />
                <p className="obs-whisper">
                  把不会的题做对两次，它就会从错题本毕业；让薄弱的知识点亮起来，星图会记住你走过的路。
                </p>
              </div>
            </>
          )}
        </div>
      </div>

      <Sheet
        open={confirmReset}
        onClose={() => setConfirmReset(false)}
        title="清空学习记录？"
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
          这会删除所有复习卡片、作答记录、错题本和统计数据，且无法恢复。自定义题目和设置会保留。
        </p>
        <p className="sheet-text quiet">建议先导出进度备份。</p>
      </Sheet>
    </div>
  );
}
