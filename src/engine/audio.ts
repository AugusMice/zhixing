import {
  AUDIO_DATA_URL_RE,
  MAX_CLIPS_PER_SLOT,
  MAX_CLIP_DATA_URL_LENGTH,
  estimateDataUrlBytes,
  getAllClipsForPack,
  hydrateAudioStore,
  isAudioStoreHydrated,
  pickRandomClipNoRepeat,
  replacePackSlots,
  validateAudioDataUrl,
  type AudioClipItem,
} from './audioStore.ts';
import { recordAudioTrace } from '../lib/debugTrace.ts';

export type { AudioClipItem };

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

export type StreakAudioCue =
  | 'streak_1'
  | 'streak_2'
  | 'streak_3'
  | 'streak_4'
  | 'streak_5'
  | 'headshot';

export type ExtendedAudioCue = AudioCue | StreakAudioCue;

export type StreakTier = 1 | 2 | 3 | 4 | 5 | 'headshot';

export type AudioPackId =
  | 'quiet'
  | 'tactical'
  | 'tactile'
  | 'meme_cn'
  | 'meme_global'
  | 'meme'
  | 'custom';

export type CanonicalAudioPackId = Exclude<AudioPackId, 'meme'>;

export type TactileStyleId = 'valorant' | 'cs2' | 'battlefield' | 'cod';

export type AudioWave = OscillatorType;

export interface NoiseBurstSpec {
  duration: number;
  filterFreq: number;
  filterType?: BiquadFilterType;
  q?: number;
  gain: number;
  delay?: number;
}

export interface HarmonicSpec {
  ratio: number;
  gain: number;
  wave?: AudioWave;
  decay?: number;
}

export interface VibratoSpec {
  rate: number;
  depth: number;
}

export interface CueSpec {
  wave: AudioWave;
  frequencies: number[];
  duration: number;
  gain: number;
  /** Optional semitone-independent pitch bend in Hz, used by playful/tactile cues. */
  pitchBend?: number;
  lowpass?: number;
  /** Optional highpass cutoff in Hz to carve muddy lows on crisp metallic transients. */
  highpass?: number;
  /** Optional short filtered white-noise transient burst for FPS impact texture. */
  noiseBurst?: NoiseBurstSpec;
  /** Optional layered metallic/bell harmonics relative to each base frequency. */
  harmonics?: HarmonicSpec[];
  /** Optional per-note onset stagger (seconds); 0 triggers simultaneous chord. */
  stagger?: number;
  /** Optional envelope attack (seconds), defaults to 0.012. */
  attack?: number;
  /** Optional LFO vibrato modulation for comedic warble or horn effects. */
  vibrato?: VibratoSpec;
}

export interface AudioPackJson {
  format: 'zhixing-audio-pack';
  version: 1;
  pack: AudioPackId;
  customCues: Partial<Record<AudioCue, string>>;
}

export interface AudioPackJsonV2 {
  format: 'zhixing-audio-pack';
  version: 2;
  pack: AudioPackId;
  tactileStyle?: TactileStyleId;
  slots: Partial<Record<ExtendedAudioCue, AudioClipItem[]>>;
}

export type AnyAudioPackJson = AudioPackJson | AudioPackJsonV2;

export interface PlayAudioOptions {
  pack?: AudioPackId;
  muted?: boolean;
  volume?: number;
  tactileStyle?: TactileStyleId;
  streak?: number;
  difficulty?: number;
  slotOverride?: ExtendedAudioCue;
  /** Optional smooth fade-in at cue onset (independently toggleable). */
  fadeIn?: boolean;
  /** Optional smooth fade-out at cue tail and on early interrupt (independently toggleable). */
  fadeOut?: boolean;
}

export interface PlayClipDirectOptions {
  volume?: number;
  fadeIn?: boolean;
  fadeOut?: boolean;
}

export interface FadeEnvelope {
  fadeInSec: number;
  fadeOutSec: number;
  /** Seconds after playback start when the tail fade-out begins. */
  fadeOutStartOffsetSec: number;
}

export interface AudioPackMeta {
  label: string;
  shortLabel: string;
  group: 'focus' | 'tactile' | 'meme' | 'custom';
  description: string;
}

export interface TactileStyleMeta {
  label: string;
  badge: string;
  description: string;
}

export interface AudioCueMeta {
  label: string;
  hint: string;
  group: 'base' | 'streak';
}

export const AUDIO_CUES: readonly AudioCue[] = Object.freeze([
  'next_question',
  'correct',
  'combo_3',
  'emergent_revenge',
  'error_lag',
  'ult_3cost',
  'cause_tagged',
  'session_complete',
  'entropy_alert',
]);

export const STREAK_CUES: readonly StreakAudioCue[] = Object.freeze([
  'streak_1',
  'streak_2',
  'streak_3',
  'streak_4',
  'streak_5',
  'headshot',
]);

export const ALL_AUDIO_CUES: readonly ExtendedAudioCue[] = Object.freeze([
  ...AUDIO_CUES,
  ...STREAK_CUES,
]);

export const AUDIO_PACKS: readonly AudioPackId[] = Object.freeze([
  'quiet',
  'tactical',
  'tactile',
  'meme_cn',
  'meme_global',
  'meme',
  'custom',
]);

export const VISIBLE_AUDIO_PACKS: readonly CanonicalAudioPackId[] = Object.freeze([
  'quiet',
  'tactical',
  'tactile',
  'meme_cn',
  'meme_global',
  'custom',
]);

export const TACTILE_STYLES: readonly TactileStyleId[] = Object.freeze([
  'valorant',
  'cs2',
  'battlefield',
  'cod',
]);

export const AUDIO_PACK_META: Record<AudioPackId, AudioPackMeta> = {
  quiet: {
    label: '静谧',
    shortLabel: '静谧',
    group: 'focus',
    description: '低干扰温润正弦波，适合专注刷题与夜间观测',
  },
  tactical: {
    label: '仪表',
    shortLabel: '仪表',
    group: 'focus',
    description: '克制的星舰遥测提示音，清脆干练不抢注意力',
  },
  tactile: {
    label: '手感',
    shortLabel: '手感',
    group: 'tactile',
    description: '模拟 FPS 竞技击杀反馈：连杀升调晶钟 / 爆头脆响 / 金属叮 / Hitmarker',
  },
  meme_cn: {
    label: '中文梗',
    shortLabel: '中文梗',
    group: 'meme',
    description: '电子木鱼、喜庆唢呐、宕机卡带与锣鼓凯旋，支持挂载本地真梗音频',
  },
  meme_global: {
    label: '外网梗',
    shortLabel: '外网梗',
    group: 'meme',
    description: '街机金币、Airhorn、悲伤长号与系统报错和弦，支持多音随机池',
  },
  meme: {
    label: '中文梗',
    shortLabel: '中文梗',
    group: 'meme',
    description: '兼容旧版搞怪预设，自动映射至中文网梗区',
  },
  custom: {
    label: '自定义',
    shortLabel: '自定义',
    group: 'custom',
    description: '自由挂载任意本机短音频与 .zxpack.json 音效包',
  },
};

export const TACTILE_STYLE_META: Record<TactileStyleId, TactileStyleMeta> = {
  valorant: {
    label: '瓦罗兰特',
    badge: '晶钟升调',
    description: '清亮晶钟和弦，1→5 连杀按 C5→D5→E5→G5→C6 辉煌五杀递进',
  },
  cs2: {
    label: 'CS2',
    badge: '头盔爆头',
    description: '高频双泛音头盔脆响 dink，难题自动触发清脆击穿爆头反馈',
  },
  battlefield: {
    label: '战地',
    badge: '金属叮',
    description: '机械铁甲击杀 cha-ching，锐利拨片叠加金属清零尾音',
  },
  cod: {
    label: 'COD',
    badge: 'Hitmarker',
    description: '35ms 超短促双脉冲命中咔哒，带木质感低频回弹',
  },
};

export const AUDIO_CUE_META: Record<ExtendedAudioCue, AudioCueMeta> = {
  next_question: { label: '切题', hint: '新题出现时轻响', group: 'base' },
  correct: { label: '答对', hint: '常规命中反馈', group: 'base' },
  combo_3: { label: '三连', hint: '首次达成 3 连对', group: 'base' },
  emergent_revenge: { label: '回炉', hint: '错题旧档复仇答对', group: 'base' },
  error_lag: { label: '答错', hint: '偏差记录反馈', group: 'base' },
  ult_3cost: { label: '终推', hint: '高难/终推题命中', group: 'base' },
  cause_tagged: { label: '归因', hint: '点选战损错因标签', group: 'base' },
  session_complete: { label: '收尾', hint: '整组结算通关', group: 'base' },
  entropy_alert: { label: '熵增', hint: '限时不足 60 秒提醒', group: 'base' },
  streak_1: { label: '1 杀', hint: '连对第 1 题', group: 'streak' },
  streak_2: { label: '2 杀', hint: '连对第 2 题', group: 'streak' },
  streak_3: { label: '3 杀', hint: '连对第 3 题', group: 'streak' },
  streak_4: { label: '4 杀', hint: '连对第 4 题', group: 'streak' },
  streak_5: { label: '5 杀 ACE', hint: '连对 5 题及以上的辉煌反馈', group: 'streak' },
  headshot: { label: '难题爆头', hint: '难度 ≥ 4 的题目命中', group: 'streak' },
};

/* ---------------- 内置零版权物理合成音色库 ---------------- */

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

