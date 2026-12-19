import { get, set } from 'idb-keyval';

export const AUDIO_STORE_KEY = 'zhixing:audio-packs:v2';
export const MAX_CLIP_DATA_URL_LENGTH = 2_000_000;
export const MAX_CLIPS_PER_SLOT = 12;

export const AUDIO_DATA_URL_RE = /^data:audio\/[\w.+-]+;base64,[\w+/=]+$/;

export interface AudioClipItem {
  id: string;
  name: string;
  dataUrl: string;
  durationSec?: number;
  sizeBytes: number;
  addedAt: number;
}

export type AudioStoreSnapshot = Record<string, Record<string, AudioClipItem[]>>;

type Listener = () => void;

const memoryPacks = new Map<string, Map<string, AudioClipItem[]>>();
const lastPlayedClipId = new Map<string, string>();
const listeners = new Set<Listener>();

let hydrated = false;
let hydratePromise: Promise<AudioStoreSnapshot> | null = null;

function hasIndexedDb(): boolean {
  return typeof indexedDB !== 'undefined' && indexedDB !== null;
}

/** Map legacy alias `'meme'` to `'meme_cn'` so clips stay unified across upgrades. */
export function normalizeStorePackKey(pack: string): string {
  return pack === 'meme' ? 'meme_cn' : pack;
}

/** Validate a base64 audio DataURL against format and size constraints. */
export function validateAudioDataUrl(dataUrl: unknown): string {
  if (typeof dataUrl !== 'string' || !AUDIO_DATA_URL_RE.test(dataUrl)) {
    throw new Error('自定义音频必须是 base64 DataURL');
  }
  if (dataUrl.length > MAX_CLIP_DATA_URL_LENGTH) {
    throw new Error('自定义音频不能超过约 1.5 MB（编码后 ≤ 2 MB）');
  }
  return dataUrl;
}

/** Approximate decoded binary byte size for a base64 DataURL. */
export function estimateDataUrlBytes(dataUrl: string): number {
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx < 0) return 0;
  const b64 = dataUrl.slice(commaIdx + 1);
  const padding = b64.endsWith('==') ? 2 : b64.endsWith('=') ? 1 : 0;
  return Math.max(0, Math.floor((b64.length * 3) / 4) - padding);
}

function makeClipId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `clip_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 9)}`;
}

function cloneClip(clip: AudioClipItem): AudioClipItem {
  return { ...clip };
}

function notify(): void {
  for (const listener of listeners) {
    try {
      listener();
    } catch {
      // Ignore subscriber errors so persistence keeps progressing.
    }
  }
}

function ensureSlotMap(packKey: string): Map<string, AudioClipItem[]> {
  let slotMap = memoryPacks.get(packKey);
  if (!slotMap) {
    slotMap = new Map<string, AudioClipItem[]>();
    memoryPacks.set(packKey, slotMap);
  }
  return slotMap;
}

function normalizeClipInput(raw: unknown): AudioClipItem | null {
  if (!raw || typeof raw !== 'object') return null;
  const candidate = raw as Partial<AudioClipItem>;
  if (typeof candidate.dataUrl !== 'string') return null;
  if (!AUDIO_DATA_URL_RE.test(candidate.dataUrl) || candidate.dataUrl.length > MAX_CLIP_DATA_URL_LENGTH) {
    return null;
  }
  const id = typeof candidate.id === 'string' && candidate.id.trim() ? candidate.id.trim() : makeClipId();
  const name = typeof candidate.name === 'string' && candidate.name.trim() ? candidate.name.trim() : '未命名音频';
  const sizeBytes =
    typeof candidate.sizeBytes === 'number' && Number.isFinite(candidate.sizeBytes) && candidate.sizeBytes >= 0
      ? Math.round(candidate.sizeBytes)
      : estimateDataUrlBytes(candidate.dataUrl);
  const addedAt =
    typeof candidate.addedAt === 'number' && Number.isFinite(candidate.addedAt) && candidate.addedAt > 0
      ? candidate.addedAt
      : Date.now();
  const item: AudioClipItem = { id, name, dataUrl: candidate.dataUrl, sizeBytes, addedAt };
  if (typeof candidate.durationSec === 'number' && Number.isFinite(candidate.durationSec) && candidate.durationSec >= 0) {
    item.durationSec = candidate.durationSec;
  }
  return item;
}

function snapshotMemory(): AudioStoreSnapshot {
  const out: AudioStoreSnapshot = {};
  for (const [packKey, slotMap] of memoryPacks.entries()) {
    const slots: Record<string, AudioClipItem[]> = {};
    for (const [slot, items] of slotMap.entries()) {
      if (items.length > 0) slots[slot] = items.map(cloneClip);
    }
    if (Object.keys(slots).length > 0) out[packKey] = slots;
  }
  return out;
}

async function persist(): Promise<void> {
  if (!hasIndexedDb()) return;
  try {
    await set(AUDIO_STORE_KEY, snapshotMemory());
  } catch {
    // Graceful fallback to in-memory mirror under storage quota / private mode errors.
  }
}

