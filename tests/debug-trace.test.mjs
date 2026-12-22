import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  MAX_ACTION_TRACES,
  MAX_AUDIO_TRACES,
  buildDiagnosticsSummary,
  clearActionTraces,
  clearAudioTraces,
  getActionTraces,
  getAudioTraces,
  getPageInspectProfile,
  inspectDomElement,
  recordActionTrace,
  recordAudioTrace,
  subscribeDebugTrace,
} from '../src/lib/debugTrace.ts';
import { playAudioCue, playWarpSlipCue } from '../src/engine/audio.ts';
import { addClip, resetAudioStoreMemoryForTest } from '../src/engine/audioStore.ts';

const here = dirname(fileURLToPath(import.meta.url));
const read = (rel) => readFileSync(join(here, '..', rel), 'utf8');

const TINY_WAV_DATA_URL =
  'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=';

/* ============================================================================
   1. Ring buffers, ordering, clear, and pub/sub notifications
   ============================================================================ */

test('audio & action ring buffers enforce 80 / 60 caps, newest-first ordering, clear, and pub/sub', () => {
  clearAudioTraces();
  clearActionTraces();
  assert.equal(MAX_AUDIO_TRACES, 80);
  assert.equal(MAX_ACTION_TRACES, 60);
  assert.equal(getAudioTraces().length, 0);
  assert.equal(getActionTraces().length, 0);

  let ticks = 0;
  const unsub = subscribeDebugTrace(() => {
    ticks += 1;
  });
  // Throwing subscriber must not break other subscribers
  const unsubFaulty = subscribeDebugTrace(() => {
    throw new Error('boom');
  });

  // Push 95 audio traces -> capped at 80, newest first
  const ids = new Set();
  for (let i = 0; i < 95; i += 1) {
    const ev = recordAudioTrace({
      kind: 'cue',
      cue: 'correct',
      cueLabel: '答对',
      resolvedSlot: 'correct',
      resolvedSlotLabel: '答对',
      pack: 'quiet',
      source: 'synth',
      volume: 0.6,
      fadeIn: false,
      fadeOut: false,
      status: 'played',
      reason: `item-${i}`,
      ts: 1700000000000 + i,
      route: '/session',
    });
    ids.add(ev.id);
  }
  assert.equal(ids.size, 95, 'every recorded audio trace must have a unique id');
  assert.equal(ticks, 95);

  const audioList = getAudioTraces();
  assert.equal(audioList.length, 80);
  assert.equal(audioList[0].reason, 'item-94', 'newest audio trace must be first');
  assert.equal(audioList[79].reason, 'item-15', 'oldest kept audio trace must be index 15');

  // Push 75 action traces -> capped at 60, newest first
  for (let i = 0; i < 75; i += 1) {
    recordActionTrace({
      kind: 'setting',
      label: '主题模式',
      detail: `step-${i}`,
      settingKey: 'theme',
      undoPatch: { theme: 'dark' },
      ts: 1700001000000 + i,
    });
  }
  const actionList = getActionTraces();
  assert.equal(actionList.length, 60);
  assert.equal(actionList[0].detail, 'step-74');
  assert.equal(actionList[59].detail, 'step-15');
  assert.equal(actionList[0].route, '/');
  assert.equal(ticks, 95 + 75);

  // Clear notifies when non-empty, no-op when already empty
  clearAudioTraces();
  assert.equal(getAudioTraces().length, 0);
  assert.equal(ticks, 95 + 75 + 1);
  clearAudioTraces();
  assert.equal(ticks, 95 + 75 + 1);

  clearActionTraces();
  assert.equal(getActionTraces().length, 0);
  assert.equal(ticks, 95 + 75 + 2);

  unsub();
  unsubFaulty();
  recordActionTrace({ kind: 'route', label: '路由切换', detail: '/ -> /stats' });
  assert.equal(ticks, 95 + 75 + 2, 'unsubscribed listener must stop receiving updates');
  clearActionTraces();
});

/* ============================================================================
   2. Audio engine telemetry instrumentation in Node & mocked Audio
   ============================================================================ */