/** 中文网梗无版权抽象合成骨架：电子木鱼 / 唢呐上扬 / 宕机卡带 / 逆袭燃向 / 锣鼓凯旋 */
const MEME_CN: Record<AudioCue, CueSpec> = {
  next_question: {
    wave: 'triangle',
    frequencies: [620],
    duration: 0.11,
    gain: 0.14,
    attack: 0.002,
    pitchBend: -65,
    lowpass: 2200,
    noiseBurst: { duration: 0.015, filterFreq: 1700, filterType: 'bandpass', q: 3.0, gain: 0.12 },
  },
  correct: {
    // 电子木鱼轻叩 + 功德清脆升调
    wave: 'sine',
    frequencies: [466.16, 698.46, 932.33],
    duration: 0.28,
    gain: 0.16,
    attack: 0.002,
    stagger: 0.042,
    pitchBend: 38,
    harmonics: [{ ratio: 2.02, gain: 0.24, wave: 'triangle', decay: 0.4 }],
    noiseBurst: { duration: 0.014, filterFreq: 1650, filterType: 'bandpass', q: 3.2, gain: 0.14 },
    lowpass: 3800,
  },
  combo_3: {
    // 喜庆滑稽唢呐上扬
    wave: 'sawtooth',
    frequencies: [587.33, 659.25, 783.99, 1046.5],
    duration: 0.56,
    gain: 0.13,
    attack: 0.006,
    stagger: 0.08,
    pitchBend: 135,
    vibrato: { rate: 11, depth: 18 },
    harmonics: [{ ratio: 1.5, gain: 0.2, wave: 'triangle', decay: 0.7 }],
    lowpass: 2900,
  },
  emergent_revenge: {
    // 逆袭燃向滑音
    wave: 'sawtooth',
    frequencies: [329.63, 440, 659.25, 987.77],
    duration: 0.58,
    gain: 0.14,
    attack: 0.005,
    stagger: 0.075,
    pitchBend: 190,
    lowpass: 3200,
    noiseBurst: { duration: 0.08, filterFreq: 2400, filterType: 'bandpass', q: 1.2, gain: 0.1 },
  },
  error_lag: {
    // 灵魂宕机卡带下坠颤音
    wave: 'sawtooth',
    frequencies: [311.13, 246.94, 185.0],
    duration: 0.5,
    gain: 0.12,
    attack: 0.008,
    stagger: 0.11,
    pitchBend: -115,
    vibrato: { rate: 14, depth: 22 },
    lowpass: 1150,
  },
  ult_3cost: {
    // 铜锣蓄势冲击
    wave: 'triangle',
    frequencies: [220, 329.63, 493.88, 783.99],
    duration: 0.72,
    gain: 0.16,
    attack: 0.004,
    stagger: 0.015,
    harmonics: [
      { ratio: 1.41, gain: 0.34, wave: 'triangle', decay: 0.85 },
      { ratio: 2.37, gain: 0.18, wave: 'sine', decay: 0.6 },
    ],
    noiseBurst: { duration: 0.22, filterFreq: 1300, filterType: 'bandpass', q: 0.9, gain: 0.16 },
    lowpass: 3000,
  },
  cause_tagged: {
    // Q 弹气泡盖章
    wave: 'sine',
    frequencies: [420, 640],
    duration: 0.19,
    gain: 0.12,
    attack: 0.003,
    stagger: 0.045,
    pitchBend: 110,
  },
  session_complete: {
    // 搞怪锣鼓小凯旋
    wave: 'triangle',
    frequencies: [392, 523.25, 659.25, 783.99, 1046.5],
    duration: 0.82,
    gain: 0.16,
    attack: 0.004,
    stagger: 0.085,
    pitchBend: 95,
    noiseBurst: { duration: 0.18, filterFreq: 3200, filterType: 'bandpass', q: 1.1, gain: 0.13, delay: 0.05 },
    lowpass: 3800,
  },
  entropy_alert: {
    // 急促木鱼双敲警报
    wave: 'square',
    frequencies: [523.25, 392, 523.25],
    duration: 0.34,
    gain: 0.1,
    attack: 0.003,
    stagger: 0.09,
    pitchBend: -55,
    lowpass: 1900,
  },
};

/** 外国网梗无版权抽象合成骨架：复古金币 / Airhorn / Sad Trombone / Vine Boom / Error Chord / Boing */
const MEME_GLOBAL: Record<AudioCue, CueSpec> = {
  next_question: {
    wave: 'square',
    frequencies: [587.33, 880],
    duration: 0.12,
    gain: 0.08,
    attack: 0.002,
    stagger: 0.036,
    lowpass: 2800,
  },
  correct: {
    // 复古街机金币 ding (B5 -> E6)
    wave: 'square',
    frequencies: [987.77, 1318.51],
    duration: 0.3,
    gain: 0.12,
    attack: 0.002,
    stagger: 0.068,
    lowpass: 4200,
  },
  combo_3: {
    // Airhorn 风格三连电子喇叭
    wave: 'sawtooth',
    frequencies: [466.16, 466.16, 466.16],
    duration: 0.56,
    gain: 0.12,
    attack: 0.004,
    stagger: 0.128,
    harmonics: [
      { ratio: 1.008, gain: 0.65, wave: 'sawtooth', decay: 0.9 },
      { ratio: 1.498, gain: 0.42, wave: 'sawtooth', decay: 0.85 },
      { ratio: 2.004, gain: 0.34, wave: 'square', decay: 0.8 },
    ],
    lowpass: 3400,
  },
  emergent_revenge: {
    // 燃向胜利滑音
    wave: 'sawtooth',
    frequencies: [392, 493.88, 587.33, 783.99],
    duration: 0.52,
    gain: 0.13,
    attack: 0.004,
    stagger: 0.072,
    pitchBend: 125,
    lowpass: 3600,
  },
  error_lag: {
    // Classic Sad Trombone + Vine Boom sub pulse
    wave: 'sawtooth',
    frequencies: [293.66, 277.18, 261.63, 246.94],
    duration: 0.82,
    gain: 0.13,
    attack: 0.015,
    stagger: 0.16,
    pitchBend: -42,
    vibrato: { rate: 6.5, depth: 9 },
    noiseBurst: { duration: 0.14, filterFreq: 190, filterType: 'lowpass', gain: 0.22 },
    lowpass: 1450,
  },
  ult_3cost: {
    // 低音 Vine Boom 震撼冲击
    wave: 'sine',
    frequencies: [110, 82.41, 65.41],
    duration: 0.68,
    gain: 0.24,
    attack: 0.003,
    stagger: 0.01,
    pitchBend: -32,
    harmonics: [{ ratio: 2, gain: 0.28, wave: 'triangle', decay: 0.48 }],
    noiseBurst: { duration: 0.18, filterFreq: 250, filterType: 'lowpass', gain: 0.2 },
    lowpass: 1200,
  },
  cause_tagged: {
    // Cartoon Boing 弹簧音
    wave: 'sine',
    frequencies: [260, 440],
    duration: 0.28,
    gain: 0.14,
    attack: 0.004,
    stagger: 0.03,
    pitchBend: 190,
    vibrato: { rate: 16, depth: 36 },
  },
  session_complete: {
    // 复古 8-bit 关卡通关号角
    wave: 'square',
    frequencies: [523.25, 659.25, 783.99, 1046.5, 1318.51],
    duration: 0.78,
    gain: 0.12,
    attack: 0.003,
    stagger: 0.082,
    lowpass: 3600,
  },
  entropy_alert: {
    // 经典系统报错双音和弦（同步敲击）
    wave: 'sawtooth',
    frequencies: [311.13, 392.0],
    duration: 0.34,
    gain: 0.14,
    attack: 0.002,
    stagger: 0,
    lowpass: 1850,
  },
};

