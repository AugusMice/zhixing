/**
 * 知星 · DIY 主题工坊核心引擎（Theme Studio Engine）
 * ---------------------------------------------------------------------------
 * 纯逻辑层 + 可选 DOM 写入层：顶层零浏览器副作用，可被 Node 22+ 单测直接 import。
 * 负责：
 * - 双主题（暗色 / 浅色）令牌规范化与容错恢复
 * - 8 套护眼、层次分明的内置预设（直击背景与卡片难以区分的痛点）
 * - 色彩数学、WCAG 对比度、背景-卡片视觉分离度评估与一键层次预设
 * - 基于任意强调色的和谐双主题自动生成器
 * - 完整 CSS 变量映射（老基础 token + Observatory token + Glass/3D token + --diy-* 桥接）
 * - 主题分享码（ZHISTAR-THEME-V1:...）与 JSON 编解码
 */

import type {
  CustomThemeSettings,
  CustomThemeSlot,
  ThemeFontStyle,
  ThemeModeTokens,
  ThemePaperTone,
} from '../types.ts';

export const THEME_UPDATED_EVENT = 'zx:theme-updated';

const SHARE_CODE_PREFIX = 'ZHISTAR-THEME-V1:';
const MAX_SAVED_SLOTS = 12;

const SCENE_OVERRIDE_KEYS = [
  '--scene-aura-1',
  '--scene-aura-2',
  '--scene-accent-tint',
  '--scene-edge-glow',
] as const;

export interface ThemePreset {
  id: string;
  name: string;
  tag: string;
  desc: string;
  fontStyle: ThemeFontStyle;
  paperTone: ThemePaperTone;
  dark: ThemeModeTokens;
  light: ThemeModeTokens;
}

/* ============================================================================
   默认双主题令牌（观测站原生）
   ============================================================================ */

export const DEFAULT_DARK_TOKENS: ThemeModeTokens = {
  bg: '#090c12',
  bgSoft: '#0d111a',
  surface: '#131824',
  surfaceElevated: '#1a2030',
  border: '#e2e8f0',

  text: '#eff1f5',
  text2: '#b6bfcc',
  text3: '#808b9e',

  accent: '#c4b79e',
  accent2: '#a89d88',
  btnPrimaryBg: '#f0efe9',
  btnPrimaryInk: '#10141d',

  ok: '#6eb89a',
  warn: '#d4ad75',
  bad: '#d4828b',
  mastered: '#9e95cc',
  untouched: '#626e82',

  surfaceAlpha: 0.78,
  glassBlur: 22,
  borderStrength: 1.0,
  shadowStrength: 1.0,
  radiusScale: 1.0,
  followSceneAura: true,
  auraIntensity: 1.0,
  auraColor1: '#7fb8ff',
  auraColor2: '#6ca6c6',
};

export const DEFAULT_LIGHT_TOKENS: ThemeModeTokens = {
  bg: '#f4f4f0',
  bgSoft: '#eaeae4',
  surface: '#ffffff',
  surfaceElevated: '#fcfcfa',
  border: '#0f172a',

  text: '#141821',
  text2: '#3b4454',
  text3: '#5f687a',

  accent: '#5e5648',
  accent2: '#3f506b',
  btnPrimaryBg: '#1c212c',
  btnPrimaryInk: '#f9fafb',

  ok: '#2f7d60',
  warn: '#9a6d2e',
  bad: '#b04c5a',
  mastered: '#5e5299',
  untouched: '#7e889b',

  surfaceAlpha: 0.88,
  glassBlur: 22,
  borderStrength: 1.0,
  shadowStrength: 1.0,
  radiusScale: 1.0,
  followSceneAura: true,
  auraIntensity: 1.0,
  auraColor1: '#749ed4',
  auraColor2: '#88b0ba',
};

/* ============================================================================
   8 套精选双主题预设（除观测站原生外，均针对底/卡分层专门调校）
   ============================================================================ */

