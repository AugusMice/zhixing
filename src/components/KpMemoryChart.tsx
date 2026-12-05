import { memoryCurve, memoryHistory, type KpMemoryStat, type MemoryCurvePoint } from '../engine/kpMemory';
import { pct } from '../lib/format';

export function KpMemoryChart({ stat }: { stat?: KpMemoryStat }) {
  if (!stat || stat.retention == null || stat.stabilityDays == null || stat.dueAt == null) {
    return <div className="card kp-memory-card kp-memory-empty"><b>尚无可估算的记忆曲线</b><p className="quiet small">做一道相关题目后，这里会出现回顾与预测。单独的审题、计算失误不作为遗忘证据。</p></div>;
  }
  const past = memoryHistory(stat, 14), future = memoryCurve(stat, 42, 42);
  const x = (day: number) => 28 + (day + 14) / 56 * 316;
  const y = (value: number) => 98 - value * 80;
  const path = (points: MemoryCurvePoint[]) => points.map((p,i) => `${i ? 'L' : 'M'}${x(p.day).toFixed(2)},${y(p.value).toFixed(2)}`).join(' ');
  const days = Math.ceil((stat.dueAt - stat.asOf) / 86_400_000);
  return <div className="card kp-memory-card">
    <div className="kp-memory-stats">
      <div><b>{pct(stat.retention)}</b><span>当前有效负熵</span></div>
      <div><b>{stat.stabilityDays.toFixed(1)} 天</b><span>估算稳定度</span></div>
      <div><b>{days <= 0 ? '建议现在复习' : `约 ${days} 天后`}</b><span>{pct(stat.threshold)} 回流线</span></div>
    </div>
    <svg className="kp-memory-chart" viewBox="0 0 360 119" role="img" aria-label={`有效负熵：过去14天作答回放和未来42天的预测。当前${pct(stat.retention)}，警戒线${pct(stat.threshold)}。`}>
      <text x="2" y="20" className="kp-memory-label">100%</text><text x="2" y={y(stat.threshold) + 3} className="kp-memory-label">{pct(stat.threshold)}</text><text x="6" y="99" className="kp-memory-label">0%</text>
      <line x1="28" x2="344" y1={y(stat.threshold)} y2={y(stat.threshold)} className="kp-memory-threshold" />
      <line x1={x(0)} x2={x(0)} y1="18" y2="98" stroke="currentColor" opacity=".25" />
      <path d={path(past)} className="kp-memory-line" /><path d={path(future)} className="kp-memory-line" strokeDasharray="4 4" />
      <circle cx={x(0)} cy={y(stat.retention)} r="3" fill="var(--accent)" />
      <text x="28" y="114" className="kp-memory-label">−14 天</text><text x={x(0)} y="114" textAnchor="middle" className="kp-memory-label">今天</text><text x="344" y="114" textAnchor="end" className="kp-memory-label">+42 天</text>
    </svg>
    <p className="quiet small">实线按作答记录回放，虚线表示不再复习时的估算。当前依据 {stat.evidenceCount} 次相关作答，{stat.confidence === 'moderate' ? '已有多次间隔练习' : '证据有限，仅供参考'}；这不是正确率或分数预测，不改变题卡的到期时间。</p>
  </div>;
}