/** FPS 手感组 1→5 连杀升调 & 爆头晶钟 / 金属脆响库 */
const TACTILE_STREAKS: Record<TactileStyleId, Record<StreakTier, CueSpec>> = {
  valorant: {
    1: {
      wave: 'sine',
      frequencies: [523.25, 659.25], // C5 + E5
      duration: 0.34,
      gain: 0.16,
      attack: 0.003,
      stagger: 0.012,
      harmonics: [
        { ratio: 2, gain: 0.3, wave: 'sine', decay: 0.68 },
        { ratio: 3.01, gain: 0.12, wave: 'sine', decay: 0.4 },
      ],
      noiseBurst: { duration: 0.022, filterFreq: 4800, filterType: 'bandpass', q: 1.8, gain: 0.12 },
      lowpass: 8500,
    },
    2: {
      wave: 'sine',
      frequencies: [587.33, 880.0], // D5 + A5
      duration: 0.38,
      gain: 0.17,
      attack: 0.003,
      stagger: 0.014,
      harmonics: [
        { ratio: 2, gain: 0.32, wave: 'sine', decay: 0.7 },
        { ratio: 3.01, gain: 0.13, wave: 'sine', decay: 0.42 },
      ],
      noiseBurst: { duration: 0.024, filterFreq: 5000, filterType: 'bandpass', q: 1.8, gain: 0.13 },
      lowpass: 9000,
    },
    3: {
      wave: 'sine',
      frequencies: [659.25, 987.77], // E5 + B5
      duration: 0.44,
      gain: 0.18,
      attack: 0.003,
      stagger: 0.016,
      harmonics: [
        { ratio: 2, gain: 0.34, wave: 'sine', decay: 0.74 },
        { ratio: 3.01, gain: 0.14, wave: 'sine', decay: 0.45 },
      ],
      noiseBurst: { duration: 0.026, filterFreq: 5200, filterType: 'bandpass', q: 1.7, gain: 0.14 },
      lowpass: 9500,
    },
    4: {
      wave: 'sine',
      frequencies: [783.99, 1046.5, 1174.66], // G5 + C6 + D6
      duration: 0.54,
      gain: 0.19,
      attack: 0.002,
      stagger: 0.018,
      harmonics: [
        { ratio: 2, gain: 0.36, wave: 'sine', decay: 0.78 },
        { ratio: 3.01, gain: 0.16, wave: 'sine', decay: 0.48 },
      ],
      noiseBurst: { duration: 0.028, filterFreq: 5500, filterType: 'bandpass', q: 1.6, gain: 0.15 },
      lowpass: 10000,
    },
    5: {
      // 五杀 ACE 辉煌晶钟和弦（C6 领衔）
      wave: 'sine',
      frequencies: [1046.5, 1318.51, 1567.98, 2093.0],
      duration: 0.88,
      gain: 0.2,
      attack: 0.002,
      stagger: 0.026,
      harmonics: [
        { ratio: 2, gain: 0.38, wave: 'sine', decay: 0.85 },
        { ratio: 3.01, gain: 0.18, wave: 'sine', decay: 0.55 },
        { ratio: 0.5, gain: 0.22, wave: 'triangle', decay: 0.9 },
      ],
      noiseBurst: { duration: 0.036, filterFreq: 5800, filterType: 'bandpass', q: 1.4, gain: 0.17 },
      lowpass: 11000,
    },
    headshot: {
      wave: 'sine',
      frequencies: [1046.5, 1567.98, 2349.32],
      duration: 0.36,
      gain: 0.2,
      attack: 0.001,
      stagger: 0.008,
      pitchBend: 24,
      harmonics: [
        { ratio: 2.01, gain: 0.36, wave: 'triangle', decay: 0.55 },
        { ratio: 3.0, gain: 0.18, wave: 'sine', decay: 0.35 },
      ],
      noiseBurst: { duration: 0.03, filterFreq: 5400, filterType: 'bandpass', q: 1.5, gain: 0.22 },
      highpass: 320,
      lowpass: 10500,
    },
  },
  cs2: {
    1: {
      wave: 'triangle',
      frequencies: [1480.0, 2217.46],
      duration: 0.19,
      gain: 0.18,
      attack: 0.001,
      stagger: 0.004,
      harmonics: [
        { ratio: 1.47, gain: 0.45, wave: 'triangle', decay: 0.45 },
        { ratio: 2.74, gain: 0.24, wave: 'sine', decay: 0.3 },
      ],
      noiseBurst: { duration: 0.022, filterFreq: 4400, filterType: 'bandpass', q: 1.8, gain: 0.2 },
      highpass: 420,
      lowpass: 9200,
    },
    2: {
      wave: 'triangle',
      frequencies: [1567.98, 2349.32],
      duration: 0.21,
      gain: 0.19,
      attack: 0.001,
      stagger: 0.005,
      harmonics: [
        { ratio: 1.48, gain: 0.48, wave: 'triangle', decay: 0.46 },
        { ratio: 2.74, gain: 0.25, wave: 'sine', decay: 0.32 },
      ],
      noiseBurst: { duration: 0.024, filterFreq: 4700, filterType: 'bandpass', q: 1.7, gain: 0.22 },
      highpass: 440,
      lowpass: 9500,
    },
    3: {
      wave: 'triangle',
      frequencies: [1661.22, 2489.02],
      duration: 0.23,
      gain: 0.19,
      attack: 0.001,
      stagger: 0.005,
      harmonics: [
        { ratio: 1.49, gain: 0.5, wave: 'triangle', decay: 0.48 },
        { ratio: 2.76, gain: 0.26, wave: 'sine', decay: 0.34 },
      ],
      noiseBurst: { duration: 0.025, filterFreq: 4900, filterType: 'bandpass', q: 1.6, gain: 0.23 },
      highpass: 460,
      lowpass: 9800,
    },
    4: {
      wave: 'triangle',
      frequencies: [1760.0, 2637.02],
      duration: 0.26,
      gain: 0.2,
      attack: 0.001,
      stagger: 0.006,
      harmonics: [
        { ratio: 1.49, gain: 0.52, wave: 'triangle', decay: 0.5 },
        { ratio: 2.76, gain: 0.28, wave: 'sine', decay: 0.35 },
      ],
      noiseBurst: { duration: 0.028, filterFreq: 5200, filterType: 'bandpass', q: 1.6, gain: 0.24 },
      highpass: 480,
      lowpass: 10200,
    },
    5: {
      // CS2 五杀清脆三连金属共鸣
      wave: 'triangle',
      frequencies: [1975.53, 2489.02, 2959.96],
      duration: 0.48,
      gain: 0.21,
      attack: 0.001,
      stagger: 0.016,
      harmonics: [
        { ratio: 1.49, gain: 0.54, wave: 'triangle', decay: 0.56 },
        { ratio: 2.71, gain: 0.3, wave: 'sine', decay: 0.38 },
      ],
      noiseBurst: { duration: 0.032, filterFreq: 5600, filterType: 'bandpass', q: 1.4, gain: 0.26 },
      highpass: 420,
      lowpass: 10800,
    },
    headshot: {
      // 标志性头盔爆头脆响 dink
      wave: 'triangle',
      frequencies: [1975.53, 2793.83, 3951.07],
      duration: 0.28,
      gain: 0.22,
      attack: 0.001,
      stagger: 0.002,
      harmonics: [
        { ratio: 1.49, gain: 0.55, wave: 'triangle', decay: 0.45 },
        { ratio: 2.71, gain: 0.28, wave: 'sine', decay: 0.32 },
      ],
      noiseBurst: { duration: 0.032, filterFreq: 5400, filterType: 'bandpass', q: 1.6, gain: 0.26 },
      highpass: 420,
      lowpass: 9800,
    },
  },
  battlefield: {
    1: {
      wave: 'sine',
      frequencies: [880.0, 1760.0],
      duration: 0.38,
      gain: 0.16,
      attack: 0.002,
      stagger: 0.022,
      harmonics: [
        { ratio: 2.0, gain: 0.36, wave: 'sine', decay: 0.62 },
        { ratio: 3.12, gain: 0.18, wave: 'triangle', decay: 0.35 },
      ],
      noiseBurst: { duration: 0.02, filterFreq: 3600, filterType: 'bandpass', q: 1.9, gain: 0.17 },
      highpass: 240,
      lowpass: 9200,
    },
    2: {
      wave: 'sine',
      frequencies: [987.77, 1975.53],
      duration: 0.4,
      gain: 0.17,
      attack: 0.002,
      stagger: 0.022,
      harmonics: [
        { ratio: 2.0, gain: 0.38, wave: 'sine', decay: 0.64 },
        { ratio: 3.12, gain: 0.2, wave: 'triangle', decay: 0.36 },
      ],
      noiseBurst: { duration: 0.022, filterFreq: 3800, filterType: 'bandpass', q: 1.8, gain: 0.18 },
      highpass: 240,
      lowpass: 9500,
    },
    3: {
      wave: 'sine',
      frequencies: [1108.73, 2217.46],
      duration: 0.44,
      gain: 0.18,
      attack: 0.002,
      stagger: 0.022,
      harmonics: [
        { ratio: 2.0, gain: 0.4, wave: 'sine', decay: 0.66 },
        { ratio: 3.12, gain: 0.21, wave: 'triangle', decay: 0.38 },
      ],
      noiseBurst: { duration: 0.024, filterFreq: 4000, filterType: 'bandpass', q: 1.7, gain: 0.19 },
      highpass: 240,
      lowpass: 9800,
    },
    4: {
      wave: 'sine',
      frequencies: [1318.51, 2093.0, 2637.02],
      duration: 0.5,
      gain: 0.19,
      attack: 0.002,
      stagger: 0.02,
      harmonics: [
        { ratio: 2.0, gain: 0.42, wave: 'sine', decay: 0.68 },
        { ratio: 3.12, gain: 0.22, wave: 'triangle', decay: 0.4 },
      ],
      noiseBurst: { duration: 0.025, filterFreq: 4300, filterType: 'bandpass', q: 1.7, gain: 0.21 },
      highpass: 240,
      lowpass: 10200,
    },
    5: {
      wave: 'sine',
      frequencies: [1567.98, 2093.0, 2637.02, 3135.96],
      duration: 0.65,
      gain: 0.2,
      attack: 0.002,
      stagger: 0.024,
      harmonics: [
        { ratio: 2.0, gain: 0.44, wave: 'sine', decay: 0.72 },
        { ratio: 3.12, gain: 0.24, wave: 'triangle', decay: 0.42 },
      ],
      noiseBurst: { duration: 0.028, filterFreq: 4700, filterType: 'bandpass', q: 1.5, gain: 0.22 },
      highpass: 220,
      lowpass: 10800,
    },
    headshot: {
      // 战地 1 双重机械铁甲清脆击杀 cha-ching
      wave: 'sine',
      frequencies: [1318.51, 2093.0, 3135.96],
      duration: 0.46,
      gain: 0.2,
      attack: 0.001,
      stagger: 0.018,
      harmonics: [
        { ratio: 2.0, gain: 0.42, wave: 'sine', decay: 0.65 },
        { ratio: 3.18, gain: 0.24, wave: 'triangle', decay: 0.36 },
      ],
      noiseBurst: { duration: 0.028, filterFreq: 4600, filterType: 'bandpass', q: 1.6, gain: 0.24 },
      highpass: 260,
      lowpass: 10500,
    },
  },
  cod: {
    1: {
      wave: 'triangle',
      frequencies: [1046.5, 1396.91],
      duration: 0.08,
      gain: 0.2,
      attack: 0.001,
      stagger: 0.018,
      harmonics: [{ ratio: 0.16, gain: 0.45, wave: 'triangle', decay: 0.48 }],
      noiseBurst: { duration: 0.022, filterFreq: 3400, filterType: 'bandpass', q: 1.4, gain: 0.24 },
      lowpass: 7200,
    },
    2: {
      wave: 'triangle',
      frequencies: [1174.66, 1567.98],
      duration: 0.085,
      gain: 0.2,
      attack: 0.001,
      stagger: 0.018,
      harmonics: [{ ratio: 0.16, gain: 0.45, wave: 'triangle', decay: 0.48 }],
      noiseBurst: { duration: 0.023, filterFreq: 3600, filterType: 'bandpass', q: 1.4, gain: 0.25 },
      lowpass: 7400,
    },
    3: {
      wave: 'triangle',
      frequencies: [1318.51, 1760.0],
      duration: 0.095,
      gain: 0.21,
      attack: 0.001,
      stagger: 0.019,
      harmonics: [{ ratio: 0.16, gain: 0.46, wave: 'triangle', decay: 0.5 }],
      noiseBurst: { duration: 0.024, filterFreq: 3800, filterType: 'bandpass', q: 1.4, gain: 0.26 },
      lowpass: 7600,
    },
    4: {
      wave: 'triangle',
      frequencies: [1479.98, 1975.53],
      duration: 0.11,
      gain: 0.21,
      attack: 0.001,
      stagger: 0.019,
      harmonics: [{ ratio: 0.16, gain: 0.48, wave: 'triangle', decay: 0.52 }],
      noiseBurst: { duration: 0.025, filterFreq: 4000, filterType: 'bandpass', q: 1.3, gain: 0.27 },
      lowpass: 8000,
    },
    5: {
      wave: 'triangle',
      frequencies: [1760.0, 2349.32, 3135.96],
      duration: 0.24,
      gain: 0.22,
      attack: 0.001,
      stagger: 0.022,
      harmonics: [{ ratio: 0.16, gain: 0.5, wave: 'triangle', decay: 0.55 }],
      noiseBurst: { duration: 0.03, filterFreq: 4300, filterType: 'bandpass', q: 1.2, gain: 0.28 },
      lowpass: 8800,
    },
    headshot: {
      // 双脉冲高爽感爆头 Hitmarker
      wave: 'triangle',
      frequencies: [1567.98, 2217.46, 3135.96],
      duration: 0.15,
      gain: 0.22,
      attack: 0.001,
      stagger: 0.018,
      harmonics: [{ ratio: 0.18, gain: 0.48, wave: 'triangle', decay: 0.46 }],
      noiseBurst: { duration: 0.032, filterFreq: 4200, filterType: 'bandpass', q: 1.2, gain: 0.28 },
      lowpass: 8800,
    },
  },
};