export const THEME_PRESETS: ThemePreset[] = [
  {
    id: 'observatory_default',
    name: '观测站原生',
    tag: '原生双主题',
    desc: '空夜黑曜与晨曦白瓷的原始极简磨砂质感，保留观测大厅默认光影层次。',
    fontStyle: 'sans',
    paperTone: 'auto',
    dark: { ...DEFAULT_DARK_TOKENS },
    light: { ...DEFAULT_LIGHT_TOKENS },
  },
  {
    id: 'crisp_graphite',
    name: '石墨层次',
    tag: '推荐 · 高区分',
    desc: '深石墨底搭配清晰抬升卡片与柔白实感纸面，底卡边界分明且久看不刺眼。',
    fontStyle: 'sans',
    paperTone: 'ivory',
    dark: {
      bg: '#0e1117',
      bgSoft: '#151a23',
      surface: '#212734',
      surfaceElevated: '#2a3142',
      border: '#dbe4f0',
      text: '#f2f4f8',
      text2: '#bcc5d4',
      text3: '#8894a8',
      accent: '#d2c5ad',
      accent2: '#9fb4cf',
      btnPrimaryBg: '#f2f1ec',
      btnPrimaryInk: '#11151e',
      ok: '#6ec49f',
      warn: '#dbb372',
      bad: '#de838e',
      mastered: '#a89ee0',
      untouched: '#707d94',
      surfaceAlpha: 0.92,
      glassBlur: 16,
      borderStrength: 1.35,
      shadowStrength: 1.15,
      radiusScale: 1.0,
      followSceneAura: true,
      auraIntensity: 0.75,
      auraColor1: '#8db7e8',
      auraColor2: '#84a9b8',
    },
    light: {
      bg: '#e3e7ee',
      bgSoft: '#d7dde6',
      surface: '#fcfcfb',
      surfaceElevated: '#ffffff',
      border: '#172033',
      text: '#141923',
      text2: '#3c4657',
      text3: '#5e6a7e',
      accent: '#4e5a72',
      accent2: '#5c5346',
      btnPrimaryBg: '#1b2230',
      btnPrimaryInk: '#f8fafc',
      ok: '#287a5b',
      warn: '#996a26',
      bad: '#b44454',
      mastered: '#5c4f9c',
      untouched: '#778396',
      surfaceAlpha: 0.96,
      glassBlur: 14,
      borderStrength: 1.3,
      shadowStrength: 1.1,
      radiusScale: 1.0,
      followSceneAura: true,
      auraIntensity: 0.65,
      auraColor1: '#7ea2cc',
      auraColor2: '#92b0ba',
    },
  },
  {
    id: 'warm_parchment',
    name: '羊皮书房',
    tag: '暖纸护眼',
    desc: '浓缩咖啡核桃木与宣纸米白暖页，低蓝光衬线阅读气质，适合长时间刷题与阅读。',
    fontStyle: 'editorial',
    paperTone: 'warm',
    dark: {
      bg: '#120f0c',
      bgSoft: '#1b1612',
      surface: '#2d261f',
      surfaceElevated: '#383027',
      border: '#ede2d0',
      text: '#f5efe6',
      text2: '#cbbda9',
      text3: '#9a8b77',
      accent: '#deb476',
      accent2: '#c29268',
      btnPrimaryBg: '#f3e8d6',
      btnPrimaryInk: '#1c1611',
      ok: '#78be93',
      warn: '#e0b164',
      bad: '#df857e',
      mastered: '#b59fd6',
      untouched: '#807465',
      surfaceAlpha: 0.94,
      glassBlur: 14,
      borderStrength: 1.3,
      shadowStrength: 1.1,
      radiusScale: 1.0,
      followSceneAura: false,
      auraIntensity: 0.65,
      auraColor1: '#d9a86c',
      auraColor2: '#b38b67',
    },
    light: {
      bg: '#e6dcc9',
      bgSoft: '#dbd0ba',
      surface: '#faf6ed',
      surfaceElevated: '#fffdf7',
      border: '#332518',
      text: '#221b14',
      text2: '#524536',
      text3: '#726352',
      accent: '#7d5628',
      accent2: '#6e4e3d',
      btnPrimaryBg: '#2c2218',
      btnPrimaryInk: '#fbf7ef',
      ok: '#317552',
      warn: '#99641f',
      bad: '#ae4944',
      mastered: '#6a5294',
      untouched: '#8b7e6d',
      surfaceAlpha: 0.97,
      glassBlur: 12,
      borderStrength: 1.28,
      shadowStrength: 1.05,
      radiusScale: 1.0,
      followSceneAura: false,
      auraIntensity: 0.55,
      auraColor1: '#d4b383',
      auraColor2: '#bfa486',
    },
  },
  {
    id: 'sage_study',
    name: '松林书桌',
    tag: '护眼绿调',
    desc: '松针暗夜配苔雾卡片，昼间转为柔沙浅绿书桌，舒缓视觉疲劳且层次分明。',
    fontStyle: 'sans',
    paperTone: 'ivory',
    dark: {
      bg: '#0b1311',
      bgSoft: '#121e1a',
      surface: '#1d2c27',
      surfaceElevated: '#253832',
      border: '#d6ebe3',
      text: '#edf5f1',
      text2: '#b2c9c0',
      text3: '#7e9a8f',
      accent: '#7ec9a8',
      accent2: '#8db8b5',
      btnPrimaryBg: '#e8f4ee',
      btnPrimaryInk: '#0f1c18',
      ok: '#68cc9f',
      warn: '#d9b574',
      bad: '#df858f',
      mastered: '#a4a0db',
      untouched: '#6b8279',
      surfaceAlpha: 0.92,
      glassBlur: 16,
      borderStrength: 1.32,
      shadowStrength: 1.1,
      radiusScale: 1.0,
      followSceneAura: false,
      auraIntensity: 0.7,
      auraColor1: '#6bc2a0',
      auraColor2: '#6da8b0',
    },
    light: {
      bg: '#dbe7df',
      bgSoft: '#ceddd3',
      surface: '#f8fbf9',
      surfaceElevated: '#ffffff',
      border: '#142921',
      text: '#13211b',
      text2: '#3b5248',
      text3: '#5a7368',
      accent: '#286b54',
      accent2: '#31626b',
      btnPrimaryBg: '#163026',
      btnPrimaryInk: '#f4faf7',
      ok: '#227a57',
      warn: '#976924',
      bad: '#b34654',
      mastered: '#5c5299',
      untouched: '#70857c',
      surfaceAlpha: 0.96,
      glassBlur: 14,
      borderStrength: 1.28,
      shadowStrength: 1.05,
      radiusScale: 1.0,
      followSceneAura: false,
      auraIntensity: 0.6,
      auraColor1: '#7ebaa0',
      auraColor2: '#89b5ba',
    },
  },
  {
    id: 'midnight_nord',
    name: '极夜深蓝',
    tag: '冷静专注',
    desc: '靛夜极光与冰岩蓝灰层次，昼间雾蓝霜白纸面，契合理科演算与深度专注。',
    fontStyle: 'sans',
    paperTone: 'ivory',
    dark: {
      bg: '#0b111d',
      bgSoft: '#121b2d',
      surface: '#1e2a40',
      surfaceElevated: '#273652',
      border: '#d8e4f8',
      text: '#eef3fb',
      text2: '#b5c5dc',
      text3: '#8094b3',
      accent: '#8cb8f0',
      accent2: '#7dc0cf',
      btnPrimaryBg: '#edf3fc',
      btnPrimaryInk: '#0e1624',
      ok: '#6bc4a6',
      warn: '#dcb574',
      bad: '#e08594',
      mastered: '#a89fe6',
      untouched: '#6a7d9c',
      surfaceAlpha: 0.92,
      glassBlur: 18,
      borderStrength: 1.32,
      shadowStrength: 1.15,
      radiusScale: 1.0,
      followSceneAura: false,
      auraIntensity: 0.78,
      auraColor1: '#76aef0',
      auraColor2: '#68b4c9',
    },
    light: {
      bg: '#dfe6f2',
      bgSoft: '#d2dceb',
      surface: '#f9fbfe',
      surfaceElevated: '#ffffff',
      border: '#13213b',
      text: '#131c2e',
      text2: '#3c4b66',
      text3: '#5c6d8a',
      accent: '#2e558a',
      accent2: '#2c6878',
      btnPrimaryBg: '#182640',
      btnPrimaryInk: '#f6f9fe',
      ok: '#257a5f',
      warn: '#996a25',
      bad: '#b4455a',
      mastered: '#5c4fa1',
      untouched: '#71819c',
      surfaceAlpha: 0.96,
      glassBlur: 14,
      borderStrength: 1.3,
      shadowStrength: 1.1,
      radiusScale: 1.0,
      followSceneAura: false,
      auraIntensity: 0.62,
      auraColor1: '#7da5db',
      auraColor2: '#7fb5c4',
    },
  },
  {
    id: 'ink_monochrome',
    name: '纯粹墨白',
    tag: '实色高对比',
    desc: '彻底关闭毛玻璃与背景光晕，采用纯实色面板与清晰描边，追求极致锐利与低性能开销。',
    fontStyle: 'sans',
    paperTone: 'ivory',
    dark: {
      bg: '#080a0e',
      bgSoft: '#13161d',
      surface: '#262b35',
      surfaceElevated: '#313745',
      border: '#eef2f7',
      text: '#f8f9fb',
      text2: '#c2c8d4',
      text3: '#9099ab',
      accent: '#e2e5ec',
      accent2: '#b8c0cf',
      btnPrimaryBg: '#f5f6f8',
      btnPrimaryInk: '#0c0e12',
      ok: '#6fd1a6',
      warn: '#e3bb74',
      bad: '#eb8895',
      mastered: '#b3a9eb',
      untouched: '#7b8496',
      surfaceAlpha: 1.0,
      glassBlur: 0,
      borderStrength: 1.55,
      shadowStrength: 0.9,
      radiusScale: 0.85,
      followSceneAura: false,
      auraIntensity: 0,
      auraColor1: '#9aa4b8',
      auraColor2: '#7d8799',
    },
    light: {
      bg: '#dcdfe6',
      bgSoft: '#cfd3dc',
      surface: '#ffffff',
      surfaceElevated: '#ffffff',
      border: '#10141c',
      text: '#101218',
      text2: '#3e4452',
      text3: '#5e6575',
      accent: '#242936',
      accent2: '#434b5e',
      btnPrimaryBg: '#14171f',
      btnPrimaryInk: '#ffffff',
      ok: '#227a57',
      warn: '#99661f',
      bad: '#b83f4f',
      mastered: '#594b9e',
      untouched: '#747c8c',
      surfaceAlpha: 1.0,
      glassBlur: 0,
      borderStrength: 1.55,
      shadowStrength: 0.85,
      radiusScale: 0.85,
      followSceneAura: false,
      auraIntensity: 0,
      auraColor1: '#8b93a3',
      auraColor2: '#757d8c',
    },
  },
  {
    id: 'dusk_violet',
    name: '暮光星云',
    tag: '柔和紫雾',
    desc: '深靛紫夜空与暮紫浮层，昼间切换浅熏衣灰与暖白卡，典雅柔和而不失边界感。',
    fontStyle: 'sans',
    paperTone: 'ivory',
    dark: {
      bg: '#0e0c18',
      bgSoft: '#161325',
      surface: '#26223b',
      surfaceElevated: '#312c4c',
      border: '#e5dff7',
      text: '#f2effb',
      text2: '#bfb8d8',
      text3: '#8e86ad',
      accent: '#bca8f5',
      accent2: '#95b2eb',
      btnPrimaryBg: '#f2eefc',
      btnPrimaryInk: '#151126',
      ok: '#70c4a4',
      warn: '#deb676',
      bad: '#e3879c',
      mastered: '#c2a6ff',
      untouched: '#777094',
      surfaceAlpha: 0.92,
      glassBlur: 18,
      borderStrength: 1.32,
      shadowStrength: 1.15,
      radiusScale: 1.05,
      followSceneAura: false,
      auraIntensity: 0.78,
      auraColor1: '#a890eb',
      auraColor2: '#82a2e0',
    },
    light: {
      bg: '#e4dff0',
      bgSoft: '#d8d1e8',
      surface: '#fbfafe',
      surfaceElevated: '#ffffff',
      border: '#1f1836',
      text: '#1a162b',
      text2: '#494163',
      text3: '#686082',
      accent: '#5d469c',
      accent2: '#475c96',
      btnPrimaryBg: '#241c3d',
      btnPrimaryInk: '#f8f6fe',
      ok: '#277a5d',
      warn: '#996a26',
      bad: '#b54560',
      mastered: '#6248a8',
      untouched: '#7c7594',
      surfaceAlpha: 0.96,
      glassBlur: 14,
      borderStrength: 1.3,
      shadowStrength: 1.08,
      radiusScale: 1.05,
      followSceneAura: false,
      auraIntensity: 0.62,
      auraColor1: '#a28ed9',
      auraColor2: '#8fa5d6',
    },
  },
  {
    id: 'rose_copper',
    name: '晚霞赤铜',
    tag: '温润人文',
    desc: '暗酒褐与烟梅卡映衬玫瑰赤铜点缀，昼间柔樱浅灰与暖白卡，温润精致。',
    fontStyle: 'serif',
    paperTone: 'warm',
    dark: {
      bg: '#130d11',
      bgSoft: '#1d141a',
      surface: '#2e2229',
      surfaceElevated: '#3a2b34',
      border: '#f2dfe6',
      text: '#f7eff2',
      text2: '#ceb9c2',
      text3: '#9c848f',
      accent: '#e3a396',
      accent2: '#d4ab87',
      btnPrimaryBg: '#f7ecee',
      btnPrimaryInk: '#1d1319',
      ok: '#74c29d',
      warn: '#e0b372',
      bad: '#e68496',
      mastered: '#b89ed9',
      untouched: '#826e78',
      surfaceAlpha: 0.93,
      glassBlur: 16,
      borderStrength: 1.32,
      shadowStrength: 1.12,
      radiusScale: 1.05,
      followSceneAura: false,
      auraIntensity: 0.72,
      auraColor1: '#de968c',
      auraColor2: '#c9a087',
    },
    light: {
      bg: '#ebdfe2',
      bgSoft: '#e0d1d5',
      surface: '#fcf9fa',
      surfaceElevated: '#ffffff',
      border: '#301a22',
      text: '#24171c',
      text2: '#574049',
      text3: '#785e68',
      accent: '#8a4957',
      accent2: '#875b45',
      btnPrimaryBg: '#311d24',
      btnPrimaryInk: '#fdf8f9',
      ok: '#2b7859',
      warn: '#9c6725',
      bad: '#b84258',
      mastered: '#684e99',
      untouched: '#8a747d',
      surfaceAlpha: 0.96,
      glassBlur: 14,
      borderStrength: 1.28,
      shadowStrength: 1.06,
      radiusScale: 1.05,
      followSceneAura: false,
      auraIntensity: 0.58,
      auraColor1: '#d49aa6',
      auraColor2: '#cca897',
    },
  },
];

