import { useId } from 'react';
import {
  memoryCurve,
  memoryHistory,
  type KpMemoryStat,
  type MemoryCurvePoint,
} from '../engine/kpMemory';
import { pct } from '../lib/format';

const VIEW_W = 360;
const VIEW_H = 124;
const PLOT_LEFT = 32;
const PLOT_RIGHT = 346;
const PLOT_TOP = 16;
const PLOT_BOTTOM = 100;
const PLOT_W = PLOT_RIGHT - PLOT_LEFT;
const PLOT_H = PLOT_BOTTOM - PLOT_TOP;

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

export function KpMemoryChart({ stat }: { stat?: KpMemoryStat }) {
  const rawId = useId();
  const idBase = rawId.replace(/[^a-zA-Z0-9_-]/g, '');

  if (!stat || stat.retention == null || stat.stabilityDays == null || stat.dueAt == null) {
    return (
      <div className="card kp-memory-card kp-memory-empty">
        <span className="kp-memory-kicker">MEMORY CURVE</span>
        <b>尚无可估算的记忆曲线</b>
        <p className="quiet small kp-memory-note">
          做一道相关题目后，这里会出现回顾与预测。单独的审题、计算失误不作为遗忘证据。
        </p>
      </div>
    );
  }

  const past = memoryHistory(stat, 14);
  const future = memoryCurve(stat, 42, 42);

  const x = (day: number) => PLOT_LEFT + ((day + 14) / 56) * PLOT_W;
  const y = (value: number) => PLOT_BOTTOM - clamp01(value) * PLOT_H;

  const linePath = (points: MemoryCurvePoint[]) =>
    points
      .map((p, i) => `${i ? 'L' : 'M'}${x(p.day).toFixed(2)},${y(p.value).toFixed(2)}`)
      .join(' ');

  const areaPath = (points: MemoryCurvePoint[]) => {
    if (points.length < 2) return '';
    const firstX = x(points[0].day).toFixed(2);
    const lastX = x(points[points.length - 1].day).toFixed(2);
    return `${linePath(points)} L${lastX},${PLOT_BOTTOM} L${firstX},${PLOT_BOTTOM} Z`;
  };

  const pastLine = linePath(past);
  const futureLine = linePath(future);
  const pastArea = areaPath(past);
  const futureArea = areaPath(future);

  const xToday = x(0);
  const yNow = y(stat.retention);
  const yThreshold = y(stat.threshold);
  const thresholdPillY = yThreshold < PLOT_TOP + 18 ? yThreshold + 4 : yThreshold - 15;

  const days = Math.ceil((stat.dueAt - stat.asOf) / 86_400_000);
  const isDue = days <= 0;
  const isBelowThreshold = stat.retention < stat.threshold;

  const pastGradId = `${idBase}-kp-past-fill`;
  const futureGradId = `${idBase}-kp-future-fill`;

  return (
    <div className="card kp-memory-card">
      <div className="kp-memory-stats">
        <div className={isBelowThreshold ? 'is-warn' : undefined}>
          <b>{pct(stat.retention)}</b>
          <span>当前记忆保持率</span>
        </div>
        <div>
          <b>{stat.stabilityDays.toFixed(1)} 天</b>
          <span>估算稳定度</span>
        </div>
        <div className={isDue ? 'is-warn' : undefined}>
          <b>{isDue ? '建议现在复习' : `约 ${days} 天后`}</b>
          <span>{pct(stat.threshold)} 复习警戒线</span>
        </div>
      </div>

      <svg
        className="kp-memory-chart"
        viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
        role="img"
        aria-label={`记忆保持率：过去14天作答回放和未来42天的预测。当前${pct(stat.retention)}，复习警戒线${pct(stat.threshold)}。`}
      >
        <defs>
          <linearGradient id={pastGradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--kp-curve-accent)" stopOpacity="0.30" />
            <stop offset="76%" stopColor="var(--kp-curve-accent)" stopOpacity="0.06" />
            <stop offset="100%" stopColor="var(--kp-curve-accent)" stopOpacity="0" />
          </linearGradient>
          <linearGradient id={futureGradId} x1="0" y1="0" x2="0.85" y2="1">
            <stop offset="0%" stopColor="var(--kp-curve-accent)" stopOpacity="0.16" />
            <stop offset="62%" stopColor="var(--kp-curve-accent)" stopOpacity="0.04" />
            <stop offset="100%" stopColor="var(--kp-curve-accent)" stopOpacity="0" />
          </linearGradient>
        </defs>

        {/* Horizontal calibration gridlines: 100%, 50%, 0% */}
        <line x1={PLOT_LEFT} x2={PLOT_RIGHT} y1={y(1)} y2={y(1)} className="kp-memory-grid" />
        <line x1={PLOT_LEFT} x2={PLOT_RIGHT} y1={y(0.5)} y2={y(0.5)} className="kp-memory-grid" />
        <line
          x1={PLOT_LEFT}
          x2={PLOT_RIGHT}
          y1={y(0)}
          y2={y(0)}
          className="kp-memory-grid kp-memory-grid--base"
        />

        {/* Y-axis scale labels */}
        <text x={PLOT_LEFT - 5} y={y(1) + 3} textAnchor="end" className="kp-memory-label">
          100%
        </text>
        <text x={PLOT_LEFT - 5} y={y(0.5) + 3} textAnchor="end" className="kp-memory-label">
          50%
        </text>
        <text x={PLOT_LEFT - 5} y={y(0) + 3} textAnchor="end" className="kp-memory-label">
          0%
        </text>

        {/* Area gradients under past replay & future forecast */}
        {pastArea && <path d={pastArea} fill={`url(#${pastGradId})`} />}
        {futureArea && <path d={futureArea} fill={`url(#${futureGradId})`} />}

        {/* Warm amber dashed threshold line & calibrated right-aligned pill */}
        <line
          x1={PLOT_LEFT}
          x2={PLOT_RIGHT}
          y1={yThreshold}
          y2={yThreshold}
          className="kp-memory-threshold"
        />
        <g
          className="kp-memory-thresh-badge"
          transform={`translate(${PLOT_RIGHT}, ${thresholdPillY.toFixed(2)})`}
        >
          <rect x="-50" y="0" width="50" height="13" rx="6.5" />
          <text x="-25" y="9.1" textAnchor="middle">
            复习线 {pct(stat.threshold)}
          </text>
        </g>

        {/* Subtle vertical "今天" dashed axis */}
        <line
          x1={xToday}
          x2={xToday}
          y1={PLOT_TOP}
          y2={PLOT_BOTTOM}
          className="kp-memory-today-axis"
        />

        {/* Solid past replay curve & dashed future forecast curve */}
        {pastLine && <path d={pastLine} className="kp-memory-line kp-memory-line--past" />}
        {futureLine && (
          <path
            d={futureLine}
            className="kp-memory-line kp-memory-line--future"
            strokeDasharray="4 4"
          />
        )}

        {/* Dual-halo luminous current point */}
        <circle cx={xToday} cy={yNow} r="6" className="kp-memory-dot-halo" />
        <circle cx={xToday} cy={yNow} r="2.8" className="kp-memory-dot-core" />

        {/* X-axis labels */}
        <text x={PLOT_LEFT} y="116" textAnchor="start" className="kp-memory-label">
          −14 天
        </text>
        <text
          x={xToday}
          y="116"
          textAnchor="middle"
          className="kp-memory-label kp-memory-label--today"
        >
          今天
        </text>
        <text x={PLOT_RIGHT} y="116" textAnchor="end" className="kp-memory-label">
          +42 天
        </text>
      </svg>

      <p className="quiet small kp-memory-note">
        实线按作答记录回放，虚线表示不再复习时的估算。当前依据 {stat.evidenceCount} 次相关作答，
        {stat.confidence === 'moderate' ? '已有多次间隔练习' : '证据有限，仅供参考'}
        ；这不是正确率或分数预测，不改变题卡的到期时间。
      </p>
    </div>
  );
}
