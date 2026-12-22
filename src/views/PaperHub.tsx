import { useEffect, useMemo, useState } from 'react';
import { Icon } from '../components/Icon';
import { Markdown } from '../components/Markdown';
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
  getPaper,
  isRecentPaper,
  isSkeletonPaper,
  isSkeletonPaperQuestion,
  listCustomPapers,
  paperQuestions,
  registerCustomPaper,
  unregisterCustomPaper,
  type Paper,
  type QuestionTier,
} from '../papers/index';
import {
  loadAllPaperExams,
  objectiveQuestions,
  onPaperExamMutation,
  type PaperExamSession,
} from '../papers/exam';
import {
  buildPersonalPaperReport,
  buildTargetedCriteria,
  type PersonalPaperReport,
  type TargetedComposeSpec,
  type WeakKpRow,
} from '../papers/personal';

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

/** 骨架卷判定：整卷 needs-review，或卷内全部题目都已被判为骨架题 */
function paperIsSkeleton(paper: Paper): boolean {
  if (isSkeletonPaper(paper)) return true;
  const list = paperQuestions(paper);
  if (list.length === 0) return false;
  return list.every((question) => isSkeletonPaperQuestion(question, paper));
}

function formatPercent(ratio: number | null | undefined): string {
  if (typeof ratio !== 'number' || !Number.isFinite(ratio)) return '—';
  return `${Math.round(ratio * 100)}%`;
}

function formatElapsed(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return '0 分钟';
  const minutes = ms / 60_000;
  if (minutes >= 60) return `${(minutes / 60).toFixed(1)} 小时`;
  return `${Math.max(1, Math.round(minutes))} 分钟`;
}

function formatSeconds(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return '0 秒';
  const seconds = Math.round(ms / 1000);
  return seconds >= 60 ? `${Math.floor(seconds / 60)} 分 ${seconds % 60} 秒` : `${seconds} 秒`;
}

function formatClock(ts: number): string {
  if (!Number.isFinite(ts) || ts <= 0) return '—';
  const date = new Date(ts);
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  const hour = String(date.getHours()).padStart(2, '0');
  const minute = String(date.getMinutes()).padStart(2, '0');
  return `${month}-${day} ${hour}:${minute}`;
}