const TACTILE_BASE: Record<AudioCue, CueSpec> = {
  next_question: {
    wave: 'triangle',
    frequencies: [740],
    duration: 0.055,
    gain: 0.09,
    attack: 0.001,
    noiseBurst: { duration: 0.012, filterFreq: 3800, filterType: 'bandpass', q: 2.0, gain: 0.09 },
    lowpass: 4200,
  },
  correct: TACTILE_STREAKS.valorant[1],
  combo_3: TACTILE_STREAKS.valorant[3],
  emergent_revenge: {
    wave: 'sine',
    frequencies: [659.25, 987.77, 1318.51],
    duration: 0.42,
    gain: 0.17,
    attack: 0.002,
    stagger: 0.022,
    harmonics: [{ ratio: 2, gain: 0.28, wave: 'sine', decay: 0.65 }],
    noiseBurst: { duration: 0.022, filterFreq: 4600, filterType: 'bandpass', q: 1.6, gain: 0.14 },
    lowpass: 9200,
  },
  error_lag: {
    wave: 'triangle',
    frequencies: [196.0, 146.83],
    duration: 0.16,
    gain: 0.12,
    attack: 0.002,
    stagger: 0.04,
    noiseBurst: { duration: 0.028, filterFreq: 700, filterType: 'lowpass', gain: 0.1 },
    lowpass: 780,
  },
  ult_3cost: {
    wave: 'sine',
    frequencies: [329.63, 493.88, 659.25],
    duration: 0.48,
    gain: 0.11,
    attack: 0.004,
    stagger: 0.024,
    harmonics: [{ ratio: 2, gain: 0.2, wave: 'sine', decay: 0.6 }],
    lowpass: 4800,
  },
  cause_tagged: {
    wave: 'triangle',
    frequencies: [880, 1174.66],
    duration: 0.08,
    gain: 0.11,
    attack: 0.001,
    stagger: 0.018,
    lowpass: 4800,
  },
  session_complete: TACTILE_STREAKS.valorant[5],
  entropy_alert: {
    wave: 'square',
    frequencies: [622.25, 466.16],
    duration: 0.2,
    gain: 0.1,
    attack: 0.002,
    stagger: 0.07,
    lowpass: 2200,
  },
};

const BUILTIN: Record<Exclude<CanonicalAudioPackId, 'custom'>, Record<AudioCue, CueSpec>> = {
  quiet: QUIET,
  tactical: TACTICAL,
  tactile: TACTILE_BASE,
  meme_cn: MEME_CN,
  meme_global: MEME_GLOBAL,
};

const customCues: Partial<Record<AudioCue, string>> = {};

/* ---------------- 纯函数与元数据解析 ---------------- */

function copySpec(spec: CueSpec): CueSpec {
  const out: CueSpec = {
    ...spec,
    frequencies: [...spec.frequencies],
  };
  if (spec.noiseBurst) out.noiseBurst = { ...spec.noiseBurst };
  if (spec.harmonics) out.harmonics = spec.harmonics.map((h) => ({ ...h }));
  if (spec.vibrato) out.vibrato = { ...spec.vibrato };
  return out;
}

/** Normalize legacy `'meme'` alias to `'meme_cn'`, defaulting invalid ids to `'quiet'`. */
export function normalizeAudioPack(pack?: AudioPackId | null): CanonicalAudioPackId {
  if (pack === 'meme') return 'meme_cn';
  if (pack && (VISIBLE_AUDIO_PACKS as readonly string[]).includes(pack)) {
    return pack as CanonicalAudioPackId;
  }
  return 'quiet';
}

function normalizeTactileStyle(style?: TactileStyleId | null): TactileStyleId {
  if (style && (TACTILE_STYLES as readonly string[]).includes(style)) return style;
  return 'valorant';
}

function isExtendedCue(value: string): value is ExtendedAudioCue {
  return (ALL_AUDIO_CUES as readonly string[]).includes(value);
}

function isBaseCue(value: string): value is AudioCue {
  return (AUDIO_CUES as readonly string[]).includes(value);
}

function isStreakCue(value: string): value is StreakAudioCue {
  return (STREAK_CUES as readonly string[]).includes(value);
}

function tierFromStreakCue(cue: StreakAudioCue): StreakTier {
  if (cue === 'headshot') return 'headshot';
  return Number(cue.slice(-1)) as 1 | 2 | 3 | 4 | 5;
}

function clampStreakTier(streak?: number): 1 | 2 | 3 | 4 | 5 {
  if (!streak || !Number.isFinite(streak) || streak < 1) return 1;
  return Math.min(5, Math.floor(streak)) as 1 | 2 | 3 | 4 | 5;
}

/** Pure lookup for tactile FPS killstreak / headshot cue specs (returns detached copy). */
export function getStreakCueSpec(style: TactileStyleId, tier: StreakTier): CueSpec {
  const safeStyle = normalizeTactileStyle(style);
  const spec = TACTILE_STREAKS[safeStyle]?.[tier];
  if (!spec) throw new Error(`未知连杀档位：${String(tier)}`);
  return copySpec(spec);
}

/** Pure lookup for UI previews and deterministic unit tests (returns detached copy). */
export function getCueSpec(
  pack: AudioPackId,
  cue: AudioCue,
  tactileStyle: TactileStyleId = 'valorant',
): CueSpec {
  if (!isBaseCue(cue)) throw new Error(`未知音频槽位：${String(cue)}`);
  const normalized = normalizeAudioPack(pack);
  if (normalized === 'custom') return copySpec(TACTICAL[cue]);
  if (normalized === 'tactile') {
    const safeStyle = normalizeTactileStyle(tactileStyle);
    if (cue === 'correct') return copySpec(TACTILE_STREAKS[safeStyle][1]);
    if (cue === 'combo_3') return copySpec(TACTILE_STREAKS[safeStyle][3]);
    if (cue === 'session_complete') return copySpec(TACTILE_STREAKS[safeStyle][5]);
  }
  return copySpec(BUILTIN[normalized][cue]);
}

/** Resolve the effective slot for clip-pool lookup and tactile synthesis. */
export function resolveEffectiveSlot(
  cue: ExtendedAudioCue,
  opts: Pick<PlayAudioOptions, 'pack' | 'streak' | 'difficulty' | 'slotOverride'> = {},
): ExtendedAudioCue {
  if (opts.slotOverride && isExtendedCue(opts.slotOverride)) {
    return opts.slotOverride;
  }
  const normalized = normalizeAudioPack(opts.pack ?? 'quiet');
  if (cue === 'correct' && normalized === 'tactile') {
    if (typeof opts.difficulty === 'number' && opts.difficulty >= 4) return 'headshot';
    if (typeof opts.streak === 'number' && opts.streak >= 1) {
      return `streak_${clampStreakTier(opts.streak)}` as StreakAudioCue;
    }
  }
  return cue;
}

/* ---------------- v1 / v2 导入导出 ---------------- */

export function registerCustomCue(cue: AudioCue, dataUrl: string): void {
  if (!isBaseCue(cue)) throw new Error(`未知音频槽位：${String(cue)}`);
  validateAudioDataUrl(dataUrl);
  customCues[cue] = dataUrl;
}

export function exportAudioPackJson(pack: AudioPackId = 'custom'): string {
  const value: AudioPackJson = {
    format: 'zhixing-audio-pack',
    version: 1,
    pack,
    customCues: { ...customCues },
  };
  return JSON.stringify(value);
}

/** Export a v2 multi-slot random-pool audio pack JSON directly from the store mirror. */
export function exportAudioPackJsonV2(
  pack: AudioPackId = 'custom',
  tactileStyle?: TactileStyleId,
): string {
  const normalized = normalizeAudioPack(pack);
  const rawSlots = getAllClipsForPack(normalized);
  const slots: Partial<Record<ExtendedAudioCue, AudioClipItem[]>> = {};
  for (const [key, list] of Object.entries(rawSlots)) {
    if (isExtendedCue(key) && list.length > 0) slots[key] = list;
  }
  const value: AudioPackJsonV2 = {
    format: 'zhixing-audio-pack',
    version: 2,
    pack: normalized,
    ...(normalized === 'tactile' && tactileStyle ? { tactileStyle } : {}),
    slots,
  };
  return JSON.stringify(value);
}

