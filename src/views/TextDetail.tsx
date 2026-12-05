import { useMemo, useState, type ReactNode } from 'react';
import { useApp } from '../state/AppState';
import { TEXTS } from '../content/texts';
import { navigate, goBack } from '../lib/router';
import { EmptyState, DifficultyDots } from '../components/ui';
import { Markdown } from '../components/Markdown';
import { plainText, truncate } from '../lib/text';
import { typeLabel } from '../lib/answers';
import { Icon } from '../components/Icon';
import type { TextItem } from '../types';

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** 把名句在原文里高亮出来 */
function highlightFamous(line: string, famous: string[]): ReactNode {
  const hits = famous
    .map((f) => f.trim())
    .filter((f) => f.length > 1 && line.includes(f))
    .sort((a, b) => b.length - a.length);
  if (hits.length === 0) return line;
  const re = new RegExp(`(${hits.map(escapeRegExp).join('|')})`, 'g');
  const out: ReactNode[] = [];
  let last = 0;
  let m: RegExpExecArray | null;
  let key = 0;
  while ((m = re.exec(line)) !== null) {
    if (m.index > last) out.push(line.slice(last, m.index));
    out.push(
      <mark key={`m${key++}`} className="text-famous">
        {m[0]}
      </mark>,
    );
    last = m.index + m[0].length;
  }
  if (last < line.length) out.push(line.slice(last));
  return out;
}

const activeChip = {
  borderColor: 'var(--obs-brass-line)',
  background: 'var(--obs-brass-soft)',
  color: 'var(--obs-brass)',
} as const;

