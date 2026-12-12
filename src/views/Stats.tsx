import { useMemo, useState } from 'react';
import { useApp } from '../state/AppState';
import {
  masteryBand,
  weakKps,
} from '../engine/mastery';
import {
  attemptTotals,
  computeStreak,
  history,
  subjectAccuracy,
} from '../engine/stats';
import { typeLabel } from '../lib/answers';
import { percent, pct, relativeTime, weekdayCN } from '../lib/format';
import { plainText } from '../lib/text';
import { navigate } from '../lib/router';
import { Icon } from '../components/Icon';
import '../styles-advisor.css';
import {
  MasteryBadge,
  Meter,
  PageHeader,
  SectionHead,
} from '../components/ui';

const FOCUS_KEY = 'zx-advisor-focus';
const DEFAULT_FOCUS = ['physics', 'chemistry', 'politics'];

function readFocus(): string[] | null {
  try {
    const raw = window.localStorage.getItem(FOCUS_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return null;
    const ids = parsed.filter((v): v is string => typeof v === 'string');
    return ids.length > 0 ? ids : null;
  } catch {
    return null;
  }
}

const BAND_TONES: Record<string, string> = {
  未探索: 'none',
  薄弱: 'weak',
  待巩固: 'shaky',
  一般: 'ok',
  熟练: 'good',
  精通: 'mastered',
};

export function Stats() {
  const { data, content, questions, kpStats } = useApp();
  const [focus, setFocus] = useState<string[] | null>(() => readFocus());
  const totals = attemptTotals(data.attempts);
  const streak = computeStreak(data.dailyLog);
  const accuracyBySubject = subjectAccuracy(data.attempts, questions);
  const days = history(data, 14);
  const maxDay = Math.max(1, ...days.map((d) => d.entry?.count ?? 0));
  const total14 = days.reduce((s, d) => s + (d.entry?.count ?? 0), 0);
  const weakAll = weakKps(content.kps, kpStats, 12);

  // 视角：本页选过的优先，其次跟设置里的选考科目，最后兜底物化政；全取消回退全科
  const focusIds = useMemo(() => {
    const all = new Set(content.subjects.map((s) => s.id));
    const picked = (focus ?? data.settings.selectedSubjects ?? DEFAULT_FOCUS).filter((id) => all.has(id));
    return picked.length > 0 ? picked : [...all];
  }, [focus, data.settings.selectedSubjects, content.subjects]);

  const persistFocus = (next: string[]) => {
    setFocus(next);
    try {
      window.localStorage.setItem(FOCUS_KEY, JSON.stringify(next));
    } catch {
      /* 隐私模式下存不住，当次会话仍然生效 */
    }
  };

  const toggleFocus = (id: string) => {
    const current = focusIds.includes(id) ? focusIds.filter((x) => x !== id) : [...focusIds, id];
    persistFocus(current.length > 0 ? current : content.subjects.map((s) => s.id));
  };

  /** 一键在「全科」与「只看选考」之间切换 */
  const allIds = content.subjects.map((s) => s.id);
  const allFocused = focusIds.length === allIds.length;
  const toggleAllFocus = () =>
    persistFocus(
      allFocused ? (data.settings.selectedSubjects ?? DEFAULT_FOCUS).filter((id) => allIds.includes(id)) : allIds,
    );

  const visibleSubjects = content.subjects.filter((s) => focusIds.includes(s.id));
  const weak = weakAll.filter((kp) => focusIds.includes(kp.subjectId)).slice(0, 6);

  const bands = useMemo(() => {
    const order = ['未探索', '薄弱', '待巩固', '一般', '熟练', '精通'];
    const map = new Map(order.map((label) => [label, 0]));
    for (const kp of content.kps) {
      const label = masteryBand(kpStats.get(kp.id)?.mastery ?? null).label;
      map.set(label, (map.get(label) ?? 0) + 1);
    }
    return order.map((label) => ({
      label,
      count: map.get(label) ?? 0,
      tone: BAND_TONES[label] ?? 'none',
    }));
  }, [content.kps, kpStats]);

  const explored = content.kps.filter((kp) => (kpStats.get(kp.id)?.attempts ?? 0) > 0).length;
  const recent = data.attempts.slice(-8).reverse();

  return (
    <div className="obs-view">
      <PageHeader
        title="统计"
        subtitle="数据只存在这台设备"
        right={
          <button className="obs-link-btn" onClick={() => navigate('/advisor')}>
            一诊参谋 →
          </button>
        }
      />

      <div className="adv-focus" role="group" aria-label="选择视角科目">
        <span className="adv-focus-label">选科视角</span>
        <button type="button" className="adv-focus-chip adv-focus-all" onClick={toggleAllFocus}>
          {allFocused ? '只看选考' : '全科'}
        </button>
        {content.subjects.map((subject) => {
          const on = focusIds.includes(subject.id);
          return (
            <button
              key={subject.id}
              type="button"
              className={`adv-focus-chip ${on ? 'is-on' : ''}`}
              aria-pressed={on}
              title={on ? '点击从视角移除' : '点击加入视角'}
              onClick={() => toggleFocus(subject.id)}
            >
              {subject.name}
            </button>
          );
        })}
      </div>

      <div className="obs-console-metrics">
        <div className="obs-metric">
          <span className="obs-metric-label">累计答题</span>
          <div className="obs-metric-val">{totals.count}</div>
          <span className="obs-metric-sub">{totals.correct} 道正确</span>
        </div>
        <div className="obs-metric">
          <span className="obs-metric-label">正确率</span>
          <div className="obs-metric-val">{pct(totals.accuracy)}</div>
          <span className="obs-metric-sub">全部作答</span>
        </div>
        <div className="obs-metric">
          <span className="obs-metric-label">连续学习</span>
          <div className="obs-metric-val">{streak}</div>
          <span className="obs-metric-sub">天 · 今天没学不算断</span>
        </div>
        <div className="obs-metric">
          <span className="obs-metric-label">覆盖知识点</span>
          <div className="obs-metric-val">
            {explored}<small>/{content.kps.length}</small>
          </div>
          <span className="obs-metric-sub">做过至少一道题</span>
        </div>
      </div>

      <section className="obs-panel">
        <div className="obs-panel-head">
          <div>
            <h2 style={{ margin: 0, fontSize: '1rem', fontWeight: 500 }}>近 14 天学习节律</h2>
            <p style={{ margin: '4px 0 0', fontSize: '0.78rem', color: 'var(--obs-ink-3)' }}>柱高是该日答题量，金色部分为正确率</p>
          </div>
          <span style={{ fontSize: '1.1rem', fontWeight: 500, color: 'var(--obs-brass)' }}>{total14} 题</span>
        </div>
        <div className="obs-cadence-bars">
          {days.map((day, i) => {
            const entry = day.entry;
            const count = entry?.count ?? 0;
            const acc = count > 0 ? (entry?.correct ?? 0) / count : 0;
            return (
              <div key={day.key} className={`obs-bar-col ${new Date(`${day.key}T00:00:00`).toDateString() === new Date().toDateString() ? 'is-today' : ''}`}>
                <div className="obs-bar-track" title={`${day.key} · ${count} 题 · 正确率 ${percent(acc)}`}>
                  <div className={`obs-bar-fill ${count === 0 ? 'is-empty' : ''}`}>
                    {count > 0 && (
                      <div
                        className="obs-bar-ok"
                        style={{ height: `${acc * 100}%` }}
                      />
                    )}
                  </div>
                </div>
                <span className="obs-bar-num">{count > 0 ? count : '—'}</span>
                <span className="obs-bar-day">
                  {i % 2 === 0 ? weekdayCN(new Date(`${day.key}T00:00:00`).getTime()) : ''}
                </span>
              </div>
            );
          })}
        </div>
      </section>

      <section className="obs-section">
        <div className="obs-section-head">
          <div>
            <span className="obs-section-code">ACCURACY</span>
            <h2>科目正确率</h2>
          </div>
        </div>
        <div className="obs-panel">
          <div className="obs-table">
            {visibleSubjects.map((subject) => {
              const acc = accuracyBySubject.get(subject.id);
              return (
                <div key={subject.id} className="obs-table-row">
                  <div
                    className="obs-row-stripe"
                    style={{ background: subject.color }}
                  />
                  <div className="obs-row-main">
                    <div className="obs-row-title">
                      <strong>{subject.name}</strong>
                      <span className="obs-row-subj">
                        {acc ? `${pct(acc.accuracy)} · ${acc.count} 题` : '未开始'}
                      </span>
                    </div>
                    <Meter
                      value={acc?.accuracy ?? null}
                      tone="accent"
                      height={2}
                      className="accuracy-meter"
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      <section className="obs-section">
        <div className="obs-section-head">
          <div>
            <span className="obs-section-code">MASTERY</span>
            <h2>掌握度分布</h2>
          </div>
        </div>
        <div className="obs-panel">
          <div style={{ padding: '20px 22px' }}>
            <div className="stack-bar" role="img" aria-label="掌握度分布">
              {bands.map((b) =>
                b.count > 0 ? (
                  <span
                    key={b.label}
                    className={`stack-seg tone-${b.tone}`}
                    style={{ flex: b.count }}
                    title={`${b.label} ${b.count}`}
                  />
                ) : null,
              )}
            </div>
            <div className="legend-grid" style={{ marginTop: '14px' }}>
              {bands.map((b) => (
                <div key={b.label} className="legend-item">
                  <i className={`legend-swatch tone-${b.tone}`} />
                  <span>{b.label}</span>
                  <strong>{b.count}</strong>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {weak.length > 0 && (
        <section className="obs-section">
          <div className="obs-section-head">
            <div>
              <span className="obs-section-code">WEAK</span>
              <h2>最该补的洞</h2>
            </div>
            <div className="obs-section-actions">
              <button className="obs-link-btn" onClick={() => navigate('/star')}>
                星图 <Icon name="chevron-right" size={14} />
              </button>
            </div>
          </div>
          <div className="obs-panel">
            <div className="obs-table">
              {weak.map((kp) => {
                const stat = kpStats.get(kp.id);
                return (
                  <div
                    key={kp.id}
                    className="obs-table-row"
                    role="button"
                    tabIndex={0}
                    onClick={() => navigate(`/kp/${kp.id}`)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') navigate(`/kp/${kp.id}`);
                    }}
                    style={{ cursor: 'pointer' }}
                  >
                    <div
                      className="obs-row-stripe"
                      style={{
                        background: content.subjectsById.get(kp.subjectId)?.color ?? 'var(--obs-brass)',
                      }}
                    />
                    <div className="obs-row-main">
                      <div className="obs-row-title">
                        <strong>{kp.name}</strong>
                        <MasteryBadge mastery={stat?.mastery ?? null} />
                      </div>
                      <Meter value={stat?.mastery ?? null} tone="weak" height={2} />
                    </div>
                    <Icon name="chevron-right" size={16} style={{ color: 'var(--obs-ink-2)' }} />
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      )}

      <section className="obs-section">
        <div className="obs-section-head">
          <div>
            <span className="obs-section-code">RECENT</span>
            <h2>最近作答</h2>
          </div>
        </div>
        {recent.length === 0 ? (
          <div className="obs-empty-inline">
            <p>还没有作答记录。</p>
          </div>
        ) : (
          <div className="obs-panel">
            <div className="obs-table">
              {recent.map((a) => {
                const q = questions.find((item) => item.id === a.qid);
                if (!q) return null;
                return (
                  <div key={a.id} className="obs-table-row">
                    <div
                      className="obs-row-stripe"
                      style={{ background: a.correct ? 'var(--ok)' : 'var(--bad)' }}
                    />
                    <div className="obs-row-main">
                      <div className="obs-row-title">
                        <span style={{ fontSize: '0.74rem', color: 'var(--obs-ink-3)' }}>
                          {typeLabel(q.type)}
                        </span>
                        <span style={{ fontSize: '0.68rem', color: 'var(--obs-ink-3)', marginLeft: 'auto' }}>
                          {relativeTime(a.ts)}
                        </span>
                      </div>
                      <p style={{ margin: 0, fontSize: '0.88rem', color: 'var(--obs-ink)', lineHeight: 1.4 }}>
                        {plainText(q.stem, 90)}
                      </p>
                    </div>
                    <button
                      className="obs-btn obs-btn--ghost"
                      style={{ fontSize: '0.78rem', padding: '7px 12px', marginLeft: 'auto', flexShrink: 0 }}
                      onClick={() => q.kpIds[0] && navigate(`/kp/${q.kpIds[0]}`)}
                    >
                      理论
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
