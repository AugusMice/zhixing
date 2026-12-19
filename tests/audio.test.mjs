import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  ALL_AUDIO_CUES,
  AUDIO_CUES,
  AUDIO_PACKS,
  STREAK_CUES,
  TACTILE_STYLES,
  TARGET_ACTIVE_RMS,
  VISIBLE_AUDIO_PACKS,
  analyzeChannelSamples,
  computeFadeEnvelope,
  exportAudioPackJson,
  exportAudioPackJsonV2,
  formatAudioTime,
  getCueSpec,
  getSlotSynthDuration,
  getStreakCueSpec,
  importAudioPackJson,
  normalizeAudioPack,
  playAudioCue,
  registerCustomCue,
  resolveEffectiveSlot,
} from '../src/engine/audio.ts';
import { AudioPreviewController } from '../src/engine/audioPreview.ts';
import {
  MAX_CLIPS_PER_SLOT,
  addClip,
  clearSlot,
  getClips,
  hydrateAudioStore,
  pickRandomClipNoRepeat,
  removeClip,
  resetAudioStoreMemoryForTest,
} from '../src/engine/audioStore.ts';
import {
  ALL_SLOTS,
  BASE_SLOTS,
  initAudioPackDirs,
  matchSlotFromPath,
  packLocalAudioDirectory,
} from '../scripts/pack_local_audio.mjs';

const TINY_WAV_DATA_URL =
  'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=';
const TINY_WAV_BYTES = Buffer.from(
  'UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=',
  'base64',
);

test('all nine effect cues are defined for each synth pack and legacy meme aliases to meme_cn', () => {
  assert.equal(AUDIO_CUES.length, 9);
  assert.equal(STREAK_CUES.length, 6);
  assert.equal(ALL_AUDIO_CUES.length, 15);
  assert.deepEqual(AUDIO_PACKS, [
    'quiet',
    'tactical',
    'tactile',
    'meme_cn',
    'meme_global',
    'meme',
    'custom',
  ]);
  assert.deepEqual(VISIBLE_AUDIO_PACKS, [
    'quiet',
    'tactical',
    'tactile',
    'meme_cn',
    'meme_global',
    'custom',
  ]);
  assert.equal(normalizeAudioPack('meme'), 'meme_cn');
  assert.equal(normalizeAudioPack('meme_global'), 'meme_global');
  assert.equal(normalizeAudioPack('tactile'), 'tactile');

  for (const pack of ['quiet', 'tactical', 'tactile', 'meme_cn', 'meme_global', 'meme']) {
    for (const cue of AUDIO_CUES) {
      const spec = getCueSpec(pack, cue);
      assert.ok(spec.frequencies.length > 0, `${pack}:${cue} has frequencies`);
      assert.ok(spec.duration > 0);
      assert.ok(spec.gain >= 0 && spec.gain <= 0.6);
    }
  }
  assert.deepEqual(getCueSpec('meme', 'correct'), getCueSpec('meme_cn', 'correct'));
});

test('cue specs are detached so editing a result cannot mutate the built-in pack', () => {
  const spec = getCueSpec('quiet', 'correct');
  spec.frequencies[0] = 12;
  assert.equal(getCueSpec('quiet', 'correct').frequencies[0], 523.25);

  const streakSpec = getStreakCueSpec('valorant', 5);
  streakSpec.frequencies[0] = 1;
  if (streakSpec.harmonics) streakSpec.harmonics[0].ratio = 99;
  if (streakSpec.noiseBurst) streakSpec.noiseBurst.filterFreq = 100;
  const fresh = getStreakCueSpec('valorant', 5);
  assert.equal(fresh.frequencies[0], 1046.5);
  assert.equal(fresh.harmonics?.[0].ratio, 2);
  assert.equal(fresh.noiseBurst?.filterFreq, 5800);
});