test('playAudioCue & playWarpSlipCue emit detailed telemetry for muted, blocked, and local_clip paths', async () => {
  clearAudioTraces();
  resetAudioStoreMemoryForTest();

  // 1) Muted tactile headshot cue
  const mutedOk = await playAudioCue('correct', {
    pack: 'tactile',
    tactileStyle: 'cs2',
    streak: 4,
    difficulty: 5,
    muted: true,
    fadeIn: true,
    fadeOut: true,
  });
  assert.equal(mutedOk, false);
  const t1 = getAudioTraces()[0];
  assert.ok(t1);
  assert.equal(t1.kind, 'cue');
  assert.equal(t1.cue, 'correct');
  assert.equal(t1.cueLabel, '答对');
  assert.equal(t1.resolvedSlot, 'headshot');
  assert.equal(t1.resolvedSlotLabel, '难题爆头');
  assert.equal(t1.pack, 'tactile');
  assert.equal(t1.tactileStyle, 'cs2');
  assert.equal(t1.status, 'muted');
  assert.equal(t1.reason, '全局已静音');
  assert.equal(t1.fadeIn, true);
  assert.equal(t1.fadeOut, true);
  assert.equal(t1.streak, 4);
  assert.equal(t1.difficulty, 5);

  // 2) Unmuted cue in Node (no AudioContext) -> blocked
  const blockedOk = await playAudioCue('correct', {
    pack: 'tactile',
    tactileStyle: 'valorant',
    streak: 3,
    muted: false,
  });
  assert.equal(blockedOk, false);
  const t2 = getAudioTraces()[0];
  assert.equal(t2.resolvedSlot, 'streak_3');
  assert.equal(t2.resolvedSlotLabel, '3 杀');
  assert.equal(t2.status, 'blocked');
  assert.equal(t2.source, 'synth');
  assert.match(t2.reason ?? '', /音频上下文/);

  // 3) Mounted local clip via mocked global Audio -> local_clip played with clipName
  await addClip('meme_cn', 'correct', {
    id: 'clip-muyu',
    name: '电子木鱼.wav',
    dataUrl: TINY_WAV_DATA_URL,
  });
  const prevAudio = globalThis.Audio;
  globalThis.Audio = class MockAudio {
    constructor(src) {
      this.src = src;
      this.volume = 1;
    }
    async play() {
      return undefined;
    }
  };
  try {
    const localOk = await playAudioCue('correct', {
      pack: 'meme_cn',
      muted: false,
      volume: 0.8,
    });
    assert.equal(localOk, true);
    const t3 = getAudioTraces()[0];
    assert.equal(t3.source, 'local_clip');
    assert.equal(t3.clipName, '电子木鱼.wav');
    assert.equal(t3.status, 'played');
    assert.equal(t3.pack, 'meme_cn');
    assert.equal(t3.volume, 0.8);
  } finally {
    globalThis.Audio = prevAudio;
    resetAudioStoreMemoryForTest();
  }

  // 4) Warp slip muted & blocked traces
  assert.equal(await playWarpSlipCue({ muted: true }), false);
  const w1 = getAudioTraces()[0];
  assert.equal(w1.kind, 'warp');
  assert.equal(w1.cue, 'warp_slip');
  assert.equal(w1.cueLabel, '空间跃迁');
  assert.equal(w1.resolvedSlotLabel, '舷窗空间跃迁');
  assert.equal(w1.pack, 'observatory');
  assert.equal(w1.source, 'warp_synth');
  assert.equal(w1.status, 'muted');

  assert.equal(await playWarpSlipCue({ muted: false, volume: 0.3 }), false);
  const w2 = getAudioTraces()[0];
  assert.equal(w2.kind, 'warp');
  assert.equal(w2.status, 'blocked');
  assert.equal(w2.volume, 0.3);

  clearAudioTraces();
});

/* ============================================================================
   3. Page inspect profiles cover every ZHISTAR route + fallback
   ============================================================================ */

