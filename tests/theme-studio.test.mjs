import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  DEFAULT_CUSTOM_THEME,
  DEFAULT_DARK_TOKENS,
  DEFAULT_LIGHT_TOKENS,
  THEME_PRESETS,
  THEME_UPDATED_EVENT,
  applyCustomThemeToDocument,
  applySeparationPreset,
  clearCustomThemeFromDocument,
  computeThemeCssVars,
  contrastRatio,
  decodeThemeShareCode,
  encodeThemeShareCode,
  generateHarmoniousModeTokens,
  hexToRgb,
  isValidHexColor,
  mixHex,
  normalizeCustomTheme,
  normalizeHexColor,
  normalizeModeTokens,
  pickReadableInk,
  relativeLuminance,
  rgbToHex,
  rgba,
  surfaceSeparationInfo,
  wcagGrade,
} from '../src/lib/themeStudio.ts';
import { importJson } from '../src/engine/store.ts';

const here = dirname(fileURLToPath(import.meta.url));
const read = (rel) => readFileSync(join(here, '..', rel), 'utf8');

const HEX_FIELDS = [
  'bg',
  'bgSoft',
  'surface',
  'surfaceElevated',
  'border',
  'text',
  'text2',
  'text3',
  'accent',
  'accent2',
  'btnPrimaryBg',
  'btnPrimaryInk',
  'ok',
  'warn',
  'bad',
  'mastered',
  'untouched',
  'auraColor1',
  'auraColor2',
];

const REQUIRED_CSS_VARS = [
  // Base tokens
  '--bg',
  '--bg-soft',
  '--panel',
  '--panel-solid',
  '--panel-raise',
  '--line',
  '--line-strong',
  '--line-tint',
  '--text',
  '--text-2',
  '--text-3',
  '--accent',
  '--accent-2',
  '--accent-text',
  '--accent-ink',
  '--accent-soft',
  '--accent-glow',
  '--accent-wash',
  '--ok',
  '--warn',
  '--bad',
  '--weak',
  '--shaky',
  '--good',
  '--mastered',
  '--none',
  '--radius',
  '--radius-sm',
  '--shadow',
  // Observatory tokens
  '--obs-bg',
  '--obs-bg-2',
  '--obs-surface',
  '--obs-surface-rail',
  '--obs-surface-card',
  '--obs-surface-cell',
  '--obs-surface-solid',
  '--obs-surface-raise',
  '--obs-hair',
  '--obs-hair-strong',
  '--obs-hair-subtle',
  '--obs-ink',
  '--obs-ink-2',
  '--obs-ink-3',
  '--obs-brass',
  '--obs-brass-soft',
  '--obs-brass-line',
  '--obs-brass-ink',
  '--star-core',
  '--obs-r',
  '--obs-r-lg',
  // Glass / elevation / 3D buttons
  '--glass-blur',
  '--glass-blur-sm',
  '--glass-bg',
  '--glass-bg-elevated',
  '--glass-bg-recessed',
  '--glass-border',
  '--glass-border-strong',
  '--glass-bevel',
  '--glass-bevel-soft',
  '--glass-inset',
  '--elev-1',
  '--elev-2',
  '--elev-3',
  '--btn-3d-primary',
  '--btn-3d-primary-hover',
  '--btn-3d-primary-ink',
  '--btn-3d-primary-shadow',
  '--btn-3d-primary-shadow-hover',
  '--btn-3d-primary-shadow-active',
  '--btn-3d-ghost-bg',
  '--btn-3d-ghost-bg-hover',
  '--btn-3d-ghost-shadow',
  '--btn-3d-ghost-shadow-hover',
  // DIY bridge tokens
  '--diy-bg',
  '--diy-bg-soft',
  '--diy-surface',
  '--diy-surface-elevated',
  '--diy-surface-alpha',
  '--diy-surface-rgba',
  '--diy-surface-elev-rgba',
  '--diy-recessed-rgba',
  '--diy-border-rgba',
  '--diy-border-strong-rgba',
  '--diy-border-subtle-rgba',
  '--diy-blur',
  '--diy-blur-sm',
  '--diy-aura-1',
  '--diy-aura-2',
  '--diy-aura-3',
  '--diy-radius',
  '--diy-radius-sm',
  '--diy-radius-lg',
  '--diy-shadow-1',
  '--diy-shadow-2',
  '--diy-shadow-3',
  '--diy-btn-primary-bg',
  '--diy-btn-primary-hover',
  '--diy-btn-primary-ink',
  '--diy-ok-soft',
  '--diy-ok-line',
  '--diy-warn-soft',
  '--diy-warn-line',
  '--diy-bad-soft',
  '--diy-bad-line',
  '--diy-mastered-soft',
  '--diy-mastered-line',
  '--diy-is-light',
  '--diy-specular-top',
  '--diy-specular-rim',
  '--diy-hover-bg',
  '--diy-track-bg',
  '--diy-capsule-bg',
];

