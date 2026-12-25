import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ALL_AUDIO_CUES,
  AUDIO_CUES,
  AUDIO_CUE_META,
  AUDIO_PACK_META,
  STREAK_CUES,
  TACTILE_STYLES,
  TACTILE_STYLE_META,
  exportAudioPackJsonV2,
  formatAudioTime,
  getSlotSynthDuration,
  importAudioPackJson,
  normalizeAudioPack,
  type AudioPackId,
  type CanonicalAudioPackId,
  type ExtendedAudioCue,
  type TactileStyleId,
} from '../engine/audio';
import {
  AudioPreviewController,
  type ClipProbeMeta,
  type PreviewPlaybackState,
} from '../engine/audioPreview';
import {
  MAX_CLIPS_PER_SLOT,
  MAX_CLIP_DATA_URL_LENGTH,
  addClip,
  clearPack,
  clearSlot,
  countClipsForPack,
  getAllClipsForPack,
  hydrateAudioStore,
  pickRandomClipNoRepeat,
  removeClip,
  subscribeAudioStore,
  type AudioClipItem,
} from '../engine/audioStore';
import '../styles-audio.css';

export interface AudioWorkshopProps {
  audioPack: AudioPackId;
  tactileStyle: TactileStyleId;
  muted: boolean;
  fadeIn: boolean;
  fadeOut: boolean;
  onChangePack: (pack: AudioPackId) => void;
  onChangeTactileStyle: (style: TactileStyleId) => void;
  onChangeMuted: (muted: boolean) => void;
  onChangeFadeIn: (fadeIn: boolean) => void;
  onChangeFadeOut: (fadeOut: boolean) => void;
  onToast?: (message: string) => void;
  focusSlot?: string;
  focusNonce?: number;
}

const AUDIO_PACKS_GUIDE_URL =
  'https://github.com/AugusMice/zhixing/blob/main/docs/audio-packs-guide.md';

const PACK_GROUPS: ReadonlyArray<{
  key: string;
  label: string;
  packs: readonly CanonicalAudioPackId[];
}> = [
  { key: 'focus', label: '专注', packs: ['quiet', 'tactical'] },
  { key: 'tactile', label: '手感组', packs: ['tactile'] },
  { key: 'meme', label: '抽象区', packs: ['meme_cn', 'meme_global'] },
  { key: 'custom', label: '自由自定义', packs: ['custom'] },
];

const PACK_LABEL_OVERRIDE: Partial<Record<CanonicalAudioPackId, string>> = {
  meme_cn: '中文网梗',
  meme_global: '外国网梗',
};

function getPackButtonLabel(packId: CanonicalAudioPackId): string {
  return PACK_LABEL_OVERRIDE[packId] ?? AUDIO_PACK_META[packId].label;
}

const STREAK_AUDITION_ITEMS: ReadonlyArray<{
  key: string;
  label: string;
  slot: ExtendedAudioCue;
  streak?: number;
  difficulty?: number;
  isAce?: boolean;
}> = [
  { key: 's1', label: '1 杀', slot: 'streak_1', streak: 1 },
  { key: 's2', label: '2 杀', slot: 'streak_2', streak: 2 },
  { key: 's3', label: '3 杀', slot: 'streak_3', streak: 3 },
  { key: 's4', label: '4 杀', slot: 'streak_4', streak: 4 },
  { key: 's5', label: '5 杀 ACE', slot: 'streak_5', streak: 5, isAce: true },
  { key: 'hs', label: '难题爆头', slot: 'headshot', difficulty: 4 },
];

