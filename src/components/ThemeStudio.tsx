import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Icon, type IconName } from './Icon';
import { dateKey, relativeTime } from '../lib/format';
import {
  THEME_PRESETS,
  DEFAULT_DARK_TOKENS,
  DEFAULT_LIGHT_TOKENS,
  DEFAULT_CUSTOM_THEME,
  normalizeCustomTheme,
  isValidHexColor,
  normalizeHexColor,
  contrastRatio,
  wcagGrade,
  surfaceSeparationInfo,
  pickReadableInk,
  applySeparationPreset,
  generateHarmoniousModeTokens,
  encodeThemeShareCode,
  decodeThemeShareCode,
} from '../lib/themeStudio';
import type {
  CustomThemeSettings,
  CustomThemeSlot,
  ThemeFontStyle,
  ThemeModeTokens,
  ThemePaperTone,
} from '../types';

export interface ThemeStudioProps {
  themeSetting: 'dark' | 'light' | 'auto';
  resolvedTheme: 'dark' | 'light';
  value?: CustomThemeSettings;
  onChange: (next: CustomThemeSettings) => void;
  onSwitchThemeMode: (mode: 'dark' | 'light' | 'auto') => void;
  onToast: (message: string) => void;
  focusTab?: string;
  focusToken?: string;
  focusNonce?: number;
}

type StudioTabId = 'surface' | 'typography' | 'accent' | 'semantic' | 'material' | 'library';
type WarmthTone = 'cool' | 'neutral' | 'warm';

const VALID_STUDIO_TABS = new Set<StudioTabId>([
  'surface',
  'typography',
  'accent',
  'semantic',
  'material',
  'library',
]);

const TOKEN_TO_TAB: Record<string, StudioTabId> = {
  bg: 'surface',
  bgSoft: 'surface',
  surface: 'surface',
  surfaceElevated: 'surface',
  border: 'surface',
  text: 'typography',
  text2: 'typography',
  text3: 'typography',
  fontStyle: 'typography',
  paperTone: 'typography',
  accent: 'accent',
  accent2: 'accent',
  btnPrimaryBg: 'accent',
  btnPrimaryInk: 'accent',
  ok: 'semantic',
  warn: 'semantic',
  bad: 'semantic',
  mastered: 'semantic',
  untouched: 'semantic',
  surfaceAlpha: 'material',
  glassBlur: 'material',
  borderStrength: 'material',
  shadowStrength: 'material',
  radiusScale: 'material',
  followSceneAura: 'material',
  auraIntensity: 'material',
  auraColor1: 'material',
  auraColor2: 'material',
  applyToHomeHud: 'material',
};

function escapeAttrValue(value: string): string {
  return value.replace(/["\\]/g, '\\$&');
}

const MAX_SLOTS = 12;

const SERIF_STACK =
  "'Songti SC', 'Noto Serif SC', 'Source Han Serif SC', 'STSong', 'SimSun', Georgia, serif";
const SANS_STACK = "var(--font-sans, -apple-system, BlinkMacSystemFont, 'PingFang SC', sans-serif)";

const STUDIO_TABS: { id: StudioTabId; label: string; icon: IconName }[] = [
  { id: 'surface', label: '底色与层级', icon: 'layers' },
  { id: 'typography', label: '文字与排版', icon: 'type' },
  { id: 'accent', label: '强调与按钮', icon: 'sparkles' },
  { id: 'semantic', label: '学情状态色', icon: 'target' },
  { id: 'material', label: '材质与氛围', icon: 'sliders' },
  { id: 'library', label: '我的方案库', icon: 'palette' },
];

const FONT_STYLE_OPTIONS: {
  value: ThemeFontStyle;
  title: string;
  desc: string;
  specimen: string;
  specimenStyle: CSSProperties;
}[] = [
  {
    value: 'sans',
    title: '现代无衬线',
    desc: '干净精密的观测站默认排版，数字与界面高度清晰',
    specimen: 'Aa 知识为星',
    specimenStyle: { fontFamily: SANS_STACK },
  },
  {
    value: 'serif',
    title: '文学衬线',
    desc: '书卷护眼宋体气质，长时间刷题与阅读更沉静',
    specimen: 'Aa 知识为星',
    specimenStyle: { fontFamily: SERIF_STACK },
  },
  {
    value: 'editorial',
    title: '混排典藏',
    desc: '界面控件无衬线 + 题干、讲义与古诗文衬线精排',
    specimen: 'UI · 题干精排',
    specimenStyle: { fontFamily: SERIF_STACK, letterSpacing: '0.02em' },
  },
];

const PAPER_TONE_OPTIONS: {
  value: ThemePaperTone;
  label: string;
  swatch: string;
}[] = [
  { value: 'auto', label: '跟随主题', swatch: 'linear-gradient(135deg, #1b2130 50%, #f8f7f3 50%)' },
  { value: 'ivory', label: '洁净宣白', swatch: '#fbfaf6' },
  { value: 'warm', label: '暖黄护眼纸', swatch: '#f3ebd8' },
  { value: 'dark', label: '暗夜低眩光', swatch: '#171b25' },
];

const DARK_SWATCHES: Record<string, string[]> = {
  bg: ['#090c12', '#0e1117', '#120f0c', '#0d1412', '#080a0f'],
  bgSoft: ['#0d111a', '#151a23', '#1b1612', '#131d19', '#12151e'],
  surface: ['#131824', '#212734', '#2d261f', '#1c2a24', '#1f2330'],
  surfaceElevated: ['#1a2030', '#2a3142', '#383027', '#24352e', '#282d3d'],
  border: ['#e2e8f0', '#cbd5e1', '#ede2d0', '#d1e5dc', '#94a3b8'],
  text: ['#eff1f5', '#f5efe6', '#edf4f0', '#ffffff', '#e2e8f0'],
  text2: ['#b6bfcc', '#cbbda9', '#b5c9bf', '#cbd5e1', '#a5b0c2'],
  text3: ['#808b9e', '#9a8b77', '#7f968b', '#94a3b8', '#707d94'],
  accent: ['#c4b79e', '#7fb8ff', '#deb476', '#72bfa0', '#b695f8'],
  accent2: ['#a89d88', '#9fb4cf', '#c29268', '#8ab8a8', '#8f9ee0'],
  btnPrimaryBg: ['#f0efe9', '#e2e8f0', '#f3e8d6', '#d9efe4', '#c4b79e'],
  btnPrimaryInk: ['#10141d', '#1c1611', '#0d1a14', '#f7f8fa', '#1e293b'],
  ok: ['#6eb89a', '#5ec99b', '#78be93', '#4fd6a4', '#63c78d'],
  warn: ['#d4ad75', '#e0b164', '#eab366', '#d8a65a', '#e2be76'],
  bad: ['#d4828b', '#e07a88', '#df857e', '#ef798a', '#d97777'],
  mastered: ['#9e95cc', '#a89ee0', '#b59fd6', '#95b2e8', '#c39be8'],
  untouched: ['#626e82', '#707d94', '#807465', '#6c8077', '#6b7280'],
  auraColor1: ['#7fb8ff', '#d9a86c', '#74c2a3', '#b695f8', '#e59a84'],
  auraColor2: ['#6ca6c6', '#b38b67', '#6aa3ad', '#7c98e0', '#c496a8'],
};

const LIGHT_SWATCHES: Record<string, string[]> = {
  bg: ['#f4f4f0', '#e3e7ee', '#e6dcc9', '#dfe7e2', '#eceef2'],
  bgSoft: ['#eaeae4', '#d7dde6', '#dbd0ba', '#d2ddd7', '#e1e4ea'],
  surface: ['#ffffff', '#fcfcfb', '#faf6ed', '#f7fbf8', '#f9f9fb'],
  surfaceElevated: ['#fcfcfa', '#ffffff', '#fffdf7', '#fbfdfb', '#f5f7fa'],
  border: ['#0f172a', '#172033', '#332518', '#172a22', '#334155'],
  text: ['#141821', '#1b2230', '#221b14', '#16241d', '#0f172a'],
  text2: ['#3b4454', '#475569', '#524536', '#3d5247', '#4a5568'],
  text3: ['#5f687a', '#64748b', '#726352', '#5f7368', '#6b7280'],
  accent: ['#5e5648', '#3b6399', '#7d5628', '#2f6f57', '#644d96'],
  accent2: ['#3f506b', '#5c5346', '#6e4e3d', '#496e6b', '#4d658d'],
  btnPrimaryBg: ['#1c212c', '#1b2230', '#2c2218', '#1b3127', '#334155'],
  btnPrimaryInk: ['#f9fafb', '#fbf7ef', '#f5fbf7', '#ffffff', '#10141d'],
  ok: ['#2f7d60', '#287a5b', '#317552', '#1f7a5a', '#2b7a4b'],
  warn: ['#9a6d2e', '#996a26', '#99641f', '#a16820', '#966b28'],
  bad: ['#b04c5a', '#b44454', '#ae4944', '#bc4558', '#a84452'],
  mastered: ['#5e5299', '#5c4f9c', '#6a5294', '#4d5fa3', '#714d9c'],
  untouched: ['#7e889b', '#778396', '#8b7e6d', '#73857c', '#7c8594'],
  auraColor1: ['#749ed4', '#d4b383', '#7fb59d', '#9e86d4', '#d49aa6'],
  auraColor2: ['#88b0ba', '#bfa486', '#86aeb3', '#849ece', '#cca897'],
};

function hexToRgba(hex: string, alpha: number): string {
  const safe = normalizeHexColor(hex, '#141821');
  const r = parseInt(safe.slice(1, 3), 16);
  const g = parseInt(safe.slice(3, 5), 16);
  const b = parseInt(safe.slice(5, 7), 16);
  const a = Math.max(0, Math.min(1, alpha));
  return `rgba(${r}, ${g}, ${b}, ${a.toFixed(3)})`;
}

function getContrastTone(ok: boolean, ratio: number): 'ok' | 'warn' | 'bad' {
  if (ok) return 'ok';
  if (ratio >= 3) return 'warn';
  return 'bad';
}

function getSepTone(level: 'flat' | 'soft' | 'clear' | 'crisp'): 'ok' | 'warn' | 'bad' {
  if (level === 'crisp' || level === 'clear') return 'ok';
  if (level === 'soft') return 'warn';
  return 'bad';
}

function copyTextFallback(text: string): boolean {
  try {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand('copy');
    area.remove();
    return ok;
  } catch {
    return false;
  }
}

/* ============================================================================
   Precision Color Control Row
   ============================================================================ */

function ColorControl({
  tokenKey,
  highlighted,
  label,
  hint,
  value,
  defaultValue,
  swatches,
  badge,
  extraAction,
  onChange,
}: {
  tokenKey?: string;
  highlighted?: boolean;
  label: string;
  hint: string;
  value: string;
  defaultValue: string;
  swatches: string[];
  badge?: ReactNode;
  extraAction?: ReactNode;
  onChange: (hex: string) => void;
}) {
  const [draft, setDraft] = useState(value.toUpperCase());
  const [invalid, setInvalid] = useState(false);

  useEffect(() => {
    setDraft(value.toUpperCase());
    setInvalid(false);
  }, [value]);

  const isDefault = value.toLowerCase() === defaultValue.toLowerCase();

  const handleHexInput = (raw: string) => {
    const cleaned = raw.trim();
    const next = cleaned.startsWith('#') || cleaned === '' ? cleaned : `#${cleaned}`;
    setDraft(next.toUpperCase());
    if (/^#[0-9a-fA-F]{6}$/.test(next)) {
      setInvalid(false);
      onChange(next.toLowerCase());
    } else {
      setInvalid(next.length > 0 && !/^#[0-9a-fA-F]{0,6}$/.test(next));
    }
  };

  const handleHexBlur = () => {
    const candidate = draft.trim().startsWith('#') ? draft.trim() : `#${draft.trim()}`;
    if (isValidHexColor(candidate)) {
      const normalized = normalizeHexColor(candidate, value);
      onChange(normalized);
      setDraft(normalized.toUpperCase());
      setInvalid(false);
    } else {
      setDraft(value.toUpperCase());
      setInvalid(false);
    }
  };

  return (
    <div
      className={`ts-color-row${highlighted ? ' is-jump-highlight' : ''}`}
      data-theme-token={tokenKey}
    >
      <div className="ts-color-info">
        <div className="ts-color-head">
          <span className="ts-color-label">{label}</span>
          {badge}
          {extraAction}
        </div>
        <span className="ts-color-hint">{hint}</span>
      </div>

      <div className="ts-color-controls">
        <div className="ts-micro-swatches" aria-label={`${label}快捷色板`}>
          {swatches.map((hex) => (
            <button
              key={hex}
              type="button"
              className={`ts-micro-swatch${hex.toLowerCase() === value.toLowerCase() ? ' is-selected' : ''}`}
              style={{ backgroundColor: hex }}
              title={hex.toUpperCase()}
              aria-label={`选择 ${hex.toUpperCase()}`}
              onClick={() => onChange(hex.toLowerCase())}
            />
          ))}
        </div>

        <label
          className="ts-color-well"
          style={{ backgroundColor: value }}
          title={`拾取${label}`}
        >
          <input
            type="color"
            value={normalizeHexColor(value, defaultValue)}
            aria-label={`拾取${label}`}
            onChange={(e) => onChange(e.target.value.toLowerCase())}
          />
        </label>

        <input
          type="text"
          className={`ts-hex-input${invalid ? ' is-invalid' : ''}`}
          value={draft}
          maxLength={7}
          spellCheck={false}
          aria-label={`${label} HEX 色值`}
          onChange={(e) => handleHexInput(e.target.value)}
          onBlur={handleHexBlur}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              handleHexBlur();
              (e.target as HTMLInputElement).blur();
            }
          }}
        />

        <button
          type="button"
          className="ts-reset-dot-btn"
          title={isDefault ? '已是默认值' : `重置${label}`}
          aria-label={`重置${label}`}
          disabled={isDefault}
          onClick={() => onChange(defaultValue)}
        >
          <Icon name="refresh" size={13} />
        </button>
      </div>
    </div>
  );
}