export function importAudioPackJson(input: string | unknown): AnyAudioPackJson {
  let value: unknown = input;
  if (typeof input === 'string') {
    try {
      value = JSON.parse(input);
    } catch {
      throw new Error('音频包 JSON 无效');
    }
  }
  if (!value || typeof value !== 'object') throw new Error('音频包格式无效');
  const candidate = value as Record<string, unknown>;
  if (
    candidate.format !== 'zhixing-audio-pack' ||
    typeof candidate.pack !== 'string' ||
    !(AUDIO_PACKS as readonly string[]).includes(candidate.pack)
  ) {
    throw new Error('不支持的音频包格式或版本');
  }
  const pack = candidate.pack as AudioPackId;

  if (candidate.version === 1) {
    if (!candidate.customCues || typeof candidate.customCues !== 'object' || Array.isArray(candidate.customCues)) {
      throw new Error('自定义音频配置无效');
    }
    const parsed: Partial<Record<AudioCue, string>> = {};
    for (const [key, dataUrl] of Object.entries(candidate.customCues as Record<string, unknown>)) {
      if (!isBaseCue(key) || typeof dataUrl !== 'string') throw new Error('自定义音效槽位无效');
      if (!AUDIO_DATA_URL_RE.test(dataUrl) || dataUrl.length > MAX_CLIP_DATA_URL_LENGTH) {
        throw new Error('自定义音频 DataURL 无效');
      }
      parsed[key] = dataUrl;
    }
    Object.assign(customCues, parsed);
    return { format: 'zhixing-audio-pack', version: 1, pack, customCues: parsed };
  }

  if (candidate.version === 2) {
    if (!candidate.slots || typeof candidate.slots !== 'object' || Array.isArray(candidate.slots)) {
      throw new Error('v2 音频包槽位配置无效');
    }
    let tactileStyle: TactileStyleId | undefined;
    if (candidate.tactileStyle !== undefined) {
      if (
        typeof candidate.tactileStyle !== 'string' ||
        !(TACTILE_STYLES as readonly string[]).includes(candidate.tactileStyle)
      ) {
        throw new Error('手感子风格无效');
      }
      tactileStyle = candidate.tactileStyle as TactileStyleId;
    }
    const slots: Partial<Record<ExtendedAudioCue, AudioClipItem[]>> = {};
    for (const [key, rawList] of Object.entries(candidate.slots as Record<string, unknown>)) {
      if (!isExtendedCue(key)) throw new Error('自定义音效槽位无效');
      if (!Array.isArray(rawList)) throw new Error(`槽位 ${key} 必须是数组`);
      if (rawList.length > MAX_CLIPS_PER_SLOT) {
        throw new Error(`槽位 ${key} 音频数超出上限（最多 ${MAX_CLIPS_PER_SLOT} 条）`);
      }
      const list: AudioClipItem[] = [];
      for (const rawItem of rawList) {
        if (!rawItem || typeof rawItem !== 'object') throw new Error(`槽位 ${key} 存在无效音频条目`);
        const item = rawItem as Partial<AudioClipItem>;
        if (typeof item.dataUrl !== 'string' || !AUDIO_DATA_URL_RE.test(item.dataUrl) || item.dataUrl.length > MAX_CLIP_DATA_URL_LENGTH) {
          throw new Error('自定义音频 DataURL 无效');
        }
        list.push({
          id:
            typeof item.id === 'string' && item.id.trim()
              ? item.id.trim()
              : `imp_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`,
          name: typeof item.name === 'string' && item.name.trim() ? item.name.trim() : `${key}.audio`,
          dataUrl: item.dataUrl,
          sizeBytes:
            typeof item.sizeBytes === 'number' && Number.isFinite(item.sizeBytes) && item.sizeBytes >= 0
              ? Math.round(item.sizeBytes)
              : estimateDataUrlBytes(item.dataUrl),
          addedAt:
            typeof item.addedAt === 'number' && Number.isFinite(item.addedAt) && item.addedAt > 0
              ? item.addedAt
              : Date.now(),
          ...(typeof item.durationSec === 'number' && Number.isFinite(item.durationSec) && item.durationSec >= 0
            ? { durationSec: item.durationSec }
            : {}),
        });
      }
      if (list.length > 0) slots[key] = list;
    }
    const normalizedPack = normalizeAudioPack(pack);
    // Memory mirror updates synchronously inside replacePackSlots before IndexedDB write completes.
    void replacePackSlots(normalizedPack, slots as Record<string, AudioClipItem[]>).catch(() => undefined);
    return {
      format: 'zhixing-audio-pack',
      version: 2,
      pack: normalizedPack,
      ...(tactileStyle ? { tactileStyle } : {}),
      slots,
    };
  }

  throw new Error('不支持的音频包格式或版本');
}

/* ---------------- 响度统一分析与 Web Audio 运行时 ---------------- */

export const TARGET_ACTIVE_RMS = 0.15;
export const MIN_NORMALIZE_GAIN = 0.16;
export const MAX_NORMALIZE_GAIN = 4.2;
export const PEAK_CEILING_RATIO = 1.25;

export interface LoudnessAnalysis {
  activeRms: number;
  peak: number;
  normalizeGain: number;
  gainDb: number;
}

export interface CachedDecodedClip {
  buffer: AudioBuffer;
  loudness: LoudnessAnalysis;
}

export interface SynthPlaybackHandle {
  duration: number;
  stop: () => void;
}

/**
 * Measure perceived active loudness (50ms relative-gated RMS, inspired by EBU R128)
 * and return a safe auto-gain multiplier so screaming memes and quiet FPS hits
 * converge to the same comfortable listening level without digital clipping.
 */
export function analyzeChannelSamples(
  channels: readonly ArrayLike<number>[],
  sampleRate: number,
): LoudnessAnalysis {
  const numChannels = channels.length;
  if (numChannels === 0 || !Number.isFinite(sampleRate) || sampleRate <= 0) {
    return { activeRms: 0, peak: 0, normalizeGain: 1, gainDb: 0 };
  }
  const totalSamples = channels[0]?.length ?? 0;
  if (totalSamples <= 0) {
    return { activeRms: 0, peak: 0, normalizeGain: 1, gainDb: 0 };
  }

  const frameSize = Math.max(1, Math.min(totalSamples, Math.round(sampleRate * 0.05)));
  const frameMeanSquares: number[] = [];
  let peak = 0;
  let maxFrameRms = 0;

  for (let start = 0; start < totalSamples; start += frameSize) {
    const end = Math.min(totalSamples, start + frameSize);
    const count = end - start;
    let sumSq = 0;
    for (let ch = 0; ch < numChannels; ch += 1) {
      const data = channels[ch];
      for (let i = start; i < end; i += 1) {
        const s = data[i] ?? 0;
        const abs = s < 0 ? -s : s;
        if (abs > peak) peak = abs;
        sumSq += s * s;
      }
    }
    const ms = sumSq / (count * numChannels);
    const rms = Math.sqrt(ms);
    if (rms > maxFrameRms) maxFrameRms = rms;
    frameMeanSquares.push(ms);
  }

  if (peak <= 1e-5 || maxFrameRms <= 1e-5) {
    return { activeRms: 0, peak, normalizeGain: 1, gainDb: 0 };
  }

  // Relative gate (-18.4 dB below loudest frame) + absolute silence floor (-42 dBFS)
  // so leading/trailing silence never tricks short SFX into over-boosting.
  const gateThreshold = Math.max(0.008, maxFrameRms * 0.12);
  const gateThresholdSq = gateThreshold * gateThreshold;
  let activeSumSq = 0;
  let activeFrames = 0;
  for (let i = 0; i < frameMeanSquares.length; i += 1) {
    const ms = frameMeanSquares[i];
    if (ms >= gateThresholdSq) {
      activeSumSq += ms;
      activeFrames += 1;
    }
  }

  const activeRms =
    activeFrames > 0
      ? Math.sqrt(activeSumSq / activeFrames)
      : maxFrameRms;

  if (activeRms <= 1e-5) {
    return { activeRms: 0, peak, normalizeGain: 1, gainDb: 0 };
  }

  const rawGain = TARGET_ACTIVE_RMS / activeRms;
  const peakLimited = PEAK_CEILING_RATIO / peak;
  const normalizeGain = Math.max(
    MIN_NORMALIZE_GAIN,
    Math.min(MAX_NORMALIZE_GAIN, rawGain, peakLimited),
  );
  const gainDb = Math.round(20 * Math.log10(normalizeGain) * 10) / 10;

  return { activeRms, peak, normalizeGain, gainDb };
}

export function analyzeAudioBufferLoudness(buffer: AudioBuffer): LoudnessAnalysis {
  const channels: Float32Array[] = [];
  for (let ch = 0; ch < buffer.numberOfChannels; ch += 1) {
    channels.push(buffer.getChannelData(ch));
  }
  return analyzeChannelSamples(channels, buffer.sampleRate);
}

/** Smart duration formatter: sub-10s clips show 0.1s precision; longer clips show m:ss. */
export function formatAudioTime(
  seconds: number,
  referenceDurationSec?: number | null,
): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '--';
  const ref =
    typeof referenceDurationSec === 'number' &&
    Number.isFinite(referenceDurationSec) &&
    referenceDurationSec > 0
      ? referenceDurationSec
      : seconds;
  if (ref < 10) {
    return `${seconds.toFixed(1)}s`;
  }
  const whole = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(whole / 60);
  const secs = whole % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

