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
}

export interface ExpeditionAudioOptions {
  pack: AudioPackId;
  muted: boolean;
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
  return { pack, muted };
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
