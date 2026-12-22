import { useMemo, useState } from 'react';
import { useApp } from '../state/AppState';
import { removeWrong } from '../engine/store';
import { typeLabel } from '../lib/answers';
import { relativeTime } from '../lib/format';
import { navigate } from '../lib/router';
import type { DamageCause, DamagePrescription, Question, WrongEntry } from '../types';
import { Icon } from '../components/Icon';
import { Markdown } from '../components/Markdown';
import { PageHeader } from '../components/ui';

/**
 * 公式安全的紧凑题干预览：
 * - 图片替换为 [附图]
 * - 块级公式 $$...$$ 转为行内 $...$
 * - 仅在 $...$ 边界外截断，彻底消除 [公式] 占位符
 */
function previewStemMarkdown(stem: string, maxLen = 140): string {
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

const DAMAGE_CAUSE_LABELS: Record<DamageCause, string> = {
  signal: '审题漏条件',
  core: '知识断点',
  compute: '计算失误',
  model: '建模思路',
  sampling: '蒙猜节奏',
};

const PRESCRIPTION_LABELS: Record<DamagePrescription, string> = {
  review: '建议复盘',
  targeted: '定向专练',
  concept: '概念补强',
  pattern: '题型定型',
  speed: '提速训练',
};

export function WrongBook() {
  const { data, content, questionsById, startSession, startQueue, update, toast } = useApp();
  const [filter, setFilter] = useState('all');

  const entries = useMemo(() => {
    const list: { entry: WrongEntry; question: Question }[] = [];
    for (const entry of Object.values(data.wrong)) {
      const question = questionsById.get(entry.qid);
      if (question) list.push({ entry, question });
    }
    return list.sort((a, b) => b.entry.lastAt - a.entry.lastAt);
  }, [data.wrong, questionsById]);

  const subjectCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const e of entries) {
      map.set(e.question.subjectId, (map.get(e.question.subjectId) ?? 0) + 1);
    }
    return map;
  }, [entries]);

  const visible =
    filter === 'all' ? entries : entries.filter((e) => e.question.subjectId === filter);
  const nearGraduate = entries.filter((e) => e.entry.streak === 1).length;
  const activeSubject = filter === 'all' ? undefined : content.subjectsById.get(filter);

  const practiceAll = () => {
    const ok = startSession('wrong', {
      label: '错题重练',
      count: 10,
      reveal: 'immediate',
    });
    if (!ok) toast('错题本是空的');
  };

  return (
    <div className="obs-view wrong-view">
      <PageHeader
        title="错题本"
        subtitle="连续答对两次，自动移出"
        right={
          entries.length > 0 ? (
            <button
              type="button"
              className="obs-btn obs-btn--primary wrong-practice-btn"
              onClick={practiceAll}
            >
              <Icon name="play" size={14} filled />
              <span>重练错题</span>
            </button>
          ) : undefined
        }
      />

      {/* 3-Card Summary Instrument Strip */}
      <div className="wrong-kpi-grid">
        <div className={`wrong-kpi-card ${entries.length > 0 ? 'is-warn' : ''}`}>
          <div className="wrong-kpi-head">
            <span className="wrong-kpi-label">待消灭</span>
            <span className="wrong-kpi-code">PENDING</span>
          </div>
          <div className="wrong-kpi-val">
            {entries.length}
            <small>道</small>
          </div>
          <span className="wrong-kpi-sub">
            {entries.length > 0 ? '答对两次自动毕业' : '全部错题已清零'}
          </span>
        </div>

        <div className={`wrong-kpi-card ${nearGraduate > 0 ? 'is-ok' : ''}`}>
          <div className="wrong-kpi-head">
            <span className="wrong-kpi-label">只差一次</span>
            <span className="wrong-kpi-code">GRADUATING</span>
          </div>
          <div className="wrong-kpi-val">
            {nearGraduate}
            <small>道</small>
          </div>
          <span className="wrong-kpi-sub">已连对 1 次 · 再对即出列</span>
        </div>

        <div className="wrong-kpi-card">
          <div className="wrong-kpi-head">
            <span className="wrong-kpi-label">涉及科目</span>
            <span className="wrong-kpi-code">SUBJECTS</span>
          </div>
          <div className="wrong-kpi-val">
            {subjectCounts.size}
            <small>科</small>
          </div>
          <span className="wrong-kpi-sub">按科目聚焦分诊</span>
        </div>
      </div>

      {entries.length === 0 ? (
        <div className="obs-panel wrong-empty-card">
          <span className="wrong-empty-medal" aria-hidden="true">
            <Icon name="check" size={24} />
          </span>
          <h3>错题本是空的</h3>
          <p>答错的题会自动收录于此；连续答对两次后自动移出。</p>
          <button
            type="button"
            className="obs-btn obs-btn--primary"
            onClick={() => navigate('/subjects')}
          >
            去练习
          </button>
        </div>
      ) : (
        <>
          {/* Filter Chip Bar */}
          <div className="wrong-filter-bar" role="group" aria-label="按科目筛选错题">
            <button
              type="button"
              className={`wrong-filter-chip ${filter === 'all' ? 'is-on' : ''}`}
              aria-pressed={filter === 'all'}
              onClick={() => setFilter('all')}
            >
              <span>全部</span>
              <span className="wrong-chip-count">{entries.length}</span>
            </button>
            {content.subjects.map((s) => {
              const count = subjectCounts.get(s.id) ?? 0;
              if (count === 0) return null;
              const on = filter === s.id;
              return (
                <button
                  key={s.id}
                  type="button"
                  className={`wrong-filter-chip ${on ? 'is-on' : ''}`}
                  style={{ ['--chip-color' as string]: s.color }}
                  aria-pressed={on}
                  onClick={() => setFilter(s.id)}
                >
                  <i className="wrong-chip-dot" aria-hidden="true" />
                  <span>{s.name}</span>
                  <span className="wrong-chip-count">{count}</span>
                </button>
              );
            })}
          </div>

          {/* Editorial Triage List Panel */}
          <section className="obs-panel wrong-panel">
            <div className="obs-panel-head wrong-panel-head">
              <div className="obs-panel-tag">
                <i className="obs-dot obs-dot--brass" aria-hidden="true" />
                <span>
                  {activeSubject ? `${activeSubject.name}错题` : '全部错题'} · {visible.length} 道
                </span>
              </div>
              <div className="obs-panel-meta">点「重做」单练，连对 2 次自动移出</div>
            </div>

            {visible.length === 0 ? (
              <div className="wrong-empty-inline">
                <h3>这个科目没有错题</h3>
                <p>换一个科目筛选，或返回查看全部错题。</p>
                <button
                  type="button"
                  className="obs-btn obs-btn--ghost"
                  onClick={() => setFilter('all')}
                >
                  查看全部错题
                </button>
              </div>
            ) : (
              <div className="wrong-list">
                {visible.map(({ entry, question }) => {
                  const subject = content.subjectsById.get(question.subjectId);
                  const streak = Math.min(2, Math.max(0, entry.streak));
                  return (
                    <article key={entry.qid} className="wrong-item">
                      <div
                        className="wrong-item-bar"
                        style={{ background: subject?.color ?? 'var(--obs-brass)' }}
                        aria-hidden="true"
                      />

                      <div className="wrong-item-main">
                        {/* Top Meta Row */}
                        <div className="wrong-item-meta">
                          {subject && (
                            <span
                              className="wrong-subj-pill"
                              style={{ ['--subj-color' as string]: subject.color }}
                            >
                              <i className="wrong-subj-dot" aria-hidden="true" />
                              {subject.name}
                            </span>
                          )}
                          <span className="wrong-type-pill">{typeLabel(question.type)}</span>
                          <span className="wrong-item-time">{relativeTime(entry.lastAt)}</span>
                        </div>

                        {/* Rendered Formula-Safe Stem */}
                        <div className="wrong-q-stem">
                          <Markdown inline source={previewStemMarkdown(question.stem, 140)} />
                        </div>

                        {/* Telemetry Badge Row */}
                        <div className="wrong-item-badges">
                          <span className="wrong-pill wrong-pill--count">
                            错 {entry.count} 次
                          </span>

                          <span
                            className={`wrong-pill wrong-pill--streak ${streak === 1 ? 'is-near' : ''}`}
                            aria-label={`连对 ${streak} / 2 次`}
                          >
                            <span>连对 {streak}/2</span>
                            <span className="wrong-jewels" aria-hidden="true">
                              <i className={`wrong-jewel ${streak >= 1 ? 'is-lit' : ''}`} />
                              <i className={`wrong-jewel ${streak >= 2 ? 'is-lit' : ''}`} />
                            </span>
                          </span>

                          {entry.damageCause && (
                            <span className="wrong-pill wrong-pill--cause">
                              <i className="wrong-pill-dot" aria-hidden="true" />
                              {DAMAGE_CAUSE_LABELS[entry.damageCause]}
                            </span>
                          )}

                          {entry.prescription && (
                            <span className="wrong-pill wrong-pill--rx">
                              <i className="wrong-pill-dot" aria-hidden="true" />
                              {PRESCRIPTION_LABELS[entry.prescription]}
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Right Action Column */}
                      <div className="wrong-item-actions">
                        <button
                          type="button"
                          className="wrong-redo-btn"
                          onClick={() => {
                            const ok = startQueue(`错题 · ${subject?.name ?? ''}`, [entry.qid]);
                            if (!ok) toast('题目已不存在');
                          }}
                        >
                          <Icon name="play" size={11} filled />
                          <span>重做</span>
                        </button>
                        <button
                          type="button"
                          className="wrong-remove-btn"
                          aria-label="移出错题本"
                          title="移出错题本"
                          onClick={() => update((d) => removeWrong(d, entry.qid))}
                        >
                          <Icon name="trash" size={14} />
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