/** Pure lookup of the built-in Web Audio synthesis duration (seconds) for any pack + slot. */
export function getSlotSynthDuration(
  pack: AudioPackId,
  slot: ExtendedAudioCue,
  tactileStyle: TactileStyleId = 'valorant',
): number {
  const normalized = normalizeAudioPack(pack);
  const safeStyle = normalizeTactileStyle(tactileStyle);
  return resolveSynthSpec(normalized, slot, slot, safeStyle).duration;
}

let sharedCtx: AudioContext | null = null;
let noiseBufferCache: AudioBuffer | null = null;
const MAX_DECODED_CACHE_SIZE = 128;
const decodedClipCache = new Map<string, CachedDecodedClip>();
const inflightDecodeMap = new Map<string, Promise<CachedDecodedClip | null>>();

interface ActiveDirectPlayback {
  duration: number;
  startedAt: number;
  stop: (fadeSec?: number) => void;
}
const activeDirectPlaybacks = new Set<ActiveDirectPlayback>();

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined' || !window.AudioContext) return null;
  if (!sharedCtx || sharedCtx.state === 'closed') {
    try {
      sharedCtx = new window.AudioContext();
      noiseBufferCache = null;
      decodedClipCache.clear();
      inflightDecodeMap.clear();
    } catch {
      return null;
    }
  }
  return sharedCtx;
}

export function getSharedAudioContext(): AudioContext | null {
  return getAudioContext();
}

function getWhiteNoiseBuffer(ctx: AudioContext): AudioBuffer {
  if (noiseBufferCache && noiseBufferCache.sampleRate === ctx.sampleRate) {
    return noiseBufferCache;
  }
  const length = Math.max(1, Math.floor(ctx.sampleRate * 0.5));
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i += 1) {
    data[i] = Math.random() * 2 - 1;
  }
  noiseBufferCache = buffer;
  return buffer;
}

/**
 * Transparent output gain + fast brickwall safety limiter (-3 dB ceiling).
 * Paired with per-clip RMS auto-gain, every sound lands at uniform perceived loudness
 * with zero harsh clipping.
 */
export function createAudioOutputChain(
  ctx: AudioContext,
  gainValue: number,
): {
  input: GainNode;
  compressor: DynamicsCompressorNode;
} {
  const input = ctx.createGain();
  input.gain.setValueAtTime(Math.max(0.0001, gainValue), ctx.currentTime);
  const compressor = ctx.createDynamicsCompressor();
  compressor.threshold.setValueAtTime(-3, ctx.currentTime);
  compressor.knee.setValueAtTime(6, ctx.currentTime);
  compressor.ratio.setValueAtTime(16, ctx.currentTime);
  compressor.attack.setValueAtTime(0.002, ctx.currentTime);
  compressor.release.setValueAtTime(0.08, ctx.currentTime);
  input.connect(compressor);
  compressor.connect(ctx.destination);
  return { input, compressor };
}

function base64DataUrlToArrayBuffer(dataUrl: string): ArrayBuffer | null {
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx < 0 || typeof atob !== 'function') return null;
  const binary = atob(dataUrl.slice(commaIdx + 1));
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes.buffer;
}

export function getCachedDecodedClip(dataUrl: string): CachedDecodedClip | null {
  return decodedClipCache.get(dataUrl) ?? null;
}

/** Decode and analyze loudness for a base64 audio DataURL once, caching up to 128 clips. */
export async function decodeAndAnalyzeAudioClip(
  dataUrl: string,
): Promise<CachedDecodedClip | null> {
  const cached = decodedClipCache.get(dataUrl);
  if (cached) return cached;

  const inflight = inflightDecodeMap.get(dataUrl);
  if (inflight) return inflight;

  const ctx = getAudioContext();
  if (!ctx) return null;

  const task = (async (): Promise<CachedDecodedClip | null> => {
    try {
      const raw = base64DataUrlToArrayBuffer(dataUrl);
      if (!raw) return null;
      const buffer = await ctx.decodeAudioData(raw);
      const loudness = analyzeAudioBufferLoudness(buffer);
      const entry: CachedDecodedClip = { buffer, loudness };
      if (decodedClipCache.size >= MAX_DECODED_CACHE_SIZE) {
        const oldest = decodedClipCache.keys().next().value;
        if (oldest) decodedClipCache.delete(oldest);
      }
      decodedClipCache.set(dataUrl, entry);
      return entry;
    } catch {
      return null;
    } finally {
      inflightDecodeMap.delete(dataUrl);
    }
  })();

  inflightDecodeMap.set(dataUrl, task);
  return task;
}

/**
 * Pure fade-in / fade-out envelope solver (independently toggleable).
 * Scales proportionally on very short clips so fade-in and fade-out never overlap.
 */
export function computeFadeEnvelope(
  durationSec: number,
  opts: { fadeIn?: boolean; fadeOut?: boolean; startOffsetSec?: number } = {},
): FadeEnvelope {
  const safeDur = Number.isFinite(durationSec) && durationSec > 0 ? durationSec : 0;
  const safeOffset =
    typeof opts.startOffsetSec === 'number' && Number.isFinite(opts.startOffsetSec) && opts.startOffsetSec > 0
      ? opts.startOffsetSec
      : 0;
  const remainingSec = Math.max(0, safeDur - safeOffset);
  if (remainingSec <= 0.02) {
    return { fadeInSec: 0, fadeOutSec: 0, fadeOutStartOffsetSec: remainingSec };
  }

  let fadeInSec = 0;
  if (opts.fadeIn) {
    fadeInSec =
      safeOffset < 0.05
        ? Math.min(0.24, remainingSec * 0.28)
        : Math.min(0.08, remainingSec * 0.2);
  }

  let fadeOutSec = 0;
  if (opts.fadeOut) {
    fadeOutSec = Math.min(0.6, remainingSec * 0.38);
  }

  const maxTotal = remainingSec * 0.92;
  const total = fadeInSec + fadeOutSec;
  if (total > maxTotal && total > 0) {
    const scale = maxTotal / total;
    fadeInSec *= scale;
    fadeOutSec *= scale;
  }

  const fadeOutStartOffsetSec = Math.max(fadeInSec, remainingSec - fadeOutSec);
  return { fadeInSec, fadeOutSec, fadeOutStartOffsetSec };
}

/** Apply a computed fade-in / fade-out envelope onto a Web Audio GainNode AudioParam. */
export function applyFadeEnvelopeToGain(
  gainParam: AudioParam,
  now: number,
  peakGain: number,
  remainingSec: number,
  envelope: FadeEnvelope,
): void {
  const target = Math.max(0.0001, peakGain);
  const floor = 0.0001;
  gainParam.cancelScheduledValues(now);

  if (envelope.fadeInSec > 0.004) {
    gainParam.setValueAtTime(floor, now);
    gainParam.linearRampToValueAtTime(target, now + envelope.fadeInSec);
  } else {
    gainParam.setValueAtTime(target, now);
  }

  if (envelope.fadeOutSec > 0.004 && remainingSec > 0.02) {
    const outStart = now + envelope.fadeOutStartOffsetSec;
    const outEnd = Math.max(outStart + 0.01, now + remainingSec);
    gainParam.setValueAtTime(target, outStart);
    gainParam.exponentialRampToValueAtTime(floor, outEnd);
  }
}

/** Fade out and stop all currently playing direct audio clips cleanly. */
export function stopActiveDirectClips(fadeSec = 0.03): void {
  for (const handle of [...activeDirectPlaybacks]) {
    handle.stop(fadeSec);
  }
}

/**
 * Play an arbitrary base64 audio DataURL with automatic RMS loudness normalization,
 * optional independent fade-in/fade-out envelopes, and brickwall peak protection.
 * Long meme clips (>1.8s) gracefully cross-fade out when a new cue triggers.
 */
export async function playAudioClipDirect(
  dataUrl: string,
  volumeOrOpts: number | PlayClipDirectOptions = 0.7,
): Promise<boolean> {
  const rawVolume = typeof volumeOrOpts === 'number' ? volumeOrOpts : volumeOrOpts.volume ?? 0.7;
  const fadeIn = typeof volumeOrOpts === 'object' ? volumeOrOpts.fadeIn === true : false;
  const fadeOut = typeof volumeOrOpts === 'object' ? volumeOrOpts.fadeOut === true : false;
  const clamped = Math.max(0, Math.min(1, rawVolume));
  if (!clamped) return false;
  const ctx = getAudioContext();
  if (ctx) {
    try {
      if (ctx.state === 'suspended') await ctx.resume();
      const entry = await decodeAndAnalyzeAudioClip(dataUrl);
      if (!entry) throw new Error('Audio decode failed');

      // Gently cut any previously running long clip (>1.8s) with >0.6s remaining,
      // while preserving crisp short FPS kill/dink tails (<1.8s).
      const now = ctx.currentTime;
      const interruptFade = fadeOut ? 0.18 : 0.035;
      for (const prev of [...activeDirectPlaybacks]) {
        const remaining = prev.duration - (now - prev.startedAt);
        if (prev.duration > 1.8 && remaining > 0.6) {
          prev.stop(interruptFade);
        }
      }

      const source = ctx.createBufferSource();
      source.buffer = entry.buffer;
      const effectiveGain = clamped * entry.loudness.normalizeGain;
      const { input } = createAudioOutputChain(ctx, effectiveGain);
      const envelope = computeFadeEnvelope(entry.buffer.duration, { fadeIn, fadeOut, startOffsetSec: 0 });
      applyFadeEnvelopeToGain(input.gain, ctx.currentTime, effectiveGain, entry.buffer.duration, envelope);
      source.connect(input);

      let stopped = false;
      const handle: ActiveDirectPlayback = {
        duration: entry.buffer.duration,
        startedAt: ctx.currentTime,
        stop: (fadeSec = fadeOut ? 0.16 : 0.03) => {
          if (stopped) return;
          stopped = true;
          activeDirectPlaybacks.delete(handle);
          try {
            const t = ctx.currentTime;
            input.gain.cancelScheduledValues(t);
            input.gain.setValueAtTime(Math.max(0.0001, input.gain.value), t);
            input.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(0.01, fadeSec));
            source.stop(t + Math.max(0.015, fadeSec + 0.005));
          } catch {
            // Source already finished.
          }
        },
      };
      activeDirectPlaybacks.add(handle);
      source.onended = () => {
        stopped = true;
        activeDirectPlaybacks.delete(handle);
      };
      source.start(ctx.currentTime);
      return true;
    } catch {
      // Fall through to HTMLAudioElement playback.
    }
  }
  if (typeof Audio !== 'undefined') {
    try {
      const player = new Audio(dataUrl);
      player.volume = clamped;
      await player.play();
      return true;
    } catch {
      return false;
    }
  }
  return false;
}