export function TextDetail({ textId }: { textId: string }) {
  const { questions, data, update, startQueue, toast } = useApp();
  const text: TextItem | undefined = TEXTS.byId.get(textId);
  const [showTranslation, setShowTranslation] = useState(false);
  const [masked, setMasked] = useState(false);
  const [revealed, setRevealed] = useState<Set<number>>(new Set());

  const enabled = !(data.settings.disabledTexts ?? []).includes(textId);

  const setEnabled = (next: boolean) => {
    update((prev) => {
      const current = new Set(prev.settings.disabledTexts ?? []);
      if (next) current.delete(textId);
      else current.add(textId);
      return {
        ...prev,
        settings: { ...prev.settings, disabledTexts: [...current] },
      };
    });
    toast(next ? '已加入默写题库' : '已从默写题库移出');
  };

  const related = useMemo(
    () => questions.filter((q) => q.textId === textId),
    [questions, textId],
  );
  const doneCount = related.filter((q) => data.cards[q.id]).length;

  if (!text) {
    return (
      <div className="obs-view">
        <header className="obs-topbar">
          <div>
            <div className="obs-kicker">
              <span className="obs-kicker-code">TXT-404</span>
              <span className="obs-kicker-sep">/</span>
              <span>未找到篇目</span>
            </div>
            <h1 className="obs-page-h1">未找到篇目</h1>
          </div>
          <div className="obs-topbar-telemetry">
            <button className="obs-icon-btn" onClick={() => goBack('/texts')} aria-label="返回">
              <Icon name="arrow-left" />
            </button>
          </div>
        </header>
        <EmptyState
          icon="book"
          title="这一篇不在栏目里"
          desc={`textId: ${textId}`}
          action={
            <button className="obs-btn obs-btn--primary" onClick={() => navigate('/texts')}>
              返回栏目
            </button>
          }
        />
      </div>
    );
  }

  const practice = () => {
    if (related.length === 0) {
      toast('本篇暂未配题');
      return;
    }
    startQueue(`${text.title} · 默写`, related.map((q) => q.id));
  };

  return (
    <div className="obs-view">
      <header className="obs-topbar">
        <div>
          <div className="obs-kicker">
            <span className="obs-kicker-code">TXT-{text.id.toUpperCase().slice(0, 8)}</span>
            <span className="obs-kicker-sep">/</span>
            <span>古诗文观测</span>
          </div>
          <h1 className="obs-page-h1">{text.title}</h1>
          <p style={{ margin: '6px 0 0', color: 'var(--obs-ink-2)', fontSize: '0.84rem' }}>
            {[text.author, text.dynasty, text.source].filter(Boolean).join(' · ')}
          </p>
        </div>
        <div className="obs-topbar-telemetry">
          <div className="obs-tele-cell">
            <span>QUESTIONS</span>
            <strong>{related.length}</strong>
          </div>
          <div className="obs-tele-cell">
            <span>DONE</span>
            <strong>{doneCount}</strong>
          </div>
          <button
            className="obs-icon-btn"
            onClick={practice}
            aria-label="练本篇题目"
          >
            <Icon name="play" />
          </button>
          <button className="obs-icon-btn" onClick={() => goBack('/texts')} aria-label="返回">
            <Icon name="arrow-left" />
          </button>
        </div>
      </header>

      <section className="obs-panel">
        <div className="obs-panel-head">
          <div className="obs-panel-tag">
            <span className="obs-dot obs-dot--brass" />
            {text.genre} / {text.excerpt ? '节选' : '全篇'}
            {text.themes?.length ? ` · ${text.themes.join(' / ')}` : ''}
          </div>
          <span className="obs-panel-meta">{related.length} 道题 · 已练 {doneCount}</span>
        </div>
        <div className="obs-console-body">
          <div className="obs-console-actions" style={{ justifyContent: 'flex-start', flexWrap: 'wrap' }}>
            <button
              className={`obs-mini-btn${enabled ? ' is-on' : ''}`}
              aria-pressed={enabled}
              onClick={() => setEnabled(!enabled)}
              style={enabled ? activeChip : undefined}
            >
              {enabled ? '已启用' : '已停用'}
            </button>
            <button className="obs-btn obs-btn--primary" onClick={practice}>
              <Icon name="play" size={14} /> 练本篇 {Math.min(related.length, 10)} 题
            </button>
          </div>
        </div>
      </section>

      <section className="obs-section">
        <div className="obs-section-head">
          <span className="obs-section-code">ORIGINAL</span>
          <h2>原文</h2>
          <div className="obs-section-actions">
            <button
              className={`obs-mini-btn${masked ? ' is-on' : ''}`}
              onClick={() => {
                setMasked((v) => !v);
                setRevealed(new Set());
              }}
              style={masked ? activeChip : undefined}
            >
              {masked ? '显示全文' : '背诵遮罩'}
            </button>
            {text.translation?.length ? (
              <button
                className={`obs-mini-btn${showTranslation ? ' is-on' : ''}`}
                onClick={() => setShowTranslation((v) => !v)}
                style={showTranslation ? activeChip : undefined}
              >
                译文
              </button>
            ) : null}
          </div>
        </div>
        <div
          className={`obs-table${masked ? '' : ''}`}
          style={{ background: 'var(--obs-surface)', border: '1px solid var(--obs-hair)', borderRadius: 'var(--obs-r-lg)', padding: '18px 20px' }}
        >
          {text.paragraphs.map((line, i) => (
            <p
              key={i}
              className={`text-line ${masked && !revealed.has(i) ? 'is-hidden' : ''}`}
              onClick={() => {
                if (!masked) return;
                setRevealed((prev) => new Set(prev).add(i));
              }}
              style={{
                margin: '0 0 0.6em',
                lineHeight: 1.9,
                letterSpacing: '0.02em',
                fontSize: '0.98rem',
                color: 'var(--obs-ink)',
                cursor: masked ? 'pointer' : undefined,
              }}
            >
              {masked ? line : highlightFamous(line, text.famousLines ?? [])}
            </p>
          ))}
        </div>
        {showTranslation && text.translation?.length ? (
          <div
            style={{
              marginTop: 12,
              background: 'var(--obs-surface)',
              border: '1px solid var(--obs-hair-subtle)',
              borderRadius: 'var(--obs-r)',
              padding: '14px 18px',
            }}
          >
            {text.translation.map((line, i) => (
              <p key={i} style={{ margin: '0 0 0.5em', color: 'var(--obs-ink-2)', fontSize: '0.88rem', lineHeight: 1.8 }}>
                {line}
              </p>
            ))}
          </div>
        ) : null}
      </section>

      {text.famousLines?.length ? (
        <section className="obs-section">
          <div className="obs-section-head">
            <span className="obs-section-code">FAMOUS</span>
            <h2>名句</h2>
            <span style={{ marginLeft: 'auto', color: 'var(--obs-ink-3)', fontSize: '0.76rem' }}>
              {text.famousLines.length} 句
            </span>
          </div>
          <ul className="obs-table" style={{ listStyle: 'none', margin: 0, padding: 0 }}>
            {text.famousLines.map((line, idx) => (
              <li
                key={line}
                className={`obs-table-row${idx % 2 === 1 ? ' obs-row-stripe' : ''}`}
                style={{
                  padding: '10px 16px',
                  color: 'var(--obs-ink)',
                  fontSize: '0.94rem',
                  lineHeight: 1.8,
                }}
              >
                {line}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {text.notes?.length ? (
        <section className="obs-section">
          <div className="obs-section-head">
            <span className="obs-section-code">NOTES</span>
            <h2>注释</h2>
            <span style={{ marginLeft: 'auto', color: 'var(--obs-ink-3)', fontSize: '0.76rem' }}>
              {text.notes.length} 条
            </span>
          </div>
          <dl
            style={{
              margin: 0,
              background: 'var(--obs-surface)',
              border: '1px solid var(--obs-hair)',
              borderRadius: 'var(--obs-r-lg)',
              padding: '6px 18px',
            }}
          >
            {text.notes.map((n, idx) => (
              <div
                key={n.term}
                className={`obs-table-row${idx % 2 === 1 ? ' obs-row-stripe' : ''}`}
                style={{ display: 'grid', gridTemplateColumns: '96px 1fr', gap: 12, padding: '10px 0' }}
              >
                <dt style={{ color: 'var(--obs-brass)', fontWeight: 600, fontSize: '0.9rem' }}>
                  {n.term}
                </dt>
                <dd style={{ margin: 0, color: 'var(--obs-ink-2)', fontSize: '0.88rem', lineHeight: 1.7 }}>
                  {n.gloss}
                </dd>
              </div>
            ))}
          </dl>
        </section>
      ) : null}

      {text.hardChars?.length ? (
        <section className="obs-section">
          <div className="obs-section-head">
            <span className="obs-section-code">HARD-CHARS</span>
            <h2>易错字</h2>
          </div>
          <ul className="obs-table" style={{ listStyle: 'none', margin: 0, padding: 0 }}>
            {text.hardChars.map((h, idx) => (
              <li
                key={h.text}
                className={`obs-table-row${idx % 2 === 1 ? ' obs-row-stripe' : ''}`}
                style={{
                  display: 'flex',
                  alignItems: 'baseline',
                  gap: 14,
                  padding: '10px 16px',
                }}
              >
                <b style={{ color: 'var(--obs-brass)', fontSize: '1.1rem' }}>{h.text}</b>
                <span style={{ color: 'var(--obs-ink-2)', fontSize: '0.88rem' }}>{h.note}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section className="obs-section">
        <div className="obs-section-head">
          <span className="obs-section-code">APPRECIATION</span>
          <h2>赏析</h2>
        </div>
        <div
          style={{
            background: 'var(--obs-surface)',
            border: '1px solid var(--obs-hair)',
            borderRadius: 'var(--obs-r-lg)',
            padding: '18px 20px',
            color: 'var(--obs-ink-2)',
            fontSize: '0.9rem',
            lineHeight: 1.8,
          }}
        >
          <Markdown source={text.appreciation} />
        </div>
      </section>

      {text.examNote ? (
        <aside
          style={{
            display: 'flex',
            gap: 14,
            padding: '14px 18px',
            borderRadius: 'var(--obs-r-lg)',
            border: '1px solid var(--obs-brass-line)',
            background: 'var(--obs-brass-soft)',
          }}
        >
          <span style={{ color: 'var(--obs-brass)', flexShrink: 0, display: 'inline-flex', alignItems: 'center' }}>
            <Icon name="target" />
          </span>
          <div>
            <strong style={{ color: 'var(--obs-ink)', letterSpacing: '0.06em' }}>高考提示</strong>
            <p style={{ margin: '4px 0 0', color: 'var(--obs-ink-2)', fontSize: '0.88rem', lineHeight: 1.7 }}>
              {text.examNote}
            </p>
          </div>
        </aside>
      ) : null}

      <section className="obs-section">
        <div className="obs-section-head">
          <span className="obs-section-code">BANK</span>
          <h2>本篇题目</h2>
          <span style={{ marginLeft: 'auto', color: 'var(--obs-ink-3)', fontSize: '0.76rem' }}>
            {related.length} 题
          </span>
        </div>
        {related.length === 0 ? (
          <p style={{ color: 'var(--obs-ink-3)', fontSize: '0.86rem', padding: '12px 0' }}>
            这一篇还没有配题。
          </p>
        ) : (
          <ul className="obs-table" style={{ listStyle: 'none', margin: 0, padding: 0 }}>
            {related.map((q, idx) => {
              const touched = Boolean(data.cards[q.id]);
              const recites: Record<string, string> = {
                direct: '直接默写',
                context: '理解性默写',
                word: '字词',
                culture: '常识手法',
                appreciation: '鉴赏',
              };
              return (
                <li
                  key={q.id}
                  className={`obs-table-row${idx % 2 === 1 ? ' obs-row-stripe' : ''}`}
                >
                  <button
                    className="text-question"
                    onClick={() => startQueue(`${text.title} · 单题`, [q.id])}
                    style={{
                      width: '100%',
                      display: 'block',
                      textAlign: 'left',
                      background: 'none',
                      border: 'none',
                      padding: '12px 16px',
                      cursor: 'pointer',
                      color: 'inherit',
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 12,
                        marginBottom: 6,
                      }}
                    >
                      <span
                        style={{
                          fontFamily: 'var(--font-mono)',
                          fontSize: '0.68rem',
                          letterSpacing: '0.08em',
                          color: 'var(--obs-brass)',
                        }}
                      >
                        {q.recite ? recites[q.recite] ?? typeLabel(q.type) : typeLabel(q.type)}
                      </span>
                      <DifficultyDots value={q.difficulty} />
                      {touched ? (
                        <span
                          style={{
                            fontSize: '0.7rem',
                            color: 'var(--obs-ink-3)',
                            border: '1px solid var(--obs-hair)',
                            borderRadius: 'var(--obs-r)',
                            padding: '1px 6px',
                          }}
                        >
                          已练
                        </span>
                      ) : null}
                    </div>
                    <p style={{ margin: 0, color: 'var(--obs-ink-2)', fontSize: '0.88rem', lineHeight: 1.6 }}>
                      {truncate(plainText(q.stem, 100), 100)}
                    </p>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
