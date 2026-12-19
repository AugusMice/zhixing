import {
  AUDIO_PACKS,
  type AudioCue,
  type AudioPackId,
} from '../../engine/audio.ts';
import type { AlgorithmResolution } from './types.ts';

/**
 * 远星勘探里值得发声的交互节点。
 * 这里只做「事件 → 音效槽位」的纯映射，真正的 Web Audio 播放在视图层调用
 * `playAudioCue` 完成，方便在 node 环境下直接单测映射表。
 */
export type ExpeditionAudioEvent =
  | 'question_open'
  | 'card_play'
  | 'card_draw'
  | 'answer_correct'
  | 'answer_wrong'
  | 'frontier'
  | 'emergence'
  | 'ult'
  | 'cause_tagged'
  | 'run_finished';

const CUE_BY_EVENT: Record<ExpeditionAudioEvent, AudioCue> = {
  /** 新题弹出：抽题提示音 */
  question_open: 'next_question',
  /** 出牌（含 0 费即时释放）：出牌轻响 */
  card_play: 'next_question',
  /** 结束回合抽新牌 */
  card_draw: 'next_question',
  /** 答对 */
  answer_correct: 'correct',
  /** 答错 / 算式误差 */
  answer_wrong: 'error_lag',
  /** 突破前沿 +30% */
  frontier: 'combo_3',
  /** 错题旧档答对触发正向涌现 */
  emergence: 'emergent_revenge',
  /** 3 费限制算法大招 Cut-in */
  ult: 'ult_3cost',
  /** 5 项战损归因点选完成 */
  cause_tagged: 'cause_tagged',
  /** 航次通关 / 中断 */
  run_finished: 'session_complete',
};

/** 事件对应的音效槽位；未知事件直接抛错，便于早期暴露拼写问题。 */
export function cueForExpeditionEvent(event: ExpeditionAudioEvent): AudioCue {
  const cue = CUE_BY_EVENT[event];
  if (!cue) throw new Error(`未知勘探音效事件：${String(event)}`);
  return cue;
}

export interface ExpeditionAudioSettings {
  audioPack?: AudioPackId;
  muted?: boolean;
  audioFadeIn?: boolean;
  audioFadeOut?: boolean;
}

export interface ExpeditionAudioOptions {
  pack: AudioPackId;
  muted: boolean;
  fadeIn?: boolean;
  fadeOut?: boolean;
}

/**
 * 把用户设置收敛成 `playAudioCue` 需要的参数：
 * 静音优先，未知/缺省音效包回落到 quiet，保证勘探内始终遵守全局设置。
 */
export function expeditionAudioOptions(
  settings: ExpeditionAudioSettings | undefined | null,
): ExpeditionAudioOptions {
  const muted = settings?.muted === true;
  const rawPack = settings?.audioPack;
  const pack: AudioPackId =
    rawPack && AUDIO_PACKS.includes(rawPack) ? rawPack : 'quiet';
  return {
    pack,
    muted,
    ...(settings?.audioFadeIn ? { fadeIn: true } : {}),
    ...(settings?.audioFadeOut ? { fadeOut: true } : {}),
  };
}

/**
 * 一次答题结算可能要连续发声：命中 → 突破前沿 → 正向涌现 → 大招 Cut-in → 航次结束。
 * 返回按播放顺序排好的槽位列表，去重后交给视图层串行播放。
 */
export function cuesForResolution(
  resolution:
    | Pick<
        AlgorithmResolution,
        'correct' | 'isFrontier' | 'triggeredEmergence' | 'triggeredCutIn'
      >
    | null
    | undefined,
  options: { finished?: boolean } = {},
): AudioCue[] {
  const cues: AudioCue[] = [];
  const push = (cue: AudioCue) => {
    if (!cues.includes(cue)) cues.push(cue);
  };

  if (resolution) {
    push(
      cueForExpeditionEvent(
        resolution.correct ? 'answer_correct' : 'answer_wrong',
      ),
    );
    if (resolution.correct) {
      if (resolution.isFrontier) push(cueForExpeditionEvent('frontier'));
      if (resolution.triggeredEmergence) push(cueForExpeditionEvent('emergence'));
      if (resolution.triggeredCutIn) push(cueForExpeditionEvent('ult'));
    }
  }
  if (options.finished) push(cueForExpeditionEvent('run_finished'));
  return cues;
}

export interface ExpeditionFoleyLayer {
  kind: 'tone' | 'noise_sweep';
  wave?: OscillatorType;
  freqStart: number;
  freqEnd: number;
  duration: number;
  gain: number;
  delay?: number;
  filterFreq?: number;
}

export interface ExpeditionFoleySpec {
  id: 'card_play' | 'card_draw' | 'question_open';
  layers: ExpeditionFoleyLayer[];
}