const EXT_MIME: Record<string, string> = {
  mp3: 'audio/mpeg',
  wav: 'audio/wav',
  ogg: 'audio/ogg',
  m4a: 'audio/mp4',
  webm: 'audio/webm',
  flac: 'audio/flac',
};

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(kb >= 100 ? 0 : 1)} KB`;
  return `${(kb / 1024).toFixed(2)} MB`;
}

function formatGainDb(gainDb: number | null | undefined): string | null {
  if (typeof gainDb !== 'number' || !Number.isFinite(gainDb)) return null;
  if (Math.abs(gainDb) < 0.4) return '均衡 0 dB';
  return `均衡 ${gainDb > 0 ? '+' : ''}${gainDb.toFixed(1)} dB`;
}

function PlayIcon() {
  return (
    <svg className="audio-ws__icon" viewBox="0 0 12 12" width="11" height="11" aria-hidden="true">
      <path d="M3 2.1v7.8c0 .5.55.8.98.54l6.35-3.9a.63.63 0 0 0 0-1.08L3.98 1.56A.63.63 0 0 0 3 2.1Z" fill="currentColor" />
    </svg>
  );
}

function PauseIcon() {
  return (
    <svg className="audio-ws__icon" viewBox="0 0 12 12" width="11" height="11" aria-hidden="true">
      <rect x="2.5" y="2" width="2.5" height="8" rx="0.8" fill="currentColor" />
      <rect x="7" y="2" width="2.5" height="8" rx="0.8" fill="currentColor" />
    </svg>
  );
}

function RerollIcon() {
  return (
    <svg className="audio-ws__icon" viewBox="0 0 14 14" width="11" height="11" aria-hidden="true">
      <path
        d="M11.4 7a4.4 4.4 0 1 1-1.2-3.03M11.4 2.6v2.1H9.3"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function readFileAsAudioDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error(`无法读取文件：${file.name}`));
    reader.onload = () => {
      if (typeof reader.result !== 'string') {
        reject(new Error(`文件格式无效：${file.name}`));
        return;
      }
      let dataUrl = reader.result;
      if (!dataUrl.startsWith('data:audio/')) {
        const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
        const mime = EXT_MIME[ext];
        const comma = dataUrl.indexOf(',');
        if (mime && comma > 0) {
          dataUrl = `data:${mime};base64,${dataUrl.slice(comma + 1)}`;
        } else {
          reject(new Error(`不支持的音频类型：${file.name}`));
          return;
        }
      }
      if (dataUrl.length > MAX_CLIP_DATA_URL_LENGTH) {
        reject(new Error(`${file.name} 过大（单条音频须 ≤ 1.5 MB）`));
        return;
      }
      resolve(dataUrl);
    };
    reader.readAsDataURL(file);
  });
}

export function AudioWorkshop({
  audioPack,
  tactileStyle,
  muted,
  fadeIn,
  fadeOut,
  onChangePack,
  onChangeTactileStyle,
  onChangeMuted,
  onChangeFadeIn,
  onChangeFadeOut,
  onToast,
  focusSlot,
  focusNonce,
}: AudioWorkshopProps) {
  const activePack = normalizeAudioPack(audioPack);
  const [storeRev, setStoreRev] = useState(0);
  const [poolOpen, setPoolOpen] = useState(false);
  const [expandedSlots, setExpandedSlots] = useState<Set<ExtendedAudioCue>>(() => new Set());
  const [highlightedSlot, setHighlightedSlot] = useState<ExtendedAudioCue | null>(null);
  const [dragSlot, setDragSlot] = useState<ExtendedAudioCue | null>(null);
  const [clipMetaMap, setClipMetaMap] = useState<Record<string, ClipProbeMeta>>({});
  const [switchingPack, setSwitchingPack] = useState<CanonicalAudioPackId | null>(null);
  const [switchingStyle, setSwitchingStyle] = useState<TactileStyleId | null>(null);

  const rootRef = useRef<HTMLDivElement>(null);
  const scrollTimerRef = useRef<number | null>(null);
  const highlightTimerRef = useRef<number | null>(null);
  const switchPackTimerRef = useRef<number | null>(null);
  const switchStyleTimerRef = useRef<number | null>(null);

  const previewRef = useRef<AudioPreviewController | null>(null);
  if (!previewRef.current) {
    previewRef.current = new AudioPreviewController();
  }
  const [playback, setPlayback] = useState<PreviewPlaybackState>(() =>
    previewRef.current!.getState(),
  );

  // Remembers which random clip is bound to a paused slot/cue control so Play resumes cleanly.
  const controlClipRef = useRef<Record<string, AudioClipItem>>({});
  const uploadSlotRef = useRef<ExtendedAudioCue | null>(null);
  const audioInputRef = useRef<HTMLInputElement>(null);
  const packInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    return () => {
      if (scrollTimerRef.current !== null) window.clearTimeout(scrollTimerRef.current);
      if (highlightTimerRef.current !== null) window.clearTimeout(highlightTimerRef.current);
      if (switchPackTimerRef.current !== null) window.clearTimeout(switchPackTimerRef.current);
      if (switchStyleTimerRef.current !== null) window.clearTimeout(switchStyleTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!focusSlot) return;
    if (!(ALL_AUDIO_CUES as readonly string[]).includes(focusSlot)) return;

    const slot = focusSlot as ExtendedAudioCue;
    const isStreak = (STREAK_CUES as readonly string[]).includes(slot);

    if (isStreak) {
      setPoolOpen(true);
      setExpandedSlots((prev) => {
        if (prev.has(slot)) return prev;
        const next = new Set(prev);
        next.add(slot);
        return next;
      });
    }

    setHighlightedSlot(slot);

    if (scrollTimerRef.current !== null) {
      window.clearTimeout(scrollTimerRef.current);
      scrollTimerRef.current = null;
    }
    if (highlightTimerRef.current !== null) {
      window.clearTimeout(highlightTimerRef.current);
      highlightTimerRef.current = null;
    }

    scrollTimerRef.current = window.setTimeout(() => {
      const safe = slot.replace(/["\\]/g, '\\$&');
      const target = rootRef.current?.querySelector<HTMLElement>(`[data-audio-slot="${safe}"]`);
      target?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 90);

    highlightTimerRef.current = window.setTimeout(() => {
      setHighlightedSlot(null);
    }, 2400);
  }, [focusSlot, focusNonce]);

  const notify = useCallback(
    (msg: string) => {
      onToast?.(msg);
    },
    [onToast],
  );

  useEffect(() => {
    void hydrateAudioStore();
    return subscribeAudioStore(() => setStoreRev((n) => n + 1));
  }, []);

  useEffect(() => {
    const controller = previewRef.current!;
    const unsub = controller.subscribe(setPlayback);
    return () => {
      unsub();
      controller.dispose();
    };
  }, []);

  // Stop any active audition when switching acoustic partition so stale clips never linger.
  useEffect(() => {
    previewRef.current?.stop();
    controlClipRef.current = {};
  }, [activePack]);

  const packSlots = useMemo<Record<string, AudioClipItem[]>>(() => {
    void storeRev;
    return getAllClipsForPack(activePack);
  }, [activePack, storeRev]);

  const totalPackClips = useMemo(() => {
    void storeRev;
    return countClipsForPack(activePack);
  }, [activePack, storeRev]);

  const populatedSlots = useMemo(
    () => ALL_AUDIO_CUES.filter((slot) => (packSlots[slot]?.length ?? 0) > 0),
    [packSlots],
  );

  // Lazily probe duration & loudness dB for clips in expanded slots (and first clip of populated cues).
  useEffect(() => {
    let cancelled = false;
    const controller = previewRef.current;
    if (!controller) return;

    const toProbe: AudioClipItem[] = [];
    const seen = new Set<string>();
    const enqueue = (clip: AudioClipItem | undefined) => {
      if (!clip || seen.has(clip.id) || clipMetaMap[clip.id]) return;
      seen.add(clip.id);
      toProbe.push(clip);
    };

    if (poolOpen) {
      for (const slot of expandedSlots) {
        const clips = packSlots[slot];
        if (!clips) continue;
        for (const clip of clips) enqueue(clip);
      }
    }
    // Also probe the first clip of populated slots with 1 clip so single-clip cues show exact length immediately.
    for (const slot of ALL_AUDIO_CUES) {
      const clips = packSlots[slot];
      if (clips && clips.length === 1) enqueue(clips[0]);
    }

    if (toProbe.length === 0) return;

    void (async () => {
      for (const clip of toProbe) {
        if (cancelled) return;
        const meta = await controller.probeClipMeta(clip.dataUrl);
        if (cancelled || !meta) continue;
        setClipMetaMap((prev) => (prev[clip.id] ? prev : { ...prev, [clip.id]: meta }));
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [clipMetaMap, expandedSlots, packSlots, poolOpen]);

  const toggleSlotExpanded = (slot: ExtendedAudioCue) => {
    setExpandedSlots((prev) => {
      const next = new Set(prev);
      if (next.has(slot)) next.delete(slot);
      else next.add(slot);
      return next;
    });
  };

  const allPopulatedExpanded =
    populatedSlots.length > 0 && populatedSlots.every((slot) => expandedSlots.has(slot));

  const handleToggleExpandAll = () => {
    if (allPopulatedExpanded) {
      setExpandedSlots(new Set());
    } else {
      setExpandedSlots(new Set(populatedSlots));
    }
  };

  const resolveClipsForSlot = useCallback(
    (slot: ExtendedAudioCue): AudioClipItem[] => {
      const direct = packSlots[slot];
      if (direct && direct.length > 0) return direct;
      if (slot === 'headshot' || slot.startsWith('streak_')) {
        const fallback = packSlots.correct;
        if (fallback && fallback.length > 0) return fallback;
      }
      return [];
    },
    [packSlots],
  );

  const pickClipForSlot = useCallback(
    (slot: ExtendedAudioCue): AudioClipItem | null => {
      const direct = pickRandomClipNoRepeat(activePack, slot);
      if (direct) return direct;
      if (slot === 'headshot' || slot.startsWith('streak_')) {
        return pickRandomClipNoRepeat(activePack, 'correct');
      }
      return null;
    },
    [activePack],
  );

  const handleToggleSlotControl = useCallback(
    (
      controlKey: string,
      slot: ExtendedAudioCue,
      opts?: { packOverride?: CanonicalAudioPackId; styleOverride?: TactileStyleId; streak?: number; difficulty?: number },
    ) => {
      const controller = previewRef.current!;
      const packForPlay = opts?.packOverride ?? activePack;
      const styleForPlay = opts?.styleOverride ?? tactileStyle;
      const availableClips = resolveClipsForSlot(slot);

      // Pause immediately if this control is currently playing.
      if (playback.key === controlKey && playback.status === 'playing') {
        controller.pause();
        return;
      }

      // Resume paused local clip in place.
      if (playback.key === controlKey && playback.status === 'paused') {
        const bound = controlClipRef.current[controlKey];
        if (bound && availableClips.some((c) => c.id === bound.id)) {
          void controller.toggleClip(controlKey, bound, { volume: 0.74, fadeIn, fadeOut });
          return;
        }
      }

      // Fresh trigger: prefer local mounted clips (no-repeat random), fallback to built-in synth.
      if (availableClips.length > 0) {
        const chosen = pickClipForSlot(slot) ?? availableClips[0];
        controlClipRef.current[controlKey] = chosen;
        void controller.playClip(controlKey, chosen, { volume: 0.74, fadeIn, fadeOut }, 0);
        return;
      }

      delete controlClipRef.current[controlKey];
      const baseCue: ExtendedAudioCue =
        slot === 'headshot' || slot.startsWith('streak_') ? 'correct' : slot;
      void controller.toggleSynth(controlKey, baseCue, {
        pack: packForPlay,
        tactileStyle: styleForPlay,
        streak: opts?.streak,
        difficulty: opts?.difficulty,
        slotOverride: opts?.streak || opts?.difficulty ? undefined : slot,
        volume: 0.74,
        fadeIn,
        fadeOut,
      });
    },
    [activePack, fadeIn, fadeOut, pickClipForSlot, playback.key, playback.status, resolveClipsForSlot, tactileStyle],
  );

  const handleRerollSlotControl = useCallback(
    (controlKey: string, slot: ExtendedAudioCue) => {
      const controller = previewRef.current!;
      const chosen = pickClipForSlot(slot);
      if (!chosen) return;
      controlClipRef.current[controlKey] = chosen;
      void controller.playClip(controlKey, chosen, { volume: 0.74, fadeIn, fadeOut }, 0);
    },
    [fadeIn, fadeOut, pickClipForSlot],
  );

  const handleSeekControl = useCallback(
    (controlKey: string, ratio: number, clip?: AudioClipItem, knownDuration?: number) => {
      const controller = previewRef.current!;
      const clampedRatio = Math.max(0, Math.min(1, ratio));
      const isCurrent = playback.key === controlKey;
      const duration = isCurrent && playback.duration > 0
        ? playback.duration
        : knownDuration && knownDuration > 0
          ? knownDuration
          : clip
            ? clipMetaMap[clip.id]?.duration ?? clip.durationSec ?? 0
            : 0;
      if (duration <= 0) return;
      const targetSec = clampedRatio * duration;
      const resolvedClip = clip ?? controlClipRef.current[controlKey];
      if (!resolvedClip) return;
      controlClipRef.current[controlKey] = resolvedClip;
      void controller.seekClip(controlKey, targetSec, resolvedClip, { volume: 0.74, fadeIn, fadeOut });
    },
    [clipMetaMap, fadeIn, fadeOut, playback.duration, playback.key],
  );

  const handleFilesForSlot = async (slot: ExtendedAudioCue, files: FileList | File[] | null) => {
    if (!files || files.length === 0) return;
    const list = Array.from(files);
    const existing = packSlots[slot]?.length ?? 0;
    let added = 0;
    let lastError = '';
    for (const file of list) {
      if (existing + added >= MAX_CLIPS_PER_SLOT) {
        lastError = `单槽最多挂载 ${MAX_CLIPS_PER_SLOT} 条音频`;
        break;
      }
      try {
        const dataUrl = await readFileAsAudioDataUrl(file);
        await addClip(activePack, slot, {
          name: file.name,
          dataUrl,
          sizeBytes: file.size,
        });
        added += 1;
      } catch (err) {
        lastError = err instanceof Error ? err.message : `导入失败：${file.name}`;
      }
    }
    if (added > 0) {
      setExpandedSlots((prev) => new Set(prev).add(slot));
      notify(`已为「${AUDIO_CUE_META[slot].label}」挂载 ${added} 条音频${lastError ? `（${lastError}）` : ''}`);
    } else if (lastError) {
      notify(lastError);
    }
  };

  const handleExportPack = () => {
    const json = exportAudioPackJsonV2(activePack, tactileStyle);
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `知星音效-${activePack}.zxpack.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    notify(`已导出「${getPackButtonLabel(activePack)}」分区（${totalPackClips} 条本地音频）`);
  };

  const handleImportPackFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = importAudioPackJson(text);
      previewRef.current?.stop();
      if (parsed.version === 2) {
        const clipCount = Object.values(parsed.slots).reduce((acc, arr) => acc + (arr?.length ?? 0), 0);
        const importedPack = normalizeAudioPack(parsed.pack);
        onChangePack(parsed.pack);
        if (parsed.pack === 'tactile' && parsed.tactileStyle) {
          onChangeTactileStyle(parsed.tactileStyle);
        }
        setPoolOpen(true);
        const firstPopulated = ALL_AUDIO_CUES.find((s) => (parsed.slots[s]?.length ?? 0) > 0);
        if (firstPopulated) {
          setExpandedSlots(new Set([firstPopulated]));
        }
        notify(`已导入 v2 音效包：${getPackButtonLabel(importedPack)}（${clipCount} 条）`);
      } else {
        const count = Object.keys(parsed.customCues).length;
        onChangePack('custom');
        notify(`已导入 v1 兼容音效包（${count} 个槽位）`);
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : '音效包导入失败');
    }
  };

  /** Reusable sleek progress bar + time strip used by cues, streak keys, slots, and clips. */
  const renderScrubber = (opts: {
    ariaLabel: string;
    currentSec: number;
    durationSec: number;
    seekable: boolean;
    active: boolean;
    onSeek?: (ratio: number) => void;
    compact?: boolean;
  }) => {
    const pct =
      opts.durationSec > 0
        ? Math.max(0, Math.min(100, (opts.currentSec / opts.durationSec) * 100))
        : 0;
    const rangeVal = Math.round(pct * 10);
    const totalLabel =
      opts.durationSec > 0 ? formatAudioTime(opts.durationSec, opts.durationSec) : '--';
    const curLabel =
      opts.active || opts.currentSec > 0
        ? formatAudioTime(opts.currentSec, opts.durationSec > 0 ? opts.durationSec : opts.currentSec)
        : opts.durationSec > 0
          ? formatAudioTime(0, opts.durationSec)
          : '0.0s';

    return (
      <div className={`audio-ws__scrub${opts.compact ? ' is-compact' : ''}${opts.active ? ' is-active' : ''}`}>
        <div
          className="audio-ws__track-wrap"
          style={{ '--aw-pct': `${pct}%` } as React.CSSProperties}
        >
          <div className="audio-ws__track-rail" aria-hidden="true">
            <div className="audio-ws__track-fill" />
          </div>
          <input
            type="range"
            className="audio-ws__range"
            min={0}
            max={1000}
            step={1}
            value={rangeVal}
            disabled={!opts.seekable || opts.durationSec <= 0}
            aria-label={opts.ariaLabel}
            aria-valuemin={0}
            aria-valuemax={opts.durationSec > 0 ? Number(opts.durationSec.toFixed(2)) : 0}
            aria-valuenow={Number(opts.currentSec.toFixed(2))}
            aria-valuetext={`${curLabel} / ${totalLabel}`}
            onClick={(e) => e.stopPropagation()}
            onChange={(e) => {
              const nextRatio = Number(e.target.value) / 1000;
              opts.onSeek?.(nextRatio);
            }}
          />
        </div>
        <span className="audio-ws__time">
          {curLabel}
          <i>/</i>
          {totalLabel}
        </span>
      </div>
    );
  };

  const renderSlotRow = (slot: ExtendedAudioCue) => {
    const meta = AUDIO_CUE_META[slot];
    const clips = packSlots[slot] ?? [];
    const effectiveClips = resolveClipsForSlot(slot);
    const isExpanded = expandedSlots.has(slot);
    const isDragOver = dragSlot === slot;
    const slotKey = `slot:${slot}`;
    const isSlotActive = playback.key === slotKey;
    const isSlotPlaying = isSlotActive && playback.status === 'playing';
    const isSlotPaused = isSlotActive && playback.status === 'paused';

    const boundSlotClip =
      controlClipRef.current[slotKey] ?? (effectiveClips.length === 1 ? effectiveClips[0] : undefined);
    const slotDuration = isSlotActive
      ? playback.duration
      : boundSlotClip
        ? clipMetaMap[boundSlotClip.id]?.duration ?? boundSlotClip.durationSec ?? 0
        : effectiveClips.length === 0
          ? getSlotSynthDuration(activePack, slot, tactileStyle)
          : 0;
    const slotCurrent = isSlotActive ? playback.currentTime : 0;
    const slotSeekable = Boolean(
      (isSlotActive && playback.seekable) || (effectiveClips.length === 1 && slotDuration > 0),
    );

    return (
      <div
        key={slot}
        data-audio-slot={slot}
        className={`audio-ws__slot${isDragOver ? ' is-drag-over' : ''}${
          isSlotActive ? ' is-active' : ''
        }${highlightedSlot === slot ? ' is-jump-highlight' : ''}`}
        onDragOver={(e) => {
          e.preventDefault();
          if (dragSlot !== slot) setDragSlot(slot);
        }}
        onDragLeave={() => {
          if (dragSlot === slot) setDragSlot(null);
        }}
        onDrop={(e) => {
          e.preventDefault();
          setDragSlot(null);
          void handleFilesForSlot(slot, e.dataTransfer.files);
        }}
      >
        <div className="audio-ws__slot-row">
          <button
            type="button"
            className={`audio-ws__play-btn${isSlotPlaying ? ' is-playing' : isSlotPaused ? ' is-paused' : ''}`}
            aria-label={isSlotPlaying ? `暂停${meta.label}` : `播放${meta.label}`}
            title={isSlotPlaying ? '暂停' : isSlotPaused ? '继续播放' : '试听槽位'}
            onClick={() => handleToggleSlotControl(slotKey, slot)}
          >
            {isSlotPlaying ? <PauseIcon /> : <PlayIcon />}
          </button>

          <div
            className="audio-ws__slot-info"
            role="button"
            tabIndex={0}
            aria-expanded={isExpanded}
            onClick={() => toggleSlotExpanded(slot)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                toggleSlotExpanded(slot);
              }
            }}
          >
            <b>
              {meta.label}{' '}
              <span className="audio-ws__badge">
                {clips.length > 0 ? `${clips.length}/${MAX_CLIPS_PER_SLOT} 条` : '默认合成'}
              </span>
              {isSlotActive && playback.clipName && (
                <span className="audio-ws__now-tag" title={playback.clipName}>
                  {playback.clipName}
                </span>
              )}
            </b>
            <small>{meta.hint} · 点击展开逐条进度条或拖入本地音频</small>
          </div>

          <div className="audio-ws__slot-actions">
            {effectiveClips.length > 1 && (
              <button
                type="button"
                className="audio-ws__icon-btn"
                title="随机换一条试听"
                aria-label={`随机换一条${meta.label}`}
                onClick={() => handleRerollSlotControl(slotKey, slot)}
              >
                <RerollIcon />
              </button>
            )}
            <button
              type="button"
              className="audio-ws__mini-btn"
              onClick={() => {
                uploadSlotRef.current = slot;
                audioInputRef.current?.click();
              }}
            >
              上传
            </button>
            {clips.length > 0 && (
              <button
                type="button"
                className="audio-ws__mini-btn audio-ws__mini-btn--danger"
                onClick={() => {
                  if (isSlotActive || clips.some((c) => c.id === playback.clipId)) {
                    previewRef.current?.stop();
                  }
                  void clearSlot(activePack, slot).then(() =>
                    notify(`已清空「${meta.label}」本地音频`),
                  );
                }}
              >
                清空
              </button>
            )}
          </div>
        </div>

        {(isSlotActive || !isExpanded) && (
          <div className="audio-ws__slot-scrub-row">
            {renderScrubber({
              ariaLabel: `${meta.label} 播放进度`,
              currentSec: slotCurrent,
              durationSec: slotDuration,
              seekable: slotSeekable,
              active: isSlotActive,
              compact: true,
              onSeek: (ratio) =>
                handleSeekControl(slotKey, ratio, boundSlotClip, slotDuration),
            })}
          </div>
        )}

        {isExpanded && (
          <div className="audio-ws__clip-list">
            {clips.length === 0 ? (
              <p className="audio-ws__clip-empty">
                当前未挂载本地音频，触发时将使用零版权内置物理合成音。可将多条短音频拖放到此行，自动开启响度统一与防连播轮播。
              </p>
            ) : (
              clips.map((clip) => {
                const clipKey = `clip:${clip.id}`;
                const isClipActive = playback.key === clipKey;
                const isClipPlaying = isClipActive && playback.status === 'playing';
                const isClipPaused = isClipActive && playback.status === 'paused';
                const probed = clipMetaMap[clip.id];
                const durationSec = isClipActive
                  ? playback.duration
                  : probed?.duration ?? clip.durationSec ?? 0;
                const currentSec = isClipActive ? playback.currentTime : 0;
                const gainTag = formatGainDb(isClipActive ? playback.gainDb : probed?.gainDb);

                return (
                  <div
                    key={clip.id}
                    className={`audio-ws__clip-item${isClipActive ? ' is-active' : ''}`}
                  >
                    <button
                      type="button"
                      className={`audio-ws__play-btn audio-ws__play-btn--clip${
                        isClipPlaying ? ' is-playing' : isClipPaused ? ' is-paused' : ''
                      }`}
                      aria-label={isClipPlaying ? `暂停 ${clip.name}` : `播放 ${clip.name}`}
                      title={isClipPlaying ? '暂停' : isClipPaused ? '继续播放' : '播放'}
                      onClick={() => {
                        void previewRef.current!.toggleClip(clipKey, clip, {
                          volume: 0.74,
                          fadeIn,
                          fadeOut,
                        });
                      }}
                    >
                      {isClipPlaying ? <PauseIcon /> : <PlayIcon />}
                    </button>

                    <div className="audio-ws__clip-body">
                      <div className="audio-ws__clip-top">
                        <span className="audio-ws__clip-name" title={clip.name}>
                          {clip.name}
                        </span>
                        <div className="audio-ws__clip-tags">
                          {gainTag && (
                            <span
                              className="audio-ws__gain-tag"
                              title="已自动应用 RMS 响度统一均衡"
                            >
                              {gainTag}
                            </span>
                          )}
                          <span className="audio-ws__clip-meta">{formatBytes(clip.sizeBytes)}</span>
                        </div>
                      </div>
                      {renderScrubber({
                        ariaLabel: `${clip.name} 播放进度`,
                        currentSec,
                        durationSec,
                        seekable: durationSec > 0,
                        active: isClipActive,
                        compact: true,
                        onSeek: (ratio) => handleSeekControl(clipKey, ratio, clip, durationSec),
                      })}
                    </div>

                    <button
                      type="button"
                      className="audio-ws__mini-btn audio-ws__mini-btn--danger"
                      onClick={() => {
                        previewRef.current?.stopIfClipId(clip.id);
                        void removeClip(activePack, slot, clip.id);
                      }}
                    >
                      删除
                    </button>
                  </div>
                );
              })
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="audio-ws" data-audio-pack={activePack} ref={rootRef}>
      <div className="audio-ws__head" data-setting-id="muted">
        <div className="audio-ws__title">
          <strong>
            答题音效与本地音频
            <span className="audio-ws__badge">音量自动均衡</span>
          </strong>
          <span>
            内置无版权合成音效 · 自动 RMS 响度均衡与防爆音处理，试听与做题音量保持一致
          </span>
        </div>
        <div className="audio-ws__mute-wrap">
          <span>{muted ? '音效已关闭' : '音效已开启'}</span>
          <button
            type="button"
            className={`switch ${!muted ? 'is-on' : ''}`}
            role="switch"
            aria-checked={!muted}
            aria-label="开启答题音效"
            onClick={() => onChangeMuted(!muted)}
          >
            <i />
          </button>
        </div>
      </div>

      {/* 分组音效预设选择器 */}
      <div className="audio-ws__groups" role="group" aria-label="音效预设" data-setting-id="audioPack">
        {PACK_GROUPS.map((group) => {
          const groupHasActive = group.packs.includes(activePack);
          return (
            <div
              key={group.key}
              className={`audio-ws__group${groupHasActive ? ' has-active' : ''}`}
            >
              <span className="audio-ws__group-label">
                {groupHasActive && <span className="audio-ws__group-dot" aria-hidden="true" />}
                {group.label}
              </span>
              <div className="audio-ws__group-pills">
                {group.packs.map((packId) => {
                  const isActive = activePack === packId;
                  const isSwitching = switchingPack === packId;
                  return (
                    <button
                      key={packId}
                      type="button"
                      className={`audio-ws__pill${isActive ? ' is-active' : ''}${isSwitching ? ' is-switching' : ''}`}
                      aria-pressed={isActive}
                      aria-busy={isSwitching}
                      onClick={() => {
                        if (packId === activePack) return;
                        setSwitchingPack(packId);
                        if (switchPackTimerRef.current !== null) {
                          window.clearTimeout(switchPackTimerRef.current);
                        }
                        requestAnimationFrame(() => {
                          onChangePack(packId);
                          notify(`已切换至「${getPackButtonLabel(packId)}」音效`);
                          switchPackTimerRef.current = window.setTimeout(() => {
                            setSwitchingPack(null);
                          }, 300);
                        });
                      }}
                    >
                      {isSwitching ? (
                        <span className="audio-ws__spin" aria-hidden="true" />
                      ) : isActive ? (
                        <span className="audio-ws__pill-dot" aria-hidden="true" />
                      ) : null}
                      <span>{getPackButtonLabel(packId)}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      <div className="audio-ws__desc" key={activePack} role="status" aria-live="polite">
        <span className="audio-ws__active-tag">
          <span className="audio-ws__active-dot" aria-hidden="true" />
          当前生效 · {getPackButtonLabel(activePack)}
        </span>
        <span className="audio-ws__desc-text">{AUDIO_PACK_META[activePack].description}</span>
      </div>

      {/* 独立渐入 / 渐出包络开关 */}
      <div className="audio-ws__fade-grid" role="group" aria-label="音效渐入与渐出设置" data-setting-id="audioFade">
        <div className="audio-ws__fade-cell" data-setting-id="audioFadeIn">
          <div className="audio-ws__fade-copy">
            <b>音效渐入</b>
            <small>柔和起音（约 0.24 秒），防止热梗开场突然贴脸</small>
          </div>
          <button
            type="button"
            className={`switch ${fadeIn ? 'is-on' : ''}`}
            role="switch"
            aria-checked={fadeIn}
            aria-label="音效渐入"
            onClick={() => onChangeFadeIn(!fadeIn)}
          >
            <i />
          </button>
        </div>
        <div className="audio-ws__fade-cell" data-setting-id="audioFadeOut">
          <div className="audio-ws__fade-copy">
            <b>音效渐出</b>
            <small>尾音平滑淡出（约 0.6 秒），切题中断不再硬切</small>
          </div>
          <button
            type="button"
            className={`switch ${fadeOut ? 'is-on' : ''}`}
            role="switch"
            aria-checked={fadeOut}
            aria-label="音效渐出"
            onClick={() => onChangeFadeOut(!fadeOut)}
          >
            <i />
          </button>
        </div>
      </div>

      {/* 手感组专属控制条 */}
      {activePack === 'tactile' && (
        <section className="audio-ws__tactile" aria-label="FPS 手感组设置" data-setting-id="tactileStyle">
          <div className="audio-ws__tactile-head">
            <strong>手感子风格</strong>
            <span className="audio-ws__tactile-badge" key={tactileStyle}>
              {TACTILE_STYLE_META[tactileStyle].badge} · {TACTILE_STYLE_META[tactileStyle].description}
            </span>
          </div>
          <div className="audio-ws__styles" role="group" aria-label="手感子风格选择">
            {TACTILE_STYLES.map((styleId) => {
              const meta = TACTILE_STYLE_META[styleId];
              const isActive = tactileStyle === styleId;
              const isSwitching = switchingStyle === styleId;
              return (
                <button
                  key={styleId}
                  type="button"
                  className={`audio-ws__style-btn${isActive ? ' is-active' : ''}${isSwitching ? ' is-switching' : ''}`}
                  aria-pressed={isActive}
                  aria-busy={isSwitching}
                  onClick={() => {
                    if (styleId !== tactileStyle) {
                      setSwitchingStyle(styleId);
                      if (switchStyleTimerRef.current !== null) {
                        window.clearTimeout(switchStyleTimerRef.current);
                      }
                      onChangeTactileStyle(styleId);
                      notify(`已切换手感风格为「${meta.label}」`);
                      switchStyleTimerRef.current = window.setTimeout(() => {
                        setSwitchingStyle(null);
                      }, 280);
                    }
                    handleToggleSlotControl('streak:s1', 'streak_1', {
                      packOverride: 'tactile',
                      styleOverride: styleId,
                      streak: 1,
                    });
                  }}
                >
                  <b>
                    {isSwitching ? (
                      <span className="audio-ws__spin" aria-hidden="true" />
                    ) : isActive ? (
                      <span className="audio-ws__style-dot" aria-hidden="true" />
                    ) : null}
                    {meta.label}
                  </b>
                  <small>{meta.badge}</small>
                </button>
              );
            })}
          </div>
          <div className="audio-ws__streak-grid" role="group" aria-label="连杀升调试听">
            {STREAK_AUDITION_ITEMS.map((item) => {
              const controlKey = `streak:${item.key}`;
              const clips = resolveClipsForSlot(item.slot);
              const isActive = playback.key === controlKey;
              const isPlaying = isActive && playback.status === 'playing';
              const isPaused = isActive && playback.status === 'paused';
              const boundClip =
                controlClipRef.current[controlKey] ?? (clips.length === 1 ? clips[0] : undefined);
              const durationSec = isActive
                ? playback.duration
                : boundClip
                  ? clipMetaMap[boundClip.id]?.duration ?? boundClip.durationSec ?? 0
                  : clips.length === 0
                    ? getSlotSynthDuration('tactile', item.slot, tactileStyle)
                    : 0;
              const currentSec = isActive ? playback.currentTime : 0;
              const seekable = Boolean(
                (isActive && playback.seekable) || (clips.length === 1 && durationSec > 0),
              );

              return (
                <div
                  key={item.key}
                  data-audio-slot={item.slot}
                  className={`audio-ws__cue-card${item.isAce ? ' is-ace' : ''}${
                    isActive ? ' is-active' : ''
                  }${clips.length > 0 ? ' has-clips' : ''}${
                    highlightedSlot === item.slot ? ' is-jump-highlight' : ''
                  }`}
                >
                  <div className="audio-ws__cue-card-top">
                    <button
                      type="button"
                      className={`audio-ws__play-btn${
                        isPlaying ? ' is-playing' : isPaused ? ' is-paused' : ''
                      }`}
                      aria-label={isPlaying ? `暂停${item.label}` : `播放${item.label}`}
                      onClick={() =>
                        handleToggleSlotControl(controlKey, item.slot, {
                          packOverride: 'tactile',
                          styleOverride: tactileStyle,
                          streak: item.streak,
                          difficulty: item.difficulty,
                        })
                      }
                    >
                      {isPlaying ? <PauseIcon /> : <PlayIcon />}
                    </button>
                    <div className="audio-ws__cue-card-title">
                      <b>{item.label}</b>
                      {clips.length > 0 && <em className="audio-ws__cue-count">×{clips.length}</em>}
                    </div>
                    {clips.length > 1 && (
                      <button
                        type="button"
                        className="audio-ws__icon-btn"
                        title="换一条随机试听"
                        aria-label={`随机换一条${item.label}`}
                        onClick={() => handleRerollSlotControl(controlKey, item.slot)}
                      >
                        <RerollIcon />
                      </button>
                    )}
                  </div>
                  {renderScrubber({
                    ariaLabel: `${item.label} 播放进度`,
                    currentSec,
                    durationSec,
                    seekable,
                    active: isActive,
                    compact: true,
                    onSeek: (ratio) =>
                      handleSeekControl(controlKey, ratio, boundClip, durationSec),
                  })}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* 基础九槽快速试听（每槽独立播放暂停 + 可拖动进度条） */}
      <div className="audio-ws__audition">
        <div className="audio-ws__audition-head">
          <strong>九槽快速试听</strong>
          <span>每条音效均支持暂停续播与拖动进度 · 试听不受静音限制</span>
        </div>
        <div className="audio-ws__cue-grid">
          {AUDIO_CUES.map((cueId) => {
            const controlKey = `cue:${cueId}`;
            const clips = packSlots[cueId] ?? [];
            const isActive = playback.key === controlKey;
            const isPlaying = isActive && playback.status === 'playing';
            const isPaused = isActive && playback.status === 'paused';
            const boundClip =
              controlClipRef.current[controlKey] ?? (clips.length === 1 ? clips[0] : undefined);
            const durationSec = isActive
              ? playback.duration
              : boundClip
                ? clipMetaMap[boundClip.id]?.duration ?? boundClip.durationSec ?? 0
                : clips.length === 0
                  ? getSlotSynthDuration(activePack, cueId, tactileStyle)
                  : 0;
            const currentSec = isActive ? playback.currentTime : 0;
            const seekable = Boolean(
              (isActive && playback.seekable) || (clips.length === 1 && durationSec > 0),
            );
            const subtitle =
              isActive && playback.clipName
                ? playback.clipName
                : clips.length === 1
                  ? clips[0].name
                  : clips.length > 1
                    ? `随机池 ${clips.length} 条`
                    : AUDIO_CUE_META[cueId].hint;

            return (
              <div
                key={cueId}
                data-audio-slot={cueId}
                className={`audio-ws__cue-card${clips.length > 0 ? ' has-clips' : ''}${
                  isActive ? ' is-active' : ''
                }${highlightedSlot === cueId ? ' is-jump-highlight' : ''}`}
              >
                <div className="audio-ws__cue-card-top">
                  <button
                    type="button"
                    className={`audio-ws__play-btn${
                      isPlaying ? ' is-playing' : isPaused ? ' is-paused' : ''
                    }`}
                    aria-label={
                      isPlaying
                        ? `暂停${AUDIO_CUE_META[cueId].label}音效`
                        : `播放${AUDIO_CUE_META[cueId].label}音效`
                    }
                    onClick={() => handleToggleSlotControl(controlKey, cueId)}
                  >
                    {isPlaying ? <PauseIcon /> : <PlayIcon />}
                  </button>
                  <div className="audio-ws__cue-card-title">
                    <div className="audio-ws__cue-card-heading">
                      <b>{AUDIO_CUE_META[cueId].label}</b>
                      {clips.length > 0 && <em className="audio-ws__cue-count">×{clips.length}</em>}
                    </div>
                    <small title={subtitle}>{subtitle}</small>
                  </div>
                  {clips.length > 1 && (
                    <button
                      type="button"
                      className="audio-ws__icon-btn"
                      title="随机换一条试听"
                      aria-label={`随机换一条${AUDIO_CUE_META[cueId].label}`}
                      onClick={() => handleRerollSlotControl(controlKey, cueId)}
                    >
                      <RerollIcon />
                    </button>
                  )}
                </div>
                {renderScrubber({
                  ariaLabel: `${AUDIO_CUE_META[cueId].label} 播放进度`,
                  currentSec,
                  durationSec,
                  seekable,
                  active: isActive,
                  compact: true,
                  onSeek: (ratio) =>
                    handleSeekControl(controlKey, ratio, boundClip, durationSec),
                })}
              </div>
            );
          })}
        </div>
      </div>

      {/* 本地真音频工坊抽屉 */}
      <div className="audio-ws__pool-card" data-setting-id="audioPool">
        <button
          type="button"
          className="audio-ws__pool-toggle"
          aria-expanded={poolOpen}
          onClick={() => setPoolOpen((v) => !v)}
        >
          <div className="audio-ws__pool-toggle-main">
            <strong>
              本地真音频工坊
              <span className="audio-ws__badge">随机轮播 · 防连播</span>
              <span className="audio-ws__badge">
                {totalPackClips > 0 ? `已挂载 ${totalPackClips} 条` : '当前为内置合成'}
              </span>
            </strong>
            <span>为「{getPackButtonLabel(activePack)}」分区拖拽/上传短音频，展开槽位可逐条拖动进度试听</span>
          </div>
          <span className={`audio-ws__pool-caret${poolOpen ? ' is-open' : ''}`} aria-hidden="true">
            ▾
          </span>
        </button>

        {poolOpen && (
          <div className="audio-ws__pool-body">
            <div className="audio-ws__pool-section-bar">
              <h4 className="audio-ws__slot-section-title">基础九槽位</h4>
              {populatedSlots.length > 0 && (
                <button
                  type="button"
                  className="audio-ws__mini-btn"
                  onClick={handleToggleExpandAll}
                >
                  {allPopulatedExpanded ? '收起全部明细' : `展开全部已挂载（${populatedSlots.length} 槽）`}
                </button>
              )}
            </div>
            <div className="audio-ws__slot-list">{AUDIO_CUES.map(renderSlotRow)}</div>

            <h4 className="audio-ws__slot-section-title">连杀与爆头槽位（手感组优先读取，缺省回落「答对」）</h4>
            <div className="audio-ws__slot-list">{STREAK_CUES.map(renderSlotRow)}</div>

            {totalPackClips > 0 && (
              <div className="audio-ws__toolbar" style={{ justifyContent: 'flex-end' }}>
                <button
                  type="button"
                  className="audio-ws__mini-btn audio-ws__mini-btn--danger"
                  onClick={() => {
                    previewRef.current?.stop();
                    void clearPack(activePack).then(() =>
                      notify(`已清空「${getPackButtonLabel(activePack)}」全部本地音频`),
                    );
                  }}
                >
                  清空当前分区全部音频
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* 底部工具条：导入 / 导出 / CLI 打包说明 */}
      <div className="audio-ws__toolbar">
        <button
          type="button"
          className="audio-ws__btn audio-ws__btn--primary"
          onClick={() => packInputRef.current?.click()}
        >
          导入 .zxpack.json
        </button>
        <button
          type="button"
          className="audio-ws__btn audio-ws__btn--ghost"
          onClick={handleExportPack}
        >
          导出当前分区
        </button>
        <span style={{ fontSize: '0.72rem', color: 'var(--aw-ink-3)' }}>
          兼容 v1 / v2 · 真实音频仅存于本机浏览器
        </span>
      </div>

      <a
        href={AUDIO_PACKS_GUIDE_URL}
        target="_blank"
        rel="noopener noreferrer"
        className="audio-ws__doc-link"
      >
        <div className="audio-ws__doc-link-copy">
          <strong>本地真音频打包与热梗清单文档</strong>
          <span>前往 GitHub 查看 docs/audio-packs-guide.md</span>
        </div>
        <span className="audio-ws__doc-link-cta" aria-hidden="true">
          GitHub ↗
        </span>
      </a>

      <input
        ref={audioInputRef}
        type="file"
        multiple
        accept="audio/*,.mp3,.wav,.ogg,.m4a,.webm"
        hidden
        onChange={(e) => {
          const slot = uploadSlotRef.current;
          if (slot) void handleFilesForSlot(slot, e.target.files);
          e.target.value = '';
        }}
      />
      <input
        ref={packInputRef}
        type="file"
        accept=".json,.zxpack.json,application/json"
        hidden
        onChange={(e) => {
          void handleImportPackFile(e.target.files?.[0]);
          e.target.value = '';
        }}
      />
    </div>
  );
}