/** 公式安全题干摘要：避免把 $...$ 替换成 [公式]，且仅在公式边界外截断 */
function previewStemMarkdown(stem: string, maxChars = 84): string {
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
        const approxVisible = inner.replace(/\\[a-zA-Z]+/g, 'x').replace(/[{}^_\\,\s]/g, '').length;
        tokens.push({ kind: 'math', raw, weight: Math.max(2, Math.min(22, approxVisible || 2)) });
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
      if (remain > 0) out += tok.raw.slice(0, remain).replace(/[*`_\\]+$/, '');
      truncated = true;
      break;
    }
  }
  return truncated ? `${out.trimEnd()}…` : out;
}

interface PaperCardProps {
  paper: Paper;
  session?: PaperExamSession;
  custom?: boolean;
  /** 骨架卷：折叠隔离，不参与组卷/统计/自动判分 */
  skeleton?: boolean;
  onDelete?: (paper: Paper) => void;
}

function PaperCard({ paper, session, custom, skeleton, onDelete }: PaperCardProps) {
  const questions = useMemo(() => paperQuestions(paper), [paper]);
  const objective = useMemo(() => objectiveQuestions(questions), [questions]);
  const typeCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const question of questions) counts.set(question.type, (counts.get(question.type) ?? 0) + 1);
    return [...counts.entries()];
  }, [questions]);
  const recent = isRecentPaper(paper);
  const canTake = !skeleton && objective.length > 0;
  const submitted = !skeleton && session?.status === 'submitted';

  return (
    <article className={`paper-card${custom ? ' paper-card--custom' : ''}${skeleton ? ' paper-card--skeleton' : ''}`}>
      <div className="paper-card-head">
        <div className="paper-card-tags">
          {recent && <span className="paper-chip paper-chip--recent">近两年</span>}
          {skeleton && <span className="paper-chip paper-chip--skeleton">骨架卷 · 待人工核验</span>}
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
      {!skeleton && session && (
        <p className={`paper-card-progress${submitted ? ' is-done' : ''}`}>{sessionLabel(session)}</p>
      )}
      <div className="paper-card-actions">
        <button
          type="button"
          className="obs-btn obs-btn--primary"
          disabled={!canTake}
          title={
            skeleton
              ? '骨架卷 · 待人工核验，暂不支持自动判分'
              : canTake
                ? undefined
                : '本卷暂无可自动判分的客观题'
          }
          onClick={() => navigate(`/paper/${paper.id}/take`)}
        >
          <Icon name={submitted ? 'check' : 'play'} size={14} />
          {skeleton ? '待人工核验' : submitted ? '查看成绩' : session?.status === 'doing' ? '继续答题' : '开始答题'}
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
      {skeleton && (
        <p className="paper-card-hint">骨架卷已折叠隔离：不参与组卷、个人战绩与知识点统计，仅可「查看试卷」核对原卷。</p>
      )}
      {!skeleton && !canTake && (
        <p className="paper-card-hint">图片卷 / 待整理题暂不支持自动判分，可先「查看试卷」。</p>
      )}
    </article>
  );
}

interface PersonalPaperPanelProps {
  report: PersonalPaperReport;
  kpNameOf: (kpId: string) => string;
  onTargeted: (spec: TargetedComposeSpec) => void;
}

function PersonalPaperPanel({ report, kpNameOf, onTargeted }: PersonalPaperPanelProps) {
  const { records, sinkHoles, weakKps } = report;
  const topWeak = weakKps.slice(0, 3);
  const hasAny = records.totalAttempts > 0 || sinkHoles.length > 0 || weakKps.length > 0;

  return (
    <section className="paper-hub-section paper-personal" aria-label="个人真题战绩">
      <div className="paper-hub-section-head">
        <div>
          <span className="obs-section-code">PERSONAL · 战绩 / 时间黑洞 / 薄弱考点</span>
          <h2>个人真题战绩</h2>
        </div>
        <span className="paper-hub-count">{records.totalAttempts} 次交卷</span>
      </div>

      {!hasAny ? (
        <p className="paper-hub-empty">
          还没有交卷记录 —— 从下面挑一套整卷开考。交卷后这里自动汇总得分、时间黑洞与薄弱考点，并可一键定向补强。
        </p>
      ) : (
        <>
          {records.totalAttempts > 0 && (
            <>
              <div className="paper-personal-stats">
                <div className="composer-stat">
                  <span>累计得分率</span>
                  <strong>{formatPercent(records.averageRatio)}</strong>
                  <em>
                    {records.totalScore} / {records.totalMaxScore} 分
                  </em>
                </div>
                <div className="composer-stat">
                  <span>交卷次数</span>
                  <strong>{records.totalAttempts}</strong>
                  <em>
                    超时 {records.timeoutCount} · 部分得分 {records.partialCount} 题
                  </em>
                </div>
                <div className="composer-stat">
                  <span>累计用时</span>
                  <strong>{formatElapsed(records.totalElapsedMs)}</strong>
                  <em>平均 {formatElapsed(records.averageElapsedMs)} / 卷</em>
                </div>
              </div>

              {records.bySubject.length > 0 && (
                <div className="paper-personal-subjects">
                  {records.bySubject.map((row) => (
                    <span key={row.subjectId} className="paper-personal-subject-chip">
                      <strong>{SUBJECT_LABELS[row.subjectId] ?? row.subjectName}</strong>
                      <span>
                        {row.attempts} 卷 · 均得分率 {formatPercent(row.averageRatio)} · 最高{' '}
                        {formatPercent(row.bestRatio)}
                      </span>
                    </span>
                  ))}
                </div>
              )}
            </>
          )}

          <div className="paper-personal-cols">
            <div className="paper-personal-block">
              <h3>最近战绩</h3>
              {records.recent.length === 0 ? (
                <p className="paper-personal-empty">暂无交卷记录。</p>
              ) : (
                <ul className="paper-personal-records">
                  {records.recent.map((row) => (
                    <li key={row.sessionId}>
                      <button
                        type="button"
                        className="paper-personal-record"
                        onClick={() => navigate(`/paper/${row.paperId}`)}
                      >
                        <span className="paper-personal-record-main">
                          <strong>{row.title}</strong>
                          <span>
                            {formatClock(row.submittedAt)} · 用时 {formatElapsed(row.elapsedMs)} / 建议{' '}
                            {row.durationMinutes} 分钟
                            {row.blankCount > 0 ? ` · 空 ${row.blankCount} 题` : ''}
                          </span>
                        </span>
                        <span className={`paper-personal-score${row.ratio < 0.6 ? ' is-low' : ''}`}>
                          {row.score}/{row.maxScore}
                          <em>{formatPercent(row.ratio)}</em>
                        </span>
                        <span className="paper-personal-tags">
                          {row.timeout && <em className="paper-personal-tag is-warn">超时交卷</em>}
                          {row.partialCount > 0 && (
                            <em className="paper-personal-tag">部分得分 {row.partialCount}</em>
                          )}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="paper-personal-block">
              <h3>
                时间黑洞 <em>耗时超阈值却答错</em>
              </h3>
              {sinkHoles.length === 0 ? (
                <p className="paper-personal-empty">暂无时间黑洞 —— 最近 30 天没有超时答错的真题记录。</p>
              ) : (
                <ul className="paper-personal-holes">
                  {sinkHoles.map((hole) => {
                    const firstKp = hole.kpIds[0];
                    const kpLabel = firstKp
                      ? kpNameOf(firstKp)
                      : (SUBJECT_LABELS[hole.subjectId] ?? hole.subjectId);
                    return (
                      <li key={hole.qid} className="paper-personal-hole">
                        <div className="paper-personal-hole-head">
                          <strong className="paper-personal-hole-stem">
                            {hole.stem ? <Markdown inline source={previewStemMarkdown(hole.stem, 84)} /> : hole.qid}
                          </strong>
                          <span className="paper-personal-hole-meta">
                            最慢 {formatSeconds(hole.worstMs)} · 浪费 {formatSeconds(hole.wastedMs)}
                            {hole.slowWrongCount > 1 ? ` · 踩坑 ${hole.slowWrongCount} 次` : ''}
                          </span>
                        </div>
                        <div className="paper-personal-hole-foot">
                          <span className="paper-personal-hole-kps">
                            {hole.kpIds.slice(0, 2).map((kpId) => (
                              <em key={kpId} className="paper-personal-kp">
                                {kpNameOf(kpId)}
                              </em>
                            ))}
                          </span>
                          <button
                            type="button"
                            className="obs-btn obs-btn--ghost paper-personal-mini-btn"
                            onClick={() =>
                              onTargeted({
                                kpIds: hole.kpIds,
                                subjectIds: [hole.subjectId],
                                count: 6,
                                title: `时间黑洞补强 · ${kpLabel}`,
                              })
                            }
                          >
                            <Icon name="target" size={13} />
                            定向组卷
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>

          <div className="paper-personal-block paper-personal-weak">
            <h3>
              薄弱考点 <em>得分率 &lt; 75%</em>
            </h3>
            {weakKps.length === 0 ? (
              <p className="paper-personal-empty">
                暂无明显薄弱考点 —— 最近 60 天的真题作答得分率都在 75% 以上。
              </p>
            ) : (
              <>
                <div className="paper-personal-weak-list">
                  {weakKps.map((kp: WeakKpRow) => (
                    <button
                      key={kp.kpId}
                      type="button"
                      className="paper-personal-weak-chip"
                      title={`按「${kp.name}」定向组卷`}
                      onClick={() =>
                        onTargeted({
                          kpIds: [kp.kpId],
                          subjectIds: [kp.subjectId],
                          count: 6,
                          title: `定向补强 · ${kp.name}`,
                        })
                      }
                    >
                      <strong>{kp.name}</strong>
                      <span>
                        {SUBJECT_LABELS[kp.subjectId] ?? kp.subjectId} · 得分率 {formatPercent(kp.accuracy)} ·{' '}
                        {kp.attempts} 次
                        {kp.partialCount > 0 ? ` · 部分得分 ${kp.partialCount}` : ''}
                      </span>
                      <em>一键补强</em>
                    </button>
                  ))}
                </div>
                {topWeak.length >= 2 && (
                  <div className="paper-personal-weak-actions">
                    <button
                      type="button"
                      className="obs-btn obs-btn--primary"
                      onClick={() =>
                        onTargeted({
                          kpIds: topWeak.map((kp) => kp.kpId),
                          count: 8,
                          title: `薄弱考点合卷补强 · Top ${topWeak.length}`,
                        })
                      }
                    >
                      <Icon name="target" size={14} />
                      薄弱考点一键组卷（Top {topWeak.length}）
                    </button>
                    <span className="paper-personal-weak-hint">
                      按薄弱程度取前三个知识点混合组卷，近两年优先
                    </span>
                  </div>
                )}
              </>
            )}
          </div>
        </>
      )}
    </section>
  );
}

function toggleValue<T>(list: T[] | undefined, value: T): T[] {
  const current = list ?? [];
  return current.includes(value) ? current.filter((item) => item !== value) : [...current, value];
}

export default function PaperHub() {
  const { content, data, questions, toast } = useApp();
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
    const reload = () => {
      void loadAllPaperExams().then((all) => {
        if (alive) setExams(all);
      });
    };
    reload();
    const off = onPaperExamMutation(reload);
    return () => {
      alive = false;
      off();
    };
  }, [customTick]);

  const customPapers = useMemo(() => listCustomPapers(), [customTick]);
  const allEntries = useMemo(() => getAllPaperQuestions(), []);
  const playablePapers = useMemo(() => PAPERS.filter((paper) => !paperIsSkeleton(paper)), []);
  const skeletonPapers = useMemo(() => PAPERS.filter((paper) => paperIsSkeleton(paper)), []);

  const focusFilter = SUBJECT_FILTERS.find((filter) => filter.id === focus) ?? SUBJECT_FILTERS[0];
  const visiblePapers = useMemo(
    () =>
      playablePapers.filter(
        (paper) => focusFilter.subjectIds.length === 0 || focusFilter.subjectIds.includes(paper.subjectId),
      ),
    [playablePapers, focusFilter],
  );
  const visibleSkeletonPapers = useMemo(
    () =>
      skeletonPapers.filter(
        (paper) => focusFilter.subjectIds.length === 0 || focusFilter.subjectIds.includes(paper.subjectId),
      ),
    [skeletonPapers, focusFilter],
  );
  const skeletonQuestionCount = useMemo(
    () => visibleSkeletonPapers.reduce((sum, paper) => sum + paperQuestions(paper).length, 0),
    [visibleSkeletonPapers],
  );
  const recentPapers = visiblePapers.filter((paper) => isRecentPaper(paper));
  const olderPapers = visiblePapers.filter((paper) => !isRecentPaper(paper));

  const preview = useMemo(() => previewCompose(criteria), [criteria]);

  const personalReport = useMemo(
    () =>
      buildPersonalPaperReport({
        sessions: Object.values(exams),
        getPaperById: getPaper,
        attempts: data.attempts,
        questions,
        kps: content.kps,
        now: Date.now(),
      }),
    [exams, data.attempts, questions, content.kps],
  );

  const kpNameOf = (kpId: string): string => content.kpsById.get(kpId)?.name ?? kpId;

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

  const handleTargeted = (spec: TargetedComposeSpec) => {
    let result = composePaperByTags(buildTargetedCriteria(spec));
    if (result.totalCount === 0 && (spec.kpIds?.length ?? 0) > 0) {
      const baseTitle = (spec.title ?? '').trim() || '定向补强 · 智能组卷';
      result = composePaperByTags(buildTargetedCriteria({ ...spec, kpIds: [], title: `${baseTitle}（同科补位）` }));
    }
    if (result.totalCount === 0) {
      toast('该考点暂无可组卷的客观题，请到「按标签随机组卷」放宽条件');
      return;
    }
    registerCustomPaper(result.paper, result.questions);
    setCustomTick((tick) => tick + 1);
    toast(`已生成「${result.paper.title}」· ${result.totalCount} 题`);
    navigate(`/paper/${result.paper.id}/take`);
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
            <strong>{playablePapers.length}</strong>
          </div>
          <div className="obs-tele-cell">
            <span>近两年</span>
            <strong>{playablePapers.filter((paper) => isRecentPaper(paper)).length}</strong>
          </div>
          <div className="obs-tele-cell">
            <span>我的组卷</span>
            <strong>{customPapers.length}</strong>
          </div>
        </div>
      </div>

      <div className="paper-hub-tabs">
        <div className="paper-hub-seg" role="tablist" aria-label="真题中心视图">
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
        </div>
        <div className="paper-hub-tools">
          <button
            type="button"
            className="obs-btn obs-btn--primary paper-hub-drill"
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

          <PersonalPaperPanel report={personalReport} kpNameOf={kpNameOf} onTargeted={handleTargeted} />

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

          {visibleSkeletonPapers.length > 0 && (
            <details className="paper-hub-older paper-hub-skeleton">
              <summary>
                <span className="paper-hub-older-title">骨架卷 · 待人工核验（{visibleSkeletonPapers.length} 套）</span>
                <span className="paper-hub-count">{skeletonQuestionCount} 题</span>
                <Icon name="chevron-down" size={14} />
              </summary>
              <p className="paper-hub-skeleton-hint">
                整页图片抓取、题型与答案尚未人工核验的卷子：已折叠隔离，不参与随机组卷、个人战绩与知识点统计，也不支持自动判分，仅可查看原卷。
              </p>
              <div className="paper-hub-grid">
                {visibleSkeletonPapers.map((paper) => (
                  <PaperCard key={paper.id} paper={paper} skeleton />
                ))}
              </div>
            </details>
          )}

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
