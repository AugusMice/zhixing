import { useMemo, useState } from 'react';
import { useApp } from '../state/AppState';
import { masteryBand, weakKps } from '../engine/mastery';
import {
  attemptTotals,
  computeStreak,
  history,
  subjectAccuracy,
} from '../engine/stats';
import { typeLabel } from '../lib/answers';
import { dateKey, percent, pct, relativeTime, weekdayCN } from '../lib/format';
import { navigate } from '../lib/router';
import { Icon } from '../components/Icon';
import { Markdown } from '../components/Markdown';
import { MasteryBadge, PageHeader } from '../components/ui';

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

/**
 * 公式安全的紧凑题干预览：
 * - 图片替换为 [附图]
 * - 块级公式 $$...$$ 折叠为行内 $...$
 * - 仅在 $...$ 公式边界外截断，避免劈断 KaTeX 公式或退化为 [公式]
 */
function previewStemMarkdown(stem: string, maxLen = 110): string {
  if (!stem) return '';
  const text = stem
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' [附图] ')
    .replace(/\$\$([\s\S]*?)\$\$/g, (_m, tex: string) => {
      const clean = tex.replace(/\s+/g, ' ').trim();
      return clean ? `$${clean}$` : '';
    })
    .replace(/^\s*(?:#{1,6}\s+|>\s*)/gm, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (!text) return '';

  type Token = { kind: 'text' | 'math'; raw: string; weight: number };
  const tokens: Token[] = [];
  let i = 0;
  let buf = '';

  const flushText = () => {
    if (buf) {
      tokens.push({ kind: 'text', raw: buf, weight: buf.length });
      buf = '';
    }
  };

  while (i < text.length) {
    if (text[i] === '\\' && i + 1 < text.length && text[i + 1] === '$') {
      buf += '\\$';
      i += 2;
      continue;
    }
    if (text[i] === '$') {
      let j = i + 1;
      while (j < text.length) {
        if (text[j] === '\\' && j + 1 < text.length) {
          j += 2;
          continue;
        }
        if (text[j] === '$') break;
        j += 1;
      }
      if (j < text.length && j > i + 1) {
        flushText();
        const raw = text.slice(i, j + 1);
        const inner = text.slice(i + 1, j);
        const approxVisible = inner
          .replace(/\\[a-zA-Z]+/g, 'x')
          .replace(/[{}^_\\,\s]/g, '').length;
        const weight = Math.max(2, Math.min(24, approxVisible || 2));
        tokens.push({ kind: 'math', raw, weight });
        i = j + 1;
        continue;
      }
    }
    buf += text[i];
    i += 1;
  }
  flushText();

  let out = '';
  let used = 0;
  let truncated = false;

  for (const tok of tokens) {
    if (tok.kind === 'math') {
      if (used + tok.weight <= maxLen || out.length === 0) {
        out += tok.raw;
        used += tok.weight;
      } else {
        truncated = true;
        break;
      }
    } else if (used + tok.weight <= maxLen) {
      out += tok.raw;
      used += tok.weight;
    } else {
      const remain = Math.max(0, maxLen - used);
      if (remain > 0) {
        out += tok.raw.slice(0, remain).replace(/[*`_\\]+$/, '');
      }
      truncated = true;
      break;
    }
  }

  return truncated ? `${out.trimEnd()}…` : out;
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
  const { data, content, questions, questionsById, kpStats } = useApp();
  const [focus, setFocus] = useState<string[] | null>(() => readFocus());

  const totals = attemptTotals(data.attempts);
  const streak = computeStreak(data.dailyLog);
  const accuracyBySubject = subjectAccuracy(data.attempts, questions);
  const days = history(data, 14);
  const todayKey = dateKey();

  const peakDay = Math.max(0, ...days.map((d) => d.entry?.count ?? 0));
  const maxDay = Math.max(1, peakDay);
  const total14 = days.reduce((s, d) => s + (d.entry?.count ?? 0), 0);
  const activeDays = days.filter((d) => (d.entry?.count ?? 0) > 0).length;
  const avgPerDay = (total14 / 14).toFixed(1);

  const weakAll = weakKps(content.kps, kpStats, 12);

  // 视角：本页选过的优先，其次跟设置里的选考科目，最后兜底物化政；全取消回退全科
  const focusIds = useMemo(() => {
    const all = new Set(content.subjects.map((s) => s.id));
    const picked = (focus ?? data.settings.selectedSubjects ?? DEFAULT_FOCUS).filter((id) =>
      all.has(id),
    );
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
    const current = focusIds.includes(id)
      ? focusIds.filter((x) => x !== id)
      : [...focusIds, id];
    persistFocus(current.length > 0 ? current : content.subjects.map((s) => s.id));
  };

  /** 一键在「全科」与「只看选考」之间切换 */
  const allIds = content.subjects.map((s) => s.id);
  const allFocused = focusIds.length === allIds.length;
  const toggleAllFocus = () =>
    persistFocus(
      allFocused
        ? (data.settings.selectedSubjects ?? DEFAULT_FOCUS).filter((id) => allIds.includes(id))
        : allIds,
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

  const totalKps = content.kps.length;
  const explored = content.kps.filter((kp) => (kpStats.get(kp.id)?.attempts ?? 0) > 0).length;
  const coverageRatio = totalKps > 0 ? explored / totalKps : null;
  const recent = data.attempts.slice(-8).reverse();

  return (
    <div className="obs-view stats-view">
      <PageHeader
        title="学习记录"
        subtitle="展示本地及云端同步后的练习统计与薄弱知识点"
        right={
          <button type="button" className="obs-link-btn" onClick={() => navigate('/advisor')}>
            <span>备考分析</span>
            <Icon name="chevron-right" size={14} />
          </button>
        }
      />

      {/* Refined Subject Focus Rail */}
      <div className="stats-focus-bar" role="group" aria-label="选择视角科目">
        <span className="stats-focus-label">选科视角</span>
        <button
          type="button"
          className="stats-focus-chip stats-focus-toggle"
          onClick={toggleAllFocus}
        >
          {allFocused ? '只看选考' : '全科'}
        </button>
        <span className="stats-focus-sep" aria-hidden="true" />
        <div className="stats-focus-list">
          {content.subjects.map((subject) => {
            const on = focusIds.includes(subject.id);
            return (
              <button
                key={subject.id}
                type="button"
                className={`stats-focus-chip ${on ? 'is-on' : ''}`}
                style={{ ['--chip-color' as string]: subject.color }}
                aria-pressed={on}
                title={on ? '点击从视角移除' : '点击加入视角'}
                onClick={() => toggleFocus(subject.id)}
              >
                <i className="stats-focus-dot" aria-hidden="true" />
                <span>{subject.name}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 4-Column Telemetry KPI Strip (4×1 desktop, 2×2 compact — zero orphans) */}
      <div className="stats-kpi-grid">
        <div className="stats-kpi-card">
          <div className="stats-kpi-head">
            <span className="stats-kpi-label">累计答题</span>
            <span className="stats-kpi-code">TOTAL</span>
          </div>
          <div className="stats-kpi-val">
            {totals.count}
            <small>题</small>
          </div>
          <span className="stats-kpi-sub">{totals.correct} 道正确</span>
        </div>

        <div className="stats-kpi-card">
          <div className="stats-kpi-head">
            <span className="stats-kpi-label">正确率</span>
            <span className="stats-kpi-code">ACCURACY</span>
          </div>
          <div className={`stats-kpi-val ${totals.count > 0 ? 'is-brass' : ''}`}>
            {totals.count > 0 ? pct(totals.accuracy) : '—'}
          </div>
          <span className="stats-kpi-sub">
            {totals.count > 0 ? '全部作答统计' : '暂无作答记录'}
          </span>
        </div>

        <div className="stats-kpi-card">
          <div className="stats-kpi-head">
            <span className="stats-kpi-label">连续学习</span>
            <span className="stats-kpi-code">STREAK</span>
          </div>
          <div className={`stats-kpi-val ${streak > 0 ? 'is-brass' : ''}`}>
            {streak}
            <small>天</small>
          </div>
          <span className="stats-kpi-sub">今天没学不算断</span>
        </div>

        <div className="stats-kpi-card">
          <div className="stats-kpi-head">
            <span className="stats-kpi-label">覆盖知识点</span>
            <span className="stats-kpi-code">COVERAGE</span>
          </div>
          <div className="stats-kpi-val">
            {explored}
            <small>/{totalKps}</small>
          </div>
          <span className="stats-kpi-sub">
            {coverageRatio != null ? `已覆盖 ${pct(coverageRatio)} · 至少答过一题` : '做过至少一道题'}
          </span>
        </div>
      </div>

      {/* 14-Day Learning Cadence (Single Horizontal 14-Col Timeline + Proportional Heights) */}
      <section className="obs-panel stats-cadence-card" aria-label="近 14 天学习节律">
        <div className="stats-cadence-head">
          <div className="stats-cadence-title-group">
            <span className="stats-kicker">14-DAY CADENCE</span>
            <h2>近 14 天学习节律</h2>
            <div className="stats-cadence-legend">
              <span className="stats-legend-chip">
                <i className="stats-swatch-total" aria-hidden="true" />
                答题量
              </span>
              <span className="stats-legend-chip">
                <i className="stats-swatch-ok" aria-hidden="true" />
                正确占比
              </span>
            </div>
          </div>
          <div className="stats-cadence-total">
            <strong>{total14}</strong>
            <small>题</small>
          </div>
        </div>

        <div className="stats-cadence-scroll">
          <div className="stats-cadence-stage">
            <div className="stats-cadence-plot">
              {/* Dashed calibration reference lines at 100% and 50% */}
              <div className="stats-cadence-guides" aria-hidden="true">
                <div className="stats-guide-line stats-guide-line--top">
                  <span>{peakDay > 0 ? peakDay : '—'}</span>
                </div>
                <div className="stats-guide-line stats-guide-line--mid">
                  <span>{peakDay >= 2 ? Math.round(peakDay / 2) : ''}</span>
                </div>
              </div>

              <div className="stats-cadence-grid">
                {days.map((day, i) => {
                  const entry = day.entry;
                  const count = entry?.count ?? 0;
                  const correct = entry?.correct ?? 0;
                  const acc = count > 0 ? correct / count : 0;
                  const heightPct =
                    count > 0 ? Math.max(10, Math.round((count / maxDay) * 100)) : 0;
                  const okPct = count > 0 ? Math.round(acc * 100) : 0;
                  const isToday = day.key === todayKey;
                  const mmdd = day.key.slice(5);
                  const tipAlign =
                    i <= 1 ? 'tip-left' : i >= days.length - 2 ? 'tip-right' : '';
                  const dayWeekday = weekdayCN(new Date(`${day.key}T00:00:00`).getTime());
                  const tipLabel = `${mmdd} · ${count} 题 · ${count > 0 ? percent(acc) : '未作答'}`;

                  return (
                    <div
                      key={day.key}
                      className={`stats-bar-col ${isToday ? 'is-today' : ''} ${count > 0 ? 'has-data' : ''}`}
                      tabIndex={0}
                      aria-label={tipLabel}
                    >
                      <span className={`stats-bar-tip ${tipAlign}`} role="tooltip">
                        {tipLabel}
                      </span>
                      <div className="stats-bar-track">
                        {count > 0 ? (
                          <div
                            className="stats-bar-fill"
                            style={{ height: `${heightPct}%` }}
                          >
                            <div
                              className="stats-bar-ok"
                              style={{ height: `${okPct}%` }}
                            />
                          </div>
                        ) : (
                          <div className="stats-bar-fill is-empty" />
                        )}
                      </div>
                      <span className="stats-bar-num">{count > 0 ? count : '·'}</span>
                      <span className="stats-bar-day">{dayWeekday}</span>
                      <i
                        className={`stats-today-dot ${isToday ? 'is-visible' : ''}`}
                        aria-hidden="true"
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        <div className="stats-cadence-foot">
          <div className="stats-cadence-metrics">
            <span>
              活跃 <strong>{activeDays}/14</strong> 天
            </span>
            <i className="stats-foot-dot" aria-hidden="true" />
            <span>
              日均 <strong>{avgPerDay}</strong> 题
            </span>
            <i className="stats-foot-dot" aria-hidden="true" />
            <span>
              单日峰值 <strong>{peakDay}</strong> 题
            </span>
          </div>
          <span className="stats-cadence-scale-hint">柱高按 14 日峰值比例校准</span>
        </div>
      </section>

      {/* 2-Column Analytical Bento Grid */}
      <div className="stats-bento-grid">
        {/* Left Card: Subject Accuracy */}
        <section className="obs-panel stats-bento-card">
          <div className="stats-card-head">
            <div>
              <span className="stats-kicker">ACCURACY</span>
              <h2>科目正确率</h2>
            </div>
            <span className="stats-card-meta">{visibleSubjects.length} 科视角</span>
          </div>
          <div className="stats-subj-list">
            {visibleSubjects.map((subject) => {
              const acc = accuracyBySubject.get(subject.id);
              const widthPct = acc ? Math.max(4, Math.min(100, Math.round(acc.accuracy * 100))) : 0;
              return (
                <div
                  key={subject.id}
                  className="stats-subj-row"
                  style={{ ['--subj-color' as string]: subject.color }}
                >
                  <div className="stats-subj-top">
                    <div className="stats-subj-name">
                      <i className="stats-subj-dot" aria-hidden="true" />
                      <strong>{subject.name}</strong>
                    </div>
                    <div className="stats-subj-stat">
                      {acc ? (
                        <>
                          <strong className="stats-subj-pct">{pct(acc.accuracy)}</strong>
                          <span className="stats-subj-count">{acc.count} 题</span>
                        </>
                      ) : (
                        <span className="stats-subj-empty">未开始</span>
                      )}
                    </div>
                  </div>
                  <div className="stats-subj-meter" role="presentation">
                    <span
                      className="stats-subj-meter-fill"
                      style={{ width: `${widthPct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Right Card: Mastery Distribution */}
        <section className="obs-panel stats-bento-card">
          <div className="stats-card-head">
            <div>
              <span className="stats-kicker">MASTERY</span>
              <h2>掌握度分布</h2>
            </div>
            <span className="stats-card-meta">共 {totalKps} 个知识点</span>
          </div>
          <div className="stats-mastery-body">
            <div className="stats-stack-bar" role="img" aria-label="掌握度分布">
              {bands.map((b) =>
                b.count > 0 ? (
                  <span
                    key={b.label}
                    className={`stats-stack-seg tone-${b.tone}`}
                    style={{ flex: b.count }}
                    title={`${b.label} ${b.count}（${totalKps > 0 ? pct(b.count / totalKps) : '0%'}）`}
                  />
                ) : null,
              )}
            </div>

            <div className="stats-legend-grid">
              {bands.map((b) => {
                const share = totalKps > 0 ? pct(b.count / totalKps) : '0%';
                return (
                  <div
                    key={b.label}
                    className={`stats-legend-cell ${b.count === 0 ? 'is-zero' : ''}`}
                  >
                    <div className="stats-legend-top">
                      <i className={`stats-legend-swatch tone-${b.tone}`} aria-hidden="true" />
                      <span className="stats-legend-name">{b.label}</span>
                    </div>
                    <div className="stats-legend-vals">
                      <strong>{b.count}</strong>
                      <span>{share}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      </div>

      {/* Weak Knowledge Points */}
      {weak.length > 0 && (
        <section className="obs-section">
          <div className="obs-section-head">
            <div>
              <span className="obs-section-code">WEAK</span>
              <h2>薄弱知识点</h2>
            </div>
            <div className="obs-section-actions">
              <button type="button" className="obs-link-btn" onClick={() => navigate('/star')}>
                <span>知识图谱</span>
                <Icon name="chevron-right" size={14} />
              </button>
            </div>
          </div>
          <div className="obs-panel stats-list-panel">
            <div className="stats-weak-list">
              {weak.map((kp) => {
                const stat = kpStats.get(kp.id);
                const subject = content.subjectsById.get(kp.subjectId);
                const mastery = stat?.mastery ?? null;
                const fillPct =
                  mastery == null ? 0 : Math.max(4, Math.min(100, Math.round(mastery * 100)));
                return (
                  <div
                    key={kp.id}
                    className="stats-weak-row"
                    role="button"
                    tabIndex={0}
                    onClick={() => navigate(`/kp/${kp.id}`)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        navigate(`/kp/${kp.id}`);
                      }
                    }}
                  >
                    <div
                      className="stats-row-bar"
                      style={{ background: subject?.color ?? 'var(--obs-brass)' }}
                    />
                    <div className="stats-weak-main">
                      <div className="stats-weak-top">
                        <strong>{kp.name}</strong>
                        {subject && (
                          <span
                            className="stats-subj-pill"
                            style={{ ['--subj-color' as string]: subject.color }}
                          >
                            <i className="stats-subj-pill-dot" aria-hidden="true" />
                            {subject.name}
                          </span>
                        )}
                        <MasteryBadge mastery={mastery} />
                      </div>
                      <div className="stats-weak-meter" role="presentation">
                        <span style={{ width: `${fillPct}%` }} />
                      </div>
                    </div>
                    <Icon name="chevron-right" size={16} className="stats-row-chevron" />
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* Recent Attempts */}
      <section className="obs-section">
        <div className="obs-section-head">
          <div>
            <span className="obs-section-code">RECENT</span>
            <h2>最近作答</h2>
          </div>
        </div>
        {recent.length === 0 ? (
          <div className="obs-panel stats-empty-card">
            <p>还没有作答记录，完成第一道题后这里会记录你的近期轨迹。</p>
          </div>
        ) : (
          <div className="obs-panel stats-list-panel">
            <div className="stats-recent-list">
              {recent.map((a) => {
                const q = questionsById.get(a.qid);
                if (!q) return null;
                const subject = content.subjectsById.get(q.subjectId);
                const firstKp = q.kpIds[0];
                return (
                  <div key={a.id} className="stats-recent-row">
                    <div
                      className={`stats-row-bar ${a.correct ? 'is-ok' : 'is-bad'}`}
                      aria-hidden="true"
                    />
                    <div className="stats-recent-main">
                      <div className="stats-recent-meta">
                        {subject && (
                          <span
                            className="stats-subj-pill"
                            style={{ ['--subj-color' as string]: subject.color }}
                          >
                            <i className="stats-subj-pill-dot" aria-hidden="true" />
                            {subject.name}
                          </span>
                        )}
                        <span className={`stats-status-pill ${a.correct ? 'is-ok' : 'is-bad'}`}>
                          {a.correct ? '正确' : '待复盘'}
                        </span>
                        <span className="stats-type-tag">{typeLabel(q.type)}</span>
                        <span className="stats-recent-time">{relativeTime(a.ts)}</span>
                      </div>
                      <div className="stats-q-stem">
                        <Markdown inline source={previewStemMarkdown(q.stem, 110)} />
                      </div>
                    </div>
                    {firstKp && (
                      <button
                        type="button"
                        className="stats-theory-btn"
                        onClick={() => navigate(`/kp/${firstKp}`)}
                      >
                        查看理论
                      </button>
                    )}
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