/* ============================================================================
   Precision Slider Control Row
   ============================================================================ */

function SliderControl({
  tokenKey,
  highlighted,
  label,
  hint,
  value,
  defaultValue,
  min,
  max,
  step,
  format,
  minLabel,
  maxLabel,
  compact,
  onChange,
}: {
  tokenKey?: string;
  highlighted?: boolean;
  label: string;
  hint?: string;
  value: number;
  defaultValue: number;
  min: number;
  max: number;
  step: number;
  format: (v: number) => string;
  minLabel?: string;
  maxLabel?: string;
  compact?: boolean;
  onChange: (next: number) => void;
}) {
  const isDefault = Math.abs(value - defaultValue) < step * 0.45;
  return (
    <div
      className={`ts-slider-row${compact ? ' ts-slider-row--compact' : ''}${
        highlighted ? ' is-jump-highlight' : ''
      }`}
      data-theme-token={tokenKey}
    >
      <div className="ts-slider-head">
        <div className="ts-slider-copy">
          <strong>{label}</strong>
          {hint && <span>{hint}</span>}
        </div>
        <div className="ts-slider-right">
          <span className="ts-slider-val">{format(value)}</span>
          <button
            type="button"
            className="ts-reset-dot-btn"
            title={isDefault ? '已是默认值' : `重置${label}`}
            aria-label={`重置${label}`}
            disabled={isDefault}
            onClick={() => onChange(defaultValue)}
          >
            <Icon name="refresh" size={13} />
          </button>
        </div>
      </div>
      <div className="ts-range-wrap">
        {minLabel && <span className="ts-range-end">{minLabel}</span>}
        <input
          type="range"
          className="ts-range"
          min={min}
          max={max}
          step={step}
          value={value}
          aria-label={label}
          onChange={(e) => onChange(Number(e.target.value))}
        />
        {maxLabel && <span className="ts-range-end ts-range-end--right">{maxLabel}</span>}
      </div>
    </div>
  );
}

/* ============================================================================
   Interactive Live Mini-Preview Stage + Optical Diagnostics
   ============================================================================ */