interface LocalClipMatch {
  dataUrl: string;
  clipName?: string;
}

function findLocalClip(
  normalizedPack: CanonicalAudioPackId,
  resolvedSlot: ExtendedAudioCue,
): LocalClipMatch | null {
  const primary = pickRandomClipNoRepeat(normalizedPack, resolvedSlot);
  if (primary) return { dataUrl: primary.dataUrl, clipName: primary.name };
  if (isStreakCue(resolvedSlot)) {
    const fallbackCorrect = pickRandomClipNoRepeat(normalizedPack, 'correct');
    if (fallbackCorrect) {
      return { dataUrl: fallbackCorrect.dataUrl, clipName: fallbackCorrect.name };
    }
  }
  if (normalizedPack === 'custom') {
    if (isBaseCue(resolvedSlot) && customCues[resolvedSlot]) {
      return { dataUrl: customCues[resolvedSlot]!, clipName: `custom:${resolvedSlot}` };
    }
    if (isStreakCue(resolvedSlot) && customCues.correct) {
      return { dataUrl: customCues.correct, clipName: 'custom:correct' };
    }
  }
  return null;
}

function resolveSynthSpec(
  normalizedPack: CanonicalAudioPackId,
  baseCue: ExtendedAudioCue,
  resolvedSlot: ExtendedAudioCue,
  tactileStyle: TactileStyleId,
): CueSpec {
  if (normalizedPack === 'tactile') {
    if (isStreakCue(resolvedSlot)) {
      return getStreakCueSpec(tactileStyle, tierFromStreakCue(resolvedSlot));
    }
    if (isBaseCue(resolvedSlot)) {
      return getCueSpec('tactile', resolvedSlot, tactileStyle);
    }
  }
  if (isStreakCue(resolvedSlot)) {
    return getStreakCueSpec(tactileStyle, tierFromStreakCue(resolvedSlot));
  }
  if (isBaseCue(resolvedSlot)) return getCueSpec(normalizedPack, resolvedSlot, tactileStyle);
  if (isBaseCue(baseCue)) return getCueSpec(normalizedPack, baseCue, tactileStyle);
  return getStreakCueSpec(tactileStyle, 1);
}

function scheduleSynthSpec(
  ctx: AudioContext,
  spec: CueSpec,
  volume: number,
  fadeOpts: { fadeIn?: boolean; fadeOut?: boolean } = {},
): SynthPlaybackHandle {
  const start = ctx.currentTime;
  const { input: master } = createAudioOutputChain(ctx, volume);
  const activeNodes: AudioScheduledSourceNode[] = [];
  const synthEnvelope = computeFadeEnvelope(spec.duration, {
    fadeIn: fadeOpts.fadeIn,
    fadeOut: fadeOpts.fadeOut,
    startOffsetSec: 0,
  });
  applyFadeEnvelopeToGain(master.gain, start, volume, spec.duration, synthEnvelope);

  // Optional tonal filter chain: highpass -> lowpass -> master limiter.
  let bus: AudioNode = master;
  if (spec.lowpass) {
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(spec.lowpass, start);
    lp.connect(bus);
    bus = lp;
  }
  if (spec.highpass) {
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(spec.highpass, start);
    hp.connect(bus);
    bus = hp;
  }

  const attack = spec.attack ?? 0.012;
  const stagger =
    spec.stagger !== undefined
      ? spec.stagger
      : Math.min(0.095, spec.duration / Math.max(2, spec.frequencies.length * 1.45));

  // White-noise transient layer (helmet dink / hitmarker tick / wooden tap / gong wash).
  if (spec.noiseBurst) {
    const nb = spec.noiseBurst;
    const nbStart = start + (nb.delay ?? 0);
    const src = ctx.createBufferSource();
    src.buffer = getWhiteNoiseBuffer(ctx);
    const filter = ctx.createBiquadFilter();
    filter.type = nb.filterType ?? 'bandpass';
    filter.frequency.setValueAtTime(nb.filterFreq, nbStart);
    if (nb.q !== undefined) filter.Q.setValueAtTime(nb.q, nbStart);
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.0001, nbStart);
    nGain.gain.exponentialRampToValueAtTime(Math.max(0.0002, nb.gain), nbStart + 0.0015);
    nGain.gain.exponentialRampToValueAtTime(0.0001, nbStart + Math.max(0.01, nb.duration));
    src.connect(filter);
    filter.connect(nGain);
    nGain.connect(master);
    src.start(nbStart);
    src.stop(nbStart + Math.max(0.015, nb.duration + 0.01));
    activeNodes.push(src);
  }

  let maxEnd = start + spec.duration;
  spec.frequencies.forEach((frequency, index) => {
    const when = start + index * stagger;
    const stopAt = Math.max(when + 0.03, start + spec.duration);
    if (stopAt > maxEnd) maxEnd = stopAt;

    const spawnVoice = (
      freq: number,
      wave: AudioWave,
      peakGain: number,
      decayFactor = 1,
      withVibrato = false,
    ) => {
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      osc.type = wave;
      osc.frequency.setValueAtTime(freq, when);
      if (spec.pitchBend) {
        const ratio = freq / Math.max(1, frequency);
        osc.frequency.linearRampToValueAtTime(
          Math.max(40, freq + spec.pitchBend * ratio),
          when + Math.min(0.18, spec.duration * 0.55),
        );
      }
      if (withVibrato && spec.vibrato) {
        const lfo = ctx.createOscillator();
        const lfoGain = ctx.createGain();
        lfo.frequency.setValueAtTime(spec.vibrato.rate, when);
        lfoGain.gain.setValueAtTime(spec.vibrato.depth, when);
        lfo.connect(lfoGain);
        lfoGain.connect(osc.frequency);
        lfo.start(when);
        lfo.stop(stopAt + 0.02);
        activeNodes.push(lfo);
      }
      const voiceEnd = Math.max(when + 0.025, when + (stopAt - when) * decayFactor);
      env.gain.setValueAtTime(0.0001, when);
      env.gain.exponentialRampToValueAtTime(Math.max(0.0002, peakGain), when + attack);
      env.gain.exponentialRampToValueAtTime(0.0001, voiceEnd);
      osc.connect(env);
      env.connect(bus);
      osc.start(when);
      osc.stop(voiceEnd + 0.015);
      activeNodes.push(osc);
    };

    spawnVoice(frequency, spec.wave, spec.gain, 1, true);
    if (spec.harmonics) {
      for (const h of spec.harmonics) {
        spawnVoice(
          Math.max(32, frequency * h.ratio),
          h.wave ?? spec.wave,
          spec.gain * h.gain,
          h.decay ?? 0.7,
          false,
        );
      }
    }
  });

  let stopped = false;
  return {
    duration: Math.max(0.05, maxEnd - start),
    stop: () => {
      if (stopped) return;
      stopped = true;
      try {
        const t = ctx.currentTime;
        master.gain.cancelScheduledValues(t);
        master.gain.setValueAtTime(Math.max(0.0001, master.gain.value), t);
        master.gain.exponentialRampToValueAtTime(0.0001, t + 0.015);
        for (const node of activeNodes) {
          try {
            node.stop(t + 0.02);
          } catch {
            // Already stopped.
          }
        }
      } catch {
        // Context unavailable.
      }
    },
  };
}

/** Play a built-in Web Audio synthesized cue and return a stoppable handle with duration. */
export async function playSynthCueControllable(
  cue: ExtendedAudioCue,
  opts: PlayAudioOptions = {},
): Promise<SynthPlaybackHandle | null> {
  if (!isExtendedCue(cue)) return null;
  const volume = Math.max(0, Math.min(1, opts.volume ?? 0.72));
  const normalizedPack = normalizeAudioPack(opts.pack ?? 'quiet');
  const tactileStyle = normalizeTactileStyle(opts.tactileStyle);
  const resolvedSlot = resolveEffectiveSlot(cue, {
    pack: normalizedPack,
    streak: opts.streak,
    difficulty: opts.difficulty,
    slotOverride: opts.slotOverride,
  });
  const fadeIn = opts.fadeIn === true;
  const fadeOut = opts.fadeOut === true;
  const cueLabel = AUDIO_CUE_META[cue]?.label ?? cue;
  const resolvedSlotLabel = AUDIO_CUE_META[resolvedSlot]?.label ?? resolvedSlot;
  const inBrowser = typeof window !== 'undefined';
  const previewBase = {
    kind: 'preview' as const,
    cue,
    cueLabel,
    resolvedSlot,
    resolvedSlotLabel,
    pack: normalizedPack,
    ...(normalizedPack === 'tactile' || opts.tactileStyle ? { tactileStyle } : {}),
    source: 'synth' as const,
    volume,
    fadeIn,
    fadeOut,
    ...(typeof opts.streak === 'number' ? { streak: opts.streak } : {}),
    ...(typeof opts.difficulty === 'number' ? { difficulty: opts.difficulty } : {}),
  };

  if (opts.muted) {
    if (inBrowser) {
      recordAudioTrace({ ...previewBase, status: 'muted', reason: '全局已静音' });
    }
    return null;
  }
  if (!volume) return null;
  const ctx = getAudioContext();
  if (!ctx) {
    if (inBrowser) {
      recordAudioTrace({
        ...previewBase,
        status: 'blocked',
        reason: '浏览器音频上下文不可用或被拦截',
      });
    }
    return null;
  }

  const spec = resolveSynthSpec(normalizedPack, cue, resolvedSlot, tactileStyle);

  try {
    if (ctx.state === 'suspended') await ctx.resume();
    const handle = scheduleSynthSpec(ctx, spec, volume, {
      fadeIn,
      fadeOut,
    });
    if (inBrowser) {
      recordAudioTrace({ ...previewBase, status: 'played' });
    }
    return handle;
  } catch {
    if (inBrowser) {
      recordAudioTrace({
        ...previewBase,
        status: 'blocked',
        reason: '浏览器音频上下文不可用或被拦截',
      });
    }
    return null;
  }
}

