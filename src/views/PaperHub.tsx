import { useEffect, useMemo, useState } from 'react';
import { Icon } from '../components/Icon';
import { navigate } from '../lib/router';
import { useApp } from '../state/AppState';
import {
  COMPOSER_PRESETS,
  COMPOSER_TIERS,
  COMPOSER_TYPES,
  composePaperByTags,
  previewCompose,
  type ComposeCriteria,
  type ComposerPreset,
} from '../papers/composer';
import {
  PAPERS,
  getAllPaperQuestions,
  isRecentPaper,
  listCustomPapers,
  paperQuestions,
  registerCustomPaper,
  unregisterCustomPaper,
  type Paper,
  type QuestionTier,
} from '../papers/index';
import { loadAllPaperExams, objectiveQuestions, type PaperExamSession } from '../papers/exam';

const SUBJECT_FILTERS: Array<{ id: string; label: string; subjectIds: string[] }> = [
  { id: 'focus', label: '重庆物化政+数学', subjectIds: ['math', 'physics', 'chemistry', 'politics'] },
  { id: 'all', label: '全部科目', subjectIds: [] },
  { id: 'math', label: '数学', subjectIds: ['math'] },
  { id: 'physics', label: '物理', subjectIds: ['physics'] },
  { id: 'chemistry', label: '化学', subjectIds: ['chemistry'] },
  { id: 'politics', label: '政治', subjectIds: ['politics'] },
];

const SUBJECT_LABELS: Record<string, string> = {
  math: '数学',
  physics: '物理',
  chemistry: '化学',
  politics: '政治',
};

const TYPE_LABEL: Record<string, string> = {
  single: '单选',
  multi: '多选',
  fill: '填空',
  short: '综合',
  unknown: '待整理',
};

const TIER_LABEL: Record<QuestionTier, string> = {
  basic: '基础',
  standard: '中档',
  finale: '压轴',
};

function paperTierLabel(paper: Paper): string {
  if (paper.examTier === 'custom') return '智能组卷';
  if (paper.examTier === 'gaokao-national-2') return '全国卷 II';
  if (paper.examTier === 'gaokao-provincial') return '省卷';
  if (paper.examTier === 'gaokao-national') return '全国卷';
  if (paper.examTier === 'yizhen-mock') return '一诊模拟';
  const label = `${paper.region ?? ''} ${paper.title ?? ''}`;
  if (label.includes('重庆')) return '重庆卷';
  if (label.includes('全国')) return '全国卷';
  if (label.includes('山西')) return '山西卷';
  return '真题卷';
}

function sessionLabel(session: PaperExamSession | undefined): string {
  if (!session) return '';
  if (session.status === 'doing') return '作答中 · 可继续';
  const score = typeof session.score === 'number' ? session.score : '—';
  const max = typeof session.maxScore === 'number' ? session.maxScore : '—';
  return `已交卷 · ${score}/${max} 分`;
}

interface PaperCardProps {
  paper: Paper;
  session?: PaperExamSession;
  custom?: boolean;
  onDelete?: (paper: Paper) => void;
}

