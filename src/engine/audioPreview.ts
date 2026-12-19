import {
  applyFadeEnvelopeToGain,
  computeFadeEnvelope,
  createAudioOutputChain,
  decodeAndAnalyzeAudioClip,
  getCachedDecodedClip,
  getSharedAudioContext,
  playSynthCueControllable,
  stopActiveDirectClips,
  type CachedDecodedClip,
  type ExtendedAudioCue,
  type PlayAudioOptions,
  type SynthPlaybackHandle,
} from './audio.ts';
import type { AudioClipItem } from './audioStore.ts';

export type PreviewStatus = 'idle' | 'playing' | 'paused';

export interface PreviewPlaybackState {
  /** Control key currently owning the active player, e.g. 'clip:<id>', 'cue:<slot>', 'streak:<k>', 'slot:<slot>'. */
  key: string | null;
  /** Underlying clip id if playing a local mounted clip (enables syncing across cue & clip list). */
  clipId: string | null;
  /** Display name of the currently loaded local clip, if any. */
  clipName: string | null;
  /** Applied loudness equalization adjustment in dB (null for built-in synth). */
  gainDb: number | null;
  status: PreviewStatus;
  currentTime: number;
  duration: number;
  /** True for decoded local audio clips (supports pausing at offset & arbitrary seeking). */
  seekable: boolean;
}

export interface ClipProbeMeta {
  duration: number;
  gainDb: number;
}

type StateListener = (state: PreviewPlaybackState) => void;

const IDLE_STATE: PreviewPlaybackState = {
  key: null,
  clipId: null,
  clipName: null,
  gainDb: null,
  status: 'idle',
  currentTime: 0,
  duration: 0,
  seekable: false,
};

export interface PreviewPlayOptions {
  volume?: number;
  fadeIn?: boolean;
  fadeOut?: boolean;
}

interface ActiveBufferTrack {
  kind: 'buffer';
  key: string;
  clip: AudioClipItem;
  entry: CachedDecodedClip;
  volume: number;
  fadeIn: boolean;
  fadeOut: boolean;
  source: AudioBufferSourceNode | null;
  gainNode: GainNode | null;
  startedAtCtxTime: number;
  offsetSec: number;
}

interface ActiveHtmlTrack {
  kind: 'html';
  key: string;
  clip: AudioClipItem;
  volume: number;
  audio: HTMLAudioElement;
}

interface ActiveSynthTrack {
  kind: 'synth';
  key: string;
  cue: ExtendedAudioCue;
  opts: PlayAudioOptions;
  handle: SynthPlaybackHandle | null;
  startedAtPerfMs: number;
  duration: number;
}

type ActiveTrack = ActiveBufferTrack | ActiveHtmlTrack | ActiveSynthTrack;

/**
 * Single-active preview controller for AudioWorkshop:
 * - Mutual exclusion across all clips, slots, quick-audition cues, and streak buttons
 * - True play / pause / resume / arbitrary scrubbing via Web Audio AudioBufferSourceNode
 * - Identical RMS loudness unification + brickwall limiter as live drill playback
 * - Smooth rAF progress tracking for both local clips and built-in synthesized cues
 */
export class AudioPreviewController {
  private state: PreviewPlaybackState = { ...IDLE_STATE };
  private listeners = new Set<StateListener>();
  private track: ActiveTrack | null = null;
  private rafId: number | null = null;
  private playToken = 0;

  getState(): PreviewPlaybackState {
    return this.state;
  }