function ThemeLivePreview({
  tokens,
  mode,
  fontStyle,
  onFixContrast,
  onFixSeparation,
}: {
  tokens: ThemeModeTokens;
  mode: 'dark' | 'light';
  fontStyle: ThemeFontStyle;
  onFixContrast: () => void;
  onFixSeparation: () => void;
}) {
  const isLight = mode === 'light';
  const textRatio = contrastRatio(tokens.text, tokens.surface);
  const grade = wcagGrade(textRatio);
  const sep = surfaceSeparationInfo(tokens.bg, tokens.surface);

  const aura1Hex = tokens.followSceneAura ? (isLight ? '#749ed4' : '#7fb8ff') : tokens.auraColor1;
  const aura2Hex = tokens.followSceneAura ? (isLight ? '#88b0ba' : '#6ca6c6') : tokens.auraColor2;
  const aura1Alpha = (isLight ? 0.14 : 0.12) * tokens.auraIntensity;
  const aura2Alpha = (isLight ? 0.09 : 0.085) * tokens.auraIntensity;

  const borderAlpha = Math.min(0.42, (isLight ? 0.1 : 0.11) * tokens.borderStrength);
  const borderStrongAlpha = Math.min(0.6, (isLight ? 0.17 : 0.2) * tokens.borderStrength);
  const borderColor = hexToRgba(tokens.border, borderAlpha);
  const borderStrongColor = hexToRgba(tokens.border, borderStrongAlpha);

  const cardRadius = `${Math.round(13 * tokens.radiusScale)}px`;
  const innerRadius = `${Math.round(9 * tokens.radiusScale)}px`;
  const btnRadius = `${Math.round(8 * tokens.radiusScale)}px`;

  const blurVal = tokens.glassBlur > 0 ? `blur(${Math.round(tokens.glassBlur * 0.65)}px) saturate(140%)` : 'none';
  const shadowAlpha = Math.min(0.55, (isLight ? 0.12 : 0.42) * tokens.shadowStrength);
  const cardShadow =
    tokens.shadowStrength <= 0.01
      ? 'none'
      : `0 ${Math.round(10 * tokens.shadowStrength)}px ${Math.round(24 * tokens.shadowStrength)}px -6px rgba(0, 0, 0, ${shadowAlpha.toFixed(3)})`;

  const uiFont = fontStyle === 'serif' ? SERIF_STACK : SANS_STACK;
  const editorialFont = fontStyle === 'sans' ? SANS_STACK : SERIF_STACK;

  const canvasStyle: CSSProperties = {
    backgroundColor: tokens.bg,
    backgroundImage:
      tokens.auraIntensity > 0.01
        ? `radial-gradient(420px 260px at 88% -8%, ${hexToRgba(aura1Hex, aura1Alpha)}, transparent 65%), radial-gradient(380px 240px at 4% 106%, ${hexToRgba(aura2Hex, aura2Alpha)}, transparent 68%)`
        : 'none',
    fontFamily: uiFont,
    color: tokens.text,
  };

  const gridLineColor = hexToRgba(tokens.border, isLight ? 0.045 : 0.035);
  const gridStyle: CSSProperties = {
    backgroundImage: `linear-gradient(to right, ${gridLineColor} 1px, transparent 1px), linear-gradient(to bottom, ${gridLineColor} 1px, transparent 1px)`,
  };

  const topbarStyle: CSSProperties = {
    backgroundColor: hexToRgba(tokens.surfaceElevated, Math.min(1, tokens.surfaceAlpha + 0.06)),
    borderColor,
    borderRadius: innerRadius,
    backdropFilter: blurVal,
    WebkitBackdropFilter: blurVal,
    boxShadow: tokens.shadowStrength > 0.01 ? `0 2px 10px -4px rgba(0, 0, 0, ${(shadowAlpha * 0.6).toFixed(3)})` : 'none',
  };

  const cardStyle: CSSProperties = {
    backgroundColor: hexToRgba(tokens.surface, tokens.surfaceAlpha),
    borderColor,
    borderRadius: cardRadius,
    backdropFilter: blurVal,
    WebkitBackdropFilter: blurVal,
    boxShadow: cardShadow,
  };

  const statusItems = [
    { label: '正确', color: tokens.ok },
    { label: '动摇', color: tokens.warn },
    { label: '薄弱', color: tokens.bad },
    { label: '精通', color: tokens.mastered },
    { label: '未接触', color: tokens.untouched },
  ];

  const contrastTone = getContrastTone(grade.ok, textRatio);
  const sepTone = getSepTone(sep.level);

  return (
    <div className="ts-stage-wrap" aria-label="主题效果实时预览窗口">
      {/* Recessed Studio Showcase Mat wrapping a Mockup Browser/App Window */}
      <div className="ts-preview-mat">
        <div className="ts-preview-window">
          {/* Mockup Window Chrome Bar: clearly identifies this block as a non-interactive preview */}
          <div className="ts-preview-chrome">
            <div className="ts-preview-dots" aria-hidden="true">
              <span />
              <span />
              <span />
            </div>
            <div className="ts-preview-address">
              <span className="ts-preview-live-dot" aria-hidden="true" />
              <span>界面实时预览 · {isLight ? '浅色模式' : '深色模式'}</span>
            </div>
            <span className="ts-preview-hint-pill">仅作效果示意</span>
          </div>

          <div className="ts-preview-canvas" style={canvasStyle} aria-hidden="true">
            <div className="ts-preview-grid" style={gridStyle} aria-hidden="true" />

            {/* Mini TopBar */}
            <div className="ts-prev-topbar" style={topbarStyle}>
              <span className="ts-prev-brand" style={{ color: tokens.text }}>
                <span className="ts-prev-brand-dot" style={{ backgroundColor: tokens.accent }} />
                知星
              </span>
              <div
                className="ts-prev-nav"
                style={{
                  backgroundColor: tokens.bgSoft,
                  border: `1px solid ${borderColor}`,
                }}
              >
                <span
                  className="ts-prev-nav-item"
                  style={{
                    backgroundColor: tokens.surfaceElevated,
                    color: tokens.text,
                    fontWeight: 600,
                  }}
                >
                  刷题
                </span>
                <span className="ts-prev-nav-item" style={{ color: tokens.text3 }}>
                  图谱
                </span>
                <span className="ts-prev-nav-item" style={{ color: tokens.text3 }}>
                  真题
                </span>
              </div>
              <span
                className="ts-prev-mode-badge"
                style={{
                  color: tokens.text2,
                  backgroundColor: hexToRgba(tokens.accent, 0.14),
                  borderColor: hexToRgba(tokens.accent, 0.34),
                }}
              >
                {isLight ? '浅色预览' : '深色预览'}
              </span>
            </div>

            {/* Mini Practice Card */}
            <div className="ts-prev-card" style={cardStyle}>
              <div className="ts-prev-card-head">
                <span
                  className="ts-prev-subject-pill"
                  style={{
                    color: tokens.accent,
                    backgroundColor: hexToRgba(tokens.accent, 0.14),
                    borderColor: hexToRgba(tokens.accent, 0.32),
                  }}
                >
                  物理 · 电磁感应
                </span>
                <span className="ts-prev-meta" style={{ color: tokens.text3 }}>
                  03 / 10 · 示例题目
                </span>
              </div>

              <p
                className="ts-prev-stem"
                style={{ color: tokens.text, fontFamily: editorialFont }}
              >
                匀强磁场中，长度为 L 的导体棒以速度 v 垂直切割磁感线，产生的感应电动势为：
              </p>

              <div
                className="ts-prev-formula"
                style={{
                  backgroundColor: tokens.bgSoft,
                  borderColor,
                  borderRadius: innerRadius,
                  color: tokens.text,
                }}
              >
                <span>E = B · L · v &nbsp;&nbsp;|&nbsp;&nbsp; f′(x) = 2x</span>
                <span className="ts-prev-formula-note" style={{ color: tokens.text3 }}>
                  凹槽与公式底色
                </span>
              </div>

              <div className="ts-prev-options">
                <div
                  className="ts-prev-opt"
                  style={{
                    backgroundColor: hexToRgba(tokens.bgSoft, 0.72),
                    borderColor,
                    borderRadius: innerRadius,
                    color: tokens.text2,
                  }}
                >
                  <span>A. 与磁感应强度 B 无关</span>
                </div>
                <div
                  className="ts-prev-opt"
                  style={{
                    backgroundColor: hexToRgba(tokens.accent, isLight ? 0.12 : 0.16),
                    borderColor: hexToRgba(tokens.accent, 0.65),
                    borderRadius: innerRadius,
                    color: tokens.text,
                    fontWeight: 560,
                  }}
                >
                  <span>B. 与 B、L、v 成正比</span>
                  <span
                    className="ts-prev-opt-check"
                    style={{
                      backgroundColor: tokens.accent,
                      color: pickReadableInk(tokens.accent),
                    }}
                  >
                    <Icon name="check" size={10} />
                  </span>
                </div>
              </div>

              <div className="ts-prev-footer">
                <div className="ts-prev-btns">
                  <span
                    className="ts-prev-btn"
                    style={{
                      backgroundColor: tokens.btnPrimaryBg,
                      color: tokens.btnPrimaryInk,
                      borderRadius: btnRadius,
                    }}
                  >
                    提交答案
                  </span>
                  <span
                    className="ts-prev-btn"
                    style={{
                      backgroundColor: hexToRgba(tokens.surfaceElevated, 0.7),
                      color: tokens.text2,
                      borderColor: borderStrongColor,
                      borderRadius: btnRadius,
                      fontWeight: 500,
                    }}
                  >
                    看解析
                  </span>
                </div>

                <div className="ts-prev-statuses" aria-label="学情状态色预览">
                  {statusItems.map((item) => (
                    <span
                      key={item.label}
                      className="ts-prev-status-pill"
                      style={{
                        color: item.color,
                        backgroundColor: hexToRgba(item.color, isLight ? 0.12 : 0.15),
                        borderColor: hexToRgba(item.color, 0.34),
                      }}
                    >
                      <span className="ts-prev-status-dot" style={{ backgroundColor: item.color }} />
                      {item.label}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Live Optical Diagnostics Bar */}
      <div className="ts-diagnostics">
        <div className="ts-diag-cell">
          <div className="ts-diag-info">
            <span className="ts-diag-label">文字可读性（正文 / 卡片）</span>
            <div className="ts-diag-readout">
              <span className="ts-diag-ratio">{textRatio.toFixed(1)}:1</span>
              <span className={`ts-diag-badge ts-diag-badge--${contrastTone}`}>{grade.label}</span>
            </div>
          </div>
          {!grade.ok && (
            <button type="button" className="ts-diag-fix-btn" onClick={onFixContrast}>
              <Icon name="wand" size={12} />
              一键提亮文字
            </button>
          )}
        </div>

        <div className="ts-diag-cell">
          <div className="ts-diag-info">
            <span className="ts-diag-label">卡片-背景分层清晰度</span>
            <div className="ts-diag-readout">
              <span className="ts-diag-delta">ΔL {sep.deltaL.toFixed(1)}</span>
              <span className={`ts-diag-badge ts-diag-badge--${sepTone}`}>{sep.label}</span>
            </div>
          </div>
          {sep.level === 'flat' && (
            <button type="button" className="ts-diag-fix-btn" onClick={onFixSeparation}>
              <Icon name="layers" size={12} />
              一键拉清层级
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

/* ============================================================================
   Main ThemeStudio Component
   ============================================================================ */

export function ThemeStudio({
  themeSetting,
  resolvedTheme,
  value,
  onChange,
  onSwitchThemeMode,
  onToast,
  focusTab,
  focusToken,
  focusNonce,
}: ThemeStudioProps) {
  const config = useMemo(() => normalizeCustomTheme(value), [value]);
  const [editMode, setEditMode] = useState<'dark' | 'light'>(resolvedTheme);
  const [activeTab, setActiveTab] = useState<StudioTabId>(() => {
    if (focusTab && VALID_STUDIO_TABS.has(focusTab as StudioTabId)) {
      return focusTab as StudioTabId;
    }
    if (focusToken && TOKEN_TO_TAB[focusToken]) {
      return TOKEN_TO_TAB[focusToken];
    }
    return 'surface';
  });
  const [highlightedToken, setHighlightedToken] = useState<string | null>(null);
  const [harmonyWarmth, setHarmonyWarmth] = useState<WarmthTone>('neutral');
  const [harmonySeed, setHarmonySeed] = useState<string>(config[resolvedTheme].accent);
  const [slotName, setSlotName] = useState('');
  const [importOpen, setImportOpen] = useState(false);
  const [importText, setImportText] = useState('');
  const [importError, setImportError] = useState('');
  const [applyingPresetId, setApplyingPresetId] = useState<string | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const importFileRef = useRef<HTMLInputElement>(null);
  const scrollTimerRef = useRef<number | null>(null);
  const highlightTimerRef = useRef<number | null>(null);
  const applyPresetTimerRef = useRef<number | null>(null);

  const previewMode = config.enabled ? editMode : resolvedTheme;
  const previewTokens = config[previewMode];
  const editTokens = config[editMode];
  const defaultTokens = editMode === 'dark' ? DEFAULT_DARK_TOKENS : DEFAULT_LIGHT_TOKENS;
  const swatches = editMode === 'dark' ? DARK_SWATCHES : LIGHT_SWATCHES;
  const savedSlots = config.savedSlots ?? [];

  const liveStateRef = useRef({
    enabled: config.enabled,
    resolvedTheme,
    followSceneAura: config[resolvedTheme].followSceneAura,
  });
  liveStateRef.current = {
    enabled: config.enabled,
    resolvedTheme,
    followSceneAura: config[resolvedTheme].followSceneAura,
  };

  useEffect(() => {
    return () => {
      if (scrollTimerRef.current !== null) window.clearTimeout(scrollTimerRef.current);
      if (highlightTimerRef.current !== null) window.clearTimeout(highlightTimerRef.current);
      if (applyPresetTimerRef.current !== null) window.clearTimeout(applyPresetTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!focusTab && !focusToken) return;

    const targetTab: StudioTabId | undefined =
      focusTab && VALID_STUDIO_TABS.has(focusTab as StudioTabId)
        ? (focusTab as StudioTabId)
        : focusToken && TOKEN_TO_TAB[focusToken]
          ? TOKEN_TO_TAB[focusToken]
          : undefined;

    if (targetTab) {
      setActiveTab(targetTab);
    }

    const { enabled, resolvedTheme: currentMode, followSceneAura } = liveStateRef.current;
    setEditMode(currentMode);

    if (scrollTimerRef.current !== null) {
      window.clearTimeout(scrollTimerRef.current);
      scrollTimerRef.current = null;
    }
    if (highlightTimerRef.current !== null) {
      window.clearTimeout(highlightTimerRef.current);
      highlightTimerRef.current = null;
    }

    const normalizedFocusToken =
      focusToken === 'customThemeEnabled' ? 'customTheme' : focusToken;

    if (!enabled) {
      setHighlightedToken('customTheme');
      scrollTimerRef.current = window.setTimeout(() => {
        const headerEl = rootRef.current?.querySelector<HTMLElement>('[data-theme-token="customTheme"]');
        headerEl?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 70);
      highlightTimerRef.current = window.setTimeout(() => {
        setHighlightedToken(null);
      }, 2200);
      return;
    }

    const effectiveToken =
      normalizedFocusToken &&
      (normalizedFocusToken === 'auraColor1' || normalizedFocusToken === 'auraColor2') &&
      followSceneAura
        ? 'followSceneAura'
        : normalizedFocusToken;

    if (effectiveToken) {
      setHighlightedToken(effectiveToken);
      scrollTimerRef.current = window.setTimeout(() => {
        const selector = `[data-theme-token="${escapeAttrValue(effectiveToken)}"]`;
        const el = rootRef.current?.querySelector<HTMLElement>(selector);
        el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 80);
      highlightTimerRef.current = window.setTimeout(() => {
        setHighlightedToken(null);
      }, 2200);
    } else if (targetTab) {
      scrollTimerRef.current = window.setTimeout(() => {
        const inspectorEl = rootRef.current?.querySelector<HTMLElement>('.ts-inspector');
        inspectorEl?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 80);
    }
  }, [focusTab, focusToken, focusNonce]);

  useEffect(() => {
    setHarmonySeed(config[editMode].accent);
  }, [editMode]);

  const activePreset = useMemo(
    () => THEME_PRESETS.find((p) => p.id === config.activePresetId),
    [config.activePresetId],
  );

  const commit = (next: CustomThemeSettings) => {
    onChange(normalizeCustomTheme(next));
  };

  const patchEditTokens = (patch: Partial<ThemeModeTokens>, clearPreset = true) => {
    commit({
      ...config,
      activePresetId: clearPreset ? undefined : config.activePresetId,
      [editMode]: {
        ...editTokens,
        ...patch,
      },
    });
  };

  const toggleEnabled = () => {
    const nextEnabled = !config.enabled;
    if (nextEnabled) {
      setEditMode(resolvedTheme);
    }
    commit({
      ...config,
      enabled: nextEnabled,
    });
    onToast(nextEnabled ? '已启用全站 DIY 主题工坊' : '已关闭 DIY 主题，恢复原生外观');
  };

  const applyPreset = (presetId: string, enableNow = false) => {
    const preset = THEME_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    setApplyingPresetId(preset.id);
    if (applyPresetTimerRef.current !== null) window.clearTimeout(applyPresetTimerRef.current);
    if (enableNow) {
      setEditMode(resolvedTheme);
    }
    requestAnimationFrame(() => {
      commit({
        ...config,
        enabled: enableNow ? true : config.enabled,
        activePresetId: preset.id,
        fontStyle: preset.fontStyle,
        paperTone: preset.paperTone,
        dark: { ...preset.dark },
        light: { ...preset.light },
      });
      setHarmonySeed(preset[enableNow ? resolvedTheme : editMode].accent);
      onToast(enableNow ? `已启用并套用预设「${preset.name}」` : `已套用预设「${preset.name}」`);
      applyPresetTimerRef.current = window.setTimeout(() => {
        setApplyingPresetId(null);
      }, 280);
    });
  };

  const handleSeparationPreset = (level: 'soft' | 'clear' | 'solid') => {
    const targetMode = config.enabled ? editMode : resolvedTheme;
    const nextTokens = applySeparationPreset(config[targetMode], targetMode, level);
    if (!config.enabled) setEditMode(targetMode);
    commit({
      ...config,
      enabled: true,
      activePresetId: undefined,
      [targetMode]: nextTokens,
    });
    const labels = { soft: '柔和磨砂', clear: '清晰分层', solid: '纯色高对比' };
    onToast(`已将${targetMode === 'dark' ? '空夜' : '晨曦'}轨道切为「${labels[level]}」`);
  };

  const handleGenerateHarmony = () => {
    const nextTokens = generateHarmoniousModeTokens(harmonySeed, editMode, harmonyWarmth);
    commit({
      ...config,
      activePresetId: undefined,
      [editMode]: nextTokens,
    });
    onToast(`已基于 ${harmonySeed.toUpperCase()} 生成整套${editMode === 'dark' ? '空夜' : '晨曦'}护眼配色`);
  };

  const handleResetTrack = () => {
    const defaults = editMode === 'dark' ? { ...DEFAULT_DARK_TOKENS } : { ...DEFAULT_LIGHT_TOKENS };
    commit({
      ...config,
      activePresetId: undefined,
      [editMode]: defaults,
    });
    setHarmonySeed(defaults.accent);
    onToast(`已重置${editMode === 'dark' ? '空夜' : '晨曦'}轨道配色`);
  };

  const handleResetAll = () => {
    commit({
      ...DEFAULT_CUSTOM_THEME,
      enabled: true,
      savedSlots,
    });
    setHarmonySeed((editMode === 'dark' ? DEFAULT_DARK_TOKENS : DEFAULT_LIGHT_TOKENS).accent);
    onToast('已恢复双轨道观测站默认主题');
  };

  const handleFixContrast = () => {
    const targetMode = config.enabled ? editMode : resolvedTheme;
    const readable = pickReadableInk(config[targetMode].surface);
    if (!config.enabled) setEditMode(targetMode);
    commit({
      ...config,
      enabled: true,
      activePresetId: undefined,
      [targetMode]: { ...config[targetMode], text: readable },
    });
    onToast('已自动校准正文文字高对比色');
  };

  const handleSaveSlot = () => {
    if (savedSlots.length >= MAX_SLOTS) {
      onToast(`最多保存 ${MAX_SLOTS} 套自定义方案，请先删除旧方案`);
      return;
    }
    const cleanName =
      slotName.trim() ||
      `${activePreset ? activePreset.name : '自定义方案'} ${savedSlots.length + 1}`;
    const newSlot: CustomThemeSlot = {
      id: `slot_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      name: cleanName.slice(0, 32),
      updatedAt: Date.now(),
      dark: { ...config.dark },
      light: { ...config.light },
      fontStyle: config.fontStyle,
      paperTone: config.paperTone,
      applyToHomeHud: config.applyToHomeHud,
    };
    commit({
      ...config,
      savedSlots: [newSlot, ...savedSlots],
    });
    setSlotName('');
    onToast(`已保存方案「${newSlot.name}」`);
  };

  const handleApplySlot = (slot: CustomThemeSlot) => {
    commit({
      ...config,
      enabled: true,
      activePresetId: undefined,
      dark: { ...slot.dark },
      light: { ...slot.light },
      fontStyle: slot.fontStyle,
      paperTone: slot.paperTone,
      applyToHomeHud: slot.applyToHomeHud,
    });
    setHarmonySeed(slot[editMode].accent);
    onToast(`已应用方案「${slot.name}」`);
  };

  const handleOverwriteSlot = (slot: CustomThemeSlot) => {
    const nextSlots = savedSlots.map((item) =>
      item.id === slot.id
        ? {
            ...item,
            updatedAt: Date.now(),
            dark: { ...config.dark },
            light: { ...config.light },
            fontStyle: config.fontStyle,
            paperTone: config.paperTone,
            applyToHomeHud: config.applyToHomeHud,
          }
        : item,
    );
    commit({ ...config, savedSlots: nextSlots });
    onToast(`已更新方案「${slot.name}」`);
  };

  const handleDeleteSlot = (slot: CustomThemeSlot) => {
    commit({
      ...config,
      savedSlots: savedSlots.filter((item) => item.id !== slot.id),
    });
    onToast(`已删除方案「${slot.name}」`);
  };

  const handleCopyShareCode = async () => {
    const code = encodeThemeShareCode(config);
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(code);
        onToast('主题分享码已复制到剪贴板');
        return;
      }
    } catch {
      // fallback below
    }
    if (copyTextFallback(code)) {
      onToast('主题分享码已复制到剪贴板');
    } else {
      setImportOpen(true);
      setImportText(code);
      onToast('请手动全选复制下方文本框中的分享码');
    }
  };

  const handleExportThemeJson = () => {
    const payload = {
      v: 1,
      exportedAt: Date.now(),
      activePresetId: config.activePresetId,
      fontStyle: config.fontStyle,
      paperTone: config.paperTone,
      applyToHomeHud: config.applyToHomeHud,
      dark: config.dark,
      light: config.light,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `知星主题-${dateKey(Date.now())}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    onToast('主题 JSON 文件已导出');
  };

  const applyImportedText = (raw: string) => {
    setImportError('');
    try {
      const decoded = decodeThemeShareCode(raw);
      commit({
        ...decoded,
        enabled: true,
        savedSlots,
      });
      setHarmonySeed(decoded[editMode].accent);
      setImportText('');
      setImportOpen(false);
      onToast('主题方案已成功导入并生效');
    } catch (err) {
      const msg = err instanceof Error ? err.message : '主题配置格式无法识别';
      setImportError(msg);
      onToast(msg);
    }
  };

  const handleImportFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      const text = await file.text();
      applyImportedText(text);
    } catch {
      onToast('读取主题文件失败');
    }
  };

  const statusText = (() => {
    if (!config.enabled) {
      return '未启用 · 点击开启即可定制底色、卡片层级、文字、状态色与玻璃质感';
    }
    const modeLabel = resolvedTheme === 'dark' ? '空夜' : '晨曦';
    const schemeLabel = activePreset ? activePreset.name : '自定义方案';
    const autoNote = themeSetting === 'auto' ? '（自动时段）' : '';
    return `已启用 · 当前生效：${modeLabel}${autoNote} · ${schemeLabel}`;
  })();

  const textContrast = contrastRatio(editTokens.text, editTokens.surface);
  const text2Contrast = contrastRatio(editTokens.text2, editTokens.surface);
  const btnContrast = contrastRatio(editTokens.btnPrimaryBg, editTokens.btnPrimaryInk);

  return (
    <div className="ts-root" ref={rootRef}>
      {/* Master Header Strip */}
      <div
        className={`ts-header${highlightedToken === 'customTheme' ? ' is-jump-highlight' : ''}`}
        data-theme-token="customTheme"
      >
        <div className="ts-brand">
          <div className={`ts-brand-icon${config.enabled ? ' is-active' : ''}`} aria-hidden="true">
            <Icon name="palette" size={19} />
          </div>
          <div className="ts-brand-copy">
            <div className="ts-brand-title-row">
              <strong>全站 DIY 主题工坊</strong>
              <span className={`ts-status-pill${config.enabled ? ' is-active' : ''}`}>
                {config.enabled ? '已启用' : '未启用'}
              </span>
            </div>
            <p className="ts-brand-sub">{statusText}</p>
          </div>
        </div>

        <div className="ts-master-ctrl">
          <span className="ts-master-label">{config.enabled ? '自定义生效中' : '开启定制'}</span>
          <button
            type="button"
            className={`switch ${config.enabled ? 'is-on' : ''}`}
            role="switch"
            aria-checked={config.enabled}
            aria-label="启用全站 DIY 主题工坊"
            onClick={toggleEnabled}
          >
            <i />
          </button>
        </div>
      </div>

      {/* Unified Studio Workbench: live preview & curated presets always shown in identical style */}
      <div className="ts-workbench">
        {applyingPresetId && (
          <div className="ts-applying-bar" role="progressbar" aria-label="正在应用主题预设" />
        )}
        {/* A. Active Track Switcher & Quick Utility Bar (only when enabled) */}
        {config.enabled && (
          <div className="ts-toolbar">
            <div className="ts-toolbar-left">
              <div className="ts-mode-switch" role="group" aria-label="编辑轨道切换">
                <button
                  type="button"
                  className={`ts-mode-btn${editMode === 'dark' ? ' is-on' : ''}`}
                  onClick={() => setEditMode('dark')}
                >
                  <Icon name="moon" size={14} />
                  <span>深色模式（Dark）</span>
                  {resolvedTheme === 'dark' && (
                    <span className="ts-live-dot" title="当前正处于此模式" />
                  )}
                </button>
                <button
                  type="button"
                  className={`ts-mode-btn${editMode === 'light' ? ' is-on' : ''}`}
                  onClick={() => setEditMode('light')}
                >
                  <Icon name="sun" size={14} />
                  <span>浅色模式（Light）</span>
                  {resolvedTheme === 'light' && (
                    <span className="ts-live-dot" title="当前站点正处于此模式" />
                  )}
                </button>
              </div>

              {editMode !== resolvedTheme && (
                <button
                  type="button"
                  className="ts-preview-switch-btn"
                  onClick={() => onSwitchThemeMode(editMode)}
                >
                  <Icon name="eye" size={13} />
                  <span>切到此模式实时预览</span>
                </button>
              )}
            </div>

            <div className="ts-toolbar-actions">
              <button type="button" className="ts-tool-btn" onClick={handleResetTrack}>
                <Icon name="refresh" size={13} />
                <span>重置当前轨道</span>
              </button>
              <button type="button" className="ts-tool-btn" onClick={handleResetAll}>
                <span>恢复默认</span>
              </button>
            </div>
          </div>
        )}

        {/* B. Interactive Live Mini-Preview Stage + Diagnostics (shown by default) */}
        <ThemeLivePreview
          tokens={previewTokens}
          mode={previewMode}
          fontStyle={config.fontStyle}
          onFixContrast={handleFixContrast}
          onFixSeparation={() => handleSeparationPreset('clear')}
        />

        {/* C. Curated Preset Gallery (identical size and style whether enabled or disabled) */}
        <div className="ts-block">
          <div className="ts-block-head">
            <h3 className="ts-block-title">8 套精选护眼与高分层预设</h3>
            <span className="ts-block-hint">
              {config.enabled
                ? '双轨道同步切换 · 随时可在下方按需精修'
                : '点击任意预设立即启用工坊并生效（支持随时关闭）'}
            </span>
          </div>
          <div className="ts-presets-grid">
            {THEME_PRESETS.map((preset) => {
              const t = preset[previewMode];
              const isApplying = applyingPresetId === preset.id;
              const isActive = config.enabled && config.activePresetId === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  className={`ts-preset-card${isActive ? ' is-active' : ''}${isApplying ? ' is-applying' : ''}`}
                  title={preset.desc}
                  aria-busy={isApplying}
                  onClick={() => applyPreset(preset.id, !config.enabled)}
                >
                  <div
                    className="ts-preset-thumb"
                    style={{ backgroundColor: t.bg }}
                    aria-hidden="true"
                  >
                    <div
                      className="ts-preset-thumb-card"
                      style={{
                        backgroundColor: hexToRgba(t.surface, t.surfaceAlpha),
                        borderColor: hexToRgba(t.border, 0.25 * t.borderStrength),
                      }}
                    >
                      <div className="ts-preset-thumb-row">
                        <span
                          className="ts-preset-thumb-bar"
                          style={{ backgroundColor: t.text }}
                        />
                        <span
                          className="ts-preset-thumb-dot"
                          style={{ backgroundColor: t.accent }}
                        />
                      </div>
                      <span
                        className="ts-preset-thumb-bar ts-preset-thumb-bar--sm"
                        style={{ backgroundColor: t.text2 }}
                      />
                    </div>
                    {(isActive || isApplying) && (
                      <span className="ts-preset-check">
                        {isApplying ? (
                          <span className="ts-preset-spinner" />
                        ) : (
                          <Icon name="check" size={11} />
                        )}
                      </span>
                    )}
                  </div>

                  <div className="ts-preset-info">
                    <div className="ts-preset-head">
                      <span className="ts-preset-name">{preset.name}</span>
                      <span className="ts-preset-tag">{preset.tag}</span>
                    </div>
                    <p className="ts-preset-desc">{preset.desc}</p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {config.enabled && (
          <>

          {/* Instant Power Tools: Hierarchy Quick-Adjust + Single-Color Auto Harmony */}
          <div className="ts-power-grid">
            <div className="ts-power-card">
              <div className="ts-power-head">
                <span className="ts-power-icon" aria-hidden="true">
                  <Icon name="layers" size={15} />
                </span>
                <div className="ts-power-copy">
                  <strong>卡片层级区分度速调</strong>
                  <span>一键解决背景过暗、刺眼或卡片与底色糊成一片</span>
                </div>
              </div>
              <div className="ts-sep-pills">
                <button
                  type="button"
                  className="ts-sep-pill"
                  onClick={() => handleSeparationPreset('soft')}
                >
                  <strong>柔和磨砂</strong>
                  <small>轻透柔光</small>
                </button>
                <button
                  type="button"
                  className="ts-sep-pill"
                  onClick={() => handleSeparationPreset('clear')}
                >
                  <strong>清晰分层</strong>
                  <small>推荐 · 边界明晰</small>
                </button>
                <button
                  type="button"
                  className="ts-sep-pill"
                  onClick={() => handleSeparationPreset('solid')}
                >
                  <strong>纯色高对比</strong>
                  <small>零透明纯实色</small>
                </button>
              </div>
            </div>

            <div className="ts-power-card">
              <div className="ts-power-head">
                <span className="ts-power-icon" aria-hidden="true">
                  <Icon name="wand" size={15} />
                </span>
                <div className="ts-power-copy">
                  <strong>单色智能和谐配平</strong>
                  <span>任选一颗种子强调色，自动演算高可读双层配色</span>
                </div>
              </div>
              <div className="ts-harmony-bar">
                <label
                  className="ts-color-well ts-color-well--sm"
                  style={{ backgroundColor: harmonySeed }}
                  title="选择种子强调色"
                >
                  <input
                    type="color"
                    value={normalizeHexColor(harmonySeed, editTokens.accent)}
                    aria-label="选择单色配平种子色"
                    onChange={(e) => setHarmonySeed(e.target.value.toLowerCase())}
                  />
                </label>
                <span className="ts-harmony-hex">{harmonySeed.toUpperCase()}</span>

                <div className="ts-warmth-pills" role="group" aria-label="底色调性倾向">
                  {(
                    [
                      { value: 'cool', label: '冷调' },
                      { value: 'neutral', label: '中性' },
                      { value: 'warm', label: '暖调' },
                    ] as const
                  ).map((item) => (
                    <button
                      key={item.value}
                      type="button"
                      className={`ts-warmth-pill${harmonyWarmth === item.value ? ' is-on' : ''}`}
                      onClick={() => setHarmonyWarmth(item.value)}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  className="ts-harmony-go"
                  onClick={handleGenerateHarmony}
                >
                  <Icon name="wand" size={13} />
                  <span>一键生成护眼配色</span>
                </button>
              </div>
            </div>
          </div>

          {/* D. 6-Tab Comprehensive DIY Inspector */}
          <div className="ts-inspector">
            <div className="ts-tabs" role="tablist" aria-label="主题精修分类">
              {STUDIO_TABS.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={activeTab === tab.id}
                  className={`ts-tab${activeTab === tab.id ? ' is-active' : ''}`}
                  onClick={() => setActiveTab(tab.id)}
                >
                  <Icon name={tab.icon} size={14} />
                  <span>{tab.label}</span>
                </button>
              ))}
            </div>

            <div className="ts-tab-panel" role="tabpanel">
              {/* TAB 1: Surface & Hierarchy */}
              {activeTab === 'surface' && (
                <>
                  <div className="ts-color-list">
                    <ColorControl
                      tokenKey="bg"
                      highlighted={highlightedToken === 'bg'}
                      label="页面主底色"
                      hint="整个页面最底层的画布底色"
                      value={editTokens.bg}
                      defaultValue={defaultTokens.bg}
                      swatches={swatches.bg}
                      onChange={(bg) => patchEditTokens({ bg })}
                    />
                    <ColorControl
                      tokenKey="bgSoft"
                      highlighted={highlightedToken === 'bgSoft'}
                      label="凹槽与公式底色"
                      hint="公式块、滑道凹槽、次级嵌套区底色"
                      value={editTokens.bgSoft}
                      defaultValue={defaultTokens.bgSoft}
                      swatches={swatches.bgSoft}
                      onChange={(bgSoft) => patchEditTokens({ bgSoft })}
                    />
                    <ColorControl
                      tokenKey="surface"
                      highlighted={highlightedToken === 'surface'}
                      label="卡片与面板底色"
                      hint="题目卡片、统计面板、菜单主表面色"
                      value={editTokens.surface}
                      defaultValue={defaultTokens.surface}
                      swatches={swatches.surface}
                      onChange={(surface) => patchEditTokens({ surface })}
                    />
                    <ColorControl
                      tokenKey="surfaceElevated"
                      highlighted={highlightedToken === 'surfaceElevated'}
                      label="顶栏与浮层底色"
                      hint="顶栏、底栏、弹层与下拉菜单表面色"
                      value={editTokens.surfaceElevated}
                      defaultValue={defaultTokens.surfaceElevated}
                      swatches={swatches.surfaceElevated}
                      onChange={(surfaceElevated) => patchEditTokens({ surfaceElevated })}
                    />
                    <ColorControl
                      tokenKey="border"
                      highlighted={highlightedToken === 'border'}
                      label="边框描边基色"
                      hint="面板与按钮边界发丝线颜色（配合下方清晰度调节）"
                      value={editTokens.border}
                      defaultValue={defaultTokens.border}
                      swatches={swatches.border}
                      onChange={(border) => patchEditTokens({ border })}
                    />
                  </div>
                  <div className="ts-paired-strip">
                    <SliderControl
                      tokenKey="surfaceAlpha"
                      highlighted={highlightedToken === 'surfaceAlpha'}
                      compact
                      label="面板不透明度（快捷联动）"
                      hint="100% 即纯净实色卡片，彻底消除透底混乱"
                      value={editTokens.surfaceAlpha}
                      defaultValue={defaultTokens.surfaceAlpha}
                      min={0.45}
                      max={1}
                      step={0.01}
                      format={(v) => `${Math.round(v * 100)}%`}
                      minLabel="45%"
                      maxLabel="100% 实色"
                      onChange={(surfaceAlpha) => patchEditTokens({ surfaceAlpha })}
                    />
                    <SliderControl
                      tokenKey="borderStrength"
                      highlighted={highlightedToken === 'borderStrength'}
                      compact
                      label="边框清晰度（快捷联动）"
                      hint="拉高即可让卡片与底色边界更锋利分明"
                      value={editTokens.borderStrength}
                      defaultValue={defaultTokens.borderStrength}
                      min={0.4}
                      max={2.2}
                      step={0.05}
                      format={(v) => `${v.toFixed(2)}×`}
                      minLabel="0.4× 柔"
                      maxLabel="2.2× 锋利"
                      onChange={(borderStrength) => patchEditTokens({ borderStrength })}
                    />
                  </div>
                </>
              )}

              {/* TAB 2: Typography & Reading */}
              {activeTab === 'typography' && (
                <>
                  <div className="ts-color-list">
                    <ColorControl
                      tokenKey="text"
                      highlighted={highlightedToken === 'text'}
                      label="主文字色"
                      hint="标题、题干与核心数字（实时检测与卡片对比度）"
                      value={editTokens.text}
                      defaultValue={defaultTokens.text}
                      swatches={swatches.text}
                      badge={
                        <span
                          className={`ts-diag-badge ts-diag-badge--${getContrastTone(
                            wcagGrade(textContrast).ok,
                            textContrast,
                          )}`}
                        >
                          {textContrast.toFixed(1)}:1 · {wcagGrade(textContrast).label}
                        </span>
                      }
                      onChange={(text) => patchEditTokens({ text })}
                    />
                    <ColorControl
                      tokenKey="text2"
                      highlighted={highlightedToken === 'text2'}
                      label="次级正文色"
                      hint="解析说明、副标题与次要正文"
                      value={editTokens.text2}
                      defaultValue={defaultTokens.text2}
                      swatches={swatches.text2}
                      badge={
                        <span className="ts-inline-badge">{text2Contrast.toFixed(1)}:1</span>
                      }
                      onChange={(text2) => patchEditTokens({ text2 })}
                    />
                    <ColorControl
                      tokenKey="text3"
                      highlighted={highlightedToken === 'text3'}
                      label="弱提示文字色"
                      hint="辅助标签、时间戳与元数据"
                      value={editTokens.text3}
                      defaultValue={defaultTokens.text3}
                      swatches={swatches.text3}
                      onChange={(text3) => patchEditTokens({ text3 })}
                    />
                  </div>

                  <div
                    className={`ts-subpanel${highlightedToken === 'fontStyle' ? ' is-jump-highlight' : ''}`}
                    data-theme-token="fontStyle"
                  >
                    <div className="ts-block-head">
                      <span className="ts-color-label">全站字体气质</span>
                      <span className="ts-block-hint">双轨道共享 · 影响全站界面与阅读排版</span>
                    </div>
                    <div className="ts-font-grid">
                      {FONT_STYLE_OPTIONS.map((opt) => (
                        <button
                          key={opt.value}
                          type="button"
                          className={`ts-font-card${config.fontStyle === opt.value ? ' is-active' : ''}`}
                          onClick={() => commit({ ...config, fontStyle: opt.value })}
                        >
                          <span className="ts-font-specimen" style={opt.specimenStyle}>
                            {opt.specimen}
                          </span>
                          <strong>{opt.title}</strong>
                          <small>{opt.desc}</small>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div
                    className={`ts-subpanel${highlightedToken === 'paperTone' ? ' is-jump-highlight' : ''}`}
                    data-theme-token="paperTone"
                  >
                    <div className="ts-block-head">
                      <span className="ts-color-label">试卷与长文纸面</span>
                      <span className="ts-block-hint">适用于真题阅读、古诗文与长文讲义区域</span>
                    </div>
                    <div className="ts-paper-grid">
                      {PAPER_TONE_OPTIONS.map((opt) => (
                        <button
                          key={opt.value}
                          type="button"
                          className={`ts-paper-pill${config.paperTone === opt.value ? ' is-active' : ''}`}
                          onClick={() => commit({ ...config, paperTone: opt.value })}
                        >
                          <span
                            className="ts-paper-chip"
                            style={{ background: opt.swatch }}
                            aria-hidden="true"
                          />
                          <span>{opt.label}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                </>
              )}

              {/* TAB 3: Accent & Buttons */}
              {activeTab === 'accent' && (
                <div className="ts-color-list">
                  <ColorControl
                    tokenKey="accent"
                    highlighted={highlightedToken === 'accent'}
                    label="主强调色"
                    hint="激活态、焦点环、进度条、选中标记"
                    value={editTokens.accent}
                    defaultValue={defaultTokens.accent}
                    swatches={swatches.accent}
                    onChange={(accent) => patchEditTokens({ accent })}
                  />
                  <ColorControl
                    tokenKey="accent2"
                    highlighted={highlightedToken === 'accent2'}
                    label="辅助强调色"
                    hint="次级高亮与渐层过渡色"
                    value={editTokens.accent2}
                    defaultValue={defaultTokens.accent2}
                    swatches={swatches.accent2}
                    onChange={(accent2) => patchEditTokens({ accent2 })}
                  />
                  <ColorControl
                    tokenKey="btnPrimaryBg"
                    highlighted={highlightedToken === 'btnPrimaryBg'}
                    label="主按钮底色"
                    hint="确认、开始刷题、主要操作按钮底色"
                    value={editTokens.btnPrimaryBg}
                    defaultValue={defaultTokens.btnPrimaryBg}
                    swatches={swatches.btnPrimaryBg}
                    onChange={(btnPrimaryBg) => patchEditTokens({ btnPrimaryBg })}
                  />
                  <ColorControl
                    tokenKey="btnPrimaryInk"
                    highlighted={highlightedToken === 'btnPrimaryInk'}
                    label="主按钮字色"
                    hint="主按钮文字与图标色（建议对比度 ≥ 4.5:1）"
                    value={editTokens.btnPrimaryInk}
                    defaultValue={defaultTokens.btnPrimaryInk}
                    swatches={swatches.btnPrimaryInk}
                    badge={
                      <span
                        className={`ts-diag-badge ts-diag-badge--${getContrastTone(
                          wcagGrade(btnContrast).ok,
                          btnContrast,
                        )}`}
                      >
                        {btnContrast.toFixed(1)}:1
                      </span>
                    }
                    extraAction={
                      <button
                        type="button"
                        className="ts-inline-action"
                        onClick={() => {
                          const ink = pickReadableInk(editTokens.btnPrimaryBg);
                          patchEditTokens({ btnPrimaryInk: ink });
                          onToast('已自动匹配主按钮高对比字色');
                        }}
                      >
                        <Icon name="wand" size={11} />
                        <span>自动高对比配字</span>
                      </button>
                    }
                    onChange={(btnPrimaryInk) => patchEditTokens({ btnPrimaryInk })}
                  />
                </div>
              )}

              {/* TAB 4: Semantic Learning States */}
              {activeTab === 'semantic' && (
                <div className="ts-color-list">
                  {(
                    [
                      {
                        key: 'ok',
                        label: '正确 / 良好',
                        hint: '答对提示、掌握良好曲线与正向成就状态',
                        tag: '正确',
                      },
                      {
                        key: 'warn',
                        label: '警示 / 动摇',
                        hint: '到期复习提醒、半对与记忆衰退预警',
                        tag: '动摇',
                      },
                      {
                        key: 'bad',
                        label: '错误 / 薄弱',
                        hint: '答错高亮、薄弱知识点与危险操作提示',
                        tag: '薄弱',
                      },
                      {
                        key: 'mastered',
                        label: '已精通星辰',
                        hint: '高掌握度星辰、长期稳定记忆状态色',
                        tag: '精通',
                      },
                      {
                        key: 'untouched',
                        label: '未接触',
                        hint: '尚未作答的知识点节点与中性灰阶',
                        tag: '未接触',
                      },
                    ] as const
                  ).map((item) => {
                    const colorVal = editTokens[item.key];
                    return (
                      <ColorControl
                        key={item.key}
                        tokenKey={item.key}
                        highlighted={highlightedToken === item.key}
                        label={item.label}
                        hint={item.hint}
                        value={colorVal}
                        defaultValue={defaultTokens[item.key]}
                        swatches={swatches[item.key]}
                        badge={
                          <span
                            className="ts-prev-status-pill"
                            style={{
                              color: colorVal,
                              backgroundColor: hexToRgba(colorVal, 0.14),
                              borderColor: hexToRgba(colorVal, 0.35),
                            }}
                          >
                            <span
                              className="ts-prev-status-dot"
                              style={{ backgroundColor: colorVal }}
                            />
                            {item.tag}
                          </span>
                        }
                        onChange={(nextHex) => patchEditTokens({ [item.key]: nextHex })}
                      />
                    );
                  })}
                </div>
              )}

              {/* TAB 5: Material, Glass & Atmosphere */}
              {activeTab === 'material' && (
                <>
                  <div className="ts-slider-list">
                    <SliderControl
                      tokenKey="surfaceAlpha"
                      highlighted={highlightedToken === 'surfaceAlpha'}
                      label="面板不透明度"
                      hint="100% 即纯净实色卡片，彻底避免透底影响阅读"
                      value={editTokens.surfaceAlpha}
                      defaultValue={defaultTokens.surfaceAlpha}
                      min={0.45}
                      max={1}
                      step={0.01}
                      format={(v) => `${Math.round(v * 100)}%`}
                      minLabel="45% 轻透"
                      maxLabel="100% 实色"
                      onChange={(surfaceAlpha) => patchEditTokens({ surfaceAlpha })}
                    />
                    <SliderControl
                      tokenKey="glassBlur"
                      highlighted={highlightedToken === 'glassBlur'}
                      label="磨砂模糊强度"
                      hint="0px 关闭磨砂换极致清爽与低功耗渲染"
                      value={editTokens.glassBlur}
                      defaultValue={defaultTokens.glassBlur}
                      min={0}
                      max={36}
                      step={1}
                      format={(v) => `${Math.round(v)}px`}
                      minLabel="0px 无模糊"
                      maxLabel="36px 重磨砂"
                      onChange={(glassBlur) => patchEditTokens({ glassBlur })}
                    />
                    <SliderControl
                      tokenKey="borderStrength"
                      highlighted={highlightedToken === 'borderStrength'}
                      label="边框清晰度"
                      hint="拉高即可让卡片与背景边界更加分明"
                      value={editTokens.borderStrength}
                      defaultValue={defaultTokens.borderStrength}
                      min={0.4}
                      max={2.2}
                      step={0.05}
                      format={(v) => `${v.toFixed(2)}×`}
                      minLabel="0.4× 极柔"
                      maxLabel="2.2× 鲜明"
                      onChange={(borderStrength) => patchEditTokens({ borderStrength })}
                    />
                    <SliderControl
                      tokenKey="shadowStrength"
                      highlighted={highlightedToken === 'shadowStrength'}
                      label="阴影与立体深度"
                      hint="0.0× 即纯粹扁平无影，调高增强卡片浮起感"
                      value={editTokens.shadowStrength}
                      defaultValue={defaultTokens.shadowStrength}
                      min={0}
                      max={1.6}
                      step={0.05}
                      format={(v) => `${v.toFixed(2)}×`}
                      minLabel="0.0× 扁平"
                      maxLabel="1.6× 深影"
                      onChange={(shadowStrength) => patchEditTokens({ shadowStrength })}
                    />
                    <SliderControl
                      tokenKey="radiusScale"
                      highlighted={highlightedToken === 'radiusScale'}
                      label="圆角几何比例"
                      hint="建筑精密硬朗（0.4×） ↔ 温润大圆角（1.5×）"
                      value={editTokens.radiusScale}
                      defaultValue={defaultTokens.radiusScale}
                      min={0.4}
                      max={1.5}
                      step={0.05}
                      format={(v) => `${v.toFixed(2)}×`}
                      minLabel="0.4× 硬朗"
                      maxLabel="1.5× 温润"
                      onChange={(radiusScale) => patchEditTokens({ radiusScale })}
                    />
                  </div>

                  {/* Atmosphere Sub-Card */}
                  <div className="ts-subcard">
                    <div
                      className={`ts-subcard-row${
                        highlightedToken === 'followSceneAura' ? ' is-jump-highlight' : ''
                      }`}
                      data-theme-token="followSceneAura"
                    >
                      <div className="settings-row-main">
                        <strong className="settings-row-title">背景光晕跟随天体场景</strong>
                        <span className="settings-row-hint">
                          关闭后可自定义静态氛围光晕颜色，或将浓度拉到 0% 获得纯粹单色背景
                        </span>
                      </div>
                      <button
                        type="button"
                        className={`switch ${editTokens.followSceneAura ? 'is-on' : ''}`}
                        role="switch"
                        aria-checked={editTokens.followSceneAura}
                        aria-label="背景光晕跟随天体场景"
                        onClick={() =>
                          patchEditTokens({ followSceneAura: !editTokens.followSceneAura })
                        }
                      >
                        <i />
                      </button>
                    </div>

                    <SliderControl
                      tokenKey="auraIntensity"
                      highlighted={highlightedToken === 'auraIntensity'}
                      label="氛围光晕浓度"
                      hint="0% = 彻底干净无光晕纯色底；100% 为默认漫射强度"
                      value={editTokens.auraIntensity}
                      defaultValue={defaultTokens.auraIntensity}
                      min={0}
                      max={1.5}
                      step={0.05}
                      format={(v) => `${Math.round(v * 100)}%`}
                      minLabel="0% 纯色"
                      maxLabel="150% 浓郁"
                      onChange={(auraIntensity) => patchEditTokens({ auraIntensity })}
                    />

                    {!editTokens.followSceneAura && (
                      <div className="ts-color-list">
                        <ColorControl
                          tokenKey="auraColor1"
                          highlighted={highlightedToken === 'auraColor1'}
                          label="自定义氛围光 1"
                          hint="页面右上天顶漫射主光晕色"
                          value={editTokens.auraColor1}
                          defaultValue={defaultTokens.auraColor1}
                          swatches={swatches.auraColor1}
                          onChange={(auraColor1) => patchEditTokens({ auraColor1 })}
                        />
                        <ColorControl
                          tokenKey="auraColor2"
                          highlighted={highlightedToken === 'auraColor2'}
                          label="自定义氛围光 2"
                          hint="页面左下地平漫射副光晕色"
                          value={editTokens.auraColor2}
                          defaultValue={defaultTokens.auraColor2}
                          swatches={swatches.auraColor2}
                          onChange={(auraColor2) => patchEditTokens({ auraColor2 })}
                        />
                      </div>
                    )}
                  </div>

                  {/* Home V3.5 Protection Sub-Card */}
                  <div
                    className={`ts-subcard ts-subcard--shield${
                      highlightedToken === 'applyToHomeHud' ? ' is-jump-highlight' : ''
                    }`}
                    data-theme-token="applyToHomeHud"
                  >
                    <div className="ts-subcard-row">
                      <div className="settings-row-main">
                        <strong className="settings-row-title">
                          同步强调色与材质至首页界面
                        </strong>
                        <span className="settings-row-hint">
                          默认关闭以保持首页原生风格；开启后仅同步首页卡片与按钮配色，不影响 3D 背景渲染效果。
                        </span>
                      </div>
                      <button
                        type="button"
                        className={`switch ${config.applyToHomeHud ? 'is-on' : ''}`}
                        role="switch"
                        aria-checked={config.applyToHomeHud}
                        aria-label="同步强调色与材质至首页界面"
                        onClick={() =>
                          commit({ ...config, applyToHomeHud: !config.applyToHomeHud })
                        }
                      >
                        <i />
                      </button>
                    </div>
                  </div>
                </>
              )}

              {/* TAB 6: Saved Slots & Share Portability */}
              {activeTab === 'library' && (
                <div className="ts-library-wrap">
                  {/* Save New Slot */}
                  <div className="ts-block">
                    <div className="ts-block-head">
                      <span className="ts-color-label">保存当前双轨配色方案</span>
                      <span className="ts-slot-count">
                        {savedSlots.length} / {MAX_SLOTS}
                      </span>
                    </div>
                    <div className="ts-slot-creator">
                      <input
                        type="text"
                        className="ts-text-input"
                        maxLength={32}
                        placeholder="为当前双轨方案命名，例如：深夜羊皮护眼…"
                        value={slotName}
                        onChange={(e) => setSlotName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') handleSaveSlot();
                        }}
                      />
                      <button
                        type="button"
                        className="obs-btn obs-btn--primary settings-action-btn"
                        disabled={savedSlots.length >= MAX_SLOTS}
                        onClick={handleSaveSlot}
                      >
                        <Icon name="plus" size={14} />
                        <span>保存为自定义方案</span>
                      </button>
                    </div>
                  </div>

                  {/* Saved Slots List */}
                  {savedSlots.length === 0 ? (
                    <div className="ts-slots-empty">
                      <Icon name="palette" size={20} />
                      <strong>还没有保存过自定义方案</strong>
                      <span>
                        调出顺眼的空夜与晨曦组合后，在上方命名保存即可随时一键切换。
                      </span>
                    </div>
                  ) : (
                    <div className="ts-slots-list">
                      {savedSlots.map((slot) => (
                        <div key={slot.id} className="ts-slot-card">
                          <div className="ts-slot-top">
                            <div className="ts-slot-swatches" aria-hidden="true">
                              <span
                                className="ts-slot-swatch-row"
                                style={{ backgroundColor: slot.dark.bg }}
                                title="空夜预览"
                              >
                                <span
                                  className="ts-slot-swatch-dot"
                                  style={{ backgroundColor: slot.dark.surface }}
                                />
                                <span
                                  className="ts-slot-swatch-dot"
                                  style={{ backgroundColor: slot.dark.accent }}
                                />
                                <span
                                  className="ts-slot-swatch-dot"
                                  style={{ backgroundColor: slot.dark.text }}
                                />
                              </span>
                              <span
                                className="ts-slot-swatch-row"
                                style={{ backgroundColor: slot.light.bg }}
                                title="晨曦预览"
                              >
                                <span
                                  className="ts-slot-swatch-dot"
                                  style={{ backgroundColor: slot.light.surface }}
                                />
                                <span
                                  className="ts-slot-swatch-dot"
                                  style={{ backgroundColor: slot.light.accent }}
                                />
                                <span
                                  className="ts-slot-swatch-dot"
                                  style={{ backgroundColor: slot.light.text }}
                                />
                              </span>
                            </div>

                            <div className="ts-slot-meta">
                              <span className="ts-slot-name">{slot.name}</span>
                              <span className="ts-slot-time">
                                更新于 {relativeTime(slot.updatedAt)}
                              </span>
                            </div>
                          </div>

                          <div className="ts-slot-actions">
                            <button
                              type="button"
                              className="ts-slot-btn ts-slot-btn--apply"
                              onClick={() => handleApplySlot(slot)}
                            >
                              <Icon name="check" size={12} />
                              <span>应用</span>
                            </button>
                            <button
                              type="button"
                              className="ts-slot-btn"
                              onClick={() => handleOverwriteSlot(slot)}
                            >
                              <Icon name="refresh" size={12} />
                              <span>覆盖更新</span>
                            </button>
                            <button
                              type="button"
                              className="ts-slot-btn ts-slot-btn--danger"
                              aria-label={`删除方案 ${slot.name}`}
                              onClick={() => handleDeleteSlot(slot)}
                            >
                              <Icon name="trash" size={12} />
                              <span>删除</span>
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Share Code & JSON Portability */}
                  <div className="ts-portability">
                    <div className="ts-block-head">
                      <span className="ts-color-label">分享码与 JSON 便携导入导出</span>
                      <span className="ts-block-hint">跨设备迁移或与同学分享你的护眼配色</span>
                    </div>

                    <div className="ts-port-actions">
                      <button
                        type="button"
                        className="ts-tool-btn"
                        onClick={() => void handleCopyShareCode()}
                      >
                        <Icon name="copy" size={13} />
                        <span>复制主题分享码</span>
                      </button>
                      <button
                        type="button"
                        className="ts-tool-btn"
                        onClick={handleExportThemeJson}
                      >
                        <Icon name="download" size={13} />
                        <span>导出主题 JSON</span>
                      </button>
                      <button
                        type="button"
                        className="ts-tool-btn"
                        onClick={() => importFileRef.current?.click()}
                      >
                        <Icon name="upload" size={13} />
                        <span>从 JSON 文件导入</span>
                      </button>
                      <button
                        type="button"
                        className="ts-tool-btn"
                        onClick={() => {
                          setImportOpen((v) => !v);
                          setImportError('');
                        }}
                      >
                        <span>{importOpen ? '收起粘贴框' : '粘贴分享码 / JSON'}</span>
                      </button>
                      <input
                        ref={importFileRef}
                        type="file"
                        accept="application/json,.json"
                        hidden
                        onChange={(e) => {
                          void handleImportFile(e.target.files?.[0]);
                          e.target.value = '';
                        }}
                      />
                    </div>

                    {importOpen && (
                      <div className="ts-import-box">
                        <textarea
                          className="ts-import-textarea"
                          placeholder="在此粘贴 ZHISTAR-THEME-V1:... 主题分享码，或导出的 JSON 内容"
                          value={importText}
                          onChange={(e) => {
                            setImportText(e.target.value);
                            if (importError) setImportError('');
                          }}
                        />
                        <div className="ts-import-foot">
                          <span className="ts-import-err" role="status">
                            {importError}
                          </span>
                          <button
                            type="button"
                            className="obs-btn obs-btn--primary settings-action-btn"
                            disabled={!importText.trim()}
                            onClick={() => applyImportedText(importText)}
                          >
                            应用导入
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
          </>
        )}
      </div>
    </div>
  );
}