test('all four tactile FPS styles escalate strictly across 1->5 streak tiers and define headshot bursts', () => {
  assert.deepEqual(TACTILE_STYLES, ['valorant', 'cs2', 'battlefield', 'cod']);
  for (const style of TACTILE_STYLES) {
    let prevFreq = 0;
    for (const tier of [1, 2, 3, 4, 5]) {
      const spec = getStreakCueSpec(style, tier);
      assert.ok(spec.frequencies.length > 0);
      assert.ok(
        spec.frequencies[0] > prevFreq,
        `${style} tier ${tier} (${spec.frequencies[0]}) should exceed tier ${tier - 1} (${prevFreq})`,
      );
      prevFreq = spec.frequencies[0];
    }
    const hs = getStreakCueSpec(style, 'headshot');
    assert.ok(hs.noiseBurst && hs.noiseBurst.duration > 0, `${style} headshot has noise transient`);
    assert.ok(hs.duration > 0 && hs.gain > 0 && hs.gain <= 0.6);
  }
});

test('resolveEffectiveSlot maps tactile streaks, high-difficulty headshots, and explicit overrides', () => {
  assert.equal(resolveEffectiveSlot('correct', { pack: 'tactile', streak: 1 }), 'streak_1');
  assert.equal(resolveEffectiveSlot('correct', { pack: 'tactile', streak: 3 }), 'streak_3');
  assert.equal(resolveEffectiveSlot('correct', { pack: 'tactile', streak: 9 }), 'streak_5');
  assert.equal(
    resolveEffectiveSlot('correct', { pack: 'tactile', streak: 2, difficulty: 4 }),
    'headshot',
  );
  assert.equal(
    resolveEffectiveSlot('correct', { pack: 'tactile', streak: 5, difficulty: 5 }),
    'headshot',
  );
  assert.equal(resolveEffectiveSlot('correct', { pack: 'quiet', streak: 4, difficulty: 5 }), 'correct');
  assert.equal(
    resolveEffectiveSlot('correct', { pack: 'meme_cn', slotOverride: 'ult_3cost' }),
    'ult_3cost',
  );
});

test('custom audio package v1 exports and imports a validated JSON round trip', () => {
  registerCustomCue('correct', TINY_WAV_DATA_URL);
  const original = exportAudioPackJson('custom');
  const parsed = importAudioPackJson(original);
  assert.equal(parsed.pack, 'custom');
  assert.equal(parsed.format, 'zhixing-audio-pack');
  assert.equal(parsed.version, 1);
  assert.equal(parsed.customCues.correct, TINY_WAV_DATA_URL);
});

test('audioStore multi-clip random pool enforces no-repeat, limits, validation, and safe Node hydration', async () => {
  resetAudioStoreMemoryForTest();
  const snap = await hydrateAudioStore();
  assert.deepEqual(snap, {});

  await addClip('meme_cn', 'correct', { id: 'c1', name: 'muyu1.wav', dataUrl: TINY_WAV_DATA_URL });
  await addClip('meme_cn', 'correct', { id: 'c2', name: 'muyu2.wav', dataUrl: TINY_WAV_DATA_URL });
  assert.equal(getClips('meme', 'correct').length, 2); // legacy alias reads meme_cn pool

  let lastId = '';
  for (let i = 0; i < 50; i += 1) {
    const picked = pickRandomClipNoRepeat('meme_cn', 'correct');
    assert.ok(picked);
    assert.notEqual(picked.id, lastId, 'must not repeat the same clip consecutively');
    lastId = picked.id;
  }

  assert.equal(await removeClip('meme_cn', 'correct', 'c1'), true);
  assert.equal(getClips('meme_cn', 'correct').length, 1);
  await clearSlot('meme_cn', 'correct');
  assert.equal(getClips('meme_cn', 'correct').length, 0);

  for (let i = 0; i < MAX_CLIPS_PER_SLOT; i += 1) {
    await addClip('meme_global', 'error_lag', {
      id: `g${i}`,
      name: `clip_${i}.wav`,
      dataUrl: TINY_WAV_DATA_URL,
    });
  }
  await assert.rejects(
    () =>
      addClip('meme_global', 'error_lag', {
        id: 'overflow',
        name: 'extra.wav',
        dataUrl: TINY_WAV_DATA_URL,
      }),
    /最多挂载 12 条音频/,
  );
  await assert.rejects(
    () =>
      addClip('custom', 'correct', {
        name: 'bad.wav',
        dataUrl: 'https://example.com/nope.wav',
      }),
    /base64 DataURL/,
  );
  resetAudioStoreMemoryForTest();
});