export function isAudioStoreHydrated(): boolean {
  return hydrated;
}

/** Subscribe to memory-store updates (uploads, deletions, imports, hydration). */
export function subscribeAudioStore(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Load persisted multi-pack audio clips into the memory mirror; safe no-op in Node. */
export async function hydrateAudioStore(): Promise<AudioStoreSnapshot> {
  if (hydrated) return snapshotMemory();
  if (hydratePromise) return hydratePromise;
  hydratePromise = (async () => {
    if (!hasIndexedDb()) {
      hydrated = true;
      return snapshotMemory();
    }
    try {
      const stored = await get<unknown>(AUDIO_STORE_KEY);
      if (stored && typeof stored === 'object' && !Array.isArray(stored)) {
        for (const [rawPack, rawSlots] of Object.entries(stored as Record<string, unknown>)) {
          if (!rawSlots || typeof rawSlots !== 'object' || Array.isArray(rawSlots)) continue;
          const packKey = normalizeStorePackKey(rawPack);
          const slotMap = ensureSlotMap(packKey);
          for (const [slot, rawList] of Object.entries(rawSlots as Record<string, unknown>)) {
            if (!Array.isArray(rawList)) continue;
            const existing = slotMap.get(slot) ?? [];
            const seenIds = new Set(existing.map((c) => c.id));
            const merged = [...existing];
            for (const rawItem of rawList) {
              if (merged.length >= MAX_CLIPS_PER_SLOT) break;
              const item = normalizeClipInput(rawItem);
              if (!item || seenIds.has(item.id)) continue;
              seenIds.add(item.id);
              merged.push(item);
            }
            if (merged.length > 0) slotMap.set(slot, merged);
          }
        }
      }
    } catch {
      // Ignore read errors and stay usable with memory-only clips.
    }
    hydrated = true;
    notify();
    return snapshotMemory();
  })();
  return hydratePromise;
}

/** Synchronously retrieve detached copies of clips bound to a pack + slot. */
export function getClips(pack: string, slot: string): AudioClipItem[] {
  const packKey = normalizeStorePackKey(pack);
  const list = memoryPacks.get(packKey)?.get(slot);
  return list ? list.map(cloneClip) : [];
}

/** Synchronously retrieve all non-empty slots for a pack. */
export function getAllClipsForPack(pack: string): Record<string, AudioClipItem[]> {
  const packKey = normalizeStorePackKey(pack);
  const slotMap = memoryPacks.get(packKey);
  if (!slotMap) return {};
  const out: Record<string, AudioClipItem[]> = {};
  for (const [slot, list] of slotMap.entries()) {
    if (list.length > 0) out[slot] = list.map(cloneClip);
  }
  return out;
}

export function countClipsForPack(pack: string): number {
  const packKey = normalizeStorePackKey(pack);
  const slotMap = memoryPacks.get(packKey);
  if (!slotMap) return 0;
  let total = 0;
  for (const list of slotMap.values()) total += list.length;
  return total;
}

export interface AddClipInput {
  id?: string;
  name: string;
  dataUrl: string;
  durationSec?: number;
  sizeBytes?: number;
  addedAt?: number;
}

/** Add a validated audio clip into a pack slot (max 12 per slot) and persist. */
export async function addClip(pack: string, slot: string, input: AddClipInput): Promise<AudioClipItem> {
  const packKey = normalizeStorePackKey(pack);
  const dataUrl = validateAudioDataUrl(input.dataUrl);
  const slotMap = ensureSlotMap(packKey);
  const current = slotMap.get(slot) ?? [];
  if (current.length >= MAX_CLIPS_PER_SLOT) {
    throw new Error(`单个槽位最多挂载 ${MAX_CLIPS_PER_SLOT} 条音频`);
  }
  const clip: AudioClipItem = {
    id: input.id && input.id.trim() ? input.id.trim() : makeClipId(),
    name: input.name && input.name.trim() ? input.name.trim() : '未命名音频',
    dataUrl,
    sizeBytes:
      typeof input.sizeBytes === 'number' && Number.isFinite(input.sizeBytes) && input.sizeBytes >= 0
        ? Math.round(input.sizeBytes)
        : estimateDataUrlBytes(dataUrl),
    addedAt:
      typeof input.addedAt === 'number' && Number.isFinite(input.addedAt) && input.addedAt > 0
        ? input.addedAt
        : Date.now(),
  };
  if (typeof input.durationSec === 'number' && Number.isFinite(input.durationSec) && input.durationSec >= 0) {
    clip.durationSec = input.durationSec;
  }
  slotMap.set(slot, [...current, clip]);
  notify();
  await persist();
  return cloneClip(clip);
}

/** Replace all clips for a specific slot (clamped to MAX_CLIPS_PER_SLOT). */
export async function replaceSlotClips(pack: string, slot: string, clips: AudioClipItem[]): Promise<void> {
  const packKey = normalizeStorePackKey(pack);
  const validated: AudioClipItem[] = [];
  const seen = new Set<string>();
  for (const raw of clips) {
    if (validated.length >= MAX_CLIPS_PER_SLOT) break;
    validateAudioDataUrl(raw.dataUrl);
    const normalized = normalizeClipInput(raw);
    if (!normalized) continue;
    const id = seen.has(normalized.id) ? makeClipId() : normalized.id;
    seen.add(id);
    validated.push({ ...normalized, id });
  }
  const slotMap = ensureSlotMap(packKey);
  if (validated.length === 0) {
    slotMap.delete(slot);
    lastPlayedClipId.delete(`${packKey}:${slot}`);
  } else {
    slotMap.set(slot, validated);
  }
  notify();
  await persist();
}

/** Replace every slot in a pack atomically (used by v2 .zxpack.json import). */
export async function replacePackSlots(
  pack: string,
  slots: Record<string, AudioClipItem[]>,
): Promise<void> {
  const packKey = normalizeStorePackKey(pack);
  const nextMap = new Map<string, AudioClipItem[]>();
  for (const [slot, list] of Object.entries(slots)) {
    if (!Array.isArray(list) || list.length === 0) continue;
    if (list.length > MAX_CLIPS_PER_SLOT) {
      throw new Error(`槽位 ${slot} 音频数超出上限（最多 ${MAX_CLIPS_PER_SLOT} 条）`);
    }
    const validated: AudioClipItem[] = [];
    const seen = new Set<string>();
    for (const raw of list) {
      validateAudioDataUrl(raw.dataUrl);
      const normalized = normalizeClipInput(raw);
      if (!normalized) throw new Error(`槽位 ${slot} 存在无效音频条目`);
      const id = seen.has(normalized.id) ? makeClipId() : normalized.id;
      seen.add(id);
      validated.push({ ...normalized, id });
    }
    if (validated.length > 0) nextMap.set(slot, validated);
  }
  memoryPacks.set(packKey, nextMap);
  for (const key of [...lastPlayedClipId.keys()]) {
    if (key.startsWith(`${packKey}:`)) lastPlayedClipId.delete(key);
  }
  notify();
  await persist();
}

export async function removeClip(pack: string, slot: string, clipId: string): Promise<boolean> {
  const packKey = normalizeStorePackKey(pack);
  const slotMap = memoryPacks.get(packKey);
  const list = slotMap?.get(slot);
  if (!slotMap || !list) return false;
  const next = list.filter((item) => item.id !== clipId);
  if (next.length === list.length) return false;
  if (next.length === 0) slotMap.delete(slot);
  else slotMap.set(slot, next);
  const historyKey = `${packKey}:${slot}`;
  if (lastPlayedClipId.get(historyKey) === clipId) lastPlayedClipId.delete(historyKey);
  notify();
  await persist();
  return true;
}

export async function clearSlot(pack: string, slot: string): Promise<void> {
  const packKey = normalizeStorePackKey(pack);
  const slotMap = memoryPacks.get(packKey);
  if (!slotMap) return;
  slotMap.delete(slot);
  lastPlayedClipId.delete(`${packKey}:${slot}`);
  notify();
  await persist();
}

export async function clearPack(pack: string): Promise<void> {
  const packKey = normalizeStorePackKey(pack);
  memoryPacks.delete(packKey);
  for (const key of [...lastPlayedClipId.keys()]) {
    if (key.startsWith(`${packKey}:`)) lastPlayedClipId.delete(key);
  }
  notify();
  await persist();
}

/**
 * Pick a random clip from the pack+slot pool.
 * When >= 2 clips exist, guarantees the same clip is never selected twice in a row.
 */
export function pickRandomClipNoRepeat(
  pack: string,
  slot: string,
  rng: () => number = Math.random,
): AudioClipItem | null {
  const packKey = normalizeStorePackKey(pack);
  const list = memoryPacks.get(packKey)?.get(slot);
  if (!list || list.length === 0) return null;
  const historyKey = `${packKey}:${slot}`;
  if (list.length === 1) {
    lastPlayedClipId.set(historyKey, list[0].id);
    return cloneClip(list[0]);
  }
  const prevId = lastPlayedClipId.get(historyKey);
  const candidates = prevId ? list.filter((item) => item.id !== prevId) : list;
  const pool = candidates.length > 0 ? candidates : list;
  const rawIdx = Math.floor(Math.max(0, Math.min(0.999999, rng())) * pool.length);
  const chosen = pool[rawIdx] ?? pool[0];
  lastPlayedClipId.set(historyKey, chosen.id);
  return cloneClip(chosen);
}

/** Clear in-memory mirror state for deterministic unit tests. */
export function resetAudioStoreMemoryForTest(): void {
  memoryPacks.clear();
  lastPlayedClipId.clear();
  hydrated = false;
  hydratePromise = null;
}
