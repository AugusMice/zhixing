import { useApp } from '../state/AppState';
import { computeSubjectMastery } from '../engine/mastery';
import { subjectAccuracy } from '../engine/stats';
import { pct } from '../lib/format';
import { navigate } from '../lib/router';
import { Icon } from '../components/Icon';
import { PageHeader, Ring, StatTile } from '../components/ui';
import type { Subject } from '../types';

export function Subjects() {
  const { content, data, questions, kpStats, startSession, toast } = useApp();
  const activeSubjects = content.subjects.filter(s => content.kpsBySubject.get(s.id)?.length);
  const accuracy = subjectAccuracy(data.attempts, questions);
  const dueBySubject = new Map<string, number>();
  for (const card of Object.values(data.cards)) {
    if (card.due > Date.now()) continue;
    const q = content.questionsById.get(card.qid);
    if (!q) continue;
    dueBySubject.set(q.subjectId, (dueBySubject.get(q.subjectId) ?? 0) + 1);
  }

  const selectedSubjects = new Set(data.settings.selectedSubjects ?? []);

  const totalDue = Array.from(dueBySubject.values()).reduce((s, n) => s + n, 0);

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

  return (
    <div className="obs-view">
      <div className="obs-topbar">
        <div>
          <span className="obs-kicker">
            <Icon name="book" size={13} />
            <span>题库系统</span>
          </span>
          <h1 className="obs-page-h1">科目与知识总览</h1>
        </div>
        <div className="obs-topbar-telemetry">
          <div className="obs-tele-cell">
            <span>题库规模</span>
            <strong>{content.questions.length}</strong>
          </div>
          <div className="obs-tele-cell">
            <span>知识覆盖</span>
            <strong>{activeSubjects.length}</strong>
          </div>
          <div className="obs-tele-cell">
            <span>待复习</span>
            <strong className={totalDue > 0 ? 'is-warn' : ''}>{totalDue}</strong>
          </div>
        </div>
      </div>

      <div className="obs-section">
        <div className="obs-section-head">
          <div>
            <span className="obs-section-code">QUICK WORKBENCH</span>
            <h2>专项快刷与理论进度</h2>
          </div>
          <div className="obs-section-actions" />
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 12 }}>
          <button
            type="button"
            className="obs-subject-card"
            style={{ textAlign: 'left', borderLeft: '2px solid var(--obs-brass)' }}
            onClick={() => navigate('/drill')}
          >
            <div className="obs-subject-top">
              <span className="obs-subject-seat">快刷工作台</span>
              <Icon name="flame" size={15} style={{ color: 'var(--obs-brass)' }} />
            </div>
            <div className="obs-subject-mid">
              <strong>专项快刷</strong>
              <span className="obs-subject-pct mono" style={{ color: 'var(--obs-brass)' }}>直达 →</span>
            </div>
            <div className="obs-subject-foot">
              <span style={{ fontSize: '0.78rem', color: 'var(--obs-ink-2)' }}>
                按科目 / 题源 / 题型 / 教材四级知识点自由组合，逐题即时判分与进度加减分
              </span>
            </div>
          </button>

          <button
            type="button"
            className="obs-subject-card"
            style={{ textAlign: 'left', borderLeft: '2px solid var(--kp-band-fair, #6baeff)' }}
            onClick={() => navigate('/drill?tab=progress')}
          >
            <div className="obs-subject-top">
              <span className="obs-subject-seat">四级目录</span>
              <Icon name="chart" size={15} style={{ color: 'var(--kp-band-fair, #6baeff)' }} />
            </div>
            <div className="obs-subject-mid">
              <strong>理论知识进度</strong>
              <span className="obs-subject-pct mono" style={{ color: 'var(--kp-band-fair, #6baeff)' }}>直达 →</span>
            </div>
            <div className="obs-subject-foot">
              <span style={{ fontSize: '0.78rem', color: 'var(--obs-ink-2)' }}>
                书 → 单元 → 专题 → 知识点 0–100 掌握度总览，薄弱节点一键发起快刷
              </span>
            </div>
          </button>
        </div>
      </div>

      <div className="obs-section">
        <div className="obs-section-head">
          <div>
            <span className="obs-section-code">OVERVIEW</span>
            <h2>总体统计</h2>
          </div>
          <div className="obs-section-actions" />
        </div>
        
        <div className="obs-panel obs-console-body">
          <div className="obs-console-metrics">
            <div className="obs-metric">
              <span className="obs-metric-label">知识点总数</span>
              <div className="obs-metric-val">
                {content.kps.length}
                <small>颗</small>
              </div>
              <span className="obs-metric-sub">覆盖 {activeSubjects.length} 个科目</span>
            </div>
            <div className="obs-metric">
              <span className="obs-metric-label">待复习卡片</span>
              <div className="obs-metric-val">
                {totalDue}
                <small>张</small>
              </div>
              <span className="obs-metric-sub">跨科目到期</span>
            </div>
            <div className="obs-metric">
              <span className="obs-metric-label">题库规模</span>
              <div className="obs-metric-val">
                {content.questions.length}
                <small>道</small>
              </div>
              <span className="obs-metric-sub">{data.favorites.length} 道收藏</span>
            </div>
          </div>
        </div>
      </div>

      <div className="obs-section">
        <div className="obs-section-head">
          <div>
            <span className="obs-section-code">DISCOVERY</span>
            <h2>知识发现</h2>
          </div>
          <div className="obs-section-actions">
            <a className="obs-link-btn" onClick={() => navigate('/texts')}>
              <Icon name="book" size={13} />
              古诗文栏目
            </a>
          </div>
        </div>

        <div className="obs-panel" style={{ cursor: 'pointer' }} onClick={() => navigate('/star')}>
          <div className="obs-panel-head">
            <div className="obs-panel-tag">
              <div className="obs-dot obs-dot--white" />
              <span>知识总星图</span>
            </div>
          </div>
          <div className="obs-console-body" style={{ gap: 16 }}>
            <div className="obs-prism-stage">
              <div className="obs-prism-visual" aria-hidden="true">
                <svg className="obs-prism-svg" viewBox="0 0 152 152">
                  <circle className="obs-prism-ring" cx="76" cy="76" r="72" />
                  <circle className="obs-prism-ring obs-prism-ring--dash" cx="76" cy="76" r="48" />
                  <line className="obs-prism-axis" x1="76" y1="10" x2="76" y2="142" />
                  <line className="obs-prism-axis" x1="10" y1="76" x2="142" y2="76" />
                  <circle className="obs-prism-star" cx="76" cy="76" r="4" />
                  {content.subjects.map((s, i) => {
                    const angle = (i / content.subjects.length) * 360;
                    const rad = (angle * Math.PI) / 180;
                    const x = 76 + 42 * Math.cos(rad);
                    const y = 76 + 42 * Math.sin(rad);
                    return (
                      <circle key={s.id} cx={x} cy={y} r="3" fill={s.color} />
                    );
                  })}
                </svg>
              </div>
              <div className="obs-prism-readout">
                <div className="obs-prism-row">
                  <span>星球总数</span>
                  <strong>{content.kps.length}</strong>
                </div>
                <div className="obs-prism-row">
                  <span>学科覆盖</span>
                  <strong>{content.subjects.length}</strong>
                </div>
                <div className="obs-prism-row">
                  <span>总体精通</span>
                  <strong>
                    {(() => {
                      const allAccuracies = Array.from(accuracy.values()).map(a => a.accuracy).filter((a): a is number => a != null);
                      return pct(allAccuracies.length > 0 ? allAccuracies.reduce((s, a) => s + a, 0) / allAccuracies.length : null);
                    })()}
                  </strong>
                </div>
                <p className="obs-prism-note">
                  跨科知识总览：固定树状看结构，原子图看实时引力下的联系。
                </p>
              </div>
            </div>
          </div>
          <div className="obs-console-actions" style={{ padding: '0 22px 22px' }}>
            <button className="obs-btn obs-btn--primary" onClick={() => navigate('/star')}>
              <Icon name="chevron-right" size={14} />
              进入总图
            </button>
          </div>
        </div>
      </div>

      <div className="obs-section">
        <div className="obs-section-head">
          <div>
            <span className="obs-section-code">PRACTICE</span>
            <h2>练习与测验</h2>
          </div>
          <div className="obs-section-actions" />
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 12 }}>
          <div className="obs-panel">
            <div className="obs-panel-head">
              <div className="obs-panel-tag">
                <div className="obs-dot obs-dot--brass" />
                <span>模拟组卷</span>
              </div>
            </div>
            <div className="obs-console-body" style={{ gap: 16 }}>
              <div>
                <h3 style={{ margin: '0 0 4px', fontSize: '1.04rem', fontWeight: 500, color: 'var(--obs-ink)' }}>
                  综合测验
                </h3>
                <p style={{ margin: '0 0 8px', fontSize: '0.86rem', color: 'var(--obs-ink-2)', lineHeight: 1.5 }}>
                  跨科目轮流抽题，交卷后统一看答案，用来检验整张卷子的节奏。
                </p>
              </div>
            </div>
            <div className="obs-console-actions" style={{ padding: '0 22px 22px' }}>
              <button
                className="obs-btn obs-btn--primary"
                onClick={() => {
                  const ok = startSession('exam', {
                    label: '综合测验',
                    subjectIds: content.subjects.map((s) => s.id),
                    count: Math.min(20, content.questions.length),
                    reveal: 'end',
                    timeLimitMin: 30,
                  });
                  if (!ok) toast('题库还是空的');
                }}
              >
                <Icon name="play" size={14} />
                开始组卷
              </button>
            </div>
          </div>
        </div>
      </div>

      <div className="obs-section">
        <div className="obs-section-head">
          <div>
            <span className="obs-section-code">GATEWAY</span>
            <h2>功能入口</h2>
          </div>
          <div className="obs-section-actions" />
        </div>

        <div className="obs-subject-grid">
          <button type="button" className="obs-subject-card" onClick={() => navigate('/texts')}>
            <div className="obs-subject-top">
              <span className="obs-subject-seat">古诗文</span>
              <Icon name="book" size={14} />
            </div>
            <div className="obs-subject-mid">
              <strong>古诗文栏目</strong>
            </div>
            <div className="obs-subject-foot">
              <span style={{ fontSize: '0.74rem', color: 'var(--obs-ink-2)' }}>必背篇目、注释、译文与赏析</span>
            </div>
          </button>

          <button type="button" className="obs-subject-card" onClick={() => navigate('/papers')}>
            <div className="obs-subject-top">
              <span className="obs-subject-seat">真题</span>
              <Icon name="target" size={14} />
            </div>
            <div className="obs-subject-mid">
              <strong>真题中心</strong>
            </div>
            <div className="obs-subject-foot">
              <span style={{ fontSize: '0.74rem', color: 'var(--obs-ink-2)' }}>近两年置顶、旧卷折叠、按标签组卷</span>
            </div>
          </button>

          <button type="button" className="obs-subject-card" onClick={() => navigate('/paper-import')}>
            <div className="obs-subject-top">
              <span className="obs-subject-seat">录入</span>
              <Icon name="upload" size={14} />
            </div>
            <div className="obs-subject-mid">
              <strong>录入真题</strong>
            </div>
            <div className="obs-subject-foot">
              <span style={{ fontSize: '0.74rem', color: 'var(--obs-ink-2)' }}>按题号裁图，填答案与知识点</span>
            </div>
          </button>

          <button type="button" className="obs-subject-card" onClick={() => navigate('/battle')}>
            <div className="obs-subject-top">
              <span className="obs-subject-seat">战斗</span>
              <Icon name="target" size={14} />
            </div>
            <div className="obs-subject-mid">
              <strong>星域战斗</strong>
            </div>
            <div className="obs-subject-foot">
              <span style={{ fontSize: '0.74rem', color: 'var(--obs-ink-2)' }}>用薄弱知识点打穿敌方舰队</span>
            </div>
          </button>
        </div>
      </div>

      <div className="obs-section">
        <div className="obs-section-head">
          <div>
            <span className="obs-section-code">SUBJECTS</span>
            <h2>学科知识矩阵</h2>
          </div>
          <div className="obs-section-actions" />
        </div>

        <div className="obs-subject-grid">
          {content.subjects.map((subject) => {
            const selected = selectedSubjects.has(subject.id);
            const mastery = computeSubjectMastery(subject.id, content.kps, kpStats) ?? 0;
            const kps = content.kpsBySubject.get(subject.id) ?? [];
            const qs = content.questionsBySubject.get(subject.id) ?? [];
            const due = dueBySubject.get(subject.id) ?? 0;
            const acc = accuracy.get(subject.id);
            return (
              <div
                key={subject.id}
                className={`obs-subject-card${selected ? ' is-subject-selected' : ''}`}
                style={{ ['--subject' as string]: subject.color, cursor: 'default' } as any}
              >
                <div className="obs-subject-top">
                  <span className="obs-subject-seat">{subject.name}</span>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                    <span style={{ fontSize: '0.68rem', color: 'var(--obs-ink-3)' }}>{Math.round(mastery * 100)}%</span>
                    <div
                      style={{
                        width: 20,
                        height: 20,
                        borderRadius: '50%',
                        border: `2px solid ${subject.color}`,
                        display: 'grid',
                        placeItems: 'center',
                        position: 'relative',
                      }}
                    >
                      <div
                        style={{
                          width: '100%',
                          height: '100%',
                          borderRadius: '50%',
                          background: `conic-gradient(${subject.color} 0deg ${mastery * 360}deg, var(--obs-hair) ${mastery * 360}deg 360deg)`,
                          opacity: 0.5,
                        }}
                      />
                    </div>
                  </div>
                </div>

                <div className="obs-subject-mid">
                  <strong style={{ color: subject.color }}>
                    {!kps.length && !qs.length ? '预留' : `${qs.length}/${kps.length}`}
                  </strong>
                  <span className="obs-subject-pct">
                    {!kps.length && !qs.length ? '暂无内容' : `${pct(acc?.accuracy ?? null)}`}
                  </span>
                </div>

                <div className="obs-subject-bar">
                  <span style={{ width: `${mastery * 100}%` }} />
                </div>

                <div className="obs-subject-foot">
                  {selected && <span className="is-subject-selected">已选</span>}
                  <span className={due > 0 ? 'is-due' : ''}>
                    {due > 0 ? `${due} 张到期` : '暂无到期'}
                  </span>
                </div>

                {(kps.length > 0 || qs.length > 0) && (
                  <div className="obs-console-actions" style={{ gap: 6, padding: '8px 0 0', marginTop: 4 }}>
                    <button
                      className="obs-btn obs-btn--primary"
                      style={{ flex: 1, fontSize: '0.8rem', padding: '8px 12px' }}
                      onClick={() => startSubject(subject)}
                    >
                      <Icon name="play" size={12} />
                      练习
                    </button>
                    <button
                      className="obs-btn obs-btn--ghost"
                      style={{ flex: 1, fontSize: '0.8rem', padding: '8px 12px' }}
                      onClick={() => navigate(`/subject/${subject.id}`)}
                    >
                      详情
                    </button>
                    <button
                      className="obs-btn obs-btn--ghost"
                      style={{ flex: 1, fontSize: '0.8rem', padding: '8px 12px' }}
                      onClick={() => navigate(`/star?subject=${subject.id}`)}
                    >
                      <Icon name="star" size={12} />
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