export const DEFAULT_CUSTOM_THEME: CustomThemeSettings = {
  enabled: false,
  activePresetId: 'observatory_default',
  dark: { ...DEFAULT_DARK_TOKENS },
  light: { ...DEFAULT_LIGHT_TOKENS },
  fontStyle: 'sans',
  paperTone: 'auto',
  applyToHomeHud: false,
  savedSlots: [],
};

/* ============================================================================
   色彩与对比度工具
   ============================================================================ */

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

function roundTo(value: number, decimals: number): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

export function isValidHexColor(value: string): boolean {
  if (typeof value !== 'string') return false;
  return /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(value.trim());
}

export function normalizeHexColor(value: string, fallback: string): string {
  const clean = typeof value === 'string' ? value.trim() : '';
  if (/^#[0-9a-fA-F]{6}$/.test(clean)) return clean.toLowerCase();
  if (/^#[0-9a-fA-F]{3}$/.test(clean)) {
    const r = clean[1];
    const g = clean[2];
    const b = clean[3];
    return `#${r}${r}${g}${g}${b}${b}`.toLowerCase();
  }
  const cleanFallback = typeof fallback === 'string' ? fallback.trim() : '';
  if (/^#[0-9a-fA-F]{6}$/.test(cleanFallback)) return cleanFallback.toLowerCase();
  if (/^#[0-9a-fA-F]{3}$/.test(cleanFallback)) {
    const r = cleanFallback[1];
    const g = cleanFallback[2];
    const b = cleanFallback[3];
    return `#${r}${r}${g}${g}${b}${b}`.toLowerCase();
  }
  return '#000000';
}

export function hexToRgb(hex: string): [number, number, number] {
  const norm = normalizeHexColor(hex, '#000000');
  const num = Number.parseInt(norm.slice(1), 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

export function rgbToHex(r: number, g: number, b: number): string {
  const toHex = (c: number) =>
    Math.round(clamp(c, 0, 255))
      .toString(16)
      .padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

export function mixHex(hexA: string, hexB: string, ratioB: number): string {
  const t = Number.isFinite(ratioB) ? clamp(ratioB, 0, 1) : 0;
  const [ar, ag, ab] = hexToRgb(hexA);
  const [br, bg, bb] = hexToRgb(hexB);
  return rgbToHex(ar + (br - ar) * t, ag + (bg - ag) * t, ab + (bb - ab) * t);
}

export function rgba(hex: string, alpha: number): string {
  const [r, g, b] = hexToRgb(hex);
  const a = roundTo(clamp(alpha, 0, 1), 3);
  return `rgba(${r}, ${g}, ${b}, ${a})`;
}

export function relativeLuminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((channel) => {
    const s = channel / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrastRatio(hexA: string, hexB: string): number {
  const lumA = relativeLuminance(hexA);
  const lumB = relativeLuminance(hexB);
  const lighter = Math.max(lumA, lumB);
  const darker = Math.min(lumA, lumB);
  return (lighter + 0.05) / (darker + 0.05);
}

export function wcagGrade(ratio: number): {
  level: 'AAA' | 'AA' | 'AA-Large' | 'Low';
  label: string;
  ok: boolean;
} {
  if (!Number.isFinite(ratio) || ratio < 3) {
    return { level: 'Low', label: '对比偏低', ok: false };
  }
  if (ratio >= 7) {
    return { level: 'AAA', label: 'AAA 极佳', ok: true };
  }
  if (ratio >= 4.5) {
    return { level: 'AA', label: 'AA 舒适', ok: true };
  }
  return { level: 'AA-Large', label: '大字可用', ok: false };
}

/** 感知明度 L（0..100，基于 sRGB Rec.709 亮度权重） */
function perceivedLightness(hex: string): number {
  const [r, g, b] = hexToRgb(hex);
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 2.55;
}

export function surfaceSeparationInfo(
  bgHex: string,
  surfaceHex: string,
): {
  deltaL: number;
  ratio: number;
  level: 'flat' | 'soft' | 'clear' | 'crisp';
  label: string;
} {
  const deltaL = roundTo(Math.abs(perceivedLightness(bgHex) - perceivedLightness(surfaceHex)), 1);
  const ratio = roundTo(contrastRatio(bgHex, surfaceHex), 2);
  if (deltaL >= 12) {
    return { deltaL, ratio, level: 'crisp', label: '边界分明' };
  }
  if (deltaL >= 8) {
    return { deltaL, ratio, level: 'clear', label: '层次清晰' };
  }
  if (deltaL >= 5) {
    return { deltaL, ratio, level: 'soft', label: '柔和区分' };
  }
  return { deltaL, ratio, level: 'flat', label: '底卡偏近' };
}

export function pickReadableInk(bgHex: string): string {
  const darkInk = '#10141d';
  const lightInk = '#f7f8fa';
  return contrastRatio(bgHex, darkInk) >= contrastRatio(bgHex, lightInk) ? darkInk : lightInk;
}

/* ============================================================================
   HSL 内部工具 & 层次 / 和谐主题生成
   ============================================================================ */

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  const rn = clamp(r, 0, 255) / 255;
  const gn = clamp(g, 0, 255) / 255;
  const bn = clamp(b, 0, 255) / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l * 100];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === rn) {
    h = (gn - bn) / d + (gn < bn ? 6 : 0);
  } else if (max === gn) {
    h = (bn - rn) / d + 2;
  } else {
    h = (rn - gn) / d + 4;
  }
  return [(h * 60 + 360) % 360, s * 100, l * 100];
}

function hslToHex(h: number, s: number, l: number): string {
  const hh = ((h % 360) + 360) % 360;
  const ss = clamp(s, 0, 100) / 100;
  const ll = clamp(l, 0, 100) / 100;
  const c = (1 - Math.abs(2 * ll - 1)) * ss;
  const x = c * (1 - Math.abs(((hh / 60) % 2) - 1));
  const m = ll - c / 2;
  let r1 = 0;
  let g1 = 0;
  let b1 = 0;
  if (hh < 60) {
    [r1, g1, b1] = [c, x, 0];
  } else if (hh < 120) {
    [r1, g1, b1] = [x, c, 0];
  } else if (hh < 180) {
    [r1, g1, b1] = [0, c, x];
  } else if (hh < 240) {
    [r1, g1, b1] = [0, x, c];
  } else if (hh < 300) {
    [r1, g1, b1] = [x, 0, c];
  } else {
    [r1, g1, b1] = [c, 0, x];
  }
  return rgbToHex((r1 + m) * 255, (g1 + m) * 255, (b1 + m) * 255);
}

function blendHue(h1: number, h2: number, weight2: number): number {
  const diff = ((((h2 - h1) % 360) + 540) % 360) - 180;
  return (h1 + diff * clamp(weight2, 0, 1) + 360) % 360;
}

/** 保持色相不变，调整明度直到相对于背景面满足最小对比度 */
function tuneReadableAccent(
  hue: number,
  sat: number,
  initialLight: number,
  surfaceHex: string,
  mode: 'dark' | 'light',
  minContrast: number,
): string {
  let light = clamp(initialLight, 8, 92);
  let candidate = hslToHex(hue, sat, light);
  for (let step = 0; step < 30; step += 1) {
    if (contrastRatio(candidate, surfaceHex) >= minContrast) return candidate;
    light = mode === 'dark' ? Math.min(92, light + 2.5) : Math.max(12, light - 2.5);
    candidate = hslToHex(hue, sat, light);
  }
  return candidate;
}

/** 按目标感知明度差调整背景/卡片对，保留原本色相气质 */
function adjustSurfaceForDelta(
  bgHex: string,
  surfaceHex: string,
  mode: 'dark' | 'light',
  targetDeltaL: number,
  borderHex: string,
): { bg: string; surface: string } {
  let bg = normalizeHexColor(bgHex, mode === 'light' ? '#e5e8ee' : '#0b0e14');
  let surface = normalizeHexColor(surfaceHex, mode === 'light' ? '#ffffff' : '#1e2430');

  if (mode === 'dark') {
    if (perceivedLightness(bg) > 9) {
      bg = mixHex(bg, '#07090e', 0.35);
    }
    const bgL = perceivedLightness(bg);
    if (perceivedLightness(surface) < bgL + targetDeltaL) {
      for (let i = 1; i <= 40; i += 1) {
        const candidate = mixHex(surface, '#eef2fa', i * 0.015);
        if (perceivedLightness(candidate) >= bgL + targetDeltaL) {
          surface = candidate;
          break;
        }
      }
    }
  } else {
    if (perceivedLightness(surface) < 97.5) {
      surface = mixHex(surface, '#ffffff', 0.72);
    }
    const surfL = perceivedLightness(surface);
    if (surfL - perceivedLightness(bg) < targetDeltaL) {
      const anchor = mixHex(borderHex, '#1c2433', 0.5);
      for (let i = 1; i <= 40; i += 1) {
        const candidate = mixHex(bg, anchor, i * 0.012);
        if (surfL - perceivedLightness(candidate) >= targetDeltaL) {
          bg = candidate;
          break;
        }
      }
    }
  }

  return { bg, surface };
}

export function applySeparationPreset(
  tokens: ThemeModeTokens,
  mode: 'dark' | 'light',
  level: 'soft' | 'clear' | 'solid',
): ThemeModeTokens {
  const base = normalizeModeTokens(tokens, mode);
  const isLight = mode === 'light';

  if (level === 'soft') {
    const bg = base.bg;
    let surface = base.surface;
    const currentDelta = Math.abs(perceivedLightness(bg) - perceivedLightness(surface));
    if (currentDelta < 5.2) {
      surface = isLight ? mixHex(surface, '#ffffff', 0.55) : mixHex(bg, '#ffffff', 0.075);
    } else if (currentDelta > 7.8) {
      surface = mixHex(bg, surface, 0.72);
    }
    const bgSoft = isLight
      ? mixHex(bg, base.border, 0.04)
      : mixHex(bg, surface, 0.36);
    const surfaceElevated = isLight
      ? mixHex(surface, '#ffffff', 0.6)
      : mixHex(surface, '#ffffff', 0.06);
    return normalizeModeTokens(
      {
        ...base,
        bg,
        bgSoft,
        surface,
        surfaceElevated,
        surfaceAlpha: isLight ? 0.84 : 0.74,
        glassBlur: 24,
        borderStrength: 0.9,
        shadowStrength: 0.95,
      },
      mode,
    );
  }

  if (level === 'clear') {
    const { bg, surface } = adjustSurfaceForDelta(base.bg, base.surface, mode, 9.2, base.border);
    const bgSoft = isLight ? mixHex(bg, base.border, 0.06) : mixHex(bg, surface, 0.36);
    const surfaceElevated = isLight
      ? mixHex(surface, '#ffffff', 0.75)
      : mixHex(surface, '#ffffff', 0.075);
    let text = base.text;
    if (contrastRatio(text, surface) < 7) {
      text = isLight ? mixHex(text, '#0c1018', 0.5) : mixHex(text, '#f7f9fc', 0.5);
    }
    return normalizeModeTokens(
      {
        ...base,
        bg,
        bgSoft,
        surface,
        surfaceElevated,
        text,
        surfaceAlpha: isLight ? 0.96 : 0.9,
        glassBlur: 16,
        borderStrength: 1.35,
        shadowStrength: 1.15,
      },
      mode,
    );
  }

  // 'solid': 纯实色高对比层次，彻底去除毛玻璃与背景光晕
  const { bg, surface } = adjustSurfaceForDelta(
    isLight ? base.bg : mixHex(base.bg, '#06080c', 0.35),
    isLight ? '#ffffff' : base.surface,
    mode,
    12.5,
    base.border,
  );
  const bgSoft = isLight ? mixHex(bg, base.border, 0.075) : mixHex(bg, surface, 0.34);
  const surfaceElevated = isLight ? '#ffffff' : mixHex(surface, '#ffffff', 0.085);
  let text = base.text;
  if (contrastRatio(text, surface) < 7) {
    text = isLight ? '#10131a' : '#f7f9fc';
  }
  return normalizeModeTokens(
    {
      ...base,
      bg,
      bgSoft,
      surface,
      surfaceElevated,
      text,
      surfaceAlpha: 1.0,
      glassBlur: 0,
      borderStrength: 1.55,
      shadowStrength: 0.9,
      followSceneAura: false,
      auraIntensity: 0,
    },
    mode,
  );
}

export function generateHarmoniousModeTokens(
  accentHex: string,
  mode: 'dark' | 'light',
  warmth: 'cool' | 'neutral' | 'warm',
): ThemeModeTokens {
  const safeAccent = normalizeHexColor(accentHex, mode === 'light' ? '#4e5a72' : '#8cb8f0');
  const [r, g, b] = hexToRgb(safeAccent);
  const [rawHue, rawSat] = rgbToHsl(r, g, b);
  const isNearGray = rawSat < 7;

  const warmthAnchor = warmth === 'cool' ? 215 : warmth === 'warm' ? 35 : 220;
  const primaryHue = isNearGray ? warmthAnchor : rawHue;
  const surfaceHue =
    warmth === 'neutral'
      ? primaryHue
      : blendHue(primaryHue, warmthAnchor, isNearGray ? 1 : 0.42);
  const secondaryHue = (primaryHue + 28) % 360;

  const isLight = mode === 'light';
  const satBg = warmth === 'neutral' ? (isLight ? 14 : 16) : isLight ? 24 : 22;
  const satSurface = warmth === 'neutral' ? (isLight ? 12 : 18) : isLight ? 18 : 24;
  const accentSat = isNearGray ? 14 : clamp(rawSat, 36, 72);

  if (!isLight) {
    const bg = hslToHex(surfaceHue, satBg, 5.4);
    const bgSoft = hslToHex(surfaceHue, satBg, 9.2);
    let surface = hslToHex(surfaceHue, satSurface, 15.8);
    if (surfaceSeparationInfo(bg, surface).deltaL < 8.6) {
      surface = adjustSurfaceForDelta(bg, surface, 'dark', 9.2, '#e2e8f0').surface;
    }
    const surfaceElevated = hslToHex(surfaceHue, satSurface, 21.2);
    const border = hslToHex(surfaceHue, 24, 88);

    const text = hslToHex(surfaceHue, 16, 95);
    const text2 = hslToHex(surfaceHue, 16, 77);
    const text3 = hslToHex(surfaceHue, 14, 59);

    const accent = tuneReadableAccent(primaryHue, accentSat, 72, surface, 'dark', 5.0);
    const accent2 = tuneReadableAccent(secondaryHue, Math.max(24, accentSat * 0.78), 68, surface, 'dark', 4.6);
    const btnPrimaryBg = hslToHex(primaryHue, isNearGray ? 8 : 20, 93);
    const btnPrimaryInk = pickReadableInk(btnPrimaryBg);

    return normalizeModeTokens(
      {
        bg,
        bgSoft,
        surface,
        surfaceElevated,
        border,
        text,
        text2,
        text3,
        accent,
        accent2,
        btnPrimaryBg,
        btnPrimaryInk,
        ok: warmth === 'warm' ? '#78c296' : '#6cc4a2',
        warn: '#deb472',
        bad: '#e08491',
        mastered: '#ab9ee6',
        untouched: hslToHex(surfaceHue, 14, 50),
        surfaceAlpha: 0.92,
        glassBlur: 18,
        borderStrength: 1.28,
        shadowStrength: 1.12,
        radiusScale: 1.0,
        followSceneAura: false,
        auraIntensity: 0.8,
        auraColor1: accent,
        auraColor2: accent2,
      },
      'dark',
    );
  }

  // Light mode
  let bg = hslToHex(surfaceHue, satBg, 88.2);
  const surface = hslToHex(surfaceHue, Math.min(satSurface, 18), 98.8);
  if (surfaceSeparationInfo(bg, surface).deltaL < 8.8) {
    bg = adjustSurfaceForDelta(bg, surface, 'light', 9.2, '#141c2e').bg;
  }
  const bgSoft = mixHex(bg, '#141b29', 0.065);
  const surfaceElevated = '#ffffff';
  const border = hslToHex(surfaceHue, 26, 15);

  const text = hslToHex(surfaceHue, 24, 11);
  const text2 = hslToHex(surfaceHue, 18, 29);
  const text3 = hslToHex(surfaceHue, 14, 43);

  const accent = tuneReadableAccent(primaryHue, accentSat, 36, surface, 'light', 5.0);
  const accent2 = tuneReadableAccent(secondaryHue, Math.max(24, accentSat * 0.78), 38, surface, 'light', 4.6);
  const btnPrimaryBg = hslToHex(primaryHue, isNearGray ? 14 : 30, 18);
  const btnPrimaryInk = pickReadableInk(btnPrimaryBg);

  return normalizeModeTokens(
    {
      bg,
      bgSoft,
      surface,
      surfaceElevated,
      border,
      text,
      text2,
      text3,
      accent,
      accent2,
      btnPrimaryBg,
      btnPrimaryInk,
      ok: warmth === 'warm' ? '#2e7754' : '#267a5c',
      warn: '#996722',
      bad: '#b44355',
      mastered: '#5c4d9e',
      untouched: hslToHex(surfaceHue, 14, 52),
      surfaceAlpha: 0.96,
      glassBlur: 14,
      borderStrength: 1.28,
      shadowStrength: 1.06,
      radiusScale: 1.0,
      followSceneAura: false,
      auraIntensity: 0.65,
      auraColor1: hslToHex(primaryHue, Math.min(54, accentSat), 68),
      auraColor2: hslToHex(secondaryHue, Math.min(46, accentSat * 0.85), 70),
    },
    'light',
  );
}

/* ============================================================================
   配置规范化（容错处理残缺 / 损坏 / 外部导入数据）
   ============================================================================ */

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function normalizeFontStyle(value: unknown): ThemeFontStyle {
  if (value === 'serif' || value === 'editorial' || value === 'sans') return value;
  return 'sans';
}

function normalizePaperTone(value: unknown): ThemePaperTone {
  if (value === 'ivory' || value === 'warm' || value === 'dark' || value === 'auto') return value;
  return 'auto';
}

function normalizeNumber(
  value: unknown,
  fallback: number,
  min: number,
  max: number,
  decimals: number,
): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return roundTo(clamp(value, min, max), decimals);
}

export function normalizeModeTokens(
  raw: Partial<ThemeModeTokens> | undefined,
  mode: 'dark' | 'light',
): ThemeModeTokens {
  const defaults = mode === 'light' ? DEFAULT_LIGHT_TOKENS : DEFAULT_DARK_TOKENS;
  const src = isPlainObject(raw) ? (raw as Partial<ThemeModeTokens>) : {};

  return {
    bg: normalizeHexColor(src.bg ?? '', defaults.bg),
    bgSoft: normalizeHexColor(src.bgSoft ?? '', defaults.bgSoft),
    surface: normalizeHexColor(src.surface ?? '', defaults.surface),
    surfaceElevated: normalizeHexColor(src.surfaceElevated ?? '', defaults.surfaceElevated),
    border: normalizeHexColor(src.border ?? '', defaults.border),

    text: normalizeHexColor(src.text ?? '', defaults.text),
    text2: normalizeHexColor(src.text2 ?? '', defaults.text2),
    text3: normalizeHexColor(src.text3 ?? '', defaults.text3),

    accent: normalizeHexColor(src.accent ?? '', defaults.accent),
    accent2: normalizeHexColor(src.accent2 ?? '', defaults.accent2),
    btnPrimaryBg: normalizeHexColor(src.btnPrimaryBg ?? '', defaults.btnPrimaryBg),
    btnPrimaryInk: normalizeHexColor(src.btnPrimaryInk ?? '', defaults.btnPrimaryInk),

    ok: normalizeHexColor(src.ok ?? '', defaults.ok),
    warn: normalizeHexColor(src.warn ?? '', defaults.warn),
    bad: normalizeHexColor(src.bad ?? '', defaults.bad),
    mastered: normalizeHexColor(src.mastered ?? '', defaults.mastered),
    untouched: normalizeHexColor(src.untouched ?? '', defaults.untouched),

    surfaceAlpha: normalizeNumber(src.surfaceAlpha, defaults.surfaceAlpha, 0.45, 1.0, 2),
    glassBlur: normalizeNumber(src.glassBlur, defaults.glassBlur, 0, 36, 0),
    borderStrength: normalizeNumber(src.borderStrength, defaults.borderStrength, 0.4, 2.0, 2),
    shadowStrength: normalizeNumber(src.shadowStrength, defaults.shadowStrength, 0, 2.0, 2),
    radiusScale: normalizeNumber(src.radiusScale, defaults.radiusScale, 0.5, 1.5, 2),
    followSceneAura:
      typeof src.followSceneAura === 'boolean' ? src.followSceneAura : defaults.followSceneAura,
    auraIntensity: normalizeNumber(src.auraIntensity, defaults.auraIntensity, 0, 2.0, 2),
    auraColor1: normalizeHexColor(src.auraColor1 ?? '', defaults.auraColor1),
    auraColor2: normalizeHexColor(src.auraColor2 ?? '', defaults.auraColor2),
  };
}

function normalizeSavedSlots(raw: unknown): CustomThemeSlot[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: CustomThemeSlot[] = [];

  for (let i = 0; i < raw.length && out.length < MAX_SAVED_SLOTS; i += 1) {
    const item = raw[i];
    if (!isPlainObject(item)) continue;
    const rawId = typeof item.id === 'string' ? item.id.trim() : '';
    const id = rawId || `slot-${i + 1}`;
    if (seen.has(id)) continue;
    seen.add(id);

    const rawName = typeof item.name === 'string' ? item.name.trim() : '';
    const name = (rawName || `方案 ${out.length + 1}`).slice(0, 32);
    const updatedAt =
      typeof item.updatedAt === 'number' && Number.isFinite(item.updatedAt) && item.updatedAt > 0
        ? Math.floor(item.updatedAt)
        : Date.now();

    out.push({
      id,
      name,
      updatedAt,
      dark: normalizeModeTokens(
        isPlainObject(item.dark) ? (item.dark as Partial<ThemeModeTokens>) : undefined,
        'dark',
      ),
      light: normalizeModeTokens(
        isPlainObject(item.light) ? (item.light as Partial<ThemeModeTokens>) : undefined,
        'light',
      ),
      fontStyle: normalizeFontStyle(item.fontStyle),
      paperTone: normalizePaperTone(item.paperTone),
      applyToHomeHud: Boolean(item.applyToHomeHud),
    });
  }

  return out;
}

export function normalizeCustomTheme(
  raw?: Partial<CustomThemeSettings> | null,
): CustomThemeSettings {
  if (!isPlainObject(raw)) {
    return {
      enabled: DEFAULT_CUSTOM_THEME.enabled,
      activePresetId: DEFAULT_CUSTOM_THEME.activePresetId,
      dark: { ...DEFAULT_DARK_TOKENS },
      light: { ...DEFAULT_LIGHT_TOKENS },
      fontStyle: DEFAULT_CUSTOM_THEME.fontStyle,
      paperTone: DEFAULT_CUSTOM_THEME.paperTone,
      applyToHomeHud: DEFAULT_CUSTOM_THEME.applyToHomeHud,
      savedSlots: [],
    };
  }

  const activePresetId =
    typeof raw.activePresetId === 'string' && raw.activePresetId.trim()
      ? raw.activePresetId.trim()
      : undefined;

  return {
    enabled: typeof raw.enabled === 'boolean' ? raw.enabled : false,
    ...(activePresetId ? { activePresetId } : {}),
    dark: normalizeModeTokens(
      isPlainObject(raw.dark) ? (raw.dark as Partial<ThemeModeTokens>) : undefined,
      'dark',
    ),
    light: normalizeModeTokens(
      isPlainObject(raw.light) ? (raw.light as Partial<ThemeModeTokens>) : undefined,
      'light',
    ),
    fontStyle: normalizeFontStyle(raw.fontStyle),
    paperTone: normalizePaperTone(raw.paperTone),
    applyToHomeHud: typeof raw.applyToHomeHud === 'boolean' ? raw.applyToHomeHud : false,
    savedSlots: normalizeSavedSlots(raw.savedSlots),
  };
}

/* ============================================================================
   CSS 变量计算（全站统一映射）
   ============================================================================ */

export function computeThemeCssVars(
  tokens: ThemeModeTokens,
  mode: 'dark' | 'light',
): Record<string, string> {
  const t = normalizeModeTokens(tokens, mode);
  const isLight = mode === 'light';

  const solid = t.surfaceAlpha >= 0.995;
  const surfaceRgba = solid ? t.surface : rgba(t.surface, t.surfaceAlpha);
  const surfaceElevAlpha = clamp(t.surfaceAlpha + 0.08, 0.55, 1);
  const surfaceElevRgba = solid ? t.surfaceElevated : rgba(t.surfaceElevated, surfaceElevAlpha);
  const recessedAlpha = solid ? 1 : clamp(t.surfaceAlpha * (isLight ? 0.9 : 0.85), 0.45, 0.96);
  const recessedRgba = solid ? t.bgSoft : rgba(t.bgSoft, recessedAlpha);

  const railAlpha = solid ? 1 : clamp(t.surfaceAlpha * (isLight ? 0.86 : 0.78), 0.42, 0.95);
  const cardAlpha = solid ? 1 : clamp(t.surfaceAlpha * (isLight ? 0.96 : 0.94), 0.5, 0.98);
  const cellAlpha = solid ? 1 : clamp(t.surfaceAlpha * (isLight ? 0.82 : 0.76), 0.42, 0.94);

  const borderAlpha = clamp((isLight ? 0.105 : 0.115) * t.borderStrength, 0.03, 0.58);
  const borderStrongAlpha = clamp((isLight ? 0.2 : 0.22) * t.borderStrength, 0.06, 0.76);
  const borderSubtleAlpha = clamp((isLight ? 0.06 : 0.065) * t.borderStrength, 0.02, 0.36);

  const borderRgba = rgba(t.border, borderAlpha);
  const borderStrongRgba = rgba(t.border, borderStrongAlpha);
  const borderSubtleRgba = rgba(t.border, borderSubtleAlpha);

  const blurPx = Math.round(t.glassBlur);
  const blurStr = blurPx <= 0 ? 'none' : `blur(${blurPx}px) saturate(${isLight ? 145 : 155}%)`;
  const blurSmStr =
    blurPx <= 0
      ? 'none'
      : `blur(${Math.max(4, Math.round(blurPx * 0.64))}px) saturate(${isLight ? 135 : 140}%)`;

  const specularTop = isLight
    ? rgba('#ffffff', solid ? 0.35 : 0.92)
    : rgba('#ffffff', solid ? 0.035 : 0.065);
  const specularRim = isLight
    ? rgba('#ffffff', solid ? 0.7 : 0.96)
    : rgba('#ffffff', solid ? 0.08 : 0.145);

  const glassBg = solid
    ? t.surface
    : isLight
      ? `linear-gradient(180deg, ${rgba(mixHex(t.surface, '#ffffff', 0.5), Math.min(1, t.surfaceAlpha + 0.06))} 0%, ${surfaceRgba} 100%)`
      : `linear-gradient(180deg, rgba(255, 255, 255, 0.05) 0%, rgba(255, 255, 255, 0.01) 100%), ${surfaceRgba}`;

  const glassBgElevated = solid
    ? t.surfaceElevated
    : isLight
      ? `linear-gradient(180deg, ${rgba(mixHex(t.surfaceElevated, '#ffffff', 0.6), Math.min(1, surfaceElevAlpha + 0.04))} 0%, ${surfaceElevRgba} 100%)`
      : `linear-gradient(180deg, rgba(255, 255, 255, 0.075) 0%, rgba(255, 255, 255, 0.018) 100%), ${surfaceElevRgba}`;

  const glassBevel = isLight
    ? `inset 0 1px 0 0 ${specularRim}, inset 0 -1px 0 0 ${rgba(t.border, 0.045)}`
    : `inset 0 1px 0 0 ${specularRim}, inset 0 -1px 0 0 rgba(0, 0, 0, 0.24)`;

  const glassBevelSoft = isLight
    ? `inset 0 1px 0 0 ${rgba('#ffffff', 0.85)}, inset 0 -1px 0 0 ${rgba(t.border, 0.035)}`
    : `inset 0 1px 0 0 ${rgba('#ffffff', 0.1)}, inset 0 -1px 0 0 rgba(0, 0, 0, 0.16)`;

  const glassInset = isLight
    ? `inset 0 1.5px 3px 0 ${rgba(t.border, 0.085)}, inset 0 0 0 1px ${rgba(t.border, 0.04)}, inset 0 -1px 0 0 rgba(255, 255, 255, 0.85)`
    : `inset 0 1.5px 3.5px 0 rgba(0, 0, 0, 0.42), inset 0 0 0 1px rgba(0, 0, 0, 0.2), inset 0 -1px 0 0 rgba(255, 255, 255, 0.07)`;

  const s = t.shadowStrength;
  const shadowInk = isLight ? t.border : '#000000';
  let elev1: string;
  let elev2: string;
  let elev3: string;

  if (s <= 0.05) {
    elev1 = 'none';
    elev2 = 'none';
    elev3 = 'none';
  } else if (isLight) {
    elev1 = `0 0 0 1px ${rgba(shadowInk, clamp(0.035 * s, 0.01, 0.16))}, 0 1px 3px 0 ${rgba(shadowInk, clamp(0.06 * s, 0.02, 0.22))}, 0 5px 14px -4px ${rgba(shadowInk, clamp(0.075 * s, 0.02, 0.26))}`;
    elev2 = `0 0 0 1px ${rgba(shadowInk, clamp(0.04 * s, 0.015, 0.18))}, 0 2px 4px 0 ${rgba(shadowInk, clamp(0.075 * s, 0.02, 0.26))}, 0 10px 26px -8px ${rgba(shadowInk, clamp(0.115 * s, 0.03, 0.34))}`;
    elev3 = `0 0 0 1px ${rgba(shadowInk, clamp(0.05 * s, 0.02, 0.2))}, 0 3px 8px 0 ${rgba(shadowInk, clamp(0.09 * s, 0.03, 0.3))}, 0 20px 44px -12px ${rgba(shadowInk, clamp(0.16 * s, 0.04, 0.42))}`;
  } else {
    elev1 = `0 0 0 1px rgba(0, 0, 0, ${roundTo(clamp(0.28 * s, 0.06, 0.6), 3)}), 0 1px 3px 0 rgba(0, 0, 0, ${roundTo(clamp(0.42 * s, 0.08, 0.78), 3)}), 0 6px 16px -4px rgba(0, 0, 0, ${roundTo(clamp(0.32 * s, 0.06, 0.72), 3)})`;
    elev2 = `0 0 0 1px rgba(0, 0, 0, ${roundTo(clamp(0.32 * s, 0.08, 0.65), 3)}), 0 2px 4px 0 rgba(0, 0, 0, ${roundTo(clamp(0.46 * s, 0.1, 0.82), 3)}), 0 10px 28px -6px rgba(0, 0, 0, ${roundTo(clamp(0.42 * s, 0.08, 0.78), 3)})`;
    elev3 = `0 0 0 1px rgba(0, 0, 0, ${roundTo(clamp(0.36 * s, 0.1, 0.72), 3)}), 0 3px 8px 0 rgba(0, 0, 0, ${roundTo(clamp(0.5 * s, 0.12, 0.86), 3)}), 0 20px 46px -10px rgba(0, 0, 0, ${roundTo(clamp(0.54 * s, 0.12, 0.88), 3)})`;
  }

  const radiusBase = Math.round(15 * t.radiusScale);
  const radiusSm = Math.round(10 * t.radiusScale);
  const radiusLg = Math.round(14 * t.radiusScale);

  const btnIsDark = relativeLuminance(t.btnPrimaryBg) < 0.35;
  const btnTop = btnIsDark
    ? mixHex(t.btnPrimaryBg, '#ffffff', 0.1)
    : mixHex(t.btnPrimaryBg, '#ffffff', 0.3);
  const btnBottom = btnIsDark
    ? mixHex(t.btnPrimaryBg, '#000000', 0.14)
    : mixHex(t.btnPrimaryBg, '#000000', 0.06);
  const btnHoverSolid = btnIsDark
    ? mixHex(t.btnPrimaryBg, '#ffffff', 0.14)
    : mixHex(t.btnPrimaryBg, '#ffffff', 0.42);
  const btnHoverTop = btnIsDark
    ? mixHex(t.btnPrimaryBg, '#ffffff', 0.18)
    : mixHex(t.btnPrimaryBg, '#ffffff', 0.55);
  const btnHoverBottom = btnIsDark
    ? mixHex(t.btnPrimaryBg, '#000000', 0.06)
    : mixHex(t.btnPrimaryBg, '#000000', 0.02);

  const btnPrimaryShadow =
    s <= 0.05
      ? 'none'
      : btnIsDark
        ? `inset 0 1px 0 0 rgba(255, 255, 255, 0.2), inset 0 -1px 0 0 rgba(0, 0, 0, 0.4), 0 1px 2px 0 ${rgba(shadowInk, clamp(0.24 * s, 0.06, 0.5))}, 0 6px 16px -4px ${rgba(shadowInk, clamp(0.24 * s, 0.06, 0.5))}`
        : `inset 0 1px 0 0 rgba(255, 255, 255, 0.96), inset 0 -1px 0 0 rgba(0, 0, 0, 0.12), 0 0 0 1px rgba(0, 0, 0, 0.24), 0 1px 2px 0 rgba(0, 0, 0, ${roundTo(clamp(0.38 * s, 0.08, 0.7), 3)}), 0 6px 18px -4px rgba(0, 0, 0, ${roundTo(clamp(0.42 * s, 0.08, 0.74), 3)})`;

  const btnPrimaryShadowHover =
    s <= 0.05
      ? 'none'
      : btnIsDark
        ? `inset 0 1px 0 0 rgba(255, 255, 255, 0.26), inset 0 -1px 0 0 rgba(0, 0, 0, 0.44), 0 2px 4px 0 ${rgba(shadowInk, clamp(0.28 * s, 0.08, 0.56))}, 0 10px 22px -4px ${rgba(shadowInk, clamp(0.28 * s, 0.08, 0.56))}`
        : `inset 0 1px 0 0 rgba(255, 255, 255, 1), inset 0 -1px 0 0 rgba(0, 0, 0, 0.1), 0 0 0 1px rgba(0, 0, 0, 0.26), 0 2px 4px 0 rgba(0, 0, 0, ${roundTo(clamp(0.44 * s, 0.1, 0.76), 3)}), 0 10px 24px -4px rgba(0, 0, 0, ${roundTo(clamp(0.48 * s, 0.1, 0.8), 3)})`;

  const btnPrimaryShadowActive =
    s <= 0.05
      ? 'none'
      : btnIsDark
        ? `inset 0 1.5px 3px 0 rgba(0, 0, 0, 0.44), 0 1px 1px 0 ${rgba(shadowInk, 0.2)}`
        : 'inset 0 1.5px 3px 0 rgba(0, 0, 0, 0.18), 0 0 0 1px rgba(0, 0, 0, 0.3), 0 1px 1px 0 rgba(0, 0, 0, 0.34)';

  const btnGhostBg = isLight
    ? `linear-gradient(180deg, ${rgba(t.surfaceElevated, 0.94)} 0%, ${rgba(t.surface, 0.84)} 100%)`
    : `linear-gradient(180deg, ${rgba(t.border, 0.085)} 0%, ${rgba(t.border, 0.035)} 100%)`;

  const btnGhostBgHover = isLight
    ? `linear-gradient(180deg, ${t.surfaceElevated} 0%, ${rgba(t.surface, 0.95)} 100%)`
    : `linear-gradient(180deg, ${rgba(t.border, 0.125)} 0%, ${rgba(t.border, 0.055)} 100%)`;

  const btnGhostShadow =
    s <= 0.05
      ? 'none'
      : isLight
        ? `inset 0 1px 0 0 rgba(255, 255, 255, 0.96), inset 0 -1px 0 0 ${rgba(t.border, 0.05)}, 0 1px 2px 0 ${rgba(t.border, clamp(0.06 * s, 0.02, 0.2))}`
        : `inset 0 1px 0 0 rgba(255, 255, 255, 0.11), inset 0 -1px 0 0 rgba(0, 0, 0, 0.18), 0 0 0 1px rgba(0, 0, 0, 0.24), 0 1px 2px 0 rgba(0, 0, 0, ${roundTo(clamp(0.34 * s, 0.08, 0.65), 3)})`;

  const btnGhostShadowHover =
    s <= 0.05
      ? 'none'
      : isLight
        ? `inset 0 1px 0 0 #ffffff, inset 0 -1px 0 0 ${rgba(t.border, 0.06)}, 0 2px 6px -1px ${rgba(t.border, clamp(0.1 * s, 0.03, 0.28))}`
        : `inset 0 1px 0 0 rgba(255, 255, 255, 0.16), inset 0 -1px 0 0 rgba(0, 0, 0, 0.2), 0 0 0 1px rgba(0, 0, 0, 0.28), 0 2px 6px -1px rgba(0, 0, 0, ${roundTo(clamp(0.4 * s, 0.1, 0.72), 3)})`;

  const accentText = isLight
    ? mixHex(t.accent, t.text, 0.16)
    : mixHex(t.accent, '#ffffff', 0.14);
  const accentInk = pickReadableInk(t.accent);
  const goodColor = mixHex(t.ok, t.accent2, 0.22);
  const starCore = isLight ? mixHex(t.text, '#1f2430', 0.28) : mixHex(t.text, '#ffffff', 0.45);

  const auraZero = t.auraIntensity <= 0;
  const diyAura1 = auraZero
    ? 'transparent'
    : rgba(t.auraColor1, clamp((isLight ? 0.12 : 0.09) * t.auraIntensity, 0, 0.45));
  const diyAura2 = auraZero
    ? 'transparent'
    : rgba(t.auraColor2, clamp((isLight ? 0.08 : 0.065) * t.auraIntensity, 0, 0.38));
  const diyAura3 = auraZero
    ? 'transparent'
    : rgba(
        mixHex(t.auraColor1, t.accent, 0.45),
        clamp((isLight ? 0.065 : 0.05) * t.auraIntensity, 0, 0.32),
      );

  const vars: Record<string, string> = {
    // ── 老基础全局令牌 ──
    '--bg': t.bg,
    '--bg-soft': t.bgSoft,
    '--panel': surfaceRgba,
    '--panel-solid': t.surface,
    '--panel-raise': t.surfaceElevated,
    '--line': borderRgba,
    '--line-strong': borderStrongRgba,
    '--line-tint': borderRgba,
    '--text': t.text,
    '--text-2': t.text2,
    '--text-3': t.text3,
    '--accent': t.accent,
    '--accent-2': t.accent2,
    '--accent-text': accentText,
    '--accent-ink': accentInk,
    '--accent-soft': rgba(t.accent, isLight ? 0.1 : 0.12),
    '--accent-glow': rgba(t.accent, isLight ? 0.16 : 0.18),
    '--accent-wash': rgba(t.accent, isLight ? 0.055 : 0.055),
    '--ok': t.ok,
    '--warn': t.warn,
    '--bad': t.bad,
    '--weak': t.bad,
    '--shaky': t.warn,
    '--good': goodColor,
    '--mastered': t.mastered,
    '--none': t.untouched,
    '--radius': `${radiusBase}px`,
    '--radius-sm': `${radiusSm}px`,
    '--shadow': elev2,

    // ── Observatory 精密观测站令牌 ──
    '--obs-bg': t.bg,
    '--obs-bg-2': t.bgSoft,
    '--obs-surface': surfaceRgba,
    '--obs-surface-rail': solid ? t.bgSoft : rgba(t.bgSoft, railAlpha),
    '--obs-surface-card': solid ? t.surface : rgba(t.surface, cardAlpha),
    '--obs-surface-cell': solid ? t.bgSoft : rgba(t.bgSoft, cellAlpha),
    '--obs-surface-solid': t.surface,
    '--obs-surface-raise': surfaceElevRgba,
    '--obs-hair': borderRgba,
    '--obs-hair-strong': borderStrongRgba,
    '--obs-hair-subtle': borderSubtleRgba,
    '--obs-ink': t.text,
    '--obs-ink-2': t.text2,
    '--obs-ink-3': t.text3,
    '--obs-brass': t.accent,
    '--obs-brass-soft': rgba(t.accent, isLight ? 0.1 : 0.12),
    '--obs-brass-line': rgba(t.accent, isLight ? 0.28 : 0.3),
    '--obs-brass-ink': accentInk,
    '--star-core': starCore,
    '--obs-r': `${radiusSm}px`,
    '--obs-r-lg': `${radiusLg}px`,

    // ── Glass / Elevation / 3D 按钮令牌 ──
    '--glass-blur': blurStr,
    '--glass-blur-sm': blurSmStr,
    '--glass-bg': glassBg,
    '--glass-bg-elevated': glassBgElevated,
    '--glass-bg-recessed': recessedRgba,
    '--glass-border': borderRgba,
    '--glass-border-strong': borderStrongRgba,
    '--glass-bevel': glassBevel,
    '--glass-bevel-soft': glassBevelSoft,
    '--glass-inset': glassInset,
    '--elev-1': elev1,
    '--elev-2': elev2,
    '--elev-3': elev3,
    '--btn-3d-primary': `linear-gradient(180deg, ${btnTop} 0%, ${btnBottom} 100%)`,
    '--btn-3d-primary-hover': `linear-gradient(180deg, ${btnHoverTop} 0%, ${btnHoverBottom} 100%)`,
    '--btn-3d-primary-ink': t.btnPrimaryInk,
    '--btn-3d-primary-shadow': btnPrimaryShadow,
    '--btn-3d-primary-shadow-hover': btnPrimaryShadowHover,
    '--btn-3d-primary-shadow-active': btnPrimaryShadowActive,
    '--btn-3d-ghost-bg': btnGhostBg,
    '--btn-3d-ghost-bg-hover': btnGhostBgHover,
    '--btn-3d-ghost-shadow': btnGhostShadow,
    '--btn-3d-ghost-shadow-hover': btnGhostShadowHover,

    // ── DIY 主题桥接令牌 ──
    '--diy-bg': t.bg,
    '--diy-bg-soft': t.bgSoft,
    '--diy-surface': t.surface,
    '--diy-surface-elevated': t.surfaceElevated,
    '--diy-surface-alpha': String(t.surfaceAlpha),
    '--diy-surface-rgba': surfaceRgba,
    '--diy-surface-elev-rgba': surfaceElevRgba,
    '--diy-recessed-rgba': recessedRgba,
    '--diy-border-rgba': borderRgba,
    '--diy-border-strong-rgba': borderStrongRgba,
    '--diy-border-subtle-rgba': borderSubtleRgba,
    '--diy-blur': blurStr,
    '--diy-blur-sm': blurSmStr,
    '--diy-aura-1': diyAura1,
    '--diy-aura-2': diyAura2,
    '--diy-aura-3': diyAura3,
    '--diy-radius': `${radiusBase}px`,
    '--diy-radius-sm': `${radiusSm}px`,
    '--diy-radius-lg': `${radiusLg}px`,
    '--diy-shadow-1': elev1,
    '--diy-shadow-2': elev2,
    '--diy-shadow-3': elev3,
    '--diy-btn-primary-bg': t.btnPrimaryBg,
    '--diy-btn-primary-hover': btnHoverSolid,
    '--diy-btn-primary-ink': t.btnPrimaryInk,
    '--diy-ok-soft': rgba(t.ok, isLight ? 0.12 : 0.15),
    '--diy-ok-line': rgba(t.ok, isLight ? 0.34 : 0.36),
    '--diy-warn-soft': rgba(t.warn, isLight ? 0.13 : 0.15),
    '--diy-warn-line': rgba(t.warn, isLight ? 0.35 : 0.36),
    '--diy-bad-soft': rgba(t.bad, isLight ? 0.12 : 0.15),
    '--diy-bad-line': rgba(t.bad, isLight ? 0.34 : 0.36),
    '--diy-mastered-soft': rgba(t.mastered, isLight ? 0.12 : 0.15),
    '--diy-mastered-line': rgba(t.mastered, isLight ? 0.34 : 0.36),
    '--diy-is-light': isLight ? '1' : '0',
    '--diy-specular-top': specularTop,
    '--diy-specular-rim': specularRim,
    '--diy-hover-bg': rgba(t.border, isLight ? 0.055 : 0.075),
    '--diy-track-bg': rgba(t.border, isLight ? 0.09 : 0.11),
    '--diy-capsule-bg': solid ? t.bgSoft : rgba(t.bgSoft, isLight ? 0.86 : 0.8),
  };

  if (!t.followSceneAura) {
    vars['--scene-aura-1'] = diyAura1;
    vars['--scene-aura-2'] = diyAura2;
    vars['--scene-accent-tint'] = auraZero ? t.accent : t.auraColor1;
    vars['--scene-edge-glow'] = auraZero
      ? 'transparent'
      : rgba(t.auraColor1, clamp(0.15 * t.auraIntensity, 0, 0.45));
  } else if (auraZero) {
    vars['--scene-aura-1'] = 'transparent';
    vars['--scene-aura-2'] = 'transparent';
    vars['--scene-edge-glow'] = 'transparent';
  }

  return vars;
}

/* ============================================================================
   DOM 实时写入与清理
   ============================================================================ */

const appliedVarKeys = new Set<string>();

function dispatchThemeUpdated(): void {
  if (typeof window !== 'undefined' && typeof CustomEvent !== 'undefined') {
    window.dispatchEvent(new CustomEvent(THEME_UPDATED_EVENT));
  }
}

export function clearCustomThemeFromDocument(): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;

  for (const key of appliedVarKeys) {
    root.style.removeProperty(key);
  }
  appliedVarKeys.clear();
  for (const sceneKey of SCENE_OVERRIDE_KEYS) {
    root.style.removeProperty(sceneKey);
  }

  delete root.dataset.customTheme;
  delete root.dataset.homeHudSync;
  delete root.dataset.fontStyle;
  delete root.dataset.paperTone;

  const isLight = root.dataset.theme === 'light';
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute('content', isLight ? '#F6F4EE' : '#0A0D14');

  dispatchThemeUpdated();
}

export function applyCustomThemeToDocument(
  resolvedTheme: 'dark' | 'light',
  customTheme?: CustomThemeSettings | null,
): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;

  if (!customTheme || !customTheme.enabled) {
    for (const key of appliedVarKeys) {
      root.style.removeProperty(key);
    }
    appliedVarKeys.clear();
    for (const sceneKey of SCENE_OVERRIDE_KEYS) {
      root.style.removeProperty(sceneKey);
    }
    delete root.dataset.customTheme;
    delete root.dataset.homeHudSync;
    delete root.dataset.fontStyle;
    delete root.dataset.paperTone;
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute('content', resolvedTheme === 'light' ? '#F6F4EE' : '#0A0D14');
    dispatchThemeUpdated();
    return;
  }

  const normalized = normalizeCustomTheme(customTheme);
  const tokens = resolvedTheme === 'light' ? normalized.light : normalized.dark;
  const vars = computeThemeCssVars(tokens, resolvedTheme);

  // 移除不再需要的旧内联变量（例如切回 followSceneAura: true 时移除 --scene-*）
  for (const prevKey of Array.from(appliedVarKeys)) {
    if (!(prevKey in vars)) {
      root.style.removeProperty(prevKey);
      appliedVarKeys.delete(prevKey);
    }
  }
  for (const sceneKey of SCENE_OVERRIDE_KEYS) {
    if (!(sceneKey in vars)) {
      root.style.removeProperty(sceneKey);
    }
  }

  for (const [key, value] of Object.entries(vars)) {
    root.style.setProperty(key, value);
    appliedVarKeys.add(key);
  }

  root.dataset.customTheme = 'true';
  if (normalized.applyToHomeHud) {
    root.dataset.homeHudSync = 'true';
  } else {
    delete root.dataset.homeHudSync;
  }
  root.dataset.fontStyle = normalized.fontStyle;
  root.dataset.paperTone = normalized.paperTone;

  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', tokens.bg);

  dispatchThemeUpdated();
}

/* ============================================================================
   主题分享码编解码（支持 ZHISTAR-THEME-V1:... 与原生 JSON）
   ============================================================================ */

function utf8ToBase64Url(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToUtf8(encoded: string): string {
  const compact = encoded.replace(/\s+/g, '');
  if (!compact || !/^[A-Za-z0-9_-]+={0,2}$/.test(compact)) {
    throw new Error('invalid base64url');
  }
  const base64 = compact.replace(/-/g, '+').replace(/_/g, '/');
  const pad = base64.length % 4 === 0 ? '' : '='.repeat(4 - (base64.length % 4));
  const binary = atob(base64 + pad);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

export function encodeThemeShareCode(config: CustomThemeSettings): string {
  const normalized = normalizeCustomTheme(config);
  const payload = {
    v: 1,
    ...(normalized.activePresetId ? { activePresetId: normalized.activePresetId } : {}),
    dark: normalized.dark,
    light: normalized.light,
    fontStyle: normalized.fontStyle,
    paperTone: normalized.paperTone,
    applyToHomeHud: normalized.applyToHomeHud,
  };
  return `${SHARE_CODE_PREFIX}${utf8ToBase64Url(JSON.stringify(payload))}`;
}

export function decodeThemeShareCode(input: string): CustomThemeSettings {
  if (typeof input !== 'string' || !input.trim()) {
    throw new Error('主题分享码为空，请粘贴分享码或 JSON 配置');
  }
  const trimmed = input.trim();
  let parsed: unknown;

  if (trimmed.startsWith(SHARE_CODE_PREFIX)) {
    const body = trimmed.slice(SHARE_CODE_PREFIX.length);
    try {
      const jsonText = base64UrlToUtf8(body);
      parsed = JSON.parse(jsonText);
    } catch {
      throw new Error('主题分享码已损坏或格式不正确，请确认复制完整');
    }
  } else if (trimmed.startsWith('{')) {
    try {
      parsed = JSON.parse(trimmed);
    } catch {
      throw new Error('主题 JSON 语法无效，请检查括号与引号');
    }
  } else {
    throw new Error('无法识别的主题配置：需以 ZHISTAR-THEME-V1: 开头或为 JSON 对象');
  }

  if (!isPlainObject(parsed)) {
    throw new Error('主题配置必须是一个有效的对象');
  }

  const hasDark = isPlainObject(parsed.dark);
  const hasLight = isPlainObject(parsed.light);
  const hasThemeMeta =
    typeof parsed.fontStyle === 'string' ||
    typeof parsed.paperTone === 'string' ||
    typeof parsed.activePresetId === 'string';

  if (!hasDark && !hasLight && !hasThemeMeta) {
    throw new Error('主题配置缺少 dark / light 配色字段，无法导入');
  }

  return normalizeCustomTheme({
    ...(parsed as Partial<CustomThemeSettings>),
    enabled: true,
    savedSlots: [],
  });
}