test('v2 audio package exports and imports multi-slot tactile pools with style metadata', async () => {
  resetAudioStoreMemoryForTest();
  await addClip('tactile', 'streak_1', { id: 'k1', name: 'kill1.wav', dataUrl: TINY_WAV_DATA_URL });
  await addClip('tactile', 'headshot', { id: 'hs1', name: 'dink.wav', dataUrl: TINY_WAV_DATA_URL });

  const exported = exportAudioPackJsonV2('tactile', 'cs2');
  resetAudioStoreMemoryForTest();
  assert.equal(getClips('tactile', 'headshot').length, 0);

  const imported = importAudioPackJson(exported);
  assert.equal(imported.version, 2);
  assert.equal(imported.pack, 'tactile');
  assert.equal(imported.tactileStyle, 'cs2');
  assert.equal(imported.slots.streak_1?.length, 1);
  assert.equal(imported.slots.headshot?.length, 1);
  assert.equal(getClips('tactile', 'headshot')[0].name, 'dink.wav');

  assert.throws(
    () =>
      importAudioPackJson({
        format: 'zhixing-audio-pack',
        version: 2,
        pack: 'tactile',
        tactileStyle: 'invalid_fps',
        slots: {},
      }),
    /手感子风格无效/,
  );
  assert.throws(
    () =>
      importAudioPackJson({
        format: 'zhixing-audio-pack',
        version: 2,
        pack: 'meme_cn',
        slots: { bad_slot: [{ id: '1', name: 'a.wav', dataUrl: TINY_WAV_DATA_URL }] },
      }),
    /自定义音效槽位无效/,
  );
  assert.throws(
    () =>
      importAudioPackJson({
        format: 'zhixing-audio-pack',
        version: 2,
        pack: 'meme_cn',
        slots: { correct: [{ id: '1', name: 'big.wav', dataUrl: `data:audio/wav;base64,${'A'.repeat(2_000_010)}` }] },
      }),
    /DataURL 无效/,
  );
  resetAudioStoreMemoryForTest();
});

test('audio package parser rejects malformed, incomplete, and unsafe parameters', () => {
  assert.throws(() => importAudioPackJson('{no json'), /音频包 JSON 无效/);
  assert.throws(() => importAudioPackJson({}), /格式或版本/);
  assert.throws(() => registerCustomCue('correct', 'https://example.com/a.mp3'), /base64 DataURL/);
  assert.throws(
    () =>
      importAudioPackJson({
        format: 'zhixing-audio-pack',
        version: 1,
        pack: 'custom',
        customCues: { unknown_slot: 'data:audio/wav;base64,AAAA' },
      }),
    /自定义音效槽位无效/,
  );
});

test('playAudioCue fails safely in non-browser runtimes, honors muted, and rejects unknown cues', async () => {
  assert.equal(await playAudioCue('next_question', { muted: true }), false);
  assert.equal(await playAudioCue('next_question', { pack: 'tactical', muted: false }), false);
  assert.equal(
    await playAudioCue('correct', { pack: 'tactile', tactileStyle: 'cs2', streak: 3, muted: false }),
    false,
  );
  assert.throws(() => getCueSpec('quiet', 'unknown'), /未知音频槽位/);
});

