import { useEffect, useId, useMemo, useState } from 'react';
import { useApp } from '../state/AppState';
import {
  buildAdvisorReport,
  targetGap,
  type CauseDim,
  type SubjectEstimate,
  type TimedPaperRun,
  type UpgradeCandidate,
  type SinkHole,
} from '../engine/advisor';
import { computeKpMemoryStats } from '../engine/kpMemory';
import { loadAllPaperExams, onPaperExamMutation, type PaperExamSession } from '../papers/exam';
import { PAPERS, getPaper } from '../papers';
import { PageHeader, Ring } from '../components/ui';
import { Markdown } from '../components/Markdown';
import { navigate } from '../lib/router';
import '../styles-advisor.css';

const TARGET_KEY = 'zx-advisor-target';
const FOCUS_KEY = 'zx-advisor-focus';
/** 默认按物化政这三科盯，和冲刺期的备考重心一致 */
const DEFAULT_FOCUS = ['physics', 'chemistry', 'politics'];

const CONFIDENCE_LABEL: Record<string, string> = { high: '置信 高', medium: '置信 中', low: '置信 低' };

/**
 * 将题干整理为适合列表行内展示的紧凑 Markdown：
 * - 图片替换为 [附图]
 * - 块级公式 $$...$$ 转为行内公式 $...$，避免撑破列表行
 * - 仅在 $...$ 公式边界之外安全截断，避免劈断 KaTeX 公式或产生 [公式] 占位
 */
