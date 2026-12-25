import { useState, type CSSProperties } from 'react';
import { useApp } from '../state/AppState';
import { computeSubjectMastery, masteryBand } from '../engine/mastery';
import { sampleDrillQueue } from '../engine/questionPool';
import { collectDescendantKpIds, type TaxonomyNode } from '../engine/taxonomy';
import { cardStage } from '../engine/srs';
import { toggleFavorite } from '../engine/store';
import { pct } from '../lib/format';
import { navigate } from '../lib/router';
import { Icon } from '../components/Icon';
import { Markdown } from '../components/Markdown';
import { KnowledgeProgressTree } from '../components/KnowledgeProgressTree';
import {
  DifficultyDots,
  EmptyState,
  MasteryBadge,
  Meter,
  PageHeader,
  Ring,
} from '../components/ui';
import type { KnowledgePoint, QuestionType } from '../types';
import { TEXTS } from '../content/texts';

const TYPE_FILTERS: Array<{ key: 'all' | QuestionType; label: string }> = [
  { key: 'all', label: '全部' },
  { key: 'single', label: '单选' },
  { key: 'multiple', label: '多选' },
  { key: 'judge', label: '判断' },
  { key: 'fill', label: '填空' },
  { key: 'short', label: '大题' },
];

/**
 * 将题干或理论简介整理为适合列表行内展示的紧凑 Markdown：
 * - 图片替换为 [附图]
 * - 块级公式 $$...$$ 转为行内公式 $...$，避免撑破列表行
 * - 折叠多行与多余空白，并仅在 $...$ 公式边界之外安全截断，避免劈断 KaTeX 公式
 */
