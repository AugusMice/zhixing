import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AUDIO_CUES,
  AUDIO_PACKS,
  exportAudioPackJson,
  getCueSpec,
  importAudioPackJson,
  playAudioCue,
  registerCustomCue,
} from '../src/engine/audio.ts';

test('all nine effect cues are defined for each synth pack', () => {
  assert.equal(AUDIO_CUES.length, 9);
  assert.deepEqual(AUDIO_PACKS, ['quiet', 'tactical', 'meme', 'custom']);
  for (const pack of ['quiet', 'tactical', 'meme']) {
    for (const cue of AUDIO_CUES) {
      const spec = getCueSpec(pack, cue);
      assert.ok(spec.frequencies.length > 0, `${pack}:${cue} has frequencies`);
      assert.ok(spec.duration > 0);
      assert.ok(spec.gain >= 0 && spec.gain <= 0.6);
    }
  }
});

test('cue specs are detached so editing a result cannot mutate the built-in pack', () => {
  const spec = getCueSpec('quiet', 'correct');
  spec.frequencies[0] = 12;
  assert.equal(getCueSpec('quiet', 'correct').frequencies[0], 523.25);
});

test('custom audio package exports and imports a validated JSON round trip', () => {
  const dataUrl = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=';
  registerCustomCue('correct', dataUrl);
  const original = exportAudioPackJson('custom');
  const parsed = importAudioPackJson(original);
  assert.equal(parsed.pack, 'custom');
  assert.equal(parsed.format, 'zhixing-audio-pack');
  assert.equal(parsed.version, 1);
  assert.equal(parsed.customCues.correct, dataUrl);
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
  assert.throws(() => getCueSpec('quiet', 'unknown'), /未知音频槽位/);
});