function PaperCard({ paper, session, custom, onDelete }: PaperCardProps) {
  const questions = useMemo(() => paperQuestions(paper), [paper]);
  const objective = useMemo(() => objectiveQuestions(questions), [questions]);
  const typeCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const question of questions) counts.set(question.type, (counts.get(question.type) ?? 0) + 1);
    return [...counts.entries()];
  }, [questions]);
  const recent = isRecentPaper(paper);
  const canTake = objective.length > 0;
  const submitted = session?.status === 'submitted';

  return (
    <article className={`paper-card${custom ? ' paper-card--custom' : ''}`}>
      <div className="paper-card-head">
        <div className="paper-card-tags">
          {recent && <span className="paper-chip paper-chip--recent">近两年</span>}
          <span className="paper-chip">{paperTierLabel(paper)}</span>
          <span className="paper-chip">{paper.subjectName || SUBJECT_LABELS[paper.subjectId] || paper.subjectId}</span>
          <span className="paper-chip paper-chip--ghost">{paper.year} 年</span>
        </div>
        <span className="paper-card-region">{paper.region}</span>
      </div>
      <h3 className="paper-card-title">{paper.title}</h3>
      <p className="paper-card-meta">
        {questions.length} 题 · 满分 {paper.score} 分 · 建议 {paper.durationMinutes} 分钟 · 客观题 {objective.length} 题
      </p>
      <div className="paper-card-types">
        {typeCounts.map(([type, count]) => (
          <span key={type} className="paper-type-dot">
            {TYPE_LABEL[type] ?? type} {count}
          </span>
        ))}
      </div>
      {paper.source?.publisher && (
        <p className="paper-card-source">
          {paper.source.publisher}
          {paper.source.note ? ` · ${paper.source.note}` : ''}
        </p>
      )}
      {session && <p className={`paper-card-progress${submitted ? ' is-done' : ''}`}>{sessionLabel(session)}</p>}
      <div className="paper-card-actions">
        <button
          type="button"
          className="obs-btn obs-btn--primary"
          disabled={!canTake}
          title={canTake ? undefined : '本卷暂无可自动判分的客观题'}
          onClick={() => navigate(`/paper/${paper.id}/take`)}
        >
          <Icon name={submitted ? 'check' : 'play'} size={14} />
          {submitted ? '查看成绩' : session?.status === 'doing' ? '继续答题' : '开始答题'}
        </button>
        <button type="button" className="obs-btn obs-btn--ghost" onClick={() => navigate(`/paper/${paper.id}`)}>
          <Icon name="book" size={14} />
          查看试卷
        </button>
        {custom && onDelete && (
          <button type="button" className="obs-btn obs-btn--ghost paper-card-delete" onClick={() => onDelete(paper)}>
            <Icon name="trash" size={14} />
            删除
          </button>
        )}
      </div>
      {!canTake && <p className="paper-card-hint">图片卷 / 待整理题暂不支持自动判分，可先「查看试卷」。</p>}
    </article>
  );
}

function toggleValue<T>(list: T[] | undefined, value: T): T[] {
  const current = list ?? [];
  return current.includes(value) ? current.filter((item) => item !== value) : [...current, value];
}

