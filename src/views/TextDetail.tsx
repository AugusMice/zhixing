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

const RECITE_LABELS: Record<string, string> = {
  direct: '直接默写',
  context: '理解性默写',
  word: '字词',
  culture: '常识手法',
  appreciation: '鉴赏',
};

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
      <div className="obs-view text-detail-view">
        <header className="obs-topbar">
          <div>
            <div className="obs-kicker">
              <span className="obs-kicker-code">TXT-404</span>
              <span className="obs-kicker-sep">/</span>
              <span>未找到篇目</span>
            </div>
            <h1 className="obs-page-h1 text-serif-heading">未找到篇目</h1>
          </div>
          <div className="obs-topbar-telemetry">
            <button
              type="button"
              className="obs-icon-btn"
              onClick={() => goBack('/texts')}
              aria-label="返回"
            >
              <Icon name="arrow-left" />
            </button>
          </div>
        </header>
        <EmptyState
          icon="book"
          title="这一篇不在栏目里"
          desc={`textId: ${textId}`}
          action={
            <button
              type="button"
              className="obs-btn obs-btn--primary"
              onClick={() => navigate('/texts')}
            >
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

  const toggleParagraph = (index: number) => {
    if (!masked) return;
    setRevealed((prev) => {
      const next = new Set(prev);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });
  };

  const metaLine = [text.author, text.dynasty, text.source].filter(Boolean).join(' · ');

  return (
    <div className="obs-view text-detail-view">
      <header className="obs-topbar">
        <div>
          <div className="obs-kicker">
            <span className="obs-kicker-code">TXT-{text.id.toUpperCase().slice(0, 8)}</span>
            <span className="obs-kicker-sep">/</span>
            <span>古诗文典藏</span>
          </div>
          <h1 className="obs-page-h1 text-serif-heading">{text.title}</h1>
          {metaLine ? <p className="text-detail-byline">{metaLine}</p> : null}
        </div>
        <div className="obs-topbar-telemetry">
          <div className="obs-tele-cell">
            <span>配题</span>
            <strong className="mono">{related.length}</strong>
          </div>
          <div className="obs-tele-cell">
            <span>已练</span>
            <strong className="mono">{doneCount}</strong>
          </div>
          <button
            type="button"
            className="obs-icon-btn"
            onClick={practice}
            aria-label="练本篇题目"
          >
            <Icon name="play" />
          </button>
          <button
            type="button"
            className="obs-icon-btn"
            onClick={() => goBack('/texts')}
            aria-label="返回"
          >
            <Icon name="arrow-left" />
          </button>
        </div>
      </header>

      {/* 篇目属性与练习控制条 */}
      <section className="text-detail-bar" aria-label="篇目信息与操作">
        <div className="text-detail-tags">
          <span className="text-tag text-tag--genre">{text.genre}</span>
          <span className="text-seal-tag">{text.excerpt ? '节选' : '全篇'}</span>
          {text.themes?.map((theme) => (
            <span key={theme} className="text-tag text-tag--soft">
              {theme}
            </span>
          ))}
        </div>
        <div className="text-detail-actions">
          <button
            type="button"
            className={`text-toggle${enabled ? ' is-on' : ''}`}
            aria-pressed={enabled}
            onClick={() => setEnabled(!enabled)}
          >
            <span className="text-toggle-dot" aria-hidden="true" />
            <span>{enabled ? '已加入默写库' : '已停用'}</span>
          </button>
          <button
            type="button"
            className="obs-btn obs-btn--primary text-btn-compact"
            onClick={practice}
          >
            <Icon name="play" size={14} /> 练本篇 {Math.min(related.length, 10)} 题
          </button>
        </div>
      </section>

      {/* 原文阅读卷轴 */}
      <section className="obs-section">
        <div className="obs-section-head">
          <div>
            <span className="obs-section-code">ORIGINAL</span>
            <h2>原文</h2>
          </div>
          <div className="text-scroll-controls">
            <button
              type="button"
              className={`text-ctrl-btn${masked ? ' is-on' : ''}`}
              aria-pressed={masked}
              onClick={() => {
                setMasked((v) => !v);
                setRevealed(new Set());
              }}
            >
              {masked ? '显示全文' : '背诵遮罩'}
            </button>
            {text.translation?.length ? (
              <button
                type="button"
                className={`text-ctrl-btn${showTranslation ? ' is-on' : ''}`}
                aria-pressed={showTranslation}
                onClick={() => setShowTranslation((v) => !v)}
              >
                译文
              </button>
            ) : null}
          </div>
        </div>

        <article className={`text-scroll-card${masked ? ' is-masked' : ''}`}>
          {masked && (
            <div className="text-mask-ribbon">
              <span className="text-mask-counter">
                已点开 <strong>{revealed.size}/{text.paragraphs.length}</strong> 段 · 点击任意句显示
              </span>
              {revealed.size > 0 && (
                <button
                  type="button"
                  className="text-mask-reset"
                  onClick={() => setRevealed(new Set())}
                >
                  全部重遮
                </button>
              )}
            </div>
          )}
          <div className="text-scroll-lines">
            {text.paragraphs.map((line, i) => {
              const hidden = masked && !revealed.has(i);
              return (
                <p
                  key={i}
                  className={`text-line${hidden ? ' is-hidden' : ''}${masked && !hidden ? ' is-revealed' : ''}`}
                  role={masked ? 'button' : undefined}
                  tabIndex={masked ? 0 : undefined}
                  aria-label={masked ? (hidden ? `第 ${i + 1} 段，点击显示` : `第 ${i + 1} 段，点击隐藏`) : undefined}
                  onClick={() => toggleParagraph(i)}
                  onKeyDown={(e) => {
                    if (!masked) return;
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      toggleParagraph(i);
                    }
                  }}
                >
                  {masked ? line : highlightFamous(line, text.famousLines ?? [])}
                </p>
              );
            })}
          </div>
        </article>

        {showTranslation && text.translation?.length ? (
          <div className="text-translation">
            <span className="text-translation-label">TRANSLATION · 白话译文</span>
            {text.translation.map((line, i) => (
              <p key={i}>{line}</p>
            ))}
          </div>
        ) : null}
      </section>

      {/* 名句摘录 */}
      {text.famousLines?.length ? (
        <section className="obs-section">
          <div className="obs-section-head">
            <div>
              <span className="obs-section-code">FAMOUS</span>
              <h2>名句</h2>
            </div>
            <span className="text-catalog-count">{text.famousLines.length} 句</span>
          </div>
          <ul className="text-famous-list">
            {text.famousLines.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </section>
      ) : null}

      {/* 词汇注释 */}
      {text.notes?.length ? (
        <section className="obs-section">
          <div className="obs-section-head">
            <div>
              <span className="obs-section-code">NOTES</span>
              <h2>注释</h2>
            </div>
            <span className="text-catalog-count">{text.notes.length} 条</span>
          </div>
          <dl className="text-notes-card">
            {text.notes.map((n) => (
              <div key={n.term} className="text-note-row">
                <dt>{n.term}</dt>
                <dd>{n.gloss}</dd>
              </div>
            ))}
          </dl>
        </section>
      ) : null}

      {/* 易错字印章卡 */}
      {text.hardChars?.length ? (
        <section className="obs-section">
          <div className="obs-section-head">
            <div>
              <span className="obs-section-code">HARD-CHARS</span>
              <h2>易错字</h2>
            </div>
            <span className="text-catalog-count">{text.hardChars.length} 处</span>
          </div>
          <ul className="text-hardchars-grid">
            {text.hardChars.map((h) => (
              <li key={h.text} className="text-hardchar-item">
                <b className="text-hardchar-seal">{h.text}</b>
                <span className="text-hardchar-note">{h.note}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {/* 赏析 */}
      <section className="obs-section">
        <div className="obs-section-head">
          <div>
            <span className="obs-section-code">APPRECIATION</span>
            <h2>赏析</h2>
          </div>
        </div>
        <div className="text-appreciation-card">
          <Markdown source={text.appreciation} />
        </div>
      </section>

      {/* 高考提示 */}
      {text.examNote ? (
        <aside className="text-exam-note">
          <span className="text-exam-note-icon" aria-hidden="true">
            <Icon name="target" size={18} />
          </span>
          <div className="text-exam-note-body">
            <strong>高考提示</strong>
            <p>{text.examNote}</p>
          </div>
        </aside>
      ) : null}

      {/* 本篇题目 */}
      <section className="obs-section">
        <div className="obs-section-head">
          <div>
            <span className="obs-section-code">BANK</span>
            <h2>本篇题目</h2>
          </div>
          <span className="text-catalog-count">{related.length} 题</span>
        </div>
        {related.length === 0 ? (
          <p className="text-bank-empty">这一篇还没有配题。</p>
        ) : (
          <ul className="text-question-list">
            {related.map((q) => {
              const touched = Boolean(data.cards[q.id]);
              return (
                <li key={q.id}>
                  <button
                    type="button"
                    className="text-question"
                    onClick={() => startQueue(`${text.title} · 单题`, [q.id])}
                  >
                    <div className="text-question-top">
                      <span className="text-question-type">
                        {q.recite ? RECITE_LABELS[q.recite] ?? typeLabel(q.type) : typeLabel(q.type)}
                      </span>
                      <DifficultyDots value={q.difficulty} />
                      {touched ? <span className="text-done">已练</span> : null}
                    </div>
                    <p className="text-question-stem">
                      {truncate(plainText(q.stem, 110), 110)}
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
