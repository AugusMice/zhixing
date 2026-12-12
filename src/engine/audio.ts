export type AudioCue =
  | 'next_question'
  | 'correct'
  | 'combo_3'
  | 'emergent_revenge'
  | 'error_lag'
  | 'ult_3cost'
  | 'cause_tagged'
  | 'session_complete'
  | 'entropy_alert';
export type AudioPackId = 'quiet' | 'tactical' | 'meme' | 'custom';
export type AudioWave = OscillatorType;

export interface CueSpec {
  wave: AudioWave;
  frequencies: number[];
  duration: number;
  gain: number;
  /** Optional semitone-independent pitch bend in Hz, used by the playful pack. */
  pitchBend?: number;
  lowpass?: number;
}

export interface AudioPackJson {
  format: 'zhixing-audio-pack';
  version: 1;
  pack: AudioPackId;
  customCues: Partial<Record<AudioCue, string>>;
}

export interface PlayAudioOptions {
  pack?: AudioPackId;
  muted?: boolean;
  volume?: number;
}

export const AUDIO_CUES: readonly AudioCue[] = Object.freeze([
  'next_question', 'correct', 'combo_3', 'emergent_revenge', 'error_lag',
  'ult_3cost', 'cause_tagged', 'session_complete', 'entropy_alert',
]);
export const AUDIO_PACKS: readonly AudioPackId[] = Object.freeze(['quiet', 'tactical', 'meme', 'custom']);

const QUIET: Record<AudioCue, CueSpec> = {
  next_question: { wave: 'sine', frequencies: [440], duration: 0.16, gain: 0.08, lowpass: 1200 },
  correct: { wave: 'sine', frequencies: [523.25, 659.25], duration: 0.34, gain: 0.12, lowpass: 1700 },
  combo_3: { wave: 'triangle', frequencies: [523.25, 659.25, 783.99], duration: 0.58, gain: 0.14, lowpass: 2000 },
  emergent_revenge: { wave: 'sine', frequencies: [392, 523.25, 659.25], duration: 0.62, gain: 0.14, lowpass: 1700 },
  error_lag: { wave: 'triangle', frequencies: [293.66, 261.63], duration: 0.32, gain: 0.08, lowpass: 900 },
  ult_3cost: { wave: 'sine', frequencies: [392, 523.25, 659.25, 783.99], duration: 0.68, gain: 0.16, lowpass: 2100 },
  cause_tagged: { wave: 'sine', frequencies: [440, 554.37], duration: 0.3, gain: 0.08, lowpass: 1300 },
  session_complete: { wave: 'triangle', frequencies: [523.25, 659.25, 783.99, 1046.5], duration: 0.82, gain: 0.14, lowpass: 2000 },
  entropy_alert: { wave: 'sine', frequencies: [349.23, 329.63], duration: 0.38, gain: 0.08, lowpass: 1000 },
};
const TACTICAL: Record<AudioCue, CueSpec> = {
  next_question: { wave: 'square', frequencies: [660], duration: 0.09, gain: 0.07, lowpass: 2600 },
  correct: { wave: 'triangle', frequencies: [523.25, 659.25], duration: 0.25, gain: 0.14, lowpass: 3200 },
  combo_3: { wave: 'triangle', frequencies: [440, 554.37, 659.25, 880], duration: 0.46, gain: 0.18, lowpass: 3600 },
  emergent_revenge: { wave: 'sawtooth', frequencies: [392, 523.25, 659.25, 783.99], duration: 0.52, gain: 0.15, lowpass: 2600 },
  error_lag: { wave: 'triangle', frequencies: [180, 155], duration: 0.24, gain: 0.1, lowpass: 700 },
  ult_3cost: { wave: 'sawtooth', frequencies: [330, 440, 554.37, 659.25, 880], duration: 0.58, gain: 0.17, lowpass: 3200 },
  cause_tagged: { wave: 'square', frequencies: [587.33, 783.99], duration: 0.24, gain: 0.1, lowpass: 2600 },
  session_complete: { wave: 'triangle', frequencies: [440, 554.37, 659.25, 880, 1046.5], duration: 0.7, gain: 0.16, lowpass: 3600 },
  entropy_alert: { wave: 'triangle', frequencies: [261.63, 220], duration: 0.32, gain: 0.1, lowpass: 900 },
};
const MEME: Record<AudioCue, CueSpec> = {
  next_question: { wave: 'triangle', frequencies: [440, 554.37], duration: 0.22, gain: 0.1, pitchBend: 90 },
  correct: { wave: 'sine', frequencies: [523.25, 659.25, 783.99], duration: 0.38, gain: 0.14, pitchBend: 50 },
  combo_3: { wave: 'triangle', frequencies: [392, 523.25, 659.25, 880], duration: 0.52, gain: 0.17, pitchBend: 120 },
  emergent_revenge: { wave: 'sawtooth', frequencies: [330, 440, 659.25, 880], duration: 0.56, gain: 0.15, pitchBend: 160 },
  error_lag: { wave: 'triangle', frequencies: [392, 349.23], duration: 0.35, gain: 0.1, pitchBend: -80 },
  ult_3cost: { wave: 'sawtooth', frequencies: [220, 330, 440, 659.25, 880], duration: 0.72, gain: 0.17, pitchBend: 180 },
  cause_tagged: { wave: 'sine', frequencies: [493.88, 659.25], duration: 0.3, gain: 0.11, pitchBend: 70 },
  session_complete: { wave: 'triangle', frequencies: [392, 493.88, 587.33, 783.99, 1046.5], duration: 0.78, gain: 0.16, pitchBend: 140 },
  entropy_alert: { wave: 'triangle', frequencies: [440, 369.99], duration: 0.38, gain: 0.1, pitchBend: -100 },
};
const BUILTIN: Record<Exclude<AudioPackId, 'custom'>, Record<AudioCue, CueSpec>> = { quiet: QUIET, tactical: TACTICAL, meme: MEME };
const customCues: Partial<Record<AudioCue, string>> = {};

