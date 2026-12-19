import { useMemo, useState } from 'react';
import { useApp } from '../state/AppState';
import { computeSubjectMastery, masteryBand } from '../engine/mastery';
import { sampleDrillQueue } from '../engine/questionPool';
import { collectDescendantKpIds, type TaxonomyNode } from '../engine/taxonomy';
import { cardStage } from '../engine/srs';
import { toggleFavorite } from '../engine/store';
import { pct } from '../lib/format';
import { plainText } from '../lib/text';
import { navigate } from '../lib/router';
import { Icon } from '../components/Icon';
import { KnowledgeProgressTree } from '../components/KnowledgeProgressTree';
import {
  DifficultyDots,
  EmptyState,
  MasteryBadge,
  Meter,
  PageHeader,
  Ring,
  StatTile,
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
  const due = questions.filter((q) => {
    const c = data.cards[q.id];
    return c != null && c.due <= Date.now();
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

  return (
    <div className="obs-view">
      {/* 顶部标题栏 */}
      <div className="obs-topbar">
        <div>
          <span className="obs-kicker" style={{ color: subject.color }}>
            <Icon name="book" size={13} />
            <span>学科星域</span>
            <span className="obs-kicker-sep">/</span>
            <span>{subject.name}</span>
          </span>
          <h1 className="obs-page-h1">{subject.name}</h1>
        </div>
        <div className="obs-topbar-telemetry">
          <div className="obs-tele-cell">
            <span>题库</span>
            <strong>{questions.length}</strong>
          </div>
          <div className="obs-tele-cell">
            <span>知识点</span>
            <strong>{kps.length}</strong>
          </div>
          <div className="obs-tele-cell">
            <span>到期复习</span>
            <strong className={due > 0 ? 'is-warn' : ''}>{due}</strong>
          </div>
          <button
            className="obs-icon-btn"
            onClick={() => navigate(`/star?subject=${subject.id}`)}
            aria-label="打开星图"
          >
            <Icon name="star" size={16} />
          </button>
        </div>
      </div>

      {/* 语文 → 古诗文栏目入口 */}
      {subject.id === 'chinese' && TEXTS.texts.length > 0 && (
        <button
          className="obs-panel obs-banner-resume"
          onClick={() => navigate('/texts')}
          style={{ width: '100%', textAlign: 'left', cursor: 'pointer', border: 'none' }}
        >
          <div className="obs-banner-copy">
            <strong>
              <Icon name="book" size={14} style={{ marginRight: 6 }} />
              古诗文栏目
            </strong>
            <span>{TEXTS.texts.length} 篇必背原文 · 注释 · 赏析 · 抽句默写</span>
          </div>
          <div className="obs-banner-go">
            <Icon name="chevron-right" size={16} />
          </div>
        </button>
      )}

      {/* 学科英雄卡 */}
      <section className="obs-panel" style={{ ['--subject' as string]: subject.color }}>
        <div className="obs-panel-head">
          <div className="obs-panel-tag">
            <div className="obs-dot" style={{ background: subject.color }} />
            <span>本科掌握度概览</span>
          </div>
          <div className="obs-panel-meta">{band.label}</div>
        </div>

        <div className="obs-console-body">
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: 24, flexWrap: 'wrap' }}>
            <Ring
              value={mastery}
              size={88}
              stroke={7}
              color={subject.color}
              label={pct(mastery)}
              sub="掌握"
            />
            <div style={{ flex: 1, minWidth: 160 }}>
              <p style={{ margin: '0 0 16px', fontSize: '0.9rem', color: 'var(--obs-ink-2)', lineHeight: 1.6 }}>
                {mastery === 0
                  ? '还没有开始。先做几道题，星图会亮起来。'
                  : mastery < 0.55
                    ? '基础还不稳，建议从薄弱知识点逐点突破。'
                    : '保持节奏，用到期复习维持记忆。'}
              </p>
              <div className="obs-console-actions">
                <button className="obs-btn obs-btn--primary" onClick={startSubject}>
                  <Icon name="play" size={14} filled /> 开始练习
                </button>
                <button
                  className="obs-btn obs-btn--ghost"
                  onClick={() => navigate(`/drill?subject=${encodeURIComponent(subject.id)}`)}
                >
                  <Icon name="flame" size={14} /> 进入专项快刷
                </button>
                <button
                  className="obs-btn obs-btn--ghost"
                  onClick={() => navigate(`/star?subject=${subject.id}`)}
                >
                  <Icon name="star" size={14} /> 星图
                </button>
              </div>
            </div>
          </div>
        </div>

        <div className="obs-console-metrics" style={{ borderTop: '1px solid var(--obs-hair)', paddingTop: 16, marginTop: 8 }}>
          <div className="obs-metric">
            <span className="obs-metric-label">已探索知识点</span>
            <div className="obs-metric-val">{exploredKps}<small>/{kps.length}</small></div>
          </div>
          <div className="obs-metric">
            <span className="obs-metric-label">做过的题</span>
            <div className="obs-metric-val">{attempted}<small>/{questions.length}</small></div>
          </div>
          <div className="obs-metric">
            <span className="obs-metric-label">到期复习</span>
            <div className={`obs-metric-val ${due > 0 ? 'is-warn' : ''}`}>{due}<small>张</small></div>
          </div>
        </div>
      </section>

      {/* 知识板块 */}
      <div className="obs-section">
        <div className="obs-section-head">
          <div>
            <span className="obs-section-code">KNOWLEDGE MAP</span>
            <h2>知识进度与教材目录</h2>
          </div>
          <div className="obs-section-actions" style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
            <div style={{ display: 'inline-flex', gap: 4 }}>
              <button
                type="button"
                className={`chip ${kpViewMode === 'tree' ? 'is-on' : ''}`}
                aria-pressed={kpViewMode === 'tree'}
                onClick={() => setKpViewMode('tree')}
              >
                教材四级进度树
              </button>
              <button
                type="button"
                className={`chip ${kpViewMode === 'flat' ? 'is-on' : ''}`}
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
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {groups.map((group, groupIdx) => (
            <details key={group.name} className="obs-panel" style={{ padding: 0 }} open={groupIdx === 0}>
              <summary
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '14px 20px',
                  cursor: 'pointer',
                  listStyle: 'none',
                  gap: 12,
                  borderBottom: '1px solid var(--obs-hair)',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, flex: 1, minWidth: 0 }}>
                  <div
                    style={{ width: 3, height: 16, borderRadius: 2, background: subject.color, flexShrink: 0 }}
                  />
                  <strong style={{ fontSize: '0.95rem', color: 'var(--obs-ink)' }}>{group.name}</strong>
                  <span style={{ fontSize: '0.78rem', color: 'var(--obs-ink-3)' }}>
                    {group.items.length} 个知识点 · 已探索 {group.attempts}
                  </span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
                  <MasteryBadge mastery={group.avg} />
                  <Icon name="chevron-right" size={14} style={{ color: 'var(--obs-ink-3)', transition: 'transform .2s' }} />
                </div>
              </summary>

              <div className="obs-table">
                {group.items.map((kp, idx) => {
                  const stat = kpStats.get(kp.id);
                  const kpBand = masteryBand(stat?.mastery ?? null);
                  const qCount = planCtx.questionCountByKp.get(kp.id) ?? 0;
                  return (
                    <div
                      key={kp.id}
                      className="obs-table-row"
                      role="button"
                      tabIndex={0}
                      onClick={() => navigate(`/kp/${kp.id}`)}
                      onKeyDown={(e) => { if (e.key === 'Enter') navigate(`/kp/${kp.id}`); }}
                      style={{ cursor: 'pointer' }}
                    >
                      <div
                        className="obs-row-stripe"
                        style={{ background: subject.color, opacity: 0.5 + (stat?.mastery ?? 0) * 0.5 }}
                      />
                      <div className="obs-row-main">
                        <div className="obs-row-title">
                          <strong>{kp.name}</strong>
                          <MasteryBadge mastery={stat?.mastery ?? null} />
                        </div>
                        <div className="obs-row-sub">
                          <span style={{ color: 'var(--obs-ink-3)', fontSize: '0.78rem' }}>
                            {kp.description ? plainText(kp.description, 48) : '暂无说明'}
                          </span>
                        </div>
                        <div className="obs-row-sub" style={{ marginTop: 4 }}>
                          <span className={`obs-row-neg`} style={{ color: `var(--${kpBand.tone})` }}>
                            {stat?.attempts ? `已答 ${stat.attempts} 次` : '未探索'}
                          </span>
                          <span style={{ color: 'var(--obs-ink-3)', fontSize: '0.78rem' }}>{qCount} 道题</span>
                          <span style={{ flex: 1, maxWidth: 80 }}><Meter value={stat?.mastery ?? null} height={3} /></span>
                        </div>
                      </div>
                      <button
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
      </div>

      {/* 题库 */}
      <div className="obs-section">
        <div className="obs-section-head">
          <div>
            <span className="obs-section-code">QUESTION BANK</span>
            <h2>题库</h2>
          </div>
          <div className="obs-section-actions">
            <button className="obs-btn obs-btn--ghost" onClick={startSubject}>
              随机 {Math.min(10, questions.length)} 题
            </button>
          </div>
        </div>

        {/* 搜索与筛选工具栏 */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 12 }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              background: 'var(--obs-surface)',
              border: '1px solid var(--obs-hair)',
              borderRadius: 4,
              padding: '0 12px',
              height: 40,
            }}
          >
            <Icon name="search" size={15} style={{ color: 'var(--obs-ink-3)', flexShrink: 0 }} />
            <input
              value={qQuery}
              onChange={(e) => { setQQuery(e.target.value); setQLimit(30); }}
              placeholder="搜索题干、来源或标签"
              inputMode="search"
              style={{
                flex: 1,
                background: 'transparent',
                border: 'none',
                outline: 'none',
                fontSize: '0.88rem',
                color: 'var(--obs-ink)',
              }}
            />
            {qQuery && (
              <button
                className="obs-icon-btn"
                onClick={() => setQQuery('')}
                aria-label="清除"
                style={{ width: 24, height: 24 }}
              >
                <Icon name="x" size={13} />
              </button>
            )}
          </div>
          <div className="chips chips--scroll">
            {TYPE_FILTERS.map((t) => (
              <button
                key={t.key}
                className={`chip ${qType === t.key ? 'is-on' : ''}`}
                onClick={() => { setQType(t.key); setQLimit(30); }}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        {shownQs.length === 0 ? (
          <EmptyState title="没有匹配的题目" desc="换个关键词或题型试试。" />
        ) : (
          <section className="obs-panel" style={{ padding: 0 }}>
            <div className="obs-table">
              {shownQs.map((q) => {
                const card = data.cards[q.id];
                const stage = cardStage(card);
                const fav = data.favorites.includes(q.id);
                return (
                  <div key={q.id} className="obs-table-row">
                    <div className="obs-row-stripe" style={{ background: subject.color }} />
                    <div className="obs-row-main">
                      <div className="obs-row-title">
                        <strong>{plainText(q.stem, 110)}</strong>
                        <span className="obs-row-subj">
                          {q.type === 'short' ? '大题' : q.type === 'fill' ? '填空' : q.type === 'judge' ? '判断' : q.type === 'multiple' ? '多选' : '单选'}
                        </span>
                      </div>
                      <div className="obs-row-sub">
                        <DifficultyDots value={q.difficulty} />
                        <span className="obs-row-neg" style={{ color: `var(--${stage.tone})` }}>{stage.label}</span>
                      </div>
                    </div>
                    <button
                      className={`obs-icon-btn ${fav ? 'is-fav' : ''}`}
                      onClick={() => update((d) => toggleFavorite(d, q.id))}
                      aria-label={fav ? '取消收藏' : '收藏'}
                      style={{ width: 32, height: 32 }}
                    >
                      <Icon name="star" size={15} filled={fav} />
                    </button>
                    <button
                      className="obs-mini-btn"
                      onClick={() => {
                        const ok = startQueue(`单题 · ${subject.name}`, [q.id]);
                        if (!ok) toast('题目不存在');
                      }}
                    >
                      做
                    </button>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {filteredQs.length > shownQs.length && (
          <button
            className="obs-btn obs-btn--ghost"
            style={{ width: '100%', marginTop: 8 }}
            onClick={() => setQLimit((n) => n + 50)}
          >
            再显示 {Math.min(50, filteredQs.length - shownQs.length)} 道（剩余 {filteredQs.length - shownQs.length}）
          </button>
        )}
      </div>
    </div>
  );
}