/** Generate locally synthesized cues or play mounted local audio clips with loudness unification. */
export async function playAudioCue(
  cue: ExtendedAudioCue,
  opts: PlayAudioOptions = {},
): Promise<boolean> {
  if (!isExtendedCue(cue)) return false;

  const volume = Math.max(0, Math.min(1, opts.volume ?? 0.6));
  const normalizedPack = normalizeAudioPack(opts.pack ?? 'quiet');
  const tactileStyle = normalizeTactileStyle(opts.tactileStyle);
  const resolvedSlot = resolveEffectiveSlot(cue, {
    pack: normalizedPack,
    streak: opts.streak,
    difficulty: opts.difficulty,
    slotOverride: opts.slotOverride,
  });
  const fadeIn = opts.fadeIn === true;
  const fadeOut = opts.fadeOut === true;
  const cueLabel = AUDIO_CUE_META[cue]?.label ?? cue;
  const resolvedSlotLabel = AUDIO_CUE_META[resolvedSlot]?.label ?? resolvedSlot;
  const traceBase = {
    kind: 'cue' as const,
    cue,
    cueLabel,
    resolvedSlot,
    resolvedSlotLabel,
    pack: normalizedPack,
    ...(normalizedPack === 'tactile' || opts.tactileStyle ? { tactileStyle } : {}),
    volume,
    fadeIn,
    fadeOut,
    ...(typeof opts.streak === 'number' ? { streak: opts.streak } : {}),
    ...(typeof opts.difficulty === 'number' ? { difficulty: opts.difficulty } : {}),
  };

  if (opts.muted) {
    recordAudioTrace({
      ...traceBase,
      source: 'synth',
      status: 'muted',
      reason: '全局已静音',
    });
    return false;
  }

  if (typeof indexedDB !== 'undefined' && !isAudioStoreHydrated()) {
    void hydrateAudioStore();
  }

  if (!volume) {
    recordAudioTrace({
      ...traceBase,
      source: 'synth',
      status: 'muted',
      reason: '音量为 0',
    });
    return false;
  }

  // Priority 1: local user-uploaded audio pool (no-repeat random pick + RMS loudness unification).
  const localClip = findLocalClip(normalizedPack, resolvedSlot);
  if (localClip) {
    const ok = await playAudioClipDirect(localClip.dataUrl, {
      volume,
      fadeIn,
      fadeOut,
    });
    if (ok) {
      recordAudioTrace({
        ...traceBase,
        source: 'local_clip',
        clipName: localClip.clipName,
        status: 'played',
      });
      return true;
    }
  }

  // Priority 2: high-precision zero-copyright Web Audio synthesis.
  const ctx = getAudioContext();
  if (!ctx) {
    recordAudioTrace({
      ...traceBase,
      source: 'synth',
      ...(localClip?.clipName ? { clipName: localClip.clipName } : {}),
      status: 'blocked',
      reason: '浏览器音频上下文不可用或被拦截',
    });
    return false;
  }

  const spec = resolveSynthSpec(normalizedPack, cue, resolvedSlot, tactileStyle);
  try {
    if (ctx.state === 'suspended') await ctx.resume();
    scheduleSynthSpec(ctx, spec, volume, {
      fadeIn,
      fadeOut,
    });
    recordAudioTrace({
      ...traceBase,
      source: 'synth',
      ...(localClip?.clipName ? { clipName: localClip.clipName } : {}),
      status: localClip ? 'fallback_synth' : 'played',
      ...(localClip ? { reason: '本地音频播放受限，已回退合成音' } : {}),
    });
    return true;
  } catch {
    recordAudioTrace({
      ...traceBase,
      source: 'synth',
      ...(localClip?.clipName ? { clipName: localClip.clipName } : {}),
      status: 'blocked',
      reason: '浏览器音频上下文不可用或被拦截',
    });
    return false;
  }
}

/**
 * Synthesize a whisper-soft, restrained sci-fi spatial warp sweep (~1.1s total)
 * for observatory scene transitions. Node-safe and routed through the limiter chain.
 */
export async function playWarpSlipCue(
  opts?: { muted?: boolean; volume?: number },
): Promise<boolean> {
  const rawVolume = opts?.volume ?? 0.24;
  const volume = Number.isFinite(rawVolume) ? Math.max(0, Math.min(1, rawVolume)) : 0.24;
  const emitWarpTrace = (status: 'played' | 'muted' | 'blocked', reason?: string) => {
    recordAudioTrace({
      kind: 'warp',
      cue: 'warp_slip',
      cueLabel: '空间跃迁',
      resolvedSlot: 'warp_slip',
      resolvedSlotLabel: '舷窗空间跃迁',
      pack: 'observatory',
      source: 'warp_synth',
      volume,
      fadeIn: true,
      fadeOut: true,
      status,
      ...(reason ? { reason } : {}),
    });
  };

  if (opts?.muted) {
    emitWarpTrace('muted', '全局已静音');
    return false;
  }
  if (!volume) {
    emitWarpTrace('muted', '音量为 0');
    return false;
  }

  const ctx = getAudioContext();
  if (!ctx) {
    emitWarpTrace('blocked', '浏览器音频上下文不可用或被拦截');
    return false;
  }

  try {
    if (ctx.state === 'suspended') await ctx.resume();

    const start = ctx.currentTime + 0.005;
    const { input: master } = createAudioOutputChain(ctx, volume);

    // 1. Filtered airy pink/white noise whoosh (240Hz -> 1100Hz -> 380Hz over 0.95s)
    const sampleRate = ctx.sampleRate;
    const noiseLen = Math.max(1, Math.floor(sampleRate * 1.02));
    const noiseBuf = ctx.createBuffer(1, noiseLen, sampleRate);
    const ch = noiseBuf.getChannelData(0);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < noiseLen; i += 1) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.950 * b2 + white * 0.048;
      const pink = (b0 + b1 + b2 + white * 0.184) * 1.15;
      ch[i] = Math.max(-0.95, Math.min(0.95, pink * 0.72 + white * 0.28));
    }

    const noiseSrc = ctx.createBufferSource();
    noiseSrc.buffer = noiseBuf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.setValueAtTime(1.65, start);
    bp.frequency.setValueAtTime(240, start);
    bp.frequency.exponentialRampToValueAtTime(1100, start + 0.5);
    bp.frequency.exponentialRampToValueAtTime(380, start + 0.95);

    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.0001, start);
    noiseGain.gain.linearRampToValueAtTime(0.11, start + 0.22);
    noiseGain.gain.exponentialRampToValueAtTime(0.24, start + 0.5);
    noiseGain.gain.exponentialRampToValueAtTime(0.038, start + 0.78);
    noiseGain.gain.exponentialRampToValueAtTime(0.0001, start + 0.96);

    noiseSrc.connect(bp);
    bp.connect(noiseGain);
    noiseGain.connect(master);
    noiseSrc.start(start);
    noiseSrc.stop(start + 0.98);

    // 2. Deep warm sub-sine swell (68Hz -> 96Hz -> 58Hz, very quiet 0.07 gain)
    const subOsc = ctx.createOscillator();
    subOsc.type = 'sine';
    subOsc.frequency.setValueAtTime(68, start);
    subOsc.frequency.exponentialRampToValueAtTime(96, start + 0.52);
    subOsc.frequency.exponentialRampToValueAtTime(58, start + 1.02);

    const subGain = ctx.createGain();
    subGain.gain.setValueAtTime(0.0001, start);
    subGain.gain.linearRampToValueAtTime(0.07, start + 0.44);
    subGain.gain.setValueAtTime(0.07, start + 0.56);
    subGain.gain.exponentialRampToValueAtTime(0.0001, start + 1.04);

    subOsc.connect(subGain);
    subGain.connect(master);
    subOsc.start(start);
    subOsc.stop(start + 1.06);

    // 3. Delicate high crystalline orbital-lock harmonic chime at t + 0.62s (synced with COORD LOCKED)
    const pingVoices: ReadonlyArray<{ freq: number; peak: number; delay: number; decay: number }> = [
      { freq: 1046.5, peak: 0.064, delay: 0, decay: 0.52 },
      { freq: 1567.98, peak: 0.04, delay: 0.014, decay: 0.45 },
      { freq: 2093.0, peak: 0.018, delay: 0.028, decay: 0.36 },
    ];
    for (const voice of pingVoices) {
      const onset = start + 0.62 + voice.delay;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(voice.freq, onset);

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, onset);
      env.gain.exponentialRampToValueAtTime(voice.peak, onset + 0.008);
      env.gain.exponentialRampToValueAtTime(0.0001, onset + voice.decay);

      osc.connect(env);
      env.connect(master);
      osc.start(onset);
      osc.stop(onset + voice.decay + 0.02);
    }

    emitWarpTrace('played');
    return true;
  } catch {
    emitWarpTrace('blocked', '浏览器音频上下文不可用或被拦截');
    return false;
  }
}