function copySpec(spec: CueSpec): CueSpec {
  return { ...spec, frequencies: [...spec.frequencies] };
}

/** Pure lookup for UI previews and deterministic unit tests. */
export function getCueSpec(pack: AudioPackId, cue: AudioCue): CueSpec {
  if (!AUDIO_CUES.includes(cue)) throw new Error(`未知音频槽位：${String(cue)}`);
  if (pack === 'custom') return copySpec(TACTICAL[cue]);
  return copySpec(BUILTIN[pack][cue]);
}

export function registerCustomCue(cue: AudioCue, dataUrl: string): void {
  if (!AUDIO_CUES.includes(cue)) throw new Error(`未知音频槽位：${String(cue)}`);
  if (typeof dataUrl !== 'string' || !/^data:audio\/[\w.+-]+;base64,[\w+/=]+$/.test(dataUrl)) {
    throw new Error('自定义音频必须是 base64 DataURL');
  }
  if (dataUrl.length > 2_000_000) throw new Error('自定义音频不能超过约 1.5 MB');
  customCues[cue] = dataUrl;
}

export function exportAudioPackJson(pack: AudioPackId = 'custom'): string {
  const value: AudioPackJson = { format: 'zhixing-audio-pack', version: 1, pack, customCues: { ...customCues } };
  return JSON.stringify(value);
}

export function importAudioPackJson(input: string | unknown): AudioPackJson {
  let value: unknown = input;
  if (typeof input === 'string') {
    try { value = JSON.parse(input); } catch { throw new Error('音频包 JSON 无效'); }
  }
  if (!value || typeof value !== 'object') throw new Error('音频包格式无效');
  const candidate = value as Partial<AudioPackJson>;
  if (candidate.format !== 'zhixing-audio-pack' || candidate.version !== 1 || !candidate.pack || !AUDIO_PACKS.includes(candidate.pack)) {
    throw new Error('不支持的音频包格式或版本');
  }
  if (!candidate.customCues || typeof candidate.customCues !== 'object' || Array.isArray(candidate.customCues)) throw new Error('自定义音频配置无效');
  const parsed: Partial<Record<AudioCue, string>> = {};
  for (const [key, dataUrl] of Object.entries(candidate.customCues)) {
    if (!AUDIO_CUES.includes(key as AudioCue) || typeof dataUrl !== 'string') throw new Error('自定义音效槽位无效');
    if (!/^data:audio\/[\w.+-]+;base64,[\w+/=]+$/.test(dataUrl) || dataUrl.length > 2_000_000) throw new Error('自定义音频 DataURL 无效');
    parsed[key as AudioCue] = dataUrl;
  }
  Object.assign(customCues, parsed);
  return { format: 'zhixing-audio-pack', version: 1, pack: candidate.pack, customCues: parsed };
}

/** Generate locally synthesized cues; call from a user gesture to satisfy autoplay policies. */
export async function playAudioCue(cue: AudioCue, opts: PlayAudioOptions = {}): Promise<boolean> {
  const pack = opts.pack ?? 'quiet';
  if (opts.muted) return false;
  if (pack === 'custom' && customCues[cue] && typeof Audio !== 'undefined') {
    try {
      const player = new Audio(customCues[cue]);
      player.volume = Math.max(0, Math.min(1, opts.volume ?? 0.6));
      await player.play();
      return true;
    } catch { return false; }
  }
  if (typeof window === 'undefined' || !window.AudioContext) return false;
  const spec = getCueSpec(pack, cue);
  const volume = Math.max(0, Math.min(1, opts.volume ?? 0.6));
  if (!volume) return false;
  try {
    const context = new window.AudioContext();
    if (context.state === 'suspended') await context.resume();
    const start = context.currentTime;
    const filter = context.createBiquadFilter();
    const master = context.createGain();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(spec.lowpass ?? 4000, start);
    master.gain.setValueAtTime(1, start);
    filter.connect(master);
    master.connect(context.destination);
    const gap = Math.min(0.095, spec.duration / Math.max(2, spec.frequencies.length * 1.45));
    spec.frequencies.forEach((frequency, index) => {
      const when = start + index * gap;
      const oscillator = context.createOscillator();
      const envelope = context.createGain();
      oscillator.type = spec.wave;
      oscillator.frequency.setValueAtTime(frequency, when);
      if (spec.pitchBend) oscillator.frequency.linearRampToValueAtTime(Math.max(40, frequency + spec.pitchBend), when + Math.min(0.18, spec.duration * 0.55));
      envelope.gain.setValueAtTime(0.0001, when);
      envelope.gain.exponentialRampToValueAtTime(Math.max(0.0002, spec.gain * volume), when + 0.012);
      envelope.gain.exponentialRampToValueAtTime(0.0001, Math.max(when + 0.025, start + spec.duration));
      oscillator.connect(envelope);
      envelope.connect(filter);
      oscillator.start(when);
      oscillator.stop(start + spec.duration + 0.02);
    });
    window.setTimeout(() => { void context.close().catch(() => undefined); }, (spec.duration + 0.08) * 1000);
    return true;
  } catch { return false; }
}