test('pack_local_audio.mjs accurately matches CS2KillConfirmOverlay & meme filenames and packs v2 JSON', () => {
  assert.equal(matchSlotFromPath('CS2KillConfirmOverlay/kill1.wav'), 'streak_1');
  assert.equal(matchSlotFromPath('CS2KillConfirmOverlay/kill_confirm_2.wav'), 'streak_2');
  assert.equal(matchSlotFromPath('val/triple.mp3'), 'streak_3');
  assert.equal(matchSlotFromPath('quadra.ogg'), 'streak_4');
  assert.equal(matchSlotFromPath('CS2KillConfirmOverlay/ace.wav'), 'streak_5');
  assert.equal(matchSlotFromPath('CS2KillConfirmOverlay/headshot_dink.wav'), 'headshot');
  assert.equal(matchSlotFromPath('cod/hitmarker.ogg'), 'correct');
  assert.equal(matchSlotFromPath('meme_cn/答错/寄了.mp3'), 'error_lag');
  assert.equal(matchSlotFromPath('meme_cn/correct/木鱼.wav'), 'correct');
  assert.equal(matchSlotFromPath('meme_global/sad_trombone.mp3'), 'error_lag');
  assert.equal(matchSlotFromPath('meme_global/airhorn.wav'), 'combo_3');
  assert.equal(matchSlotFromPath('random_unmatched_file.wav'), null);

  const dir = mkdtempSync(join(tmpdir(), 'zx-audio-pack-'));
  try {
    mkdirSync(join(dir, 'headshot'));
    writeFileSync(join(dir, 'kill1.wav'), TINY_WAV_BYTES);
    writeFileSync(join(dir, 'kill5.wav'), TINY_WAV_BYTES);
    writeFileSync(join(dir, 'headshot', 'dink.wav'), TINY_WAV_BYTES);
    writeFileSync(join(dir, 'unrelated.wav'), TINY_WAV_BYTES);

    const res = packLocalAudioDirectory({ dir, pack: 'tactile', tactileStyle: 'cs2' });
    assert.equal(res.packedCount, 3);
    assert.equal(res.unmatched.length, 1);
    assert.equal(res.payload.version, 2);
    assert.equal(res.payload.tactileStyle, 'cs2');

    // End-to-end validation through app importer
    resetAudioStoreMemoryForTest();
    const parsed = importAudioPackJson(JSON.stringify(res.payload));
    assert.equal(parsed.version, 2);
    assert.equal(getClips('tactile', 'streak_1').length, 1);
    assert.equal(getClips('tactile', 'streak_5').length, 1);
    assert.equal(getClips('tactile', 'headshot').length, 1);
    resetAudioStoreMemoryForTest();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('pack_local_audio.mjs auto-slots 2025-2026 Chinese & global meme filenames without false positives', () => {
  // Required Chinese 2025-2026 viral memes
  assert.equal(matchSlotFromPath('bingbingbing.mp3'), 'combo_3');
  assert.equal(matchSlotFromPath('老牧师冰冰冰_卡点.mp3'), 'combo_3');
  assert.equal(matchSlotFromPath('叮咚鸡大狗叫.mp3'), 'entropy_alert');
  assert.equal(matchSlotFromPath('dingdongji.mp3'), 'entropy_alert');
  assert.equal(matchSlotFromPath('dagoujiao.mp3'), 'entropy_alert');
  assert.equal(matchSlotFromPath('奶龙大笑.mp3'), 'correct');
  assert.equal(matchSlotFromPath('nailong_laugh.mp3'), 'correct');
  assert.equal(matchSlotFromPath('曼波.mp3'), 'correct');
  assert.equal(matchSlotFromPath('哦耶曼波.mp3'), 'correct');
  assert.equal(matchSlotFromPath('哈基米南北绿豆.mp3'), 'combo_3');
  assert.equal(matchSlotFromPath('回答我_lookinmyeyes.mp3'), 'cause_tagged');
  assert.equal(matchSlotFromPath('小猫哈气.mp3'), 'error_lag');
  assert.equal(matchSlotFromPath('圆头耄耋哈气.mp3'), 'error_lag');
  assert.equal(matchSlotFromPath('我要验牌.mp3'), 'cause_tagged');
  assert.equal(matchSlotFromPath('孩子们我回来了.mp3'), 'emergent_revenge');
  assert.equal(matchSlotFromPath('laoda_man.mp3'), 'emergent_revenge');
  assert.equal(matchSlotFromPath('muyu_gongde.mp3'), 'next_question');
  assert.equal(matchSlotFromPath('抽象唢呐.mp3'), 'session_complete');
  assert.equal(matchSlotFromPath('我去_初音未来.mp3'), 'combo_3');
  assert.equal(matchSlotFromPath('红温_蒸汽鸣笛.mp3'), 'entropy_alert');
  assert.equal(matchSlotFromPath('大威天龙.mp3'), 'ult_3cost');
  assert.equal(matchSlotFromPath('黑神话_重棍识破.mp3'), 'ult_3cost');
  assert.equal(matchSlotFromPath('阿米诺斯.mp3'), 'error_lag');
  assert.equal(matchSlotFromPath('哇袄.mp3'), 'correct');

  // Required global 2025-2026 Brainrot & classic American YTP memes
  assert.equal(matchSlotFromPath('67_sixseven.mp3'), 'combo_3');
  assert.equal(matchSlotFromPath('six-seven.mp3'), 'combo_3');
  assert.equal(matchSlotFromPath('105_superidol.mp3'), 'ult_3cost');
  assert.equal(matchSlotFromPath('105度的蒸馏水.mp3'), 'ult_3cost');
  assert.equal(matchSlotFromPath('tung_tung_sahur.mp3'), 'combo_3');
  assert.equal(matchSlotFromPath('tralalero_tralala.mp3'), 'combo_3');
  assert.equal(matchSlotFromPath('bombardiro_crocodilo.mp3'), 'combo_3');
  assert.equal(matchSlotFromPath('metal_pipe.mp3'), 'error_lag');
  assert.equal(matchSlotFromPath('vine_boom.mp3'), 'error_lag');
  assert.equal(matchSlotFromPath('taco_bell_bong.mp3'), 'error_lag');
  assert.equal(matchSlotFromPath('huh_cat.mp3'), 'error_lag');
  assert.equal(matchSlotFromPath('get_out.mp3'), 'error_lag');
  assert.equal(matchSlotFromPath('prowler_theme.mp3'), 'error_lag');
  assert.equal(matchSlotFromPath('wet_reverb_fart.mp3'), 'error_lag');
  assert.equal(matchSlotFromPath('windows_xp_error.mp3'), 'error_lag');
  assert.equal(matchSlotFromPath('emotional_damage.mp3'), 'error_lag');
  assert.equal(matchSlotFromPath('aura_1000.mp3'), 'correct');
  assert.equal(matchSlotFromPath('rizz_sound.mp3'), 'correct');
  assert.equal(matchSlotFromPath('yippee.mp3'), 'correct');
  assert.equal(matchSlotFromPath('goofy_ahh_run.mp3'), 'cause_tagged');
  assert.equal(matchSlotFromPath('cartoon_boing.mp3'), 'cause_tagged');
  assert.equal(matchSlotFromPath('bonk.mp3'), 'cause_tagged');
  assert.equal(matchSlotFromPath('quack.mp3'), 'cause_tagged');
  assert.equal(matchSlotFromPath('mgs_alert.mp3'), 'entropy_alert');
  assert.equal(matchSlotFromPath('windows_xp_shutdown.mp3'), 'entropy_alert');
  assert.equal(matchSlotFromPath('fbi_open_up.mp3'), 'entropy_alert');

  // Guard against numeric / substring false positives
  assert.equal(matchSlotFromPath('track_167.wav'), null);
  assert.equal(matchSlotFromPath('audio_1050.mp3'), null);
  assert.equal(matchSlotFromPath('rewind.wav'), null);
});

test('pack_local_audio.mjs enforces exact slot directory and prefix priority over meme guessing', () => {
  assert.equal(matchSlotFromPath('meme_cn/error_lag/奶龙大笑.mp3'), 'error_lag');
  assert.equal(matchSlotFromPath('meme_cn/correct/叮咚鸡大狗叫.mp3'), 'correct');
  assert.equal(matchSlotFromPath('meme_cn/答错/奶龙大笑.mp3'), 'error_lag');
  assert.equal(matchSlotFromPath('meme_global/combo_3/metal_pipe.mp3'), 'combo_3');
  assert.equal(matchSlotFromPath('tactile/headshot/67_sixseven.mp3'), 'headshot');
  assert.equal(matchSlotFromPath('tactile/streak_1/vine_boom.wav'), 'streak_1');
  assert.equal(matchSlotFromPath('error_lag_奶龙大笑.mp3'), 'error_lag');
  assert.equal(matchSlotFromPath('correct_叮咚鸡.mp3'), 'correct');
  assert.equal(matchSlotFromPath('combo_3_metal_pipe.mp3'), 'combo_3');
  assert.equal(matchSlotFromPath('session_complete_nailong.mp3'), 'session_complete');
  assert.equal(matchSlotFromPath('emergent_revenge_105_superidol.mp3'), 'emergent_revenge');
});

test('initAudioPackDirs scaffolds tactile, meme_cn, meme_global slot trees and README idempotently', () => {
  const dir = mkdtempSync(join(tmpdir(), 'zx-audio-init-'));
  try {
    const res = initAudioPackDirs(dir);
    assert.equal(existsSync(res.readmePath), true);
    const readme = readFileSync(res.readmePath, 'utf8');
    assert.match(readme, /--dir/);
    assert.match(readme, /奶龙/);
    assert.match(readme, /67/);

    assert.deepEqual(res.partitions.tactile, [...ALL_SLOTS]);
    assert.deepEqual(res.partitions.meme_cn, [...BASE_SLOTS]);
    assert.deepEqual(res.partitions.meme_global, [...BASE_SLOTS]);

    for (const slot of ALL_SLOTS) {
      assert.equal(existsSync(join(dir, 'tactile', slot)), true, `missing tactile/${slot}`);
    }
    for (const slot of BASE_SLOTS) {
      assert.equal(existsSync(join(dir, 'meme_cn', slot)), true, `missing meme_cn/${slot}`);
      assert.equal(existsSync(join(dir, 'meme_global', slot)), true, `missing meme_global/${slot}`);
    }

    // Re-running init must preserve user audio already placed in a slot directory.
    const sentinel = join(dir, 'meme_cn', 'correct', '奶龙大笑.wav');
    writeFileSync(sentinel, TINY_WAV_BYTES);
    initAudioPackDirs(dir);
    assert.equal(existsSync(sentinel), true);

    const packed = packLocalAudioDirectory({ dir: join(dir, 'meme_cn'), pack: 'meme_cn' });
    assert.equal(packed.packedCount, 1);
    assert.equal(packed.payload.slots.correct?.length, 1);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('analyzeChannelSamples unifies loud and quiet clips to consistent active RMS while ignoring trailing silence', () => {
  const sr = 44100;
  const makeSine = (durationSec, amplitude, trailingSilenceSec = 0) => {
    const activeSamples = Math.round(sr * durationSec);
    const totalSamples = activeSamples + Math.round(sr * trailingSilenceSec);
    const buf = new Float32Array(totalSamples);
    for (let i = 0; i < activeSamples; i += 1) {
      buf[i] = amplitude * Math.sin((2 * Math.PI * 440 * i) / sr);
    }
    return buf;
  };

  // Loud brickwalled meme-like clip (~0.64 RMS) vs whisper-quiet clip (~0.035 RMS)
  const loud = analyzeChannelSamples([makeSine(1.0, 0.9)], sr);
  const quiet = analyzeChannelSamples([makeSine(1.0, 0.05)], sr);
  assert.ok(loud.normalizeGain < 0.35, `expected loud attenuation, got ${loud.normalizeGain}`);
  assert.ok(loud.gainDb < -9, `expected negative gainDb, got ${loud.gainDb}`);
  assert.ok(quiet.normalizeGain > 3.5, `expected quiet boost, got ${quiet.normalizeGain}`);
  assert.ok(quiet.gainDb > 10, `expected positive gainDb, got ${quiet.gainDb}`);

  const loudAfter = loud.activeRms * loud.normalizeGain;
  const quietAfter = quiet.activeRms * quiet.normalizeGain;
  assert.ok(Math.abs(loudAfter - TARGET_ACTIVE_RMS) < 0.02);
  assert.ok(Math.abs(quietAfter - TARGET_ACTIVE_RMS) < 0.02);
  assert.ok(Math.abs(loudAfter - quietAfter) < 0.025, 'loud and quiet clips must converge');

  // Short 0.2s FPS hit followed by 2.0s trailing silence should keep the same active RMS as pure 0.2s hit
  const dryHit = analyzeChannelSamples([makeSine(0.2, 0.3, 0)], sr);
  const paddedHit = analyzeChannelSamples([makeSine(0.2, 0.3, 2.0)], sr);
  assert.ok(
    Math.abs(dryHit.activeRms - paddedHit.activeRms) < 0.02,
    `trailing silence distorted activeRms: dry=${dryHit.activeRms}, padded=${paddedHit.activeRms}`,
  );

  // Pure silence stays safely at unity gain
  const silent = analyzeChannelSamples([new Float32Array(sr)], sr);
  assert.equal(silent.normalizeGain, 1);
  assert.equal(silent.gainDb, 0);
});

test('formatAudioTime, getSlotSynthDuration, and AudioPreviewController work deterministically in Node', async () => {
  assert.equal(formatAudioTime(0, 1.4), '0.0s');
  assert.equal(formatAudioTime(2.36, 4.5), '2.4s');
  assert.equal(formatAudioTime(4.9, 14.2), '0:04');
  assert.equal(formatAudioTime(65.4, 80), '1:05');
  assert.equal(formatAudioTime(Number.NaN), '--');

  for (const pack of VISIBLE_AUDIO_PACKS) {
    assert.ok(getSlotSynthDuration(pack, 'correct', 'valorant') > 0);
    assert.ok(getSlotSynthDuration(pack, 'streak_5', 'cs2') > 0);
  }

  const ctrl = new AudioPreviewController();
  const initial = ctrl.getState();
  assert.equal(initial.status, 'idle');
  assert.equal(initial.key, null);

  let emissions = 0;
  const unsub = ctrl.subscribe(() => {
    emissions += 1;
  });
  ctrl.pause();
  ctrl.stop();
  await ctrl.seekClip('clip:missing', 1.2);
  assert.equal(await ctrl.toggleSynth('cue:correct', 'correct', { pack: 'quiet' }), false);
  assert.equal(emissions, 0);
  unsub();
  ctrl.dispose();
});

test('computeFadeEnvelope supports independent fadeIn / fadeOut toggles and prevents overlap on short clips', () => {
  // Both off
  const none = computeFadeEnvelope(3.0, { fadeIn: false, fadeOut: false });
  assert.equal(none.fadeInSec, 0);
  assert.equal(none.fadeOutSec, 0);
  assert.equal(none.fadeOutStartOffsetSec, 3.0);

  // Fade-in only
  const inOnly = computeFadeEnvelope(3.0, { fadeIn: true, fadeOut: false });
  assert.ok(inOnly.fadeInSec > 0.15 && inOnly.fadeInSec <= 0.25);
  assert.equal(inOnly.fadeOutSec, 0);

  // Fade-out only
  const outOnly = computeFadeEnvelope(3.0, { fadeIn: false, fadeOut: true });
  assert.equal(outOnly.fadeInSec, 0);
  assert.ok(outOnly.fadeOutSec > 0.4 && outOnly.fadeOutSec <= 0.65);
  assert.ok(Math.abs(outOnly.fadeOutStartOffsetSec - (3.0 - outOnly.fadeOutSec)) < 1e-6);

  // Both on for a very short 0.12s hit: must scale down proportionally with zero overlap
  const shortBoth = computeFadeEnvelope(0.12, { fadeIn: true, fadeOut: true });
  assert.ok(shortBoth.fadeInSec > 0);
  assert.ok(shortBoth.fadeOutSec > 0);
  assert.ok(shortBoth.fadeInSec + shortBoth.fadeOutSec <= 0.12 * 0.92 + 1e-6);
  assert.ok(shortBoth.fadeOutStartOffsetSec >= shortBoth.fadeInSec);

  // Resuming mid-clip uses a shorter gentle fade-in
  const resumeIn = computeFadeEnvelope(4.0, { fadeIn: true, fadeOut: true, startOffsetSec: 1.5 });
  assert.ok(resumeIn.fadeInSec > 0 && resumeIn.fadeInSec <= 0.08);
  assert.ok(resumeIn.fadeOutSec > 0.4);
});
