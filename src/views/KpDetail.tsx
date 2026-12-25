import { useMemo } from 'react';
import { useApp } from '../state/AppState';
import { cardStage } from '../engine/srs';
import { masteryBand } from '../engine/mastery';
import { computeKpMemoryStats } from '../engine/kpMemory';
import { KpMemoryChart } from '../components/KpMemoryChart';
import { pct } from '../lib/format';
import { navigate } from '../lib/router';
import { Icon } from '../components/Icon';
import { Markdown } from '../components/Markdown';
import { StudyCardView } from '../components/StudyCardView';
import {
  DifficultyDots,
  EmptyState,
  MasteryBadge,
  Meter,
  PageHeader,
  Ring,
  StatTile,
  SubjectTag,
} from '../components/ui';

/**
 * 将题干整理为适合列表行内展示的紧凑 Markdown：
 * - 图片替换为 [附图]
 * - 块级公式 $$...$$ 转为行内公式 $...$，避免撑破列表行
 * - 折叠多行与多余空白，并仅在 $...$ 公式边界之外安全截断，避免劈断 KaTeX 公式
 */
function previewStemMarkdown(stem: string, maxChars = 140): string {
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

export function KpDetail({ kpId }: { kpId: string }) {
  const { data, content, questions, kpStats, startSession, startQueue, toast } = useApp();
  const kp = content.kpsById.get(kpId);
  const memory = useMemo(
    () => kp ? computeKpMemoryStats([kp], questions, data.attempts).get(kp.id) : undefined,
    [kp, questions, data.attempts],
  );

  if (!kp) {
    return (
      <div className="view">
        <PageHeader title="知识点" back={() => navigate('/subjects')} />
        <EmptyState title="没有这个知识点" desc="可能是链接过期，或者内容还没加载。" />
      </div>
    );
  }

  const subject = content.subjectsById.get(kp.subjectId);
  const stat = kpStats.get(kp.id);
  const band = masteryBand(stat?.mastery ?? null);
  const related = questions.filter((q) => q.kpIds.includes(kp.id));
  const parents = kp.parents
    .map((id) => content.kpsById.get(id))
    .filter((k): k is NonNullable<typeof k> => k != null);
  const children = content.kps.filter((k) => k.parents.includes(kp.id));
  const due = related.filter((q) => {
    const c = data.cards[q.id];
    return c != null && c.due <= Date.now();
  }).length;

  const practice = () => {
    const ok = startSession('kp', {
      label: kp.name,
      kpId: kp.id,
      count: 5,
      reveal: 'immediate',
    });
    if (!ok) toast('这个知识点还没有题目');
  };

  const practice3 = () => {
    const ok = startSession('kp', {
      label: kp.name,
      kpId: kp.id,
      count: 3,
      reveal: 'immediate',
    });
    if (!ok) toast('这个知识点还没有题目');
  };

  return (
    <div className="obs-view kp-detail-view">
      <PageHeader
        title={kp.name}
        subtitle={subject ? `${subject.name} · ${related.length} 道题` : undefined}
        back={() => navigate(`/subject/${kp.subjectId}`)}
        right={
          <button
            className="obs-icon-btn"
            onClick={() => navigate(`/star?subject=${kp.subjectId}&focus=${kp.id}`)}
            aria-label="在知识图谱中查看"
          >
            <Icon name="star" />
          </button>
        }
      />

      <section className="obs-panel kp-hero">
        <div className="obs-panel-head">
          <div className="kp-hero-tags">
            <SubjectTag subject={subject} size="sm" />
            <MasteryBadge mastery={stat?.mastery ?? null} />
          </div>
          <div className="obs-panel-meta mono">
            {related.length} 题{due > 0 ? ` · ${due} 待复习` : ''}
          </div>
        </div>
        <div className="kp-hero-body">
          <div className="kp-hero-copy">
            <h2 className="kp-hero-title">{kp.name}</h2>
            <p className="kp-hero-desc">
              {related.length === 0
                ? '这个知识点还没有配题，可以先看理论。'
                : stat?.attempts
                  ? `已作答 ${stat.attempts} 次，正确率 ${pct(stat.attempts ? stat.correct / stat.attempts : null)}。保持到期复习，记忆会更牢。`
                  : '还没有开始。先做一道题，系统会记录你的掌握进度。'}
            </p>
            <div className="kp-hero-actions">
              <button className="obs-btn obs-btn--primary" onClick={practice}>
                <Icon name="play" size={16} filled /> 练习这个知识点
              </button>
              <button
                className="obs-btn obs-btn--ghost"
                onClick={() => navigate(`/star?subject=${kp.subjectId}&focus=${kp.id}`)}
              >
                <Icon name="star" size={16} /> 知识图谱
              </button>
            </div>
          </div>
          <div className="kp-hero-ring">
            <Ring value={stat?.mastery ?? null} size={94} stroke={7} color={subject?.color ?? 'var(--obs-brass)'} label={band.label} />
          </div>
        </div>

        <div className="kp-hero-stats">
          <StatTile label="掌握度" value={pct(stat?.mastery ?? null)} sub={band.label} />
          <StatTile label="作答次数" value={stat?.attempts ?? 0} sub={`做过 ${stat?.attemptedQuestions ?? 0}/${related.length} 题`} />
          <StatTile label="到期复习" value={due} tone={due > 0 ? 'warn' : undefined} sub="按 SRS 排程" />
        </div>
      </section>

      <section className="obs-panel">
        <div className="obs-panel-head">
          <div className="obs-panel-tag">记忆曲线与复习预测</div>
          <div className="obs-panel-meta">过去 14 天回放 · 未来 42 天估算</div>
        </div>
        <div className="kp-panel-body">
          <KpMemoryChart stat={memory} />
        </div>
      </section>

      {kp.studyCard ? (
        <>
          <section className="obs-panel kp-studycard-panel">
            <div className="obs-panel-head">
              <div className="obs-panel-tag">微讲义 · 30 秒速览</div>
              <div className="obs-panel-meta">
                {kp.studyCard.kind === 'concept' ? '一句话本质 / 易混辨析 / 板块脉络' : '公式边界 / 起手式 / 计算雷区'}
              </div>
            </div>
            <div className="kp-studycard-body">
              <StudyCardView card={kp.studyCard} kpName={kp.name} mode="full" />
              <div className="kp-studycard-cta">
                <button className="obs-btn obs-btn--primary kp-studycard-go" onClick={practice3}>
                  <Icon name="play" size={15} filled /> 我看懂了 → 立刻刷 3 题验证
                </button>
              </div>
            </div>
          </section>
          {kp.description && (
            <details className="obs-panel kp-desc-details">
              <summary>文字版理论补充</summary>
              <div className="prose">
                <Markdown source={kp.description} />
              </div>
            </details>
          )}
        </>
      ) : kp.description && (
        <section className="obs-panel">
          <div className="obs-panel-head">
            <div className="obs-panel-tag">理论速览</div>
            <div className="obs-panel-meta">来自内容库的 Markdown / 公式</div>
          </div>
          <div className="kp-panel-body prose">
            <Markdown source={kp.description} />
          </div>
        </section>
      )}

      {(parents.length > 0 || children.length > 0) && (
        <section className="obs-panel">
          <div className="obs-panel-head">
            <div className="obs-panel-tag">知识航道</div>
            <div className="obs-panel-meta">从哪来，往哪去</div>
          </div>
          <div className="kp-panel-body link-panel">
            {parents.length > 0 && (
              <div className="link-group">
                <span className="link-label">前置</span>
                <div className="chip-row">
                  {parents.map((p) => (
                    <button key={p.id} className="chip" onClick={() => navigate(`/kp/${p.id}`)}>
                      <Icon name="arrow-left" size={12} /> {p.name}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {children.length > 0 && (
              <div className="link-group">
                <span className="link-label">后继</span>
                <div className="chip-row">
                  {children.map((p) => (
                    <button key={p.id} className="chip" onClick={() => navigate(`/kp/${p.id}`)}>
                      {p.name} <Icon name="chevron-right" size={12} />
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </section>
      )}

      <section className="obs-panel">
        <div className="obs-panel-head">
          <div className="obs-panel-tag">相关题目</div>
          <div className="obs-panel-meta">{related.length} 道 · 按掌握度与到期排序</div>
        </div>
        {related.length === 0 ? (
          <div className="kp-panel-body kp-panel-body--empty">
            <EmptyState
              icon="book"
              title="还没有配题"
              desc="可以先去读书或补充内容库，再回来练习。"
            />
          </div>
        ) : (
          <div className="obs-table kp-q-table">
            {related.map((q) => {
              const card = data.cards[q.id];
              const stage = cardStage(card);
              return (
                <div key={q.id} className="obs-table-row">
                  <div className="obs-row-stripe" style={{ background: subject?.color ?? 'var(--obs-brass)' }} />
                  <div className="obs-row-main">
                    <div className="obs-row-title">
                      <strong className="kp-q-stem">
                        <Markdown source={previewStemMarkdown(q.stem)} inline />
                      </strong>
                      <span className="obs-row-subj">{q.type === 'short' ? '大题' : q.type === 'fill' ? '填空' : q.type === 'judge' ? '判断' : q.type === 'multiple' ? '多选' : '单选'}</span>
                    </div>
                    <div className="obs-row-sub">
                      <DifficultyDots value={q.difficulty} />
                      <span className="obs-row-neg" style={{ color: `var(--${stage.tone})` }}>{stage.label}</span>
                    </div>
                  </div>
                  <button
                    className="obs-mini-btn"
                    onClick={() => {
                      const ok = startQueue(`单题 · ${kp.name}`, [q.id]);
                      if (!ok) toast('题目不存在');
                    }}
                  >
                    做
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <section className="obs-panel">
        <div className="obs-panel-head">
          <div className="obs-panel-tag">掌握度</div>
          <div className="obs-panel-meta">最近 21 天加权，越近的作答权重越高</div>
        </div>
        <div className="kp-panel-body">
          <Meter value={stat?.mastery ?? null} height={8} />
          <p className="quiet small kp-mastery-note">
            掌握度按「题目难度 × 时间衰减」累计，并做了贝叶斯平滑；刚接触时会偏保守。
          </p>
        </div>
      </section>
    </div>
  );
}