test('getPageInspectProfile covers all routes with accurate settings, themeTokens, and quickLinks', () => {
  const routes = [
    { path: '/', expectedId: 'home', mustSettings: ['observatoryScene', 'applyToHomeHud'], mustLink: '/porthole-debug' },
    { path: '/session', expectedId: 'session', mustSettings: ['showTimer', 'autoNext', 'audioPack', 'tactileStyle'], mustLink: '/settings?tab=audio' },
    { path: '/drill', expectedId: 'drill', mustSettings: ['selectedSubjects', 'dailyNew'], mustLink: '/settings?tab=study' },
    { path: '/star', expectedId: 'star', mustSettings: ['theme', 'customThemeEnabled'], mustLink: '/settings?tab=appearance&sub=semantic' },
    { path: '/subjects', expectedId: 'subjects', mustSettings: ['selectedSubjects', 'fontStyle'], mustLink: '/settings?tab=study' },
    { path: '/subject/math', expectedId: 'subject_detail', mustSettings: ['selectedSubjects', 'fontStyle'], mustLink: '/settings?tab=appearance&sub=surface' },
    { path: '/kp/math-1', expectedId: 'kp_detail', mustSettings: ['fontStyle', 'audioPack'], mustLink: '/settings?tab=appearance&sub=typography' },
    { path: '/stats', expectedId: 'stats', mustSettings: ['dailyNew', 'dailyReview'], mustLink: '/settings?tab=appearance&sub=semantic' },
    { path: '/wrong', expectedId: 'wrong', mustSettings: ['selectedSubjects', 'fontSize'], mustLink: '/settings?tab=appearance&sub=semantic' },
    { path: '/papers', expectedId: 'papers', mustSettings: ['paperTone', 'fontStyle'], mustLink: '/settings?tab=appearance&sub=typography' },
    { path: '/paper/p1', expectedId: 'paper_preview', mustSettings: ['paperTone', 'fontStyle'], mustLink: '/settings?tab=appearance&sub=typography' },
    { path: '/paper/p1/take', expectedId: 'paper_take', mustSettings: ['paperTone'], mustLink: '/settings?tab=appearance&sub=typography' },
    { path: '/paper/p1/result', expectedId: 'paper_result', mustSettings: ['paperTone'], mustLink: '/settings?tab=appearance&sub=typography' },
    { path: '/texts', expectedId: 'texts', mustSettings: ['paperTone', 'fontStyle'], mustLink: '/settings?tab=appearance&sub=typography' },
    { path: '/text/t1', expectedId: 'text_detail', mustSettings: ['paperTone', 'fontStyle'], mustLink: '/settings?tab=appearance&sub=typography' },
    { path: '/advisor', expectedId: 'advisor', mustSettings: ['selectedSubjects'], mustLink: '/settings?tab=appearance&sub=semantic' },
    { path: '/battle', expectedId: 'battle', mustSettings: ['audioPack', 'tactileStyle', 'audioFadeIn'], mustLink: '/settings?tab=audio' },
    { path: '/settings', expectedId: 'settings', mustSettings: ['theme', 'customThemeEnabled', 'audioPack'], mustLink: '/settings?tab=appearance' },
    { path: '/porthole-debug', expectedId: 'porthole_debug', mustSettings: ['observatoryScene'], mustLink: '/' },
    { path: '/totally-unknown/route?x=1', expectedId: 'generic', mustSettings: ['theme', 'muted'], mustLink: '/settings?tab=overview' },
  ];

  const validTabs = new Set(['surface', 'typography', 'accent', 'semantic', 'material']);

  for (const item of routes) {
    const profile = getPageInspectProfile(item.path);
    assert.equal(profile.id, item.expectedId, `route ${item.path} id`);
    assert.ok(profile.title.length > 0);
    assert.ok(profile.subtitle.length > 0);
    for (const s of item.mustSettings) {
      assert.ok(profile.settings.includes(s), `${item.path} should include setting ${s}`);
    }
    assert.ok(profile.themeTokens.length >= 4, `${item.path} should expose themeTokens`);
    for (const tk of profile.themeTokens) {
      assert.ok(tk.key && tk.label);
      assert.ok(validTabs.has(tk.tab), `invalid tab ${tk.tab}`);
      assert.ok(tk.kind === 'color' || tk.kind === 'slider');
    }
    assert.ok(
      profile.quickLinks.some((q) => q.to === item.mustLink),
      `${item.path} should link to ${item.mustLink}`,
    );
  }

  // Explicit segments + hash/query normalization
  const kpExplicit = getPageInspectProfile('#/kp/phys-02?from=star', ['kp', 'phys-02']);
  assert.equal(kpExplicit.id, 'kp_detail');
  assert.equal(kpExplicit.route, '/kp/phys-02');
});

