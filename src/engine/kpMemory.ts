import type { Attempt, KnowledgePoint, Question } from '../types';

const DAY_MS = 86_400_000;
export const DEFAULT_ENTROPY_THRESHOLD = 0.6;
export const MEMORY_STABILITY_MIN_DAYS = 0.1;
export const MEMORY_STABILITY_MAX_DAYS = 3650;

interface MemoryAnchor { ts: number; peak: number; stability: number }
export interface KpMemoryStat {
  kpId: string;
  stabilityDays: number | null;
  peak: number;
  retention: number | null;
  threshold: number;
  /** Last attempt carrying memory evidence (not merely the last UI interaction). */
  lastReviewAt: number | null;
  dueAt: number | null;
  elapsedDays: number;
  evidenceCount: number;
  confidence: 'none' | 'low' | 'moderate';
  asOf: number;
  anchors: MemoryAnchor[];
}
export interface MemoryCurvePoint { day: number; value: number }
function clamp(v: number, lo: number, hi: number) {
  return Math.min(hi, Math.max(lo, Number.isFinite(v) ? v : lo));
}
/** Product heuristic, not a calibrated probability of recall. */
export function effectiveNegativeEntropy(peak: number, elapsedDays: number, stabilityDays: number) {
  const s = clamp(stabilityDays, MEMORY_STABILITY_MIN_DAYS, MEMORY_STABILITY_MAX_DAYS);
  return clamp(peak, 0, 1) / (1 + Math.max(0, elapsedDays || 0) / (9 * s));
}
export function daysUntilEntropyThreshold(peak: number, stabilityDays: number, threshold = DEFAULT_ENTROPY_THRESHOLD) {
  const h = clamp(threshold, 0.01, 1);
  const s = clamp(stabilityDays, MEMORY_STABILITY_MIN_DAYS, MEMORY_STABILITY_MAX_DAYS);
  return Math.max(0, 9 * s * (clamp(peak, 0, 1) / h - 1));
}
function quality(a: Attempt) {
  if (Number.isFinite(a.score) && Number.isFinite(a.maxScore) && a.maxScore! > 0) return clamp(a.score! / a.maxScore!, 0, 1);
  return a.correct ? (a.grade === 3 ? .55 : a.grade === 5 ? 1 : .8) : 0;
}