function previewStemMarkdown(stem: string, maxChars = 110): string {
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
      if (used + tok.weight <= maxChars || out.length === 0) {
        out += tok.raw;
        used += tok.weight;
      } else {
        truncated = true;
        break;
      }
    } else if (used + tok.weight <= maxChars) {
      out += tok.raw;
      used += tok.weight;
    } else {
      const remain = Math.max(0, maxChars - used);
      if (remain > 0) {
        out += tok.raw.slice(0, remain).replace(/[*`_\\]+$/, '');
      }
      truncated = true;
      break;
    }
  }

  return truncated ? `${out.trimEnd()}…` : out;
}

/** 把已交卷的真题卷转成估分可用的限时样本；做两分钟就退的也保留，交给准入判定 */
function toRuns(sessions: Record<string, PaperExamSession>): TimedPaperRun[] {
  const out: TimedPaperRun[] = [];
  for (const s of Object.values(sessions)) {
    if (s.status !== 'submitted') continue;
    if (s.score == null || s.maxScore == null || s.maxScore <= 0) continue;
    const paper = getPaper(s.paperId);
    if (!paper) continue;
    const answered = Object.values(s.answers).filter((v) => v != null && v !== '').length;
    const submittedAt = s.submittedAt ?? Date.now();
    out.push({
      paperId: s.paperId,
      subjectId: paper.subjectId,
      score: s.score,
      maxScore: s.maxScore,
      durationMinutes: s.durationMinutes || paper.durationMinutes,
      elapsedMs: Math.max(0, submittedAt - s.startedAt),
      submittedAt,
      timedOut: submittedAt >= s.endsAt - 1_500,
      blankCount: Math.max(0, (s.questionCount ?? 0) - answered),
    });
  }
  return out;
}

function readTargets(): Record<string, number> {
  try {
    const raw = window.localStorage.getItem(TARGET_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const out: Record<string, number> = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (typeof v === 'number' && Number.isFinite(v) && v > 0) out[k] = v;
    }
    return out;
  } catch {
    return {};
  }
}

function fmtMinutes(ms: number): string {
  const sec = Math.round(ms / 1000);
  return sec >= 60 ? `${Math.round(sec / 60)} 分` : `${sec} 秒`;
}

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

/** 五维雷达：五个轴固定顺序，半径按相对严重度，带径向深度填充与活跃顶点锚点 */
function CauseRadarChart({ dims }: { dims: CauseDim[] }) {
  const gradId = useId();
  const width = 248;
  const height = 232;
  const cx = width / 2;
  const cy = height / 2 + 2;
  const r = 74;
  const hasAny = dims.some((d) => d.count > 0);

  const point = (i: number, ratio: number) => {
    const angle = (Math.PI * 2 * i) / dims.length - Math.PI / 2;
    return [cx + Math.cos(angle) * r * ratio, cy + Math.sin(angle) * r * ratio] as const;
  };
  const ringPath = (ratio: number) =>
    dims
      .map((_, i) => {
        const [x, y] = point(i, ratio);
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');
  const shapeCoords = dims.map((dim, i) => point(i, Math.max(0.05, dim.severity)));
  const shape = shapeCoords.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');

  return (
    <svg
      className="adv-radar"
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label="五维战损归因雷达图"
    >
      <defs>
        <radialGradient id={gradId} cx="50%" cy="50%" r="58%">
          <stop offset="0%" stopColor="var(--adv-radar-core)" stopOpacity="0.48" />
          <stop offset="68%" stopColor="var(--adv-radar-edge)" stopOpacity="0.24" />
          <stop offset="100%" stopColor="var(--adv-radar-edge)" stopOpacity="0.08" />
        </radialGradient>
      </defs>

      {[0.25, 0.5, 0.75, 1].map((ratio) => (
        <polygon
          key={ratio}
          className={`adv-radar-ring${ratio < 1 ? ' is-inner' : ' is-outer'}`}
          points={ringPath(ratio)}
        />
      ))}

      {dims.map((dim, i) => {
        const [x, y] = point(i, 1);
        return <line key={dim.cause} className="adv-radar-axis" x1={cx} y1={cy} x2={x} y2={y} />;
      })}

      <circle className="adv-radar-origin" cx={cx} cy={cy} r="2" />

      <polygon
        className={`adv-radar-shape${hasAny ? '' : ' is-empty'}`}
        fill={hasAny ? `url(#${gradId})` : 'transparent'}
        points={shape}
      />

      {hasAny &&
        dims.map((dim, i) => {
          if (dim.count <= 0) return null;
          const [x, y] = shapeCoords[i];
          return (
            <g key={`dot-${dim.cause}`}>
              <circle className="adv-radar-dot-halo" cx={x} cy={y} r="5.5" />
              <circle className="adv-radar-dot" cx={x} cy={y} r="3" />
            </g>
          );
        })}

      {dims.map((dim, i) => {
        const [x, y] = point(i, 1.26);
        return (
          <text
            key={dim.cause}
            className={`adv-radar-label${dim.count > 0 ? ' is-hot' : ''}`}
            x={x}
            y={y}
            textAnchor={Math.abs(x - cx) < 8 ? 'middle' : x > cx ? 'start' : 'end'}
            dominantBaseline={y > cy + 8 ? 'hanging' : y < cy - 8 ? 'auto' : 'middle'}
          >
            {dim.label}
            {dim.count > 0 ? ` ${dim.count}` : ''}
          </text>
        );
      })}
    </svg>
  );
}

export function Advisor() {
  const { content, questions, data, kpStats, startQueue } = useApp();
  const [sessions, setSessions] = useState<Record<string, PaperExamSession>>({});
  const [targets, setTargets] = useState<Record<string, number>>(() => readTargets());
  const [focus, setFocus] = useState<string[] | null>(() => readFocus());
  const [loaded, setLoaded] = useState(false);
  const attempts = data.attempts;

  useEffect(() => {
    let alive = true;
    const reload = () => {
      void loadAllPaperExams().then((all) => {
        if (alive) {
          setSessions(all);
          setLoaded(true);
        }
      });
    };
    reload();
    const off = onPaperExamMutation(reload);
    return () => {
      alive = false;
      off();
    };
  }, []);

  // 科目顺序跟内容包一致，空科目也照常出现（刚好提示还没解锁）
  const subjectIds = useMemo(() => content.subjects.map((s) => s.id), [content.subjects]);

  // 聚焦科目：用户在本页选过的优先，其次跟「选考科目」设置，最后兜底物化政；全部取消时回退成全科
  const focusIds = useMemo(() => {
    const all = new Set(subjectIds);
    const picked = (focus ?? data.settings.selectedSubjects ?? DEFAULT_FOCUS).filter((id) => all.has(id));
    return picked.length > 0 ? picked : subjectIds;
  }, [focus, data.settings.selectedSubjects, subjectIds]);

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
    persistFocus(current.length > 0 ? current : subjectIds);
  };

  /** 一键在「全科」与「只看选考」之间切换 */
  const allFocused = focusIds.length === subjectIds.length;
  const toggleAllFocus = () =>
    persistFocus(
      allFocused
        ? (data.settings.selectedSubjects ?? DEFAULT_FOCUS).filter((id) => subjectIds.includes(id))
        : subjectIds,
    );

  const memory = useMemo(
    () => computeKpMemoryStats(content.kps, questions, attempts),
    [content.kps, questions, attempts],
  );

  const runs = useMemo(() => toRuns(sessions), [sessions]);

  const report = useMemo(
    () =>
      buildAdvisorReport({
        kps: content.kps,
        kpStats,
        memory,
        questionCountByKp: content.questionCountByKp,
        questions,
        attempts,
        runs,
        subjectIds: focusIds,
        targets,
      }),
    [content.kps, content.questionCountByKp, kpStats, memory, questions, attempts, runs, focusIds, targets],
  );

  // 黑洞也只看聚焦科目，避免把不看的分心科目塞进来
  const holes = useMemo(
    () => report.sinkHoles.filter((hole) => focusIds.includes(hole.subjectId)),
    [report.sinkHoles, focusIds],
  );

  // 板块 -> 可练题目，用于「去练这块」
  const qidsByKp = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const q of questions) {
      for (const kpId of q.kpIds) {
        const arr = map.get(kpId) ?? [];
        arr.push(q.id);
        map.set(kpId, arr);
      }
    }
    return map;
  }, [questions]);

  const setTarget = (subjectId: string, raw: string) => {
    const next = { ...targets };
    const val = Number(raw);
    if (!raw.trim() || !Number.isFinite(val) || val <= 0) delete next[subjectId];
    else next[subjectId] = val;
    setTargets(next);
    try {
      window.localStorage.setItem(TARGET_KEY, JSON.stringify(next));
    } catch {
      /* 隐私模式下存不住，当次会话仍然生效 */
    }
  };

  const practiceBlock = (up: UpgradeCandidate) => {
    const qids = up.kpIds.flatMap((kpId) => qidsByKp.get(kpId) ?? []).slice(0, 10);
    if (qids.length === 0) return;
    if (startQueue(`补短板 · ${up.block}`, qids, 'random')) navigate('/session');
  };

  const practiceHole = (hole: SinkHole) => {
    if (startQueue('补黑洞 · 单题配速', [hole.qid], 'random')) navigate('/session');
  };

  const subjectName = (id: string) => content.subjectsById.get(id)?.name ?? id;
  const subjectColor = (id: string) => content.subjectsById.get(id)?.color ?? 'var(--obs-brass)';
  const unlockedCount = report.estimates.length - report.lockedCount;

  const renderEstimate = (est: SubjectEstimate) => {
    const target = targets[est.subjectId] ?? null;
    const gap = targetGap(est.score, target);
    const papers = PAPERS.filter((p) => p.subjectId === est.subjectId);
    const color = subjectColor(est.subjectId);
    const cardStyle = { ['--subj-color' as string]: color };

    if (!est.gate.unlocked) {
      return (
        <article className="adv-estimate is-locked" key={est.subjectId} style={cardStyle}>
          <div className="adv-estimate-top">
            <span className="adv-subject">
              <i aria-hidden="true" />
              {subjectName(est.subjectId)}
            </span>
            <span className="adv-scale">未解锁</span>
          </div>
          <p className="adv-locked-copy">
            {est.gate.reason}。<strong>限时做完 1 套真题卷</strong>才给估分，两分钟就退的不算。
          </p>
          {papers.length > 0 && (
            <button
              type="button"
              className="obs-btn obs-btn--ghost adv-btn-sm adv-locked-btn"
              onClick={() => navigate(`/paper/${papers[0].id}/take`)}
            >
              去限时实战
            </button>
          )}
        </article>
      );
    }

    const fullMark = est.fullMark ?? 0;
    const ratio = fullMark > 0 && est.score != null ? est.score / fullMark : 0;
    return (
      <article className="adv-estimate" key={est.subjectId} style={cardStyle}>
        <div className="adv-estimate-top">
          <span className="adv-subject">
            <i aria-hidden="true" />
            {subjectName(est.subjectId)}
          </span>
          <span className="adv-scale">
            {est.confidence ? CONFIDENCE_LABEL[est.confidence] : ''} · {est.gate.runs} 卷
          </span>
        </div>
        <div className="adv-score-row">
          <Ring value={ratio} color={color} label={est.score?.toFixed(0)} sub={`/${fullMark}`} />
          <div className="adv-score-main">
            <span className="adv-score-val">
              {est.score?.toFixed(1)}
              <small>分</small>
            </span>
            <span className="adv-score-range">
              区间 {est.low?.toFixed(0)} – {est.high?.toFixed(0)}
            </span>
          </div>
        </div>
        <div className="adv-breakdown">
          <div className="adv-breakdown-row">
            <span>知识掌握基线</span>
            <div className="adv-breakdown-track">
              <div className="adv-breakdown-fill" style={{ width: `${Math.round(est.chassis * 100)}%` }} />
            </div>
            <b>{Math.round(est.chassis * 100)}</b>
          </div>
          <div className="adv-breakdown-row">
            <span>限时实战</span>
            <div className="adv-breakdown-track">
              <div className="adv-breakdown-fill" style={{ width: `${Math.round(est.realRate * 100)}%` }} />
            </div>
            <b>{Math.round(est.realRate * 100)}</b>
          </div>
          <div className="adv-breakdown-row">
            <span>配速惩罚</span>
            <div className="adv-breakdown-track">
              <div
                className={`adv-breakdown-fill ${est.pacing < 0.9 ? 'is-warn' : ''}`}
                style={{ width: `${Math.round(est.pacing * 100)}%` }}
              />
            </div>
            <b>{Math.round(est.pacing * 100)}</b>
          </div>
        </div>
        <label className="adv-target">
          目标分
          <input
            type="number"
            inputMode="numeric"
            min={1}
            max={fullMark || undefined}
            value={target ?? ''}
            onChange={(e) => setTarget(est.subjectId, e.target.value)}
            aria-label={`${subjectName(est.subjectId)}目标分`}
          />
          {gap != null && (
            <span className={`adv-gap ${gap <= 0 ? 'is-over' : ''}`}>
              {gap > 0 ? `还差 ${gap.toFixed(0)}` : `已超 ${Math.abs(gap).toFixed(0)}`}
            </span>
          )}
        </label>
      </article>
    );
  };

  return (
    <div className="view obs-view adv-view">
      <PageHeader
        title="备考分析"
        subtitle="基于你的练习与限时模拟卷数据生成估分与提分建议"
        right={
          <div className="adv-head-actions">
            <button
              type="button"
              className="obs-btn obs-btn--ghost adv-btn-sm"
              onClick={() => navigate('/stats')}
            >
              学习记录
            </button>
          </div>
        }
      />

      <div className="adv-focus" role="group" aria-label="选择要盯的科目">
        <span className="adv-focus-label">备考重心</span>
        <button type="button" className="adv-focus-chip adv-focus-all" onClick={toggleAllFocus}>
          {allFocused ? '只看选考' : '全科'}
        </button>
        {content.subjects.map((subject) => {
          const on = focusIds.includes(subject.id);
          return (
            <button
              key={subject.id}
              type="button"
              className={`adv-focus-chip${on ? ' is-on' : ''}`}
              style={{ ['--subj-color' as string]: subject.color }}
              aria-pressed={on}
              onClick={() => toggleFocus(subject.id)}
            >
              <span className="adv-focus-dot" aria-hidden="true" />
              {subject.name}
            </button>
          );
        })}
      </div>

      <div className="adv-overview">
        <div className="adv-overview-cell">
          <span className="adv-overview-label">估分解锁（聚焦科目）</span>
          <span className={`adv-overview-val ${report.allUnlocked ? '' : 'is-locked'}`}>
            {unlockedCount} / {report.estimates.length}
          </span>
          <span className="adv-overview-sub">
            {report.allUnlocked ? '聚焦科目都可估分' : `还差 ${report.lockedCount} 科，做满限时卷即可解锁`}
          </span>
        </div>
        <div className="adv-overview-cell">
          <span className="adv-overview-label">沉没时间黑洞</span>
          <span className="adv-overview-val">{holes.length}</span>
          <span className="adv-overview-sub">慢且错，时间被偷走的题</span>
        </div>
        <div className="adv-overview-cell">
          <span className="adv-overview-label">提分性价比</span>
          <span className="adv-overview-val">{report.upgrades.length}</span>
          <span className="adv-overview-sub">考频高、还没稳的板块</span>
        </div>
      </div>

      <section className="obs-section">
        <div className="obs-section-head">
          <div>
            <span className="obs-section-code">ESTIMATE</span>
            <h2>模拟估分</h2>
          </div>
        </div>
        <div className="obs-panel adv-panel">
          <div className="adv-estimate-grid">
            {loaded && report.estimates.length > 0 ? (
              report.estimates.map(renderEstimate)
            ) : (
              <p className="adv-note">还没有科目数据。</p>
            )}
          </div>
          <p className="adv-note">
            估分 = 知识星图底盘 × 0.4 + 限时真题得分率 × 0.6，再按单题配速打折。没碰过的知识点按最保守的底盘算，
            所以底盘越低估分越紧。
          </p>
        </div>
      </section>

      <section className="obs-section">
        <div className="obs-section-head">
          <div>
            <span className="obs-section-code">ATTRIBUTION</span>
            <h2>五维战损归因</h2>
          </div>
        </div>
        <div className="obs-panel adv-radar-panel">
          <div className="adv-radar-wrap">
            <CauseRadarChart dims={report.causeRadar.dims} />
            <div className="adv-radar-side">
              <p className="adv-radar-head">{report.causeRadar.headline}</p>
              <p className="adv-note">
                近 60 天标了失误原因的错题 {report.causeRadar.total} 道，只统计备考重心科目。
              </p>
              {report.causeRadar.prescriptions.length > 0 && (
                <div className="adv-rx">
                  <span className="adv-rx-title">PRESCRIPTION · 处方</span>
                  <ol>
                    {report.causeRadar.prescriptions.map((rx) => (
                      <li key={rx.cause}>
                        <strong>{rx.label}</strong>：{rx.advice}
                      </li>
                    ))}
                  </ol>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      <section className="obs-section">
        <div className="obs-section-head">
          <div>
            <span className="obs-section-code">SINK HOLE</span>
            <h2>沉没时间黑洞</h2>
          </div>
        </div>
        <div className="obs-panel adv-panel">
          {holes.length === 0 ? (
            <p className="adv-note">近 30 天没有「磨了很久还答错」的题，配速还算干净。</p>
          ) : (
            <div className="adv-list">
              {holes.map((hole) => (
                <div className="adv-row" key={hole.qid}>
                  <span className="adv-row-bar" aria-hidden="true" />
                  <div className="adv-row-main">
                    <div className="adv-row-meta">
                      <span
                        className="adv-chip adv-chip--subject"
                        style={{ ['--subj-color' as string]: subjectColor(hole.subjectId) }}
                      >
                        <i className="adv-chip-dot" aria-hidden="true" />
                        {subjectName(hole.subjectId)}
                      </span>
                      <span>最慢 {fmtMinutes(hole.worstMs)}</span>
                      <span>超阈值 {fmtMinutes(hole.thresholdMs)}</span>
                      {hole.slowWrongCount > 1 && <span>{hole.slowWrongCount} 次</span>}
                    </div>
                    <div className="adv-row-stem">
                      <Markdown inline source={previewStemMarkdown(hole.stem, 110)} />
                    </div>
                  </div>
                  <div className="adv-row-act">
                    <button
                      type="button"
                      className="obs-btn obs-btn--ghost adv-btn-sm"
                      onClick={() => practiceHole(hole)}
                    >
                      重做
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
          <p className="adv-note">单选慢过 150 秒、多选/综合慢过 210 秒又答错，才算黑洞。</p>
        </div>
      </section>

      <section className="obs-section">
        <div className="obs-section-head">
          <div>
            <span className="obs-section-code">UPGRADE</span>
            <h2>提分性价比 Top 3</h2>
          </div>
        </div>
        <div className="obs-panel adv-panel">
          {report.upgrades.length === 0 ? (
            <p className="adv-note">板块题量还不够，先在各科里多练几题再来看排序。</p>
          ) : (
            <div className="adv-list">
              {report.upgrades.map((up, idx) => (
                <div className="adv-row adv-row--upgrade" key={`${up.subjectId}-${up.block}`}>
                  <span className={`adv-rank${idx === 0 ? ' is-top' : ''}`} aria-label={`第 ${idx + 1} 名`}>
                    {String(idx + 1).padStart(2, '0')}
                  </span>
                  <div className="adv-row-main">
                    <div className="adv-row-title">
                      <strong>{up.block}</strong>
                      <span
                        className="adv-chip adv-chip--subject"
                        style={{ ['--subj-color' as string]: subjectColor(up.subjectId) }}
                      >
                        <i className="adv-chip-dot" aria-hidden="true" />
                        {subjectName(up.subjectId)}
                      </span>
                      <span className="adv-chip is-hot">考频 {up.frequency.toFixed(1)}</span>
                      <span className="adv-chip">权重 {up.weight.toFixed(1)}</span>
                      <span className="adv-chip">可练 {up.questionCount} 题</span>
                    </div>
                    <div className="adv-row-meta">
                      <span>遗忘缺口 {Math.round(up.decay * 100)}</span>
                      <span>突破系数 {up.breakthrough.toFixed(1)}</span>
                      <span>掌握 {up.mastery == null ? '未接触' : `${Math.round(up.mastery * 100)}`}</span>
                    </div>
                  </div>
                  <div className="adv-row-act">
                    <button
                      type="button"
                      className="obs-btn obs-btn--ghost adv-btn-sm"
                      onClick={() => practiceBlock(up)}
                    >
                      练这块
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
          <p className="adv-note">
            排序 = 考频 × 分值权重 ×（1 − 有效负熵）× 中档易突破系数；已经稳过头的板块会被降权。
          </p>
        </div>
      </section>
    </div>
  );
}