  subscribe(listener: StateListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(next: PreviewPlaybackState): void {
    this.state = next;
    for (const listener of this.listeners) {
      try {
        listener(next);
      } catch {
        // Isolate UI subscriber errors.
      }
    }
  }

  private cancelRaf(): void {
    if (this.rafId !== null && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(this.rafId);
    }
    this.rafId = null;
  }

  private scheduleTick(): void {
    this.cancelRaf();
    if (typeof requestAnimationFrame !== 'function') return;
    const tick = () => {
      this.rafId = null;
      const track = this.track;
      if (!track || this.state.status !== 'playing') return;

      if (track.kind === 'buffer') {
        const ctx = getSharedAudioContext();
        const duration = track.entry.buffer.duration;
        const current = ctx
          ? Math.max(0, Math.min(duration, ctx.currentTime - track.startedAtCtxTime))
          : track.offsetSec;
        track.offsetSec = current;
        this.emit({
          ...this.state,
          currentTime: current,
          duration,
        });
        if (current < duration - 0.005) {
          this.rafId = requestAnimationFrame(tick);
        }
        return;
      }

      if (track.kind === 'html') {
        const duration =
          Number.isFinite(track.audio.duration) && track.audio.duration > 0
            ? track.audio.duration
            : this.state.duration;
        const current = Math.max(0, Math.min(duration || track.audio.currentTime, track.audio.currentTime));
        this.emit({
          ...this.state,
          currentTime: current,
          duration,
        });
        if (!track.audio.paused && !track.audio.ended) {
          this.rafId = requestAnimationFrame(tick);
        }
        return;
      }

      if (track.kind === 'synth') {
        const elapsed = Math.max(0, (performance.now() - track.startedAtPerfMs) / 1000);
        if (elapsed >= track.duration) {
          this.track = null;
          this.emit({ ...IDLE_STATE });
          return;
        }
        this.emit({
          ...this.state,
          currentTime: elapsed,
          duration: track.duration,
        });
        this.rafId = requestAnimationFrame(tick);
      }
    };
    this.rafId = requestAnimationFrame(tick);
  }

  private teardownBufferNode(track: ActiveBufferTrack, fadeSec = 0.012): void {
    const source = track.source;
    const gainNode = track.gainNode;
    track.source = null;
    track.gainNode = null;
    if (!source) return;
    source.onended = null;
    const ctx = getSharedAudioContext();
    try {
      if (ctx && gainNode) {
        const t = ctx.currentTime;
        gainNode.gain.cancelScheduledValues(t);
        gainNode.gain.setValueAtTime(Math.max(0.0001, gainNode.gain.value), t);
        gainNode.gain.exponentialRampToValueAtTime(0.0001, t + fadeSec);
        source.stop(t + fadeSec + 0.005);
      } else {
        source.stop();
      }
    } catch {
      // Source already finished.
    }
  }

  private teardownCurrentTrack(): void {
    this.cancelRaf();
    const prev = this.track;
    this.track = null;
    if (!prev) return;
    if (prev.kind === 'buffer') {
      this.teardownBufferNode(prev, prev.fadeOut ? 0.12 : 0.012);
    } else if (prev.kind === 'html') {
      prev.audio.onended = null;
      prev.audio.pause();
      prev.audio.src = '';
    } else if (prev.kind === 'synth') {
      prev.handle?.stop();
      prev.handle = null;
    }
  }

  /** Stop playback cleanly. If `ifKey` is given, only stop when that key is active. */
  stop(ifKey?: string): void {
    if (ifKey && this.state.key !== ifKey) return;
    this.playToken += 1;
    this.teardownCurrentTrack();
    if (this.state.key !== null || this.state.status !== 'idle') {
      this.emit({ ...IDLE_STATE });
    }
  }

  /** Stop playback if a specific clip id is currently loaded (e.g. when deleting a clip). */
  stopIfClipId(clipId: string): void {
    if (this.state.clipId === clipId) {
      this.stop();
    }
  }

  /** Pause the currently playing track while keeping its exact offset for resume. */
  pause(): void {
    const track = this.track;
    if (!track || this.state.status !== 'playing') return;
    this.cancelRaf();

    if (track.kind === 'buffer') {
      const ctx = getSharedAudioContext();
      const duration = track.entry.buffer.duration;
      const offset = ctx
        ? Math.max(0, Math.min(duration, ctx.currentTime - track.startedAtCtxTime))
        : track.offsetSec;
      track.offsetSec = offset;
      this.teardownBufferNode(track, track.fadeOut ? 0.12 : 0.012);
      this.emit({
        ...this.state,
        status: 'paused',
        currentTime: offset,
        duration,
      });
      return;
    }

    if (track.kind === 'html') {
      track.audio.pause();
      this.emit({
        ...this.state,
        status: 'paused',
        currentTime: track.audio.currentTime,
      });
      return;
    }

    if (track.kind === 'synth') {
      track.handle?.stop();
      track.handle = null;
      this.track = null;
      this.emit({ ...IDLE_STATE });
    }
  }

  private startBufferFromOffset(track: ActiveBufferTrack, offsetSec: number, token: number): boolean {
    const ctx = getSharedAudioContext();
    if (!ctx) return false;
    const duration = track.entry.buffer.duration;
    const clampedOffset = Math.max(0, Math.min(Math.max(0, duration - 0.005), offsetSec));
    const source = ctx.createBufferSource();
    source.buffer = track.entry.buffer;
    const effectiveGain = Math.max(0, Math.min(1, track.volume)) * track.entry.loudness.normalizeGain;
    const { input } = createAudioOutputChain(ctx, effectiveGain);
    const remainingSec = Math.max(0, duration - clampedOffset);
    const envelope = computeFadeEnvelope(duration, {
      fadeIn: track.fadeIn,
      fadeOut: track.fadeOut,
      startOffsetSec: clampedOffset,
    });
    applyFadeEnvelopeToGain(input.gain, ctx.currentTime, effectiveGain, remainingSec, envelope);
    source.connect(input);

    track.source = source;
    track.gainNode = input;
    track.offsetSec = clampedOffset;
    track.startedAtCtxTime = ctx.currentTime - clampedOffset;

    source.onended = () => {
      if (this.playToken !== token || this.track !== track) return;
      this.cancelRaf();
      track.source = null;
      track.gainNode = null;
      track.offsetSec = 0;
      this.track = null;
      this.emit({ ...IDLE_STATE });
    };

    source.start(ctx.currentTime, clampedOffset);
    this.emit({
      key: track.key,
      clipId: track.clip.id,
      clipName: track.clip.name,
      gainDb: track.entry.loudness.gainDb,
      status: 'playing',
      currentTime: clampedOffset,
      duration,
      seekable: true,
    });
    this.scheduleTick();
    return true;
  }

  /** Play a local audio clip from the start (used by re-roll or fresh play). */
  async playClip(
    key: string,
    clip: AudioClipItem,
    volumeOrOpts: number | PreviewPlayOptions = 0.74,
    startOffsetSec = 0,
  ): Promise<boolean> {
    const rawVolume = typeof volumeOrOpts === 'number' ? volumeOrOpts : volumeOrOpts.volume ?? 0.74;
    const fadeIn = typeof volumeOrOpts === 'object' ? volumeOrOpts.fadeIn === true : false;
    const fadeOut = typeof volumeOrOpts === 'object' ? volumeOrOpts.fadeOut === true : false;
    const clampedVol = Math.max(0, Math.min(1, rawVolume));
    if (!clampedVol) return false;

    const token = ++this.playToken;
    stopActiveDirectClips(fadeOut ? 0.14 : 0.02);
    this.teardownCurrentTrack();

    const ctx = getSharedAudioContext();
    if (ctx) {
      try {
        if (ctx.state === 'suspended') await ctx.resume();
        const entry = await decodeAndAnalyzeAudioClip(clip.dataUrl);
        if (this.playToken !== token) return false;
        if (entry) {
          const track: ActiveBufferTrack = {
            kind: 'buffer',
            key,
            clip,
            entry,
            volume: clampedVol,
            fadeIn,
            fadeOut,
            source: null,
            gainNode: null,
            startedAtCtxTime: 0,
            offsetSec: startOffsetSec,
          };
          this.track = track;
          return this.startBufferFromOffset(track, startOffsetSec, token);
        }
      } catch {
        // Fall through to HTMLAudioElement fallback.
      }
    }

    if (typeof Audio !== 'undefined') {
      try {
        const audio = new Audio(clip.dataUrl);
        audio.volume = clampedVol;
        const track: ActiveHtmlTrack = {
          kind: 'html',
          key,
          clip,
          volume: clampedVol,
          audio,
        };
        this.track = track;
        audio.onended = () => {
          if (this.playToken !== token || this.track !== track) return;
          this.cancelRaf();
          this.track = null;
          this.emit({ ...IDLE_STATE });
        };
        if (startOffsetSec > 0) {
          audio.currentTime = startOffsetSec;
        }
        await audio.play();
        if (this.playToken !== token) {
          audio.pause();
          return false;
        }
        const duration =
          Number.isFinite(audio.duration) && audio.duration > 0
            ? audio.duration
            : clip.durationSec ?? 0;
        this.emit({
          key,
          clipId: clip.id,
          clipName: clip.name,
          gainDb: null,
          status: 'playing',
          currentTime: audio.currentTime,
          duration,
          seekable: true,
        });
        this.scheduleTick();
        return true;
      } catch {
        this.track = null;
        return false;
      }
    }

    return false;
  }

  /**
   * Toggle play/pause for a local clip control key:
   * - Playing same key -> pause in place
   * - Paused same key (same clip) -> resume from exact offset
   * - Idle or different key -> start cleanly from 0
   */
  async toggleClip(
    key: string,
    clip: AudioClipItem,
    volumeOrOpts: number | PreviewPlayOptions = 0.74,
  ): Promise<boolean> {
    const fadeIn = typeof volumeOrOpts === 'object' ? volumeOrOpts.fadeIn === true : false;
    const fadeOut = typeof volumeOrOpts === 'object' ? volumeOrOpts.fadeOut === true : false;

    if (this.state.key === key && this.state.status === 'playing') {
      this.pause();
      return true;
    }

    if (
      this.state.key === key &&
      this.state.status === 'paused' &&
      this.track &&
      this.track.key === key &&
      this.track.kind !== 'synth' &&
      this.track.clip.id === clip.id
    ) {
      const token = ++this.playToken;
      if (this.track.kind === 'buffer') {
        this.track.fadeIn = fadeIn;
        this.track.fadeOut = fadeOut;
        const ctx = getSharedAudioContext();
        if (ctx && ctx.state === 'suspended') {
          try {
            await ctx.resume();
          } catch {
            return false;
          }
        }
        if (this.playToken !== token || !this.track || this.track.kind !== 'buffer') return false;
        return this.startBufferFromOffset(this.track, this.track.offsetSec, token);
      }
      if (this.track.kind === 'html') {
        try {
          await this.track.audio.play();
          if (this.playToken !== token || !this.track || this.track.kind !== 'html') return false;
          this.emit({
            ...this.state,
            status: 'playing',
          });
          this.scheduleTick();
          return true;
        } catch {
          return false;
        }
      }
    }

    return this.playClip(key, clip, volumeOrOpts, 0);
  }

  /** Play or stop a built-in Web Audio synthesized cue with live progress tracking. */
  async toggleSynth(
    key: string,
    cue: ExtendedAudioCue,
    opts: PlayAudioOptions = {},
  ): Promise<boolean> {
    if (this.state.key === key && this.state.status === 'playing') {
      this.stop(key);
      return true;
    }

    const token = ++this.playToken;
    stopActiveDirectClips(0.02);
    this.teardownCurrentTrack();

    const handle = await playSynthCueControllable(cue, opts);
    if (this.playToken !== token) {
      handle?.stop();
      return false;
    }
    if (!handle) return false;

    const track: ActiveSynthTrack = {
      kind: 'synth',
      key,
      cue,
      opts,
      handle,
      startedAtPerfMs: typeof performance !== 'undefined' ? performance.now() : Date.now(),
      duration: handle.duration,
    };
    this.track = track;
    this.emit({
      key,
      clipId: null,
      clipName: null,
      gainDb: null,
      status: 'playing',
      currentTime: 0,
      duration: handle.duration,
      seekable: false,
    });
    this.scheduleTick();
    return true;
  }

  /**
   * Seek to a target timestamp (seconds) on a clip control:
   * - If currently playing that key, jumps seamlessly and keeps playing.
   * - If paused on that key, moves the playhead immediately while staying paused.
   * - If seeking an inactive clip (and clip is provided), loads it paused at targetSec.
   */
  async seekClip(
    key: string,
    targetSec: number,
    clip?: AudioClipItem,
    volumeOrOpts: number | PreviewPlayOptions = 0.74,
  ): Promise<void> {
    if (!Number.isFinite(targetSec)) return;
    const rawVolume = typeof volumeOrOpts === 'number' ? volumeOrOpts : volumeOrOpts.volume ?? 0.74;
    const fadeIn = typeof volumeOrOpts === 'object' ? volumeOrOpts.fadeIn === true : false;
    const fadeOut = typeof volumeOrOpts === 'object' ? volumeOrOpts.fadeOut === true : false;
    const safeTarget = Math.max(0, targetSec);

    if (this.track && this.track.key === key && this.track.kind === 'buffer') {
      this.track.fadeIn = fadeIn;
      this.track.fadeOut = fadeOut;
      const duration = this.track.entry.buffer.duration;
      const clamped = Math.max(0, Math.min(duration, safeTarget));
      const wasPlaying = this.state.status === 'playing';
      const token = ++this.playToken;
      this.cancelRaf();
      this.teardownBufferNode(this.track, 0.008);
      this.track.offsetSec = clamped;

      if (wasPlaying) {
        if (clamped >= duration - 0.01) {
          this.track = null;
          this.emit({ ...IDLE_STATE });
          return;
        }
        this.startBufferFromOffset(this.track, clamped, token);
      } else {
        this.emit({
          ...this.state,
          status: 'paused',
          currentTime: clamped,
          duration,
        });
      }
      return;
    }

    if (this.track && this.track.key === key && this.track.kind === 'html') {
      const duration =
        Number.isFinite(this.track.audio.duration) && this.track.audio.duration > 0
          ? this.track.audio.duration
          : this.state.duration;
      const clamped = duration > 0 ? Math.max(0, Math.min(duration, safeTarget)) : safeTarget;
      this.track.audio.currentTime = clamped;
      this.emit({
        ...this.state,
        currentTime: clamped,
        duration,
      });
      return;
    }

    // Seeking an inactive clip: decode and arm it paused at the chosen timestamp.
    if (!clip) return;
    const token = ++this.playToken;
    this.teardownCurrentTrack();
    const entry = await decodeAndAnalyzeAudioClip(clip.dataUrl);
    if (this.playToken !== token || !entry) return;
    const duration = entry.buffer.duration;
    const clamped = Math.max(0, Math.min(duration, safeTarget));
    this.track = {
      kind: 'buffer',
      key,
      clip,
      entry,
      volume: Math.max(0, Math.min(1, rawVolume)),
      fadeIn,
      fadeOut,
      source: null,
      gainNode: null,
      startedAtCtxTime: 0,
      offsetSec: clamped,
    };
    this.emit({
      key,
      clipId: clip.id,
      clipName: clip.name,
      gainDb: entry.loudness.gainDb,
      status: 'paused',
      currentTime: clamped,
      duration,
      seekable: true,
    });
  }

  /** Probe duration and loudness adjustment for a local clip via the shared decode cache. */
  async probeClipMeta(dataUrl: string): Promise<ClipProbeMeta | null> {
    const cached = getCachedDecodedClip(dataUrl);
    if (cached) {
      return {
        duration: cached.buffer.duration,
        gainDb: cached.loudness.gainDb,
      };
    }
    const decoded = await decodeAndAnalyzeAudioClip(dataUrl);
    if (!decoded) return null;
    return {
      duration: decoded.buffer.duration,
      gainDb: decoded.loudness.gainDb,
    };
  }

  dispose(): void {
    this.stop();
    this.listeners.clear();
  }
}