/* ============================================================================
   1. 色彩工具与对比度数学
   ============================================================================ */

test('Hex 校验、归一化与 RGB/mix/rgba 工具', () => {
  assert.equal(isValidHexColor('#fff'), true);
  assert.equal(isValidHexColor('#090C12'), true);
  assert.equal(isValidHexColor(' #a1b2c3 '), true);
  assert.equal(isValidHexColor('090c12'), false);
  assert.equal(isValidHexColor('#12345'), false);
  assert.equal(isValidHexColor('#gggggg'), false);
  assert.equal(isValidHexColor(''), false);

  assert.equal(normalizeHexColor('#ABC', '#000000'), '#aabbcc');
  assert.equal(normalizeHexColor(' #0F172A ', '#111111'), '#0f172a');
  assert.equal(normalizeHexColor('not-a-color', '#123'), '#112233');

  assert.deepEqual(hexToRgb('#090c12'), [9, 12, 18]);
  assert.deepEqual(hexToRgb('#fff'), [255, 255, 255]);
  assert.equal(rgbToHex(9, 12, 18), '#090c12');
  assert.equal(rgbToHex(-10, 300, 127.6), '#00ff80');

  assert.equal(mixHex('#000000', '#ffffff', 0), '#000000');
  assert.equal(mixHex('#000000', '#ffffff', 1), '#ffffff');
  assert.equal(mixHex('#000000', '#ffffff', 0.5), '#808080');
  assert.equal(mixHex('#102030', '#304050', Number.NaN), '#102030');

  assert.equal(rgba('#0f172a', 0.5), 'rgba(15, 23, 42, 0.5)');
  assert.equal(rgba('#ffffff', 1.8), 'rgba(255, 255, 255, 1)');
  assert.equal(rgba('#000000', -0.2), 'rgba(0, 0, 0, 0)');
});

test('WCAG 相对亮度、对比度与等级判定', () => {
  assert.equal(relativeLuminance('#000000'), 0);
  assert.equal(relativeLuminance('#ffffff'), 1);
  assert.equal(contrastRatio('#ffffff', '#000000'), 21);
  assert.equal(contrastRatio('#000000', '#ffffff'), 21);
  assert.equal(contrastRatio('#123456', '#123456'), 1);

  assert.deepEqual(wcagGrade(7.5), { level: 'AAA', label: 'AAA 极佳', ok: true });
  assert.deepEqual(wcagGrade(5.0), { level: 'AA', label: 'AA 舒适', ok: true });
  assert.deepEqual(wcagGrade(3.5), { level: 'AA-Large', label: '大字可用', ok: false });
  assert.deepEqual(wcagGrade(2.1), { level: 'Low', label: '对比偏低', ok: false });

  assert.equal(pickReadableInk('#ffffff'), '#10141d');
  assert.equal(pickReadableInk('#090c12'), '#f7f8fa');
});

test('surfaceSeparationInfo 正确区分贴近 / 柔和 / 清晰 / 分明', () => {
  const flat = surfaceSeparationInfo('#090c12', '#131824');
  assert.equal(flat.level, 'flat');
  assert.ok(flat.deltaL < 5);

  const soft = surfaceSeparationInfo('#090c12', '#181e2c');
  assert.equal(soft.level, 'soft');
  assert.ok(soft.deltaL >= 5 && soft.deltaL < 8);

  const clear = surfaceSeparationInfo('#090c12', '#1d222e');
  assert.equal(clear.level, 'clear');
  assert.ok(clear.deltaL >= 8 && clear.deltaL < 12);

  const crisp = surfaceSeparationInfo('#dcdfe6', '#ffffff');
  assert.equal(crisp.level, 'crisp');
  assert.ok(crisp.deltaL >= 12);
});