function previewStemMarkdown(stem: string, maxLen = 120): string {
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

function orderKps(kps: KnowledgePoint[]): KnowledgePoint[] {
  const byId = new Map(kps.map((k) => [k.id, k]));
  const out: KnowledgePoint[] = [];
  const seen = new Set<string>();
  const visit = (kp: KnowledgePoint) => {
    if (seen.has(kp.id)) return;
    seen.add(kp.id);
    for (const p of kp.parents) {
      const parent = byId.get(p);
      if (parent) visit(parent);
    }
    out.push(kp);
  };
  for (const kp of kps) visit(kp);
  return out;
}

export function SubjectDetail({ subjectId }: { subjectId: string }) {
  const {
    data,
    content,
    kpStats,
    questionPool,
    taxonomyIndex,
    taxonomyTrees,
    planCtx,
    startSession,
    startQueue,
    startDrillQueue,
    update,
    toast,
  } = useApp();
  const subject = content.subjectsById.get(subjectId);
  const [qQuery, setQQuery] = useState('');
  const [qType, setQType] = useState<'all' | QuestionType>('all');
  const [qLimit, setQLimit] = useState(30);
  const [kpViewMode, setKpViewMode] = useState<'tree' | 'flat'>('tree');

  if (!subject) {
    return (
      <div className="view">
        <PageHeader title="科目" back={() => navigate('/subjects')} />
        <EmptyState title="没有这个科目" desc="可能是链接过期，或者内容还没加载。" />
      </div>
    );
  }

  const kps = orderKps(content.kpsBySubject.get(subject.id) ?? []);
  const questions = content.questionsBySubject.get(subject.id) ?? [];
  const mastery = computeSubjectMastery(subject.id, content.kps, kpStats) ?? 0;
  const attempted = questions.filter((q) => data.cards[q.id]).length;
  const now = Date.now();
  const due = questions.filter((q) => {
    const c = data.cards[q.id];
    return c != null && c.due <= now;
  }).length;
  const exploredKps = kps.filter((kp) => (kpStats.get(kp.id)?.attempts ?? 0) > 0).length;

  const kw = qQuery.trim();
  const filteredQs = questions.filter((q) => {
    if (qType !== 'all' && q.type !== qType) return false;
    if (!kw) return true;
    return (
      q.stem.includes(kw) ||
      (q.source ?? '').includes(kw) ||
      (q.tags ?? []).some((tag) => tag.includes(kw))
    );
  });
  const shownQs = filteredQs.slice(0, qLimit);

  const grouped = new Map<string, KnowledgePoint[]>();
  for (const kp of kps) {
    const key = kp.group ?? '未分组';
    const list = grouped.get(key);
    if (list) list.push(kp);
    else grouped.set(key, [kp]);
  }
  const groups = [...grouped.entries()].map(([name, items]) => {
    const attempts = items.filter((kp) => (kpStats.get(kp.id)?.attempts ?? 0) > 0).length;
    const values = items
      .map((kp) => kpStats.get(kp.id)?.mastery)
      .filter((v): v is number => v != null);
    const avg = values.length > 0 ? values.reduce((a, b) => a + b, 0) / values.length : null;
    return { name, items, attempts, avg };
  });

  const startSubject = () => {
    const ok = startSession('subject', {
      label: `${subject.name} · 练习`,
      subjectId: subject.id,
      count: Math.min(10, questions.length),
      reveal: 'immediate',
    });
    if (!ok) toast('这个科目还没有题目');
  };

  const practiceKp = (kp: KnowledgePoint) => {
    const ok = startSession('kp', {
      label: kp.name,
      kpId: kp.id,
      count: 5,
      reveal: 'immediate',
    });
    if (!ok) toast('这个知识点还没有题目');
  };

  const subjectTree = taxonomyTrees.find((tree) => tree.subjectId === subject.id);

  const handleDrillNode = (node: TaxonomyNode) => {
    const kpIds = collectDescendantKpIds(node);
    const sampled = sampleDrillQueue(questionPool, {
      subjectIds: [subject.id],
      kpIds,
      count: Math.min(15, Math.max(5, Math.min(node.questionCount, 12))),
      weakFirst: true,
      kpStats,
      preferRecent: true,
      preferChongqing: true,
      taxonomyIndex,
    });
    if (sampled.queue.length === 0) {
      toast('该节点下暂无可刷题目');
      return;
    }
    const ok = startDrillQueue(`${subject.name} · ${node.label}`, sampled.queue, {
      kpIds,
      weakFirst: true,
      preferRecent: true,
      preferChongqing: true,
    });
    if (!ok) toast('该节点下暂无可刷题目');
  };

  const band = masteryBand(mastery);
  const viewStyle = { '--subject': subject.color } as CSSProperties;

  return (
    <div className="obs-view subj-detail-view" style={viewStyle}>
      {/* 顶部标题栏 */}
      <header className="obs-topbar">
        <div>
          <span className="obs-kicker subj-detail-kicker">
            <Icon name="book" size={13} />
            <span>全部学科</span>
            <span className="obs-kicker-sep">/</span>
            <span>{subject.name}</span>
          </span>
          <h1 className="obs-page-h1">{subject.name}</h1>
        </div>
        <div className="obs-topbar-telemetry">
          <div className="obs-tele-cell">
            <span>题库</span>
            <strong className="mono">{questions.length}</strong>
          </div>
          <div className="obs-tele-cell">
            <span>知识点</span>
            <strong className="mono">{kps.length}</strong>
          </div>
          <div className="obs-tele-cell">
            <span>到期复习</span>
            <strong className={`mono${due > 0 ? ' is-warn' : ''}`}>{due}</strong>
          </div>
          <button
            type="button"
            className="obs-icon-btn subj-star-icon-btn"
            onClick={() => navigate(`/star?subject=${subject.id}`)}
            aria-label="打开知识图谱"
            title="打开知识图谱"
          >
            <Icon name="star" size={16} />
          </button>
        </div>
      </header>

      {/* 语文 → 古诗文栏目入口 */}
      {subject.id === 'chinese' && TEXTS.texts.length > 0 && (
        <button
          type="button"
          className="obs-panel obs-banner-resume subj-texts-banner"
          onClick={() => navigate('/texts')}
        >
          <div className="obs-banner-copy">
            <strong className="subj-texts-title">
              <Icon name="book" size={14} />
              <span>古诗文栏目</span>
            </strong>
            <span>{TEXTS.texts.length} 篇必背原文 · 注释 · 赏析 · 抽句默写</span>
          </div>
          <div className="obs-banner-go">
            <Icon name="chevron-right" size={16} />
          </div>
        </button>
      )}

      {/* 学科英雄卡 */}
      <section className="obs-panel subj-hero-panel">
        <div className="obs-panel-head">
          <div className="obs-panel-tag">
            <div className="obs-dot subj-accent-dot" />
            <span>本科掌握度概览</span>
          </div>
          <div className="obs-panel-meta">{band.label}</div>
        </div>

        <div className="obs-console-body subj-hero-body">
          <div className="subj-hero-main">
            <Ring
              value={mastery}
              size={88}
              stroke={7}
              color={subject.color}
              label={pct(mastery)}
              sub="掌握"
            />
            <div className="subj-hero-copy">
              <p className="subj-hero-note">
                {mastery === 0
                  ? '还没有开始。先做几道题，即可追踪掌握进度。'
                  : mastery < 0.55
                    ? '基础还不稳，建议从薄弱知识点逐点突破。'
                    : '保持节奏，用到期复习维持记忆。'}
              </p>
              <div className="obs-console-actions">
                <button type="button" className="obs-btn obs-btn--primary" onClick={startSubject}>
                  <Icon name="play" size={14} filled /> 开始练习
                </button>
                <button
                  type="button"
                  className="obs-btn obs-btn--ghost"
                  onClick={() => navigate(`/drill?subject=${encodeURIComponent(subject.id)}`)}
                >
                  <Icon name="flame" size={14} /> 进入专项快刷
                </button>
                <button
                  type="button"
                  className="obs-btn obs-btn--ghost"
                  onClick={() => navigate(`/star?subject=${subject.id}`)}
                >
                  <Icon name="star" size={14} /> 知识图谱
                </button>
              </div>
            </div>
          </div>
        </div>

        <div className="obs-console-metrics subj-hero-metrics">
          <div className="obs-metric">
            <span className="obs-metric-label">已探索知识点</span>
            <div className="obs-metric-val mono">
              {exploredKps}
              <small>/{kps.length}</small>
            </div>
          </div>
          <div className="obs-metric">
            <span className="obs-metric-label">做过的题</span>
            <div className="obs-metric-val mono">
              {attempted}
              <small>/{questions.length}</small>
            </div>
          </div>
          <div className="obs-metric">
            <span className="obs-metric-label">到期复习</span>
            <div className={`obs-metric-val mono${due > 0 ? ' is-warn' : ''}`}>
              {due}
              <small>张</small>
            </div>
          </div>
        </div>
      </section>

      {/* 知识板块 */}
      <section className="obs-section">
        <div className="obs-section-head subj-map-head">
          <div>
            <span className="obs-section-code">KNOWLEDGE MAP</span>
            <h2>知识进度与教材目录</h2>
          </div>
          <div className="obs-section-actions subj-map-actions">
            <div className="subj-view-switch" role="group" aria-label="目录展示模式">
              <button
                type="button"
                className={`subj-view-tab${kpViewMode === 'tree' ? ' is-on' : ''}`}
                aria-pressed={kpViewMode === 'tree'}
                onClick={() => setKpViewMode('tree')}
              >
                教材四级进度树
              </button>
              <button
                type="button"
                className={`subj-view-tab${kpViewMode === 'flat' ? ' is-on' : ''}`}
                aria-pressed={kpViewMode === 'flat'}
                onClick={() => setKpViewMode('flat')}
              >
                扁平列表
              </button>
            </div>
            <button
              type="button"
              className="obs-link-btn"
              onClick={() => navigate(`/drill?subject=${encodeURIComponent(subject.id)}`)}
            >
              <Icon name="flame" size={13} />
              进入专项快刷
            </button>
          </div>
        </div>

        {kpViewMode === 'tree' && subjectTree ? (
          <KnowledgeProgressTree
            nodes={[subjectTree]}
            defaultExpandedDepth={2}
            onDrillNode={handleDrillNode}
          />
        ) : (
          <div className="subj-group-list">
            {groups.map((group, groupIdx) => (
              <details key={group.name} className="obs-panel subj-group-card" open={groupIdx === 0}>
                <summary className="subj-group-summary">
                  <div className="subj-group-left">
                    <span className="subj-group-bar" aria-hidden="true" />
                    <strong className="subj-group-name">{group.name}</strong>
                    <span className="subj-group-meta mono">
                      {group.items.length} 个知识点 · 已探索 {group.attempts}
                    </span>
                  </div>
                  <div className="subj-group-right">
                    <MasteryBadge mastery={group.avg} />
                    <Icon name="chevron-right" size={14} className="subj-group-chevron" />
                  </div>
                </summary>

                <div className="obs-table subj-kp-table">
                  {group.items.map((kp) => {
                    const stat = kpStats.get(kp.id);
                    const kpBand = masteryBand(stat?.mastery ?? null);
                    const qCount = planCtx.questionCountByKp.get(kp.id) ?? 0;
                    return (
                      <div
                        key={kp.id}
                        className="obs-table-row subj-kp-row"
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
                          className="obs-row-stripe"
                          style={{ background: subject.color, opacity: 0.45 + (stat?.mastery ?? 0) * 0.55 }}
                        />
                        <div className="obs-row-main">
                          <div className="obs-row-title">
                            <strong>{kp.name}</strong>
                            <MasteryBadge mastery={stat?.mastery ?? null} />
                          </div>
                          <div className="obs-row-sub">
                            <span className="subj-kp-desc">
                              {kp.description ? (
                                <Markdown inline source={previewStemMarkdown(kp.description, 72)} />
                              ) : (
                                '暂无说明'
                              )}
                            </span>
                          </div>
                          <div className="obs-row-sub subj-kp-foot">
                            <span className="obs-row-neg mono" style={{ color: `var(--${kpBand.tone})` }}>
                              {stat?.attempts ? `已答 ${stat.attempts} 次` : '未探索'}
                            </span>
                            <span className="subj-kp-qcount mono">{qCount} 道题</span>
                            <span className="subj-kp-meter">
                              <Meter value={stat?.mastery ?? null} height={3} />
                            </span>
                          </div>
                        </div>
                        <button
                          type="button"
                          className="obs-mini-btn"
                          disabled={qCount === 0}
                          onClick={(e) => {
                            e.stopPropagation();
                            practiceKp(kp);
                          }}
                        >
                          练
                        </button>
                      </div>
                    );
                  })}
                </div>
              </details>
            ))}
          </div>
        )}
      </section>

      {/* 题库 */}
      <section className="obs-section">
        <div className="obs-section-head">
          <div>
            <span className="obs-section-code">QUESTION BANK</span>
            <h2>题库</h2>
          </div>
          <div className="obs-section-actions">
            <button type="button" className="obs-btn obs-btn--ghost" onClick={startSubject}>
              随机 {Math.min(10, questions.length)} 题
            </button>
          </div>
        </div>

        {/* 搜索与筛选工具栏 */}
        <div className="subj-bank-toolbar">
          <label className="subj-search-box">
            <Icon name="search" size={15} className="subj-search-icon" />
            <input
              value={qQuery}
              onChange={(e) => {
                setQQuery(e.target.value);
                setQLimit(30);
              }}
              placeholder="搜索题干、来源或标签"
              inputMode="search"
            />
            {qQuery && (
              <button
                type="button"
                className="obs-icon-btn subj-search-clear"
                onClick={() => setQQuery('')}
                aria-label="清除"
              >
                <Icon name="close" size={13} />
              </button>
            )}
          </label>
          <div className="chips chips--scroll subj-type-pills">
            {TYPE_FILTERS.map((t) => (
              <button
                type="button"
                key={t.key}
                className={`chip ${qType === t.key ? 'is-on' : ''}`}
                onClick={() => {
                  setQType(t.key);
                  setQLimit(30);
                }}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        {shownQs.length === 0 ? (
          <EmptyState title="没有匹配的题目" desc="换个关键词或题型试试。" />
        ) : (
          <section className="obs-panel subj-q-panel">
            <div className="obs-table subj-q-table">
              {shownQs.map((q) => {
                const card = data.cards[q.id];
                const stage = cardStage(card);
                const fav = data.favorites.includes(q.id);
                return (
                  <div key={q.id} className="obs-table-row subj-q-row">
                    <div className="obs-row-stripe subj-q-stripe" />
                    <div className="obs-row-main">
                      <div className="obs-row-title subj-q-title">
                        <strong className="subj-q-stem">
                          <Markdown inline source={previewStemMarkdown(q.stem, 120)} />
                        </strong>
                        <span className="obs-row-subj subj-q-type">
                          {q.type === 'short'
                            ? '大题'
                            : q.type === 'fill'
                              ? '填空'
                              : q.type === 'judge'
                                ? '判断'
                                : q.type === 'multiple'
                                  ? '多选'
                                  : '单选'}
                        </span>
                      </div>
                      <div className="obs-row-sub">
                        <DifficultyDots value={q.difficulty} />
                        <span className="obs-row-neg" style={{ color: `var(--${stage.tone})` }}>
                          {stage.label}
                        </span>
                      </div>
                    </div>
                    <div className="subj-q-actions">
                      <button
                        type="button"
                        className={`obs-icon-btn subj-fav-btn${fav ? ' is-fav' : ''}`}
                        onClick={() => update((d) => toggleFavorite(d, q.id))}
                        aria-label={fav ? '取消收藏' : '收藏'}
                      >
                        <Icon name="star" size={15} filled={fav} />
                      </button>
                      <button
                        type="button"
                        className="obs-mini-btn"
                        onClick={() => {
                          const ok = startQueue(`单题 · ${subject.name}`, [q.id]);
                          if (!ok) toast('题目不存在');
                        }}
                      >
                        做
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {filteredQs.length > shownQs.length && (
          <button
            type="button"
            className="obs-btn obs-btn--ghost subj-load-more"
            onClick={() => setQLimit((n) => n + 50)}
          >
            再显示 {Math.min(50, filteredQs.length - shownQs.length)} 道（剩余 {filteredQs.length - shownQs.length}）
          </button>
        )}
      </section>
    </div>
  );
}
