import type { KpMasteryDelta } from '../types';
import { navigate } from '../lib/router';
import { Icon } from './Icon';
import '../styles-progress.css';

export interface KpDeltaBadgesProps {
  deltas: readonly KpMasteryDelta[];
  variant?: 'inline' | 'summary';
  title?: string;
  emptyText?: string;
  onOpenKp?: (kpId: string) => void;
  onDrillWeakKps?: (kpIds: string[]) => void;
  className?: string;
  compact?: boolean;
}

function formatSigned(n: number): string {
  if (n > 0) return `+${n}`;
  return String(n);
}

function clampPct(n: number): number {
  return Math.max(0, Math.min(100, n));
}

function breadcrumbOf(d: KpMasteryDelta): string {
  const parts = [d.book, d.unit, d.topic].filter((x): x is string => Boolean(x));
  if (parts.length > 0) return parts.join(' / ');
  return d.group ?? '';
}

function deltaToneClass(d: KpMasteryDelta): string {
  if (d.isNew) return 'is-new';
  if (d.delta > 0) return 'is-up';
  if (d.delta < 0) return 'is-down';
  return 'is-flat';
}

export function KpDeltaBadges({
  deltas,
  variant = 'inline',
  title = '本轮理论知识进度变化',
  emptyText = '本轮暂无关联知识点的掌握分变化',
  onOpenKp,
  onDrillWeakKps,
  className = '',
  compact = false,
}: KpDeltaBadgesProps) {
  const openKp = (kpId: string) => {
    if (onOpenKp) {
      onOpenKp(kpId);
      return;
    }
    navigate(`/kp/${encodeURIComponent(kpId)}`);
  };

  if (variant === 'inline') {
    if (deltas.length === 0) return null;
    return (
      <div
        className={`kpd-inline ${compact ? 'is-compact' : ''} ${className}`}
        role="group"
        aria-label="知识点掌握分变化"
      >
        {deltas.map((d, idx) => {
          const tone = deltaToneClass(d);
          const hasPartial =
            typeof d.partialRatio === 'number' &&
            Number.isFinite(d.partialRatio) &&
            d.partialRatio > 0 &&
            d.partialRatio < 1;
          const partialPct = hasPartial ? Math.round(d.partialRatio! * 100) : null;
          const text = d.isNew
            ? `✦ 首次作答 · ${d.after}${d.delta !== 0 ? ` (${formatSigned(d.delta)})` : ''}`
            : d.delta > 0
              ? `▲ ${d.before} → ${d.after} (${formatSigned(d.delta)})`
              : d.delta < 0
                ? `▼ ${d.before} → ${d.after} (${formatSigned(d.delta)})`
                : `● ${d.after} (0)`;

          return (
            <button
              key={d.kpId}
              type="button"
              className={`kpd-pill ${tone}`}
              style={{ animationDelay: `${Math.min(idx * 45, 240)}ms` }}
              onClick={() => openKp(d.kpId)}
              title={`${d.name}：点击查看微讲义`}
            >
              <span className="kpd-pill-name">{d.name}</span>
              <span className="kpd-pill-val mono">{text}</span>
              {d.recalledByMemory && (
                <span className="kpd-pill-tag kpd-tag-mem">复核稳固</span>
              )}
              {partialPct !== null && (
                <span className="kpd-pill-tag kpd-tag-partial">部分得分 {partialPct}%</span>
              )}
            </button>
          );
        })}
      </div>
    );
  }

  // summary variant
  const upCount = deltas.filter((d) => d.delta > 0).length;
  const downKps = deltas.filter((d) => d.delta < 0);
  const downCount = downKps.length;
  const newCount = deltas.filter((d) => d.isNew).length;
  const avgDelta =
    deltas.length === 0
      ? 0
      : Math.round((deltas.reduce((sum, d) => sum + d.delta, 0) / deltas.length) * 10) / 10;

  return (
    <section
      className={`kpd-summary ${compact ? 'is-compact' : ''} ${className}`}
      aria-label={title}
    >
      <header className="kpd-summary-head">
        <div className="kpd-summary-titles">
          <span className="kpd-eyebrow mono">MASTERY TELEMETRY · 0–100</span>
          <h3 className="kpd-summary-title">{title}</h3>
        </div>
        {downKps.length > 0 && onDrillWeakKps && (
          <button
            type="button"
            className="kpd-drill-btn"
            onClick={() => onDrillWeakKps(downKps.map((d) => d.kpId))}
          >
            <Icon name="target" size={14} />
            <span>针对下降点再刷一次 ({downKps.length})</span>
          </button>
        )}
      </header>

      {deltas.length === 0 ? (
        <p className="kpd-empty">{emptyText}</p>
      ) : (
        <>
          <div className="kpd-stats-strip">
            <div className="kpd-stat is-up">
              <span className="kpd-stat-label">上升点数</span>
              <span className="kpd-stat-num mono">+{upCount}</span>
            </div>
            <div className="kpd-stat is-down">
              <span className="kpd-stat-label">下降点数</span>
              <span className="kpd-stat-num mono">{downCount}</span>
            </div>
            <div className="kpd-stat is-new">
              <span className="kpd-stat-label">首次点亮</span>
              <span className="kpd-stat-num mono">{newCount}</span>
            </div>
            <div
              className={`kpd-stat ${
                avgDelta > 0 ? 'is-up' : avgDelta < 0 ? 'is-down' : 'is-flat'
              }`}
            >
              <span className="kpd-stat-label">平均变化</span>
              <span className="kpd-stat-num mono">
                {avgDelta > 0 ? `+${avgDelta.toFixed(1)}` : avgDelta.toFixed(1)}
              </span>
            </div>
          </div>

          <ul className="kpd-list">
            {deltas.map((d, idx) => {
              const tone = deltaToneClass(d);
              const crumb = breadcrumbOf(d);
              const anchor = clampPct(d.isNew ? 50 : (d.before ?? 50));
              const after = clampPct(d.after);
              const baseWidth = Math.min(anchor, after);
              const diffLeft = Math.min(anchor, after);
              const diffWidth = Math.abs(after - anchor);
              const diffKind = after > anchor ? 'gain' : after < anchor ? 'loss' : 'none';
              const hasPartial =
                typeof d.partialRatio === 'number' &&
                Number.isFinite(d.partialRatio) &&
                d.partialRatio > 0 &&
                d.partialRatio < 1;
              const partialPct = hasPartial ? Math.round(d.partialRatio! * 100) : null;

              return (
                <li
                  key={d.kpId}
                  className={`kpd-row ${tone}`}
                  style={{ animationDelay: `${Math.min(idx * 35, 320)}ms` }}
                >
                  <div className="kpd-row-main">
                    <button
                      type="button"
                      className="kpd-row-name"
                      onClick={() => openKp(d.kpId)}
                      title={`打开「${d.name}」微讲义`}
                    >
                      <span>{d.name}</span>
                      <Icon name="chevron-right" size={13} className="kpd-row-arrow" />
                    </button>
                    <div className="kpd-row-meta">
                      {crumb && <span className="kpd-crumb">{crumb}</span>}
                      {d.isNew && <span className="kpd-pill-tag kpd-tag-new">✦ 首次作答</span>}
                      {d.recalledByMemory && (
                        <span className="kpd-pill-tag kpd-tag-mem">复核稳固</span>
                      )}
                      {partialPct !== null && (
                        <span className="kpd-pill-tag kpd-tag-partial">
                          部分得分 {partialPct}%
                        </span>
                      )}
                    </div>
                  </div>

                  <div
                    className="kpd-bar-wrap"
                    role="img"
                    aria-label={`${d.name} 掌握分从 ${d.isNew ? '基准 50' : d.before} 变为 ${d.after}`}
                  >
                    <div className="kpd-bar-track">
                      <span className="kpd-bar-grid" style={{ left: '35%' }} />
                      <span className="kpd-bar-grid" style={{ left: '55%' }} />
                      <span className="kpd-bar-grid" style={{ left: '75%' }} />
                      <span className="kpd-bar-grid" style={{ left: '90%' }} />
                      <span className="kpd-bar-base" style={{ width: `${baseWidth}%` }} />
                      {diffWidth > 0 && (
                        <span
                          className={`kpd-bar-diff is-${diffKind}`}
                          style={{ left: `${diffLeft}%`, width: `${diffWidth}%` }}
                        />
                      )}
                      <span
                        className={`kpd-bar-tick ${d.isNew ? 'is-baseline' : ''}`}
                        style={{ left: `${anchor}%` }}
                        title={d.isNew ? '首次基准 50 分' : `变化前 ${d.before} 分`}
                      />
                    </div>
                    <div className="kpd-bar-scale mono">
                      <span>0</span>
                      <span>50</span>
                      <span>100</span>
                    </div>
                  </div>

                  <div className="kpd-row-score mono">
                    <span className="kpd-score-flow">
                      {d.isNew ? (
                        <>
                          <em className="kpd-score-base">基准</em>
                          <strong>{d.after}</strong>
                        </>
                      ) : (
                        <>
                          <span>{d.before}</span>
                          <span className="kpd-score-sep">→</span>
                          <strong>{d.after}</strong>
                        </>
                      )}
                    </span>
                    <span className={`kpd-delta-chip ${tone}`}>
                      {d.delta > 0 ? `▲ +${d.delta}` : d.delta < 0 ? `▼ ${d.delta}` : '● 0'}
                    </span>
                  </div>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </section>
  );
}