/* ============================================================================
   2. 内置 8 套双主题预设质量验收
   ============================================================================ */

test('内置 8 套预设全部合法、AAA 可读，且非原生预设具备清晰/分明的底卡区分', () => {
  assert.equal(THEME_PRESETS.length, 8);
  const ids = THEME_PRESETS.map((p) => p.id);
  assert.deepEqual(ids, [
    'observatory_default',
    'crisp_graphite',
    'warm_parchment',
    'sage_study',
    'midnight_nord',
    'ink_monochrome',
    'dusk_violet',
    'rose_copper',
  ]);

  for (const preset of THEME_PRESETS) {
    assert.ok(preset.name.length > 0);
    assert.ok(preset.tag.length > 0);
    assert.ok(preset.desc.length > 0);

    for (const mode of ['dark', 'light']) {
      const tokens = preset[mode];
      for (const field of HEX_FIELDS) {
        assert.ok(
          isValidHexColor(tokens[field]),
          `${preset.id}.${mode}.${field} 应为合法 hex: ${tokens[field]}`,
        );
      }

      const textContrast = contrastRatio(tokens.text, tokens.surface);
      assert.ok(
        textContrast >= 7.0,
        `${preset.id}.${mode} 主字对卡片对比度需 >= 7.0 (AAA)，实际为 ${textContrast.toFixed(2)}`,
      );

      const text2Contrast = contrastRatio(tokens.text2, tokens.surface);
      assert.ok(
        text2Contrast >= 4.5,
        `${preset.id}.${mode} 次字对卡片对比度需 >= 4.5 (AA)，实际为 ${text2Contrast.toFixed(2)}`,
      );

      const btnContrast = contrastRatio(tokens.btnPrimaryInk, tokens.btnPrimaryBg);
      assert.ok(
        btnContrast >= 7.0,
        `${preset.id}.${mode} 主按钮对比度需 >= 7.0，实际为 ${btnContrast.toFixed(2)}`,
      );

      const sep = surfaceSeparationInfo(tokens.bg, tokens.surface);
      if (preset.id !== 'observatory_default') {
        assert.ok(
          sep.level === 'clear' || sep.level === 'crisp',
          `${preset.id}.${mode} 底卡分离应为 clear/crisp，实际为 ${sep.level} (deltaL=${sep.deltaL})`,
        );
      }
    }
  }

  // ink_monochrome 必须是纯实色、零模糊、零光晕
  const ink = THEME_PRESETS.find((p) => p.id === 'ink_monochrome');
  for (const mode of ['dark', 'light']) {
    assert.equal(ink[mode].surfaceAlpha, 1);
    assert.equal(ink[mode].glassBlur, 0);
    assert.equal(ink[mode].auraIntensity, 0);
    assert.equal(ink[mode].followSceneAura, false);
    assert.equal(surfaceSeparationInfo(ink[mode].bg, ink[mode].surface).level, 'crisp');
  }
});

/* ============================================================================
   3. 一键底卡分层预设 & 和谐双主题生成器
   ============================================================================ */