/* ============================================================================
   4. inspectDomElement heuristic mapping with mock DOM elements
   ============================================================================ */

test('inspectDomElement maps buttons, panels, formulas, badges, home HUD, and ancestors cleanly in Node', () => {
  const makeEl = (tagName, className = '', parentElement = null, extras = {}) => ({
    tagName,
    className,
    classList: className ? className.split(/\s+/).filter(Boolean) : [],
    parentElement,
    ...extras,
  });

  // 1) Nested span inside primary button -> climbs to .obs-btn--primary
  const panel = makeEl('div', 'obs-panel');
  const primaryBtn = makeEl('button', 'obs-btn obs-btn--primary', panel, {
    style: { backgroundColor: '#f0efe9', color: '#10141d', borderRadius: '10px' },
  });
  const btnSpan = makeEl('span', '', primaryBtn);
  const pickedBtn = inspectDomElement(btnSpan);
  assert.equal(pickedBtn.tag, 'button');
  assert.equal(pickedBtn.label, '主操作按钮');
  assert.match(pickedBtn.selector, /button\.obs-btn\.obs-btn--primary/);
  assert.equal(pickedBtn.computed.bg, '#f0efe9');
  assert.equal(pickedBtn.computed.radius, '10px');
  assert.ok(pickedBtn.suggestedTokens.some((t) => t.key === 'btnPrimaryBg'));
  assert.ok(pickedBtn.suggestedTokens.some((t) => t.key === 'btnPrimaryInk'));
  assert.ok(pickedBtn.suggestedTokens.every((t) => typeof t.why === 'string' && t.why.length > 0));

  // 2) Generic panel
  const pickedPanel = inspectDomElement(panel);
  assert.equal(pickedPanel.label, '内容面板 / 卡片容器');
  assert.ok(pickedPanel.suggestedTokens.some((t) => t.key === 'surface'));
  assert.ok(pickedPanel.suggestedTokens.some((t) => t.key === 'surfaceAlpha'));
  assert.ok(pickedPanel.suggestedTokens.some((t) => t.key === 'borderStrength'));

  // 3) KaTeX formula block (child inside .katex-display)
  const katexWrap = makeEl('div', 'katex-display', panel);
  const katexInner = makeEl('span', 'katex-html', katexWrap);
  const pickedFormula = inspectDomElement(katexInner);
  assert.equal(pickedFormula.label, '数学公式区块');
  assert.ok(pickedFormula.suggestedTokens.some((t) => t.key === 'bgSoft'));
  assert.ok(pickedFormula.suggestedTokens.some((t) => t.key === 'text'));

  // 4) Status badge
  const badge = makeEl('span', 'badge badge--ok', panel);
  const pickedBadge = inspectDomElement(badge);
  assert.equal(pickedBadge.label, '状态徽章与标签');
  assert.ok(pickedBadge.suggestedTokens.some((t) => t.key === 'ok'));
  assert.ok(pickedBadge.suggestedTokens.some((t) => t.key === 'bad'));
  assert.ok(pickedBadge.suggestedTokens.some((t) => t.key === 'mastered'));

  // 5) Home HUD card & CTA
  const homeHud = makeEl('section', 'hl-card');
  const pickedHud = inspectDomElement(homeHud);
  assert.equal(pickedHud.label, '观测大厅 HUD 卡片');
  assert.ok(pickedHud.suggestedTokens.some((t) => t.key === 'surfaceAlpha'));
  assert.ok(pickedHud.suggestedTokens.some((t) => t.key === 'glassBlur'));

  const homeCta = makeEl('button', 'hl-cta', homeHud);
  const pickedCta = inspectDomElement(homeCta);
  assert.equal(pickedCta.label, '观测大厅主行动按钮');
  assert.ok(pickedCta.suggestedTokens.some((t) => t.key === 'btnPrimaryBg'));

  // 6) Plain tag fallback
  const plainHeading = makeEl('h2', 'plain-title');
  const pickedHeading = inspectDomElement(plainHeading);
  assert.equal(pickedHeading.label, '标题文本');
  assert.ok(pickedHeading.suggestedTokens.some((t) => t.key === 'text'));
});

/* ============================================================================
   5. buildDiagnosticsSummary format integrity
   ============================================================================ */

