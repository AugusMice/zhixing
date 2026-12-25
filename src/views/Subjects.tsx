import type { CSSProperties } from 'react';
import { useApp } from '../state/AppState';
import { computeSubjectMastery } from '../engine/mastery';
import { subjectAccuracy } from '../engine/stats';
import { pct } from '../lib/format';
import { navigate } from '../lib/router';
import { Icon } from '../components/Icon';
import { Ring } from '../components/ui';
import type { Subject } from '../types';

export function Subjects() {
  const { content, data, questions, kpStats, startSession, toast } = useApp();
  const activeSubjects = content.subjects.filter((s) => content.kpsBySubject.get(s.id)?.length);
  const accuracy = subjectAccuracy(data.attempts, questions);
  const dueBySubject = new Map<string, number>();
  const now = Date.now();
  for (const card of Object.values(data.cards)) {
    if (card.due > now) continue;
    const q = content.questionsById.get(card.qid);
    if (!q) continue;
    dueBySubject.set(q.subjectId, (dueBySubject.get(q.subjectId) ?? 0) + 1);
  }

  const selectedSubjects = new Set(data.settings.selectedSubjects ?? []);
  const totalDue = Array.from(dueBySubject.values()).reduce((s, n) => s + n, 0);

  const allAccuracies = Array.from(accuracy.values())
    .map((a) => a.accuracy)
    .filter((a): a is number => a != null);
  const overallAccuracy =
    allAccuracies.length > 0
      ? allAccuracies.reduce((s, a) => s + a, 0) / allAccuracies.length
      : null;

  const startSubject = (subject: Subject) => {
    const total = content.questionsBySubject.get(subject.id)?.length ?? 0;
    const ok = startSession('subject', {
      label: `${subject.name} · 练习`,
      subjectId: subject.id,
      count: Math.min(10, total),
      reveal: 'immediate',
    });
    if (!ok) toast('这个科目还没有题目');
  };

  const startComprehensiveExam = () => {
    const ok = startSession('exam', {
      label: '综合测验',
      subjectIds: content.subjects.map((s) => s.id),
      count: Math.min(20, content.questions.length),
      reveal: 'end',
      timeLimitMin: 30,
    });
    if (!ok) toast('题库还是空的');
  };

  return (
    <div className="obs-view subj-view">
      <header className="obs-topbar">
        <div>
          <span className="obs-kicker">
            <Icon name="book" size={13} />
            <span className="obs-kicker-code">SUBJECT INDEX</span>
            <span className="obs-kicker-sep">/</span>
            <span>题库系统</span>
          </span>
          <h1 className="obs-page-h1">科目与知识总览</h1>
        </div>
        <div className="obs-topbar-telemetry">
          <div className="obs-tele-cell">
            <span>题库规模</span>
            <strong className="mono">{content.questions.length}</strong>
          </div>
          <div className="obs-tele-cell">
            <span>知识覆盖</span>
            <strong className="mono">{activeSubjects.length}</strong>
          </div>
          <div className="obs-tele-cell">
            <span>待复习</span>
            <strong className={`mono${totalDue > 0 ? ' is-warn' : ''}`}>{totalDue}</strong>
          </div>
        </div>
      </header>

      <section className="obs-section">
        <div className="obs-section-head">
          <div>
            <span className="obs-section-code">QUICK WORKBENCH</span>
            <h2>专项快刷与理论进度</h2>
          </div>
          <div className="obs-section-actions" />
        </div>

        <div className="subj-workbench-grid">
          <button
            type="button"
            className="subj-workbench-card subj-workbench-card--brass"
            onClick={() => navigate('/drill')}
          >
            <div className="subj-wb-head">
              <span className="subj-wb-badge">
                <Icon name="flame" size={15} />
              </span>
              <div className="subj-wb-titles">
                <span className="subj-wb-kicker">快刷工作台</span>
                <strong>专项快刷</strong>
              </div>
              <span className="subj-wb-go">
                直达
                <Icon name="chevron-right" size={14} />
              </span>
            </div>
            <p className="subj-wb-desc">
              按科目 / 题源 / 题型 / 教材四级知识点自由组合，逐题即时判分与进度加减分
            </p>
          </button>

          <button
            type="button"
            className="subj-workbench-card subj-workbench-card--ice"
            onClick={() => navigate('/drill?tab=progress')}
          >
            <div className="subj-wb-head">
              <span className="subj-wb-badge">
                <Icon name="chart" size={15} />
              </span>
              <div className="subj-wb-titles">
                <span className="subj-wb-kicker">四级目录</span>
                <strong>理论知识进度</strong>
              </div>
              <span className="subj-wb-go">
                直达
                <Icon name="chevron-right" size={14} />
              </span>
            </div>
            <p className="subj-wb-desc">
              书 → 单元 → 专题 → 知识点 0–100 掌握度总览，薄弱节点一键发起快刷
            </p>
          </button>
        </div>
      </section>

      <section className="obs-section">
        <div className="obs-section-head">
          <div>
            <span className="obs-section-code">OVERVIEW</span>
            <h2>总体统计</h2>
          </div>
          <div className="obs-section-actions" />
        </div>

        <div className="obs-panel subj-overview-bar">
          <div className="obs-console-metrics">
            <div className="obs-metric">
              <span className="obs-metric-label">知识点总数</span>
              <div className="obs-metric-val mono">
                {content.kps.length}
                <small>颗</small>
              </div>
              <span className="obs-metric-sub">覆盖 {activeSubjects.length} 个科目</span>
            </div>
            <div className="obs-metric">
              <span className="obs-metric-label">待复习卡片</span>
              <div className={`obs-metric-val mono${totalDue > 0 ? ' is-warn' : ''}`}>
                {totalDue}
                <small>张</small>
              </div>
              <span className="obs-metric-sub">跨科目到期</span>
            </div>
            <div className="obs-metric">
              <span className="obs-metric-label">题库规模</span>
              <div className="obs-metric-val mono">
                {content.questions.length}
                <small>道</small>
              </div>
              <span className="obs-metric-sub">{data.favorites.length} 道收藏</span>
            </div>
          </div>
        </div>
      </section>

      <section className="obs-section">
        <div className="obs-section-head">
          <div>
            <span className="obs-section-code">DISCOVERY</span>
            <h2>知识发现</h2>
          </div>
          <div className="obs-section-actions">
            <button type="button" className="obs-link-btn" onClick={() => navigate('/texts')}>
              <Icon name="book" size={13} />
              古诗文栏目
            </button>
          </div>
        </div>

        <div
          className="obs-panel subj-prism-banner"
          role="button"
          tabIndex={0}
          onClick={() => navigate('/star')}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              navigate('/star');
            }
          }}
        >
          <div className="obs-panel-head">
            <div className="obs-panel-tag">
              <div className="obs-dot obs-dot--white" />
              <span>全科知识图谱</span>
            </div>
            <span className="obs-panel-meta mono">KNOWLEDGE GRAPH</span>
          </div>

          <div className="subj-prism-body">
            <div className="subj-prism-dial" aria-hidden="true">
              <svg className="obs-prism-svg" viewBox="0 0 152 152">
                <circle className="obs-prism-ring" cx="76" cy="76" r="70" />
                <circle className="obs-prism-ring obs-prism-ring--dash" cx="76" cy="76" r="46" />
                <circle className="obs-prism-ring" cx="76" cy="76" r="22" opacity="0.55" />
                <line className="obs-prism-axis" x1="76" y1="8" x2="76" y2="144" />
                <line className="obs-prism-axis" x1="8" y1="76" x2="144" y2="76" />
                {[0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330].map((deg) => {
                  const rad = (deg * Math.PI) / 180;
                  const len = deg % 90 === 0 ? 5 : 2.5;
                  return (
                    <line
                      key={deg}
                      className="subj-prism-tick"
                      x1={76 + (70 - len) * Math.cos(rad)}
                      y1={76 + (70 - len) * Math.sin(rad)}
                      x2={76 + 70 * Math.cos(rad)}
                      y2={76 + 70 * Math.sin(rad)}
                    />
                  );
                })}
                <circle className="obs-prism-star" cx="76" cy="76" r="3.8" />
                {content.subjects.map((s, i) => {
                  const angle = (i / Math.max(1, content.subjects.length)) * 360 - 90;
                  const rad = (angle * Math.PI) / 180;
                  const x = 76 + 46 * Math.cos(rad);
                  const y = 76 + 46 * Math.sin(rad);
                  return (
                    <g key={s.id}>
                      <circle cx={x} cy={y} r="6" fill={s.color} opacity="0.18" />
                      <circle cx={x} cy={y} r="2.8" fill={s.color} />
                    </g>
                  );
                })}
              </svg>
            </div>

            <div className="subj-prism-info">
              <div className="subj-prism-stats">
                <div className="subj-prism-stat">
                  <span>知识点总数</span>
                  <strong className="mono">{content.kps.length}</strong>
                </div>
                <div className="subj-prism-stat">
                  <span>学科覆盖</span>
                  <strong className="mono">{content.subjects.length}</strong>
                </div>
                <div className="subj-prism-stat">
                  <span>总体精通</span>
                  <strong className="mono">{pct(overallAccuracy)}</strong>
                </div>
              </div>
              <p className="subj-prism-note">
                跨科知识总览：树状视图查看章节层级，关系图谱查看跨知识点关联与高频考点。
              </p>
              <div className="subj-prism-cta">
                <button
                  type="button"
                  className="obs-btn obs-btn--primary"
                  onClick={(e) => {
                    e.stopPropagation();
                    navigate('/star');
                  }}
                >
                  进入总图
                  <Icon name="chevron-right" size={14} />
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="obs-section">
        <div className="obs-section-head">
          <div>
            <span className="obs-section-code">PRACTICE</span>
            <h2>练习与测验</h2>
          </div>
          <div className="obs-section-actions" />
        </div>

        <div className="obs-panel subj-practice-panel">
          <div className="obs-panel-head">
            <div className="obs-panel-tag">
              <div className="obs-dot obs-dot--brass" />
              <span>模拟组卷</span>
            </div>
            <span className="obs-panel-meta mono">20 题 · 30 分钟 · 交卷揭晓</span>
          </div>
          <div className="subj-practice-body">
            <div className="subj-practice-copy">
              <h3>综合测验</h3>
              <p>跨科目轮流抽题，交卷后统一核对答案与解析，检验整张卷子的作答节奏。</p>
            </div>
            <button type="button" className="obs-btn obs-btn--primary subj-practice-btn" onClick={startComprehensiveExam}>
              <Icon name="play" size={14} filled />
              开始组卷
            </button>
          </div>
        </div>
      </section>

      <section className="obs-section">
        <div className="obs-section-head">
          <div>
            <span className="obs-section-code">GATEWAY</span>
            <h2>功能入口</h2>
          </div>
          <div className="obs-section-actions" />
        </div>

        <div className="subj-gateway-grid">
          <button type="button" className="subj-gateway-card" onClick={() => navigate('/texts')}>
            <div className="subj-gw-top">
              <span className="subj-gw-tag">古诗文</span>
              <span className="subj-gw-icon">
                <Icon name="book" size={14} />
              </span>
            </div>
            <strong className="subj-gw-title">古诗文栏目</strong>
            <span className="subj-gw-desc">必背篇目、注释、译文与赏析</span>
          </button>

          <button type="button" className="subj-gateway-card" onClick={() => navigate('/papers')}>
            <div className="subj-gw-top">
              <span className="subj-gw-tag">真题</span>
              <span className="subj-gw-icon">
                <Icon name="target" size={14} />
              </span>
            </div>
            <strong className="subj-gw-title">真题中心</strong>
            <span className="subj-gw-desc">近两年置顶、旧卷折叠、按标签组卷</span>
          </button>

          <button type="button" className="subj-gateway-card" onClick={() => navigate('/paper-import')}>
            <div className="subj-gw-top">
              <span className="subj-gw-tag">录入</span>
              <span className="subj-gw-icon">
                <Icon name="upload" size={14} />
              </span>
            </div>
            <strong className="subj-gw-title">录入真题</strong>
            <span className="subj-gw-desc">按题号裁图，填答案与知识点</span>
          </button>

          <button type="button" className="subj-gateway-card" onClick={() => navigate('/battle')}>
            <div className="subj-gw-top">
              <span className="subj-gw-tag">演练</span>
              <span className="subj-gw-icon">
                <Icon name="compass" size={14} />
              </span>
            </div>
            <strong className="subj-gw-title">勘探演练</strong>
            <span className="subj-gw-desc">用薄弱知识点进行卡牌闯关刷题</span>
          </button>
        </div>
      </section>

      <section className="obs-section">
        <div className="obs-section-head">
          <div>
            <span className="obs-section-code">SUBJECTS</span>
            <h2>学科知识矩阵</h2>
          </div>
          <div className="obs-section-actions" />
        </div>

        <div className="subj-matrix-grid">
          {content.subjects.map((subject) => {
            const selected = selectedSubjects.has(subject.id);
            const mastery = computeSubjectMastery(subject.id, content.kps, kpStats) ?? 0;
            const kps = content.kpsBySubject.get(subject.id) ?? [];
            const qs = content.questionsBySubject.get(subject.id) ?? [];
            const due = dueBySubject.get(subject.id) ?? 0;
            const acc = accuracy.get(subject.id);
            const hasContent = kps.length > 0 || qs.length > 0;
            const cardStyle = { '--subject': subject.color } as CSSProperties;

            return (
              <article
                key={subject.id}
                className={`subj-card${selected ? ' is-subject-selected' : ''}${!hasContent ? ' is-empty' : ''}`}
                style={cardStyle}
              >
                <div className="subj-card-head">
                  <div className="subj-card-title-wrap">
                    <span className="subj-card-dot" aria-hidden="true" />
                    <h3 className="subj-card-name">{subject.name}</h3>
                  </div>
                  <div className="subj-card-ring" aria-label={`掌握度 ${Math.round(mastery * 100)}%`}>
                    <Ring
                      value={mastery}
                      size={34}
                      stroke={3.5}
                      color={subject.color}
                      label={`${Math.round(mastery * 100)}%`}
                    />
                  </div>
                </div>

                <div className="subj-card-stats">
                  <span className="subj-card-count mono">
                    {!hasContent ? '敬请期待' : `${qs.length} 题 · ${kps.length} 知识点`}
                  </span>
                  <span className="subj-card-acc mono">
                    {!hasContent ? '暂无内容' : pct(acc?.accuracy ?? null)}
                  </span>
                </div>

                <div className="subj-card-bar" role="presentation">
                  <span style={{ width: `${Math.max(0, Math.min(100, mastery * 100))}%` }} />
                </div>

                <div className="subj-card-foot">
                  {selected ? (
                    <span className="subj-selected-badge">已选</span>
                  ) : (
                    <span className="subj-unselected-spacer" />
                  )}
                  <span className={`subj-due${due > 0 ? ' is-due' : ''}`}>
                    {due > 0 ? `${due} 张到期` : '暂无到期'}
                  </span>
                </div>

                {hasContent && (
                  <div className="subj-card-actions">
                    <button
                      type="button"
                      className="obs-btn obs-btn--primary subj-act-primary"
                      onClick={() => startSubject(subject)}
                    >
                      <Icon name="play" size={12} filled />
                      <span>练习</span>
                    </button>
                    <button
                      type="button"
                      className="obs-btn obs-btn--ghost subj-act-detail"
                      onClick={() => navigate(`/subject/${subject.id}`)}
                    >
                      <span>详情</span>
                    </button>
                    <button
                      type="button"
                      className="obs-btn obs-btn--ghost subj-act-star"
                      onClick={() => navigate(`/star?subject=${subject.id}`)}
                      aria-label={`${subject.name}星图`}
                      title="查看星图"
                    >
                      <Icon name="star" size={13} />
                    </button>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
}
