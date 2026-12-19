import test from 'node:test';
import assert from 'node:assert/strict';
import {
  cueForExpeditionEvent,
  cuesForResolution,
  expeditionAudioOptions,
} from '../src/game/expedition/audio.ts';
import { AUDIO_CUES } from '../src/engine/audio.ts';

test('远星勘探事件映射到既有音频槽位', () => {
  const expected = {
    question_open: 'next_question',
    card_play: 'next_question',
    card_draw: 'next_question',
    answer_correct: 'correct',
    answer_wrong: 'error_lag',
    frontier: 'combo_3',
    emergence: 'emergent_revenge',
    ult: 'ult_3cost',
    cause_tagged: 'cause_tagged',
    run_finished: 'session_complete',
  };

  for (const [event, cue] of Object.entries(expected)) {
    const resolved = cueForExpeditionEvent(event);
    assert.equal(resolved, cue);
    assert.ok(AUDIO_CUES.includes(resolved), `${event} 必须落在既有槽位内`);
  }
});

test('未知勘探音效事件直接抛错，避免静默漏音', () => {
  assert.throws(() => cueForExpeditionEvent('nope'), /未知勘探音效事件/);
});

test('音频设置收敛：默认 quiet 不静音，非法音效包回落 quiet', () => {
  assert.deepEqual(expeditionAudioOptions(undefined), { pack: 'quiet', muted: false });
  assert.deepEqual(expeditionAudioOptions(null), { pack: 'quiet', muted: false });
  assert.deepEqual(expeditionAudioOptions({}), { pack: 'quiet', muted: false });
  assert.deepEqual(expeditionAudioOptions({ audioPack: 'tactical' }), {
    pack: 'tactical',
    muted: false,
  });
  assert.deepEqual(expeditionAudioOptions({ muted: true, audioPack: 'meme' }), {
    pack: 'meme',
    muted: true,
  });
  assert.deepEqual(expeditionAudioOptions({ audioPack: 'bogus' }), {
    pack: 'quiet',
    muted: false,
  });
});

test('答对叠加突破前沿 / 正向涌现 / 大招时按顺序给出多段音效', () => {
  const cues = cuesForResolution({
    correct: true,
    isFrontier: true,
    triggeredEmergence: true,
    triggeredCutIn: true,
  });
  assert.deepEqual(cues, ['correct', 'combo_3', 'emergent_revenge', 'ult_3cost']);
});

test('答错不播放增益音效，只保留误差反馈', () => {
  const cues = cuesForResolution({
    correct: false,
    isFrontier: true,
    triggeredEmergence: true,
    triggeredCutIn: true,
  });
  assert.deepEqual(cues, ['error_lag']);
});

test('航次结束时追加通关音效且不重复', () => {
  assert.deepEqual(
    cuesForResolution(
      {
        correct: true,
        isFrontier: false,
        triggeredEmergence: false,
        triggeredCutIn: false,
      },
      { finished: true },
    ),
    ['correct', 'session_complete'],
  );
  assert.deepEqual(cuesForResolution(null, { finished: true }), ['session_complete']);
  assert.deepEqual(cuesForResolution(null), []);
});