test('applySeparationPreset 按 soft < clear < solid 递增分层、不透明度与描边强度', () => {
  for (const [mode, base] of [
    ['dark', DEFAULT_DARK_TOKENS],
    ['light', DEFAULT_LIGHT_TOKENS],
  ]) {
    const soft = applySeparationPreset(base, mode, 'soft');
    const clear = applySeparationPreset(base, mode, 'clear');
    const solid = applySeparationPreset(base, mode, 'solid');

    const dSoft = surfaceSeparationInfo(soft.bg, soft.surface);
    const dClear = surfaceSeparationInfo(clear.bg, clear.surface);
    const dSolid = surfaceSeparationInfo(solid.bg, solid.surface);

    assert.ok(dClear.deltaL > dSoft.deltaL, `${mode}: clear deltaL 应大于 soft`);
    assert.ok(dSolid.deltaL > dClear.deltaL, `${mode}: solid deltaL 应大于 clear`);
    assert.ok(dClear.level === 'clear' || dClear.level === 'crisp');
    assert.equal(dSolid.level, 'crisp');

    assert.ok(soft.surfaceAlpha < clear.surfaceAlpha);
    assert.ok(clear.surfaceAlpha < solid.surfaceAlpha);
    assert.equal(solid.surfaceAlpha, 1);
    assert.equal(solid.glassBlur, 0);
    assert.equal(solid.auraIntensity, 0);
    assert.equal(solid.followSceneAura, false);
    assert.ok(soft.borderStrength < clear.borderStrength);
    assert.ok(clear.borderStrength < solid.borderStrength);
  }
});

test('generateHarmoniousModeTokens 对任意强调色 × 双模式 × 三色温均生成 AAA 文本与清晰底卡分层', () => {
  const accents = ['#3b82f6', '#e11d48', '#eab308', '#10b981', '#8b5cf6', '#000000', '#ffffff'];
  const warmths = ['cool', 'neutral', 'warm'];
  const modes = ['dark', 'light'];

  for (const accent of accents) {
    for (const mode of modes) {
      for (const warmth of warmths) {
        const tokens = generateHarmoniousModeTokens(accent, mode, warmth);
        for (const field of HEX_FIELDS) {
          assert.ok(isValidHexColor(tokens[field]), `${accent}/${mode}/${warmth} ${field} 合法`);
        }

        const textCr = contrastRatio(tokens.text, tokens.surface);
        assert.ok(
          textCr >= 7.0,
          `${accent}/${mode}/${warmth} 主字对比度应 >= 7.0，实际 ${textCr.toFixed(2)}`,
        );

        const accentCr = contrastRatio(tokens.accent, tokens.surface);
        assert.ok(
          accentCr >= 4.5,
          `${accent}/${mode}/${warmth} 强调色对比度应 >= 4.5，实际 ${accentCr.toFixed(2)}`,
        );

        const btnCr = contrastRatio(tokens.btnPrimaryInk, tokens.btnPrimaryBg);
        assert.ok(
          btnCr >= 7.0,
          `${accent}/${mode}/${warmth} 按钮对比度应 >= 7.0，实际 ${btnCr.toFixed(2)}`,
        );

        const sep = surfaceSeparationInfo(tokens.bg, tokens.surface);
        assert.ok(
          sep.level === 'clear' || sep.level === 'crisp',
          `${accent}/${mode}/${warmth} 分离度应为 clear/crisp，实际 ${sep.level} (${sep.deltaL})`,
        );
      }
    }
  }
});

/* ============================================================================
   4. CSS 变量映射完整性与边界条件
   ============================================================================ */