test('buildDiagnosticsSummary formats route, theme, audio, picked element, and caps recent traces at 5', () => {
  clearAudioTraces();
  clearActionTraces();

  const emptySummary = buildDiagnosticsSummary();
  assert.match(emptySummary, /知星 \(ZHISTAR\) 实时诊断快照/);
  assert.match(emptySummary, /当前路由：\/（观测大厅）/);
  assert.match(emptySummary, /暂无音效记录/);
  assert.match(emptySummary, /暂无操作记录/);

  for (let i = 0; i < 8; i += 1) {
    recordAudioTrace({
      kind: 'cue',
      cue: 'correct',
      cueLabel: '答对',
      resolvedSlot: 'streak_3',
      resolvedSlotLabel: '3 杀',
      pack: 'tactile',
      tactileStyle: 'cs2',
      source: 'synth',
      volume: 0.7,
      fadeIn: false,
      fadeOut: true,
      status: 'played',
      ts: 1700002000000 + i * 1000,
      route: '/session',
    });
    recordActionTrace({
      kind: 'setting',
      label: '音效包',
      detail: `静谧 → 手感 #${i}`,
      settingKey: 'audioPack',
      ts: 1700002000000 + i * 1000,
      route: '/session',
    });
  }

  const picked = inspectDomElement({
    tagName: 'div',
    className: 'obs-q-card',
    classList: ['obs-q-card'],
    parentElement: null,
  });
  const full = buildDiagnosticsSummary({
    route: '/session',
    theme: 'dark',
    resolvedTheme: 'dark',
    fontSize: 'md',
    customThemeEnabled: true,
    customThemePreset: 'crisp_graphite',
    applyToHomeHud: false,
    audioPack: 'tactile',
    tactileStyle: 'cs2',
    muted: false,
    audioFadeIn: false,
    audioFadeOut: true,
    observatoryScene: 'stellar_corona',
    workspaceMode: 'joint',
    pickedElement: picked,
  });

  assert.match(full, /当前路由：\/session（刷题工作台）/);
  assert.match(full, /DIY 主题：已启用 · 预设 crisp_graphite/);
  assert.match(full, /音效包：tactile（手感：cs2）/);
  assert.match(full, /当前拾取元素/);
  assert.match(full, /题目主卡片/);
  assert.match(full, /最近音效触发（5 \/ 8）/);
  assert.match(full, /最近设置与操作记录（5 \/ 8）/);
  assert.match(full, /静谧 → 手感 #7/);
  assert.doesNotMatch(full, /静谧 → 手感 #0/);

  clearAudioTraces();
  clearActionTraces();
});

/* ============================================================================
   6. Static contracts: Icon.tsx, types.ts, AppState.tsx, audio.ts
   ============================================================================ */

test('Icon.tsx keeps pen as last IconName and defines bug/crosshair/volume/undo/activity', () => {
  const icon = read('src/components/Icon.tsx');
  assert.match(icon, /\|\s*'pen';/);
  for (const name of ['bug', 'crosshair', 'volume', 'undo', 'activity']) {
    assert.ok(icon.includes(`| '${name}'`), `IconName missing '${name}'`);
    assert.ok(icon.includes(`${name}: (`), `Icon paths missing '${name}'`);
    assert.ok(
      icon.indexOf(`| '${name}'`) < icon.indexOf("| 'pen';"),
      `'${name}' must appear before | 'pen';`,
    );
  }
});

test('types.ts, audio.ts, and AppState.tsx wire debug settings & telemetry cleanly', () => {
  const types = read('src/types.ts');
  assert.match(types, /debugInspector\?:\s*boolean;/);
  assert.match(types, /debugShowMutedAudio\?:\s*boolean;/);

  const audio = read('src/engine/audio.ts');
  assert.match(audio, /from '\.\.\/lib\/debugTrace\.ts'/);
  assert.match(audio, /recordAudioTrace\(/);
  assert.match(audio, /function findLocalClip\(/);

  const appState = read('src/state/AppState.tsx');
  assert.match(appState, /import \{ recordActionTrace \} from '\.\.\/lib\/debugTrace'/);
  assert.match(appState, /recordSettingsDiff\(/);
  assert.match(appState, /undoPatch/);
});