/** Replay only; old attempts lacking annotations remain valid. Never alters cards or the attempt log. */
export function computeKpMemoryStats(kps: KnowledgePoint[], questions: Question[], attempts: Attempt[], now = Date.now(), threshold = DEFAULT_ENTROPY_THRESHOLD): Map<string, KpMemoryStat> {
  const byQ = new Map(questions.map(q => [q.id, [...new Set(q.kpIds)]]));
  const h = clamp(threshold, .01, 1);
  const out = new Map<string, KpMemoryStat>(kps.map(kp => [kp.id, {
    kpId: kp.id, stabilityDays: null, peak: 0, retention: null, threshold: h, lastReviewAt: null,
    dueAt: null, elapsedDays: 0, evidenceCount: 0, confidence: 'none', asOf: now, anchors: [],
  }]));
  const strengths = new Map<string, number>();
  const seen = new Set<string>();
  const lastKpDay = new Map<string, string>();
  const localDay = (ts: number) => {
    const d = new Date(ts);
    return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
  };
  for (const a of attempts.filter(a => a && Number.isFinite(a.ts) && a.ts > 0 && a.ts <= now).sort((a,b) => a.ts - b.ts || (a.id ?? '').localeCompare(b.id ?? ''))) {
    if (a.id && seen.has(a.id)) continue;
    if (a.id) seen.add(a.id);
    if (!a.correct && (a.errorCause === 'signal' || a.errorCause === 'compute')) continue;
    const ids = byQ.get(a.qid);
    if (!ids?.length) continue;
    const w = 1 / ids.length;
    const q = quality(a);
    for (const id of ids) {
      const stat = out.get(id);
      if (!stat) continue;
      const first = stat.lastReviewAt == null;
      const day = localDay(a.ts);
      const sameDay = !first && lastKpDay.get(id) === day;
      const gap = first ? 0 : (a.ts - stat.lastReviewAt!) / DAY_MS;
      const effectiveGap = sameDay ? 0 : gap;
      let s = stat.stabilityDays ?? 1;
      const before = first ? .5 : effectiveNegativeEntropy(stat.peak, effectiveGap, s);
      if (a.correct) {
        // 同一自然日内的重复题或仅凭记忆选对（recalledByMemory）只轻微抬高峰值，不增加长期稳定度。
        const mechanical = sameDay || a.recalledByMemory === true;
        const gain = mechanical ? .04 : 1;
        if (!mechanical) {
          s *= 1 + .65 * w * q * Math.min(effectiveGap, 1) * (1 - before);
        }
        stat.peak = Math.max(before, before + gain * w * ((.82 + .18 * q) - before));
      } else {
        const impact = a.errorCause === 'core' ? .72 : a.errorCause === 'model' ? .24 : a.errorCause === 'sampling' ? .16 : .52;
        const penalty = w * impact * (1 - .75 * q) * (sameDay ? .12 : 1);
        s *= 1 - penalty;
        stat.peak = Math.max(.01, before * (1 - penalty));
      }
      stat.stabilityDays = clamp(s, MEMORY_STABILITY_MIN_DAYS, MEMORY_STABILITY_MAX_DAYS);
      stat.lastReviewAt = a.ts;
      lastKpDay.set(id, day);
      stat.anchors.push({ts: a.ts, peak: stat.peak, stability: stat.stabilityDays});
      stat.evidenceCount++;
      strengths.set(id, (strengths.get(id) ?? 0) + (sameDay ? 0 : first ? w : w * Math.min(gap, 1)));
    }
  }
  for (const stat of out.values()) {
    if (stat.lastReviewAt == null || stat.stabilityDays == null) continue;
    stat.elapsedDays = (now - stat.lastReviewAt) / DAY_MS;
    stat.retention = effectiveNegativeEntropy(stat.peak, stat.elapsedDays, stat.stabilityDays);
    stat.dueAt = stat.lastReviewAt + Math.round(daysUntilEntropyThreshold(stat.peak, stat.stabilityDays, h) * DAY_MS);
    stat.confidence = (strengths.get(stat.kpId) ?? 0) >= 8 && attempts.length < 20_000 ? 'moderate' : 'low';
  }
  return out;
}

/** Historical estimates, relative to now. Show no line before the first observation.
 * At each real observation emit both the decayed prediction and the updated estimate. */
export function memoryHistory(stat: KpMemoryStat, lookbackDays = 7): MemoryCurvePoint[] {
  const pts: MemoryCurvePoint[] = [];
  const start = stat.asOf - clamp(lookbackDays, 0, 3650) * DAY_MS;
  const add = (ts: number, a: MemoryAnchor) => pts.push({ day: (ts - stat.asOf) / DAY_MS,
    value: effectiveNegativeEntropy(a.peak, (ts - a.ts) / DAY_MS, a.stability) });
  for (let i = 0; i < stat.anchors.length; i++) {
    const a = stat.anchors[i];
    const end = stat.anchors[i + 1]?.ts ?? stat.asOf;
    if (end < start) continue;
    const begin = Math.max(start, a.ts);
    add(begin, a);
    const steps = Math.min(48, Math.ceil((end - begin) / DAY_MS));
    for (let j = 1; j <= steps; j++) add(begin + (end - begin) * j / steps, a);
  }
  return pts;
}
export function memoryCurve(stat: KpMemoryStat, horizonDays = 42, steps = 42): MemoryCurvePoint[] {
  if (stat.stabilityDays == null) return [];
  const n = Math.floor(clamp(steps, 2, 180));
  return Array.from({length: n + 1}, (_, i) => {
    const day = clamp(horizonDays, 0, 3650) * i / n;
    return {day, value: effectiveNegativeEntropy(stat.peak, stat.elapsedDays + day, stat.stabilityDays!)};
  });
}