test('computeThemeCssVars 输出全部必需 CSS 变量并正确响应 blur=0 / aura=0 / shadow=0 / followSceneAura=false', () => {
  const darkVars = computeThemeCssVars(DEFAULT_DARK_TOKENS, 'dark');
  const lightVars = computeThemeCssVars(DEFAULT_LIGHT_TOKENS, 'light');

  for (const key of REQUIRED_CSS_VARS) {
    assert.equal(typeof darkVars[key], 'string', `dark 缺少 CSS 变量 ${key}`);
    assert.ok(darkVars[key].length > 0, `dark CSS 变量 ${key} 不应为空`);
    assert.equal(typeof lightVars[key], 'string', `light 缺少 CSS 变量 ${key}`);
    assert.ok(lightVars[key].length > 0, `light CSS 变量 ${key} 不应为空`);
  }

  assert.equal(darkVars['--diy-is-light'], '0');
  assert.equal(lightVars['--diy-is-light'], '1');
  // followSceneAura=true 且 auraIntensity>0 时不应覆盖 --scene-aura-*
  assert.equal(darkVars['--scene-aura-1'], undefined);
  assert.equal(darkVars['--scene-accent-tint'], undefined);

  // glassBlur=0、shadowStrength=0、auraIntensity=0、followSceneAura=false
  const flatTokens = {
    ...DEFAULT_DARK_TOKENS,
    surfaceAlpha: 1,
    glassBlur: 0,
    shadowStrength: 0,
    followSceneAura: false,
    auraIntensity: 0,
  };
  const flatVars = computeThemeCssVars(flatTokens, 'dark');
  assert.equal(flatVars['--glass-blur'], 'none');
  assert.equal(flatVars['--glass-blur-sm'], 'none');
  assert.equal(flatVars['--diy-blur'], 'none');
  assert.equal(flatVars['--diy-blur-sm'], 'none');
  assert.equal(flatVars['--elev-1'], 'none');
  assert.equal(flatVars['--elev-2'], 'none');
  assert.equal(flatVars['--elev-3'], 'none');
  assert.equal(flatVars['--diy-aura-1'], 'transparent');
  assert.equal(flatVars['--diy-aura-2'], 'transparent');
  assert.equal(flatVars['--diy-aura-3'], 'transparent');
  assert.equal(flatVars['--scene-aura-1'], 'transparent');
  assert.equal(flatVars['--scene-aura-2'], 'transparent');
  assert.equal(flatVars['--scene-edge-glow'], 'transparent');

  // followSceneAura=false 且 auraIntensity=1.2 时注入自定义场景光晕
  const customAuraVars = computeThemeCssVars(
    {
      ...DEFAULT_LIGHT_TOKENS,
      followSceneAura: false,
      auraIntensity: 1.2,
      auraColor1: '#6688cc',
      auraColor2: '#77aa99',
    },
    'light',
  );
  assert.match(customAuraVars['--scene-aura-1'], /^rgba\(102, 136, 204,/);
  assert.match(customAuraVars['--scene-aura-2'], /^rgba\(119, 170, 153,/);
  assert.equal(customAuraVars['--scene-accent-tint'], '#6688cc');
  assert.match(customAuraVars['--scene-edge-glow'], /^rgba\(102, 136, 204,/);
});

/* ============================================================================
   5. 分享码与 JSON 往返 + 容错校验
   ============================================================================ */

test('encodeThemeShareCode / decodeThemeShareCode 支持分享码与 JSON 往返并过滤 savedSlots', () => {
  const preset = THEME_PRESETS.find((p) => p.id === 'warm_parchment');
  const source = {
    enabled: false,
    activePresetId: preset.id,
    dark: preset.dark,
    light: preset.light,
    fontStyle: 'editorial',
    paperTone: 'warm',
    applyToHomeHud: true,
    savedSlots: [
      {
        id: 'slot-1',
        name: '我的私藏',
        updatedAt: 1700000000000,
        dark: preset.dark,
        light: preset.light,
        fontStyle: 'sans',
        paperTone: 'auto',
        applyToHomeHud: false,
      },
    ],
  };

  const code = encodeThemeShareCode(source);
  assert.ok(code.startsWith('ZHISTAR-THEME-V1:'));
  assert.ok(!code.includes('我的私藏'), '分享码不应包含 savedSlots');

  const decoded = decodeThemeShareCode(code);
  assert.equal(decoded.enabled, true);
  assert.equal(decoded.activePresetId, 'warm_parchment');
  assert.equal(decoded.fontStyle, 'editorial');
  assert.equal(decoded.paperTone, 'warm');
  assert.equal(decoded.applyToHomeHud, true);
  assert.deepEqual(decoded.dark, preset.dark);
  assert.deepEqual(decoded.light, preset.light);
  assert.deepEqual(decoded.savedSlots, []);

  // 也支持直接粘贴原始 JSON 字符串
  const fromJson = decodeThemeShareCode(
    JSON.stringify({
      dark: { bg: '#10141c', surface: '#222a3a', accent: '#78b0ff' },
      fontStyle: 'serif',
    }),
  );
  assert.equal(fromJson.enabled, true);
  assert.equal(fromJson.dark.bg, '#10141c');
  assert.equal(fromJson.dark.surface, '#222a3a');
  assert.equal(fromJson.fontStyle, 'serif');
  assert.equal(fromJson.light.bg, DEFAULT_LIGHT_TOKENS.bg);

  // 非法输入抛出带中文说明的 Error
  for (const bad of ['', '   ', 'NOT-A-CODE', 'ZHISTAR-THEME-V1:%%%bad%%%', '{bad json', '{}', '[]']) {
    assert.throws(() => decodeThemeShareCode(bad), /[\u4e00-\u9fa5]/);
  }
});

/* ============================================================================
   6. normalizeCustomTheme 容错修复、savedSlots 12 上限与 store 迁移
   ============================================================================ */

test('normalizeCustomTheme 容错修复残缺/非法字段并将 savedSlots 截断到 12 个', () => {
  assert.deepEqual(normalizeCustomTheme(null), DEFAULT_CUSTOM_THEME);
  assert.deepEqual(normalizeCustomTheme(undefined), DEFAULT_CUSTOM_THEME);

  const manySlots = Array.from({ length: 18 }, (_, i) => ({
    id: `slot-${i}`,
    name: `  方案 ${i}  `,
    updatedAt: 1700000000000 + i,
    dark: { bg: '#123', surfaceAlpha: 99 },
    light: { bg: 'invalid', glassBlur: -5 },
    fontStyle: 'unknown',
    paperTone: 'unknown',
    applyToHomeHud: i % 2 === 0,
  }));

  const normalized = normalizeCustomTheme({
    enabled: true,
    dark: {
      bg: '#ABC',
      surface: 'bad-hex',
      surfaceAlpha: 0.1,
      glassBlur: 999,
      borderStrength: -3,
      shadowStrength: Number.NaN,
      radiusScale: 4,
      auraIntensity: -1,
    },
    light: {
      bg: '#e5e7eb',
      surfaceAlpha: 2,
      glassBlur: -10,
    },
    fontStyle: /** @type {any} */ ('comic-sans'),
    paperTone: /** @type {any} */ ('neon'),
    savedSlots: /** @type {any} */ ([null, 'bad', ...manySlots]),
  });

  assert.equal(normalized.enabled, true);
  assert.equal(normalized.dark.bg, '#aabbcc');
  assert.equal(normalized.dark.surface, DEFAULT_DARK_TOKENS.surface);
  assert.equal(normalized.dark.surfaceAlpha, 0.45);
  assert.equal(normalized.dark.glassBlur, 36);
  assert.equal(normalized.dark.borderStrength, 0.4);
  assert.equal(normalized.dark.shadowStrength, DEFAULT_DARK_TOKENS.shadowStrength);
  assert.equal(normalized.dark.radiusScale, 1.5);
  assert.equal(normalized.dark.auraIntensity, 0);
  assert.equal(normalized.light.surfaceAlpha, 1);
  assert.equal(normalized.light.glassBlur, 0);
  assert.equal(normalized.fontStyle, 'sans');
  assert.equal(normalized.paperTone, 'auto');

  assert.equal(normalized.savedSlots.length, 12);
  assert.equal(normalized.savedSlots[0].id, 'slot-0');
  assert.equal(normalized.savedSlots[0].name, '方案 0');
  assert.equal(normalized.savedSlots[0].dark.bg, '#112233');
  assert.equal(normalized.savedSlots[0].dark.surfaceAlpha, 1);
  assert.equal(normalized.savedSlots[0].light.bg, DEFAULT_LIGHT_TOKENS.bg);
  assert.equal(normalized.savedSlots[0].light.glassBlur, 0);

  // store.ts importJson 迁移也会规范化 customTheme，且不给老存档强行塞入 customTheme
  const legacyImported = importJson(JSON.stringify({ cards: {}, attempts: [], settings: { theme: 'dark' } }));
  assert.equal(legacyImported.settings.customTheme, undefined);

  const withThemeImported = importJson(
    JSON.stringify({
      cards: {},
      attempts: [],
      settings: {
        theme: 'dark',
        customTheme: { enabled: true, dark: { bg: '#112', glassBlur: 99 } },
      },
    }),
  );
  assert.equal(withThemeImported.settings.customTheme?.enabled, true);
  assert.equal(withThemeImported.settings.customTheme?.dark.bg, '#111122');
  assert.equal(withThemeImported.settings.customTheme?.dark.glassBlur, 36);
});

/* ============================================================================
   7. DOM 应用与清理行为（含 --scene-* 撤销、meta theme-color 与事件派发）
   ============================================================================ */

test('applyCustomThemeToDocument 与 clearCustomThemeFromDocument 正确同步内联变量、dataset、theme-color 与事件', () => {
  const prevDocument = globalThis.document;
  const prevWindow = globalThis.window;

  const props = new Map();
  const dataset = { theme: 'dark' };
  let metaThemeColor = '#0A0D14';
  const dispatched = [];

  globalThis.document = {
    documentElement: {
      dataset,
      style: {
        setProperty(k, v) {
          props.set(k, v);
        },
        removeProperty(k) {
          props.delete(k);
        },
      },
    },
    querySelector(sel) {
      if (sel === 'meta[name="theme-color"]') {
        return {
          setAttribute(_attr, val) {
            metaThemeColor = val;
          },
        };
      }
      return null;
    },
  };
  globalThis.window = {
    dispatchEvent(evt) {
      dispatched.push(evt.type);
      return true;
    },
  };

  try {
    const customConfig = normalizeCustomTheme({
      enabled: true,
      fontStyle: 'editorial',
      paperTone: 'warm',
      applyToHomeHud: true,
      dark: {
        ...THEME_PRESETS[2].dark,
        followSceneAura: false,
      },
      light: THEME_PRESETS[2].light,
    });

    applyCustomThemeToDocument('dark', customConfig);
    assert.equal(dataset.customTheme, 'true');
    assert.equal(dataset.homeHudSync, 'true');
    assert.equal(dataset.fontStyle, 'editorial');
    assert.equal(dataset.paperTone, 'warm');
    assert.equal(props.get('--bg'), THEME_PRESETS[2].dark.bg);
    assert.ok(props.has('--scene-aura-1'));
    assert.equal(metaThemeColor, THEME_PRESETS[2].dark.bg);
    assert.equal(dispatched.at(-1), THEME_UPDATED_EVENT);

    // 切回 followSceneAura: true 且关闭 applyToHomeHud：旧 --scene-* 必须清除
    applyCustomThemeToDocument('dark', {
      ...customConfig,
      applyToHomeHud: false,
      dark: { ...customConfig.dark, followSceneAura: true, auraIntensity: 1 },
    });
    assert.equal(props.has('--scene-aura-1'), false);
    assert.equal(props.has('--scene-accent-tint'), false);
    assert.equal(dataset.homeHudSync, undefined);

    // 清理后恢复默认
    clearCustomThemeFromDocument();
    assert.equal(props.size, 0);
    assert.equal(dataset.customTheme, undefined);
    assert.equal(dataset.fontStyle, undefined);
    assert.equal(dataset.paperTone, undefined);
    assert.equal(metaThemeColor, '#0A0D14');
    assert.equal(dispatched.filter((e) => e === THEME_UPDATED_EVENT).length, 3);
  } finally {
    globalThis.document = prevDocument;
    globalThis.window = prevWindow;
  }
});

/* ============================================================================
   8. 静态接线契约检查（Icon.tsx / AppState.tsx）
   ============================================================================ */

test('Icon.tsx 保留 pen 为末项并新增 6 个主题工坊图标，AppState.tsx 接入实时应用', () => {
  const icon = read('src/components/Icon.tsx');
  assert.match(icon, /\|\s*'pen';/);
  for (const name of ['palette', 'copy', 'eye', 'wand', 'layers', 'type']) {
    assert.ok(icon.includes(`| '${name}'`), `IconName 缺少 '${name}'`);
    assert.ok(icon.includes(`${name}: (`), `Icon paths 缺少 '${name}'`);
  }

  const appState = read('src/state/AppState.tsx');
  assert.match(appState, /applyCustomThemeToDocument/);
  assert.match(appState, /\[resolvedTheme,\s*data\.settings\.customTheme\]/);
});

test('normalizeModeTokens 在传入 undefined 时完整返回默认暗/浅令牌', () => {
  assert.deepEqual(normalizeModeTokens(undefined, 'dark'), DEFAULT_DARK_TOKENS);
  assert.deepEqual(normalizeModeTokens(undefined, 'light'), DEFAULT_LIGHT_TOKENS);
});