export default function PaperHub() {
  const { content, toast } = useApp();
  const [tab, setTab] = useState<'library' | 'composer'>('library');
  const [focus, setFocus] = useState('focus');
  const [customTick, setCustomTick] = useState(0);
  const [exams, setExams] = useState<Record<string, PaperExamSession>>({});

  const [criteria, setCriteria] = useState<ComposeCriteria>({
    subjectIds: ['math', 'physics', 'chemistry', 'politics'],
    types: ['single', 'multi', 'fill'],
    tiers: [],
    kpIds: [],
    count: 10,
    durationMinutes: 25,
    preferRecentYears: true,
    preferChongqing: true,
    seed: '',
  });

  useEffect(() => {
    let alive = true;
    void loadAllPaperExams().then((all) => {
      if (alive) setExams(all);
    });
    return () => {
      alive = false;
    };
  }, [customTick]);

  const customPapers = useMemo(() => listCustomPapers(), [customTick]);
  const allEntries = useMemo(() => getAllPaperQuestions(), []);

  const focusFilter = SUBJECT_FILTERS.find((filter) => filter.id === focus) ?? SUBJECT_FILTERS[0];
  const visiblePapers = useMemo(
    () =>
      PAPERS.filter(
        (paper) => focusFilter.subjectIds.length === 0 || focusFilter.subjectIds.includes(paper.subjectId),
      ),
    [focusFilter],
  );
  const recentPapers = visiblePapers.filter((paper) => isRecentPaper(paper));
  const olderPapers = visiblePapers.filter((paper) => !isRecentPaper(paper));

  const preview = useMemo(() => previewCompose(criteria), [criteria]);

  const composerSubjects = useMemo(() => {
    const ids = ['math', 'physics', 'chemistry', 'politics'];
    return ids.map((id) => ({ id, name: content.subjectsById.get(id)?.name ?? SUBJECT_LABELS[id] ?? id }));
  }, [content.subjectsById]);

  const kpOptions = useMemo(() => {
    const counts = new Map<string, number>();
    for (const entry of allEntries) {
      if (criteria.subjectIds?.length && !criteria.subjectIds.includes(entry.paper.subjectId)) continue;
      if (criteria.types?.length && !criteria.types.includes(entry.question.type)) continue;
      for (const kpId of entry.question.kpIds) counts.set(kpId, (counts.get(kpId) ?? 0) + 1);
    }
    return [...counts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10)
      .map(([id, count]) => ({
        id,
        count,
        name: content.kpsById.get(id)?.name ?? id,
      }));
  }, [allEntries, criteria.subjectIds, criteria.types, content.kpsById]);

  const applyPreset = (preset: ComposerPreset) => {
    setCriteria({
      ...preset.criteria,
      kpIds: [],
      seed: criteria.seed,
    });
    setTab('composer');
  };

  const handleCompose = () => {
    const result = composePaperByTags(criteria);
    if (result.totalCount === 0) {
      toast('当前条件下没有可组卷的客观题，请放宽筛选');
      return;
    }
    registerCustomPaper(result.paper, result.questions);
    setCustomTick((tick) => tick + 1);
    toast(`已生成「${result.paper.title}」· ${result.totalCount} 题`);
    navigate(`/paper/${result.paper.id}/take`);
  };

  const handleDeleteCustom = (paper: Paper) => {
    unregisterCustomPaper(paper.id);
    setCustomTick((tick) => tick + 1);
    toast('已删除定制卷');
  };

  return (
    <div className="obs-view paper-hub">
      <div className="paper-hub-top">
        <div>
          <span className="obs-kicker">
            <Icon name="book" size={13} />
            <span>真题中心</span>
          </span>
          <h1 className="obs-page-h1">真题中心</h1>
          <p className="paper-hub-sub">近两年真题置顶 · 旧卷折叠收纳 · 按标签随机组卷，考完自动判分并沉淀错题与知识点。</p>
        </div>
        <div className="obs-topbar-telemetry">
          <div className="obs-tele-cell">
            <span>整卷</span>
            <strong>{PAPERS.length}</strong>
          </div>
          <div className="obs-tele-cell">
            <span>近两年</span>
            <strong>{PAPERS.filter((paper) => isRecentPaper(paper)).length}</strong>
          </div>
          <div className="obs-tele-cell">
            <span>我的组卷</span>
            <strong>{customPapers.length}</strong>
          </div>
        </div>
      </div>

      <div className="paper-hub-tabs" role="tablist" aria-label="真题中心视图">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'library'}
          className={`paper-hub-tab${tab === 'library' ? ' is-on' : ''}`}
          onClick={() => setTab('library')}
        >
          <Icon name="book" size={14} />
          整卷真题库
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'composer'}
          className={`paper-hub-tab${tab === 'composer' ? ' is-on' : ''}`}
          onClick={() => setTab('composer')}
        >
          <Icon name="sliders" size={14} />
          按标签随机组卷
        </button>
        <button
          type="button"
          className="obs-btn obs-btn--primary"
          style={{ fontSize: '0.8rem', padding: '6px 12px' }}
          onClick={() => navigate('/drill')}
        >
          <Icon name="flame" size={14} />
          专项快刷
        </button>
        <button type="button" className="obs-link-btn paper-hub-import" onClick={() => navigate('/paper-import')}>
          <Icon name="upload" size={13} />
          录入真题
        </button>
      </div>

      {tab === 'library' ? (
        <>
          <div className="paper-hub-filters" role="group" aria-label="科目范围">
            {SUBJECT_FILTERS.map((filter) => (
              <button
                key={filter.id}
                type="button"
                className={`paper-chip-btn${focus === filter.id ? ' is-on' : ''}`}
                aria-pressed={focus === filter.id}
                onClick={() => setFocus(filter.id)}
              >
                {filter.label}
              </button>
            ))}
          </div>

          <section className="paper-hub-section" aria-label="近两年真题">
            <div className="paper-hub-section-head">
              <div>
                <span className="obs-section-code">RECENT · 2025–2026</span>
                <h2>近两年真题</h2>
              </div>
              <span className="paper-hub-count">{recentPapers.length} 卷</span>
            </div>
            {recentPapers.length > 0 ? (
              <div className="paper-hub-grid">
                {recentPapers.map((paper) => (
                  <PaperCard key={paper.id} paper={paper} session={exams[paper.id]} />
                ))}
              </div>
            ) : (
              <p className="paper-hub-empty">该范围内近两年暂无整卷，下面已为你展开历年母题库。</p>
            )}
          </section>

          <details className="paper-hub-older" open={recentPapers.length === 0}>
            <summary>
              <span className="paper-hub-older-title">历年母题库（2024 年及以前）</span>
              <span className="paper-hub-count">{olderPapers.length} 卷</span>
              <Icon name="chevron-down" size={14} />
            </summary>
            <div className="paper-hub-grid">
              {olderPapers.map((paper) => (
                <PaperCard key={paper.id} paper={paper} session={exams[paper.id]} />
              ))}
            </div>
          </details>

          <section className="paper-hub-section" aria-label="我的智能组卷">
            <div className="paper-hub-section-head">
              <div>
                <span className="obs-section-code">COMPOSED</span>
                <h2>我的智能组卷</h2>
              </div>
              <span className="paper-hub-count">{customPapers.length} 卷</span>
            </div>
            {customPapers.length > 0 ? (
              <div className="paper-hub-grid">
                {customPapers.map((paper) => (
                  <PaperCard
                    key={paper.id}
                    paper={paper}
                    session={exams[paper.id]}
                    custom
                    onDelete={handleDeleteCustom}
                  />
                ))}
              </div>
            ) : (
              <p className="paper-hub-empty">
                还没有定制卷 —— 切到「按标签随机组卷」，选好科目 / 档位 / 题量，一键生成并开考。
              </p>
            )}
          </section>
        </>
      ) : (
        <div className="paper-hub-composer">
          <section className="paper-hub-section" aria-label="一键预设">
            <div className="paper-hub-section-head">
              <div>
                <span className="obs-section-code">PRESETS</span>
                <h2>一键预设</h2>
              </div>
            </div>
            <div className="composer-presets">
              {COMPOSER_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  className="composer-preset"
                  onClick={() => applyPreset(preset)}
                >
                  <strong>{preset.name}</strong>
                  <span>{preset.hint}</span>
                </button>
              ))}
            </div>
          </section>

          <section className="paper-hub-section" aria-label="组卷条件">
            <div className="paper-hub-section-head">
              <div>
                <span className="obs-section-code">CRITERIA</span>
                <h2>组卷条件</h2>
              </div>
            </div>
            <div className="composer-panel">
              <div className="composer-row">
                <span className="composer-label">科目</span>
                <div className="composer-chips">
                  {composerSubjects.map((subject) => (
                    <button
                      key={subject.id}
                      type="button"
                      className={`paper-chip-btn${(criteria.subjectIds ?? []).includes(subject.id) ? ' is-on' : ''}`}
                      aria-pressed={(criteria.subjectIds ?? []).includes(subject.id)}
                      onClick={() =>
                        setCriteria((current) => ({
                          ...current,
                          subjectIds: toggleValue(current.subjectIds, subject.id),
                        }))
                      }
                    >
                      {subject.name}
                    </button>
                  ))}
                </div>
              </div>

              <div className="composer-row">
                <span className="composer-label">题型</span>
                <div className="composer-chips">
                  {COMPOSER_TYPES.map((type) => (
                    <button
                      key={type}
                      type="button"
                      className={`paper-chip-btn${(criteria.types ?? []).includes(type) ? ' is-on' : ''}`}
                      aria-pressed={(criteria.types ?? []).includes(type)}
                      onClick={() =>
                        setCriteria((current) => ({
                          ...current,
                          types: toggleValue(current.types, type),
                        }))
                      }
                    >
                      {TYPE_LABEL[type] ?? type}
                    </button>
                  ))}
                </div>
              </div>

              <div className="composer-row">
                <span className="composer-label">档位</span>
                <div className="composer-chips">
                  {COMPOSER_TIERS.map((tier) => (
                    <button
                      key={tier}
                      type="button"
                      className={`paper-chip-btn${(criteria.tiers ?? []).includes(tier) ? ' is-on' : ''}`}
                      aria-pressed={(criteria.tiers ?? []).includes(tier)}
                      onClick={() =>
                        setCriteria((current) => ({
                          ...current,
                          tiers: toggleValue(current.tiers, tier),
                        }))
                      }
                    >
                      {TIER_LABEL[tier]}
                    </button>
                  ))}
                  {(criteria.tiers ?? []).length === 0 && <span className="composer-hint">不选 = 不限档位</span>}
                </div>
              </div>

              {kpOptions.length > 0 && (
                <div className="composer-row">
                  <span className="composer-label">知识点标签</span>
                  <div className="composer-chips">
                    {kpOptions.map((kp) => (
                      <button
                        key={kp.id}
                        type="button"
                        className={`paper-chip-btn paper-chip-btn--kp${(criteria.kpIds ?? []).includes(kp.id) ? ' is-on' : ''}`}
                        aria-pressed={(criteria.kpIds ?? []).includes(kp.id)}
                        title={`${kp.name} · ${kp.count} 题`}
                        onClick={() =>
                          setCriteria((current) => ({
                            ...current,
                            kpIds: toggleValue(current.kpIds, kp.id),
                          }))
                        }
                      >
                        {kp.name}
                        <em>{kp.count}</em>
                      </button>
                    ))}
                    {(criteria.kpIds ?? []).length > 0 && (
                      <button
                        type="button"
                        className="paper-chip-btn paper-chip-btn--clear"
                        onClick={() => setCriteria((current) => ({ ...current, kpIds: [] }))}
                      >
                        清除标签
                      </button>
                    )}
                  </div>
                </div>
              )}

              <div className="composer-row">
                <span className="composer-label">题量与时长</span>
                <div className="composer-chips">
                  <label className="composer-field">
                    <span>题数</span>
                    <input
                      type="number"
                      min={1}
                      max={30}
                      value={criteria.count ?? 10}
                      onChange={(event) =>
                        setCriteria((current) => ({ ...current, count: Number(event.target.value) }))
                      }
                    />
                  </label>
                  <label className="composer-field">
                    <span>时长（分钟）</span>
                    <input
                      type="number"
                      min={5}
                      max={120}
                      value={criteria.durationMinutes ?? 25}
                      onChange={(event) =>
                        setCriteria((current) => ({
                          ...current,
                          durationMinutes: Number(event.target.value),
                        }))
                      }
                    />
                  </label>
                  <label className="composer-field composer-field--text">
                    <span>种子</span>
                    <input
                      type="text"
                      value={criteria.seed ?? ''}
                      placeholder="留空 = 固定组合"
                      onChange={(event) =>
                        setCriteria((current) => ({ ...current, seed: event.target.value }))
                      }
                    />
                  </label>
                  <button
                    type="button"
                    className="paper-chip-btn"
                    onClick={() =>
                      setCriteria((current) => ({ ...current, seed: `s${Date.now().toString(36)}` }))
                    }
                  >
                    <Icon name="refresh" size={12} />
                    换一组
                  </button>
                </div>
              </div>

              <div className="composer-row">
                <span className="composer-label">排序</span>
                <div className="composer-chips">
                  <label className="composer-check">
                    <input
                      type="checkbox"
                      checked={criteria.preferRecentYears !== false}
                      onChange={(event) =>
                        setCriteria((current) => ({
                          ...current,
                          preferRecentYears: event.target.checked,
                        }))
                      }
                    />
                    <span>近两年优先（不足自动用旧题补位）</span>
                  </label>
                  <label className="composer-check">
                    <input
                      type="checkbox"
                      checked={criteria.preferChongqing !== false}
                      onChange={(event) =>
                        setCriteria((current) => ({
                          ...current,
                          preferChongqing: event.target.checked,
                        }))
                      }
                    />
                    <span>重庆卷 / 重庆一诊优先</span>
                  </label>
                </div>
              </div>
            </div>
          </section>

          <section className="paper-hub-section composer-preview" aria-label="组卷预览">
            <div className="paper-hub-section-head">
              <div>
                <span className="obs-section-code">PREVIEW</span>
                <h2>组卷预览</h2>
              </div>
            </div>
            <div className="composer-preview-body">
              <div className="composer-preview-stats">
                <div className="composer-stat">
                  <span>命中客观题</span>
                  <strong>{preview.totalMatched}</strong>
                  <em>
                    近两年 {preview.recentMatched} · 旧题 {preview.olderMatched}
                  </em>
                </div>
                <div className="composer-stat">
                  <span>将选入</span>
                  <strong>{preview.totalCount}</strong>
                  <em>
                    近两年 {preview.recentCount} + 旧题补位 {preview.fallbackCount}
                  </em>
                </div>
                <div className="composer-stat">
                  <span>目标题量</span>
                  <strong>{preview.requestedCount}</strong>
                  <em>{preview.shortfall > 0 ? `题量不足，还差 ${preview.shortfall} 题` : '题量充足'}</em>
                </div>
              </div>
              {preview.shortfall > 0 && preview.totalMatched > 0 && (
                <p className="composer-warning">
                  当前条件下只有 {preview.totalMatched} 道客观题可组，建议放宽档位 / 知识点标签或减少题数。
                </p>
              )}
              {preview.totalMatched === 0 && (
                <p className="composer-warning">当前条件下没有匹配的客观题，请减少筛选条件。</p>
              )}
              <div className="composer-preview-actions">
                <button
                  type="button"
                  className="obs-btn obs-btn--primary"
                  disabled={preview.totalCount === 0}
                  onClick={handleCompose}
                >
                  <Icon name="play" size={14} />
                  生成定制卷并开考
                </button>
                <button
                  type="button"
                  className="obs-btn obs-btn--ghost"
                  onClick={() => setCriteria((current) => ({ ...current, kpIds: [], tiers: [] }))}
                >
                  <Icon name="refresh" size={14} />
                  清空档位与标签
                </button>
              </div>
            </div>
          </section>

          <section className="paper-hub-section" aria-label="已生成的定制卷">
            <div className="paper-hub-section-head">
              <div>
                <span className="obs-section-code">SAVED</span>
                <h2>已生成的定制卷</h2>
              </div>
              <span className="paper-hub-count">{customPapers.length} 卷</span>
            </div>
            {customPapers.length > 0 ? (
              <div className="paper-hub-grid">
                {customPapers.map((paper) => (
                  <PaperCard
                    key={paper.id}
                    paper={paper}
                    session={exams[paper.id]}
                    custom
                    onDelete={handleDeleteCustom}
                  />
                ))}
              </div>
            ) : (
              <p className="paper-hub-empty">还没有定制卷。选好条件后点「生成定制卷并开考」，会按近两年优先 + 旧题补位自动凑题。</p>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