const FOLEY_SPECS: Record<ExpeditionFoleySpec['id'], ExpeditionFoleySpec> = {
  /** 出牌：干脆的实体纸牌拍落瞬态 + 上扬谐波泛音 */
  card_play: {
    id: 'card_play',
    layers: [
      { kind: 'noise_sweep', freqStart: 2200, freqEnd: 680, duration: 0.085, gain: 0.075, filterFreq: 1800 },
      { kind: 'tone', wave: 'triangle', freqStart: 392, freqEnd: 587.33, duration: 0.14, gain: 0.08, delay: 0.015 },
    ],
  },
  /** 抽牌/弃牌换轮：柔和的纸张摩擦滑过包络 */
  card_draw: {
    id: 'card_draw',
    layers: [
      { kind: 'noise_sweep', freqStart: 920, freqEnd: 2900, duration: 0.12, gain: 0.055, filterFreq: 2100 },
      { kind: 'tone', wave: 'sine', freqStart: 523.25, freqEnd: 659.25, duration: 0.09, gain: 0.045, delay: 0.05 },
    ],
  },
  /** 新题弹出：黄铜星盘轻叩钟鸣（基频 + 高八度五度微泛音） */
  question_open: {
    id: 'question_open',
    layers: [
      { kind: 'tone', wave: 'sine', freqStart: 659.25, freqEnd: 659.25, duration: 0.24, gain: 0.075 },
      { kind: 'tone', wave: 'triangle', freqStart: 987.77, freqEnd: 982, duration: 0.3, gain: 0.04, delay: 0.018 },
    ],
  },
};

export function getExpeditionFoleySpec(
  event: ExpeditionAudioEvent,
  pack: AudioPackId = 'quiet',
): ExpeditionFoleySpec | null {
  if (!(event in FOLEY_SPECS)) return null;
  const base = FOLEY_SPECS[event as ExpeditionFoleySpec['id']];
  const gainMult = pack === 'tactical' ? 1.15 : pack === 'meme' ? 1.2 : 0.9;
  const pitchMult = pack === 'tactical' ? 1.14 : pack === 'meme' ? 1.08 : 1;
  return {
    id: base.id,
    layers: base.layers.map((layer) => ({
      ...layer,
      freqStart: Math.round(layer.freqStart * pitchMult),
      freqEnd: Math.round(layer.freqEnd * pitchMult),
      gain: Number((layer.gain * gainMult).toFixed(4)),
    })),
  };
}

/**
 * 为高频卡牌交互提供差异化物理拟音（card_play / card_draw / question_open）；
 * 严守全局静音与环境降级（SSR / 无 AudioContext 直接静默返回 false）。
 */
export async function playExpeditionFoley(
  event: ExpeditionAudioEvent,
  opts: ExpeditionAudioOptions,
): Promise<boolean> {
  if (opts.muted) return false;
  const spec = getExpeditionFoleySpec(event, opts.pack);
  if (!spec) return false;
  if (typeof window === 'undefined' || !window.AudioContext) return false;

  try {
    const context = new window.AudioContext();
    if (context.state === 'suspended') await context.resume();
    const start = context.currentTime;
    const master = context.createGain();
    master.gain.setValueAtTime(0.9, start);
    master.connect(context.destination);

    let maxEnd = 0.25;
    for (const layer of spec.layers) {
      const when = start + (layer.delay ?? 0);
      const end = when + layer.duration;
      maxEnd = Math.max(maxEnd, (layer.delay ?? 0) + layer.duration);

      const env = context.createGain();
      env.gain.setValueAtTime(0.0001, when);
      env.gain.exponentialRampToValueAtTime(Math.max(0.0002, layer.gain), when + 0.012);
      env.gain.exponentialRampToValueAtTime(0.0001, end);

      if (layer.kind === 'noise_sweep') {
        const bufferSize = Math.max(128, Math.floor(context.sampleRate * layer.duration));
        const buffer = context.createBuffer(1, bufferSize, context.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < bufferSize; i += 1) {
          data[i] = (Math.random() * 2 - 1) * (1 - i / bufferSize);
        }
        const source = context.createBufferSource();
        source.buffer = buffer;
        const filter = context.createBiquadFilter();
        filter.type = 'bandpass';
        filter.Q.setValueAtTime(1.8, when);
        filter.frequency.setValueAtTime(layer.freqStart, when);
        filter.frequency.exponentialRampToValueAtTime(Math.max(80, layer.freqEnd), end);
        source.connect(filter);
        filter.connect(env);
        env.connect(master);
        source.start(when);
        source.stop(end + 0.02);
      } else {
        const osc = context.createOscillator();
        osc.type = layer.wave ?? 'sine';
        osc.frequency.setValueAtTime(layer.freqStart, when);
        osc.frequency.exponentialRampToValueAtTime(Math.max(60, layer.freqEnd), end);
        osc.connect(env);
        env.connect(master);
        osc.start(when);
        osc.stop(end + 0.02);
      }
    }

    window.setTimeout(() => {
      void context.close().catch(() => undefined);
    }, (maxEnd + 0.08) * 1000);
    return true;
  } catch {
    return false;
  }
}
