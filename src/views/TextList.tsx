import { useMemo, useState } from 'react';
import { useApp } from '../state/AppState';
import { TEXTS } from '../content/texts';
import { navigate, goBack } from '../lib/router';
import { EmptyState } from '../components/ui';
import { Icon } from '../components/Icon';
import type { TextGenre, TextItem } from '../types';

const GENRE_ORDER: TextGenre[] = ['诗', '词', '曲', '文', '赋', '辞'];

const GENRE_CODE: Record<TextGenre, string> = {
  '诗': 'SHI',
  '词': 'CI',
  '曲': 'QU',
  '文': 'WEN',
  '赋': 'FU',
  '辞': 'CI-CHU',
};

export function TextList() {
  const { questions, data, update, startQueue, toast } = useApp();
  const [keyword, setKeyword] = useState('');
  const [genre, setGenre] = useState<TextGenre | 'all'>('all');
  const [onlyEnabled, setOnlyEnabled] = useState(false);

  const disabled = useMemo(
    () => new Set(data.settings.disabledTexts ?? []),
    [data.settings.disabledTexts],
  );

  const setEnabled = (textId: string, enabled: boolean) => {
    update((prev) => {
      const current = new Set(prev.settings.disabledTexts ?? []);
      if (enabled) current.delete(textId);
      else current.add(textId);
      return {
        ...prev,
        settings: { ...prev.settings, disabledTexts: [...current] },
      };
    });
  };

  const setAllEnabled = (enabled: boolean) => {
    update((prev) => ({
      ...prev,
      settings: { ...prev.settings, disabledTexts: enabled ? [] : TEXTS.texts.map((t) => t.id) },
    }));
    toast(enabled ? '已启用全部篇目' : '已停用全部篇目');
  };

  const countByText = useMemo(() => {
    const map = new Map<string, number>();
    for (const q of questions) {
      if (!q.textId) continue;
      map.set(q.textId, (map.get(q.textId) ?? 0) + 1);
    }
    return map;
  }, [questions]);

  const touchedByText = useMemo(() => {
    const map = new Map<string, number>();
    for (const q of questions) {
      if (!q.textId || !data.cards[q.id]) continue;
      map.set(q.textId, (map.get(q.textId) ?? 0) + 1);
    }
    return map;
  }, [questions, data.cards]);

  const texts = TEXTS.texts;
  const enabledCount = texts.length - disabled.size;
  const totalQuestions = useMemo(
    () => questions.filter((q) => q.textId).length,
    [questions],
  );

  /** 默写专项只从「已启用」的篇目抽题 */
  const drillIds = useMemo(
    () =>
      questions
        .filter(
          (q) =>
            q.textId &&
            !disabled.has(q.textId) &&
            q.type === 'fill' &&
            (q.recite === 'direct' || q.recite === 'context'),
        )
        .map((q) => q.id),
    [questions, disabled],
  );

  const startDrill = () => {
    if (!drillIds.length) {
      toast('已启用的篇目里还没有默写题');
      return;
    }
    const pool = [...drillIds];
    for (let i = pool.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    const ok = startQueue(`默写专项 · ${Math.min(20, pool.length)} 题`, pool.slice(0, 20), 'random');
    if (!ok) toast('题目不存在');
  };

  /** 一键练习所有启用篇目的抽句题 */
  const startEnabledPractice = () => {
    const ids = questions
      .filter((q) => q.textId && !disabled.has(q.textId))
      .map((q) => q.id);
    if (!ids.length) {
      toast('没有可练习的篇目');
      return;
    }
    const pool = [...ids];
    for (let i = pool.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    startQueue(`古诗文 · ${Math.min(20, pool.length)} 题`, pool.slice(0, 20), 'random');
  };

  const list = useMemo(() => {
    const kw = keyword.trim();
    return texts
      .filter((t) => (genre === 'all' ? true : t.genre === genre))
      .filter((t) => (onlyEnabled ? !disabled.has(t.id) : true))
      .filter((t) => {
        if (!kw) return true;
        const blob = `${t.title}${t.author ?? ''}${t.dynasty ?? ''}${t.source ?? ''}${(t.famousLines ?? []).join('')}`;
        return blob.includes(kw);
      })
      .sort((a, b) => {
        const ga = GENRE_ORDER.indexOf(a.genre);
        const gb = GENRE_ORDER.indexOf(b.genre);
        if (ga !== gb) return ga - gb;
        return (a.dynasty ?? '').localeCompare(b.dynasty ?? '');
      });
  }, [texts, keyword, genre, onlyEnabled, disabled]);

  const grouped = useMemo(() => {
    const map = new Map<TextGenre, TextItem[]>();
    for (const t of list) {
      const arr = map.get(t.genre) ?? [];
      arr.push(t);
      map.set(t.genre, arr);
    }
    return map;
  }, [list]);

  return (
    <div className="obs-view">
      <header className="obs-topbar">
        <div>
          <div className="obs-kicker">
            <span className="obs-kicker-code">TXT-INDEX</span>
            <span className="obs-kicker-sep">/</span>
            <span>古诗文观测</span>
          </div>
          <h1 className="obs-page-h1">古诗文栏目</h1>
        </div>
        <div className="obs-topbar-telemetry">
          <div className="obs-tele-cell">
            <span>TEXTS</span>
            <strong>{texts.length}</strong>
          </div>
          <div className="obs-tele-cell">
            <span>QUESTIONS</span>
            <strong>{totalQuestions}</strong>
          </div>
          <div className="obs-tele-cell">
            <span>ENABLED</span>
            <strong>{enabledCount}</strong>
          </div>
          <button className="obs-icon-btn" onClick={() => goBack('/subjects')} aria-label="返回">
            <Icon name="arrow-left" />
          </button>
        </div>
      </header>

      <section className="obs-panel">
        <div className="obs-panel-head">
          <div className="obs-panel-tag">
            <span className="obs-dot obs-dot--brass" />
            DRILL / 默写专项
          </div>
          <span className="obs-panel-meta">{drillIds.length} 题 · 随机 20 道 / 组</span>
        </div>
        <div className="obs-console-body">
          <p style={{ color: 'var(--obs-ink-2)', fontSize: '0.86rem', margin: 0 }}>
            {drillIds.length} 道从原文抽句的默写题，只在已启用的 {enabledCount} 篇里抽，随机 20 道一组。
          </p>
          <div className="obs-console-actions" style={{ justifyContent: 'flex-start' }}>
            <button
              className="obs-btn obs-btn--primary"
              onClick={startDrill}
              disabled={drillIds.length === 0}
            >
              开始默写
            </button>
            <button className="obs-btn obs-btn--ghost" onClick={startEnabledPractice}>
              练启用篇目
            </button>
          </div>
        </div>
      </section>

      <section className="obs-panel">
        <div className="obs-panel-head">
          <div className="obs-panel-tag">
            <span className="obs-dot obs-dot--brass" />
            FILTER / 筛选
          </div>
          <span className="obs-panel-meta">
            启用 {enabledCount} / {texts.length}
          </span>
        </div>
        <div className="obs-console-body">
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              flexWrap: 'wrap',
            }}
          >
            <input
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              placeholder="搜篇名、作者、名句"
              inputMode="search"
              style={{
                flex: '1 1 200px',
                maxWidth: 320,
                padding: '8px 12px',
                borderRadius: 'var(--obs-r)',
                border: '1px solid var(--obs-hair)',
                background: 'var(--obs-surface-solid)',
                color: 'var(--obs-ink)',
                fontSize: '0.86rem',
                outline: 'none',
              }}
            />
            <button
              className={`obs-mini-btn${onlyEnabled ? ' is-on' : ''}`}
              onClick={() => setOnlyEnabled((v) => !v)}
              style={
                onlyEnabled
                  ? {
                      borderColor: 'var(--obs-brass-line)',
                      background: 'var(--obs-brass-soft)',
                      color: 'var(--obs-brass)',
                    }
                  : undefined
              }
            >
              只看启用
            </button>
            <button className="obs-mini-btn" onClick={() => setAllEnabled(true)}>
              全启用
            </button>
            <button className="obs-mini-btn" onClick={() => setAllEnabled(false)}>
              全停用
            </button>
          </div>
          <div className="chips" style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button
              className={`obs-mini-btn${genre === 'all' ? ' is-on' : ''}`}
              onClick={() => setGenre('all')}
              style={
                genre === 'all'
                  ? {
                      borderColor: 'var(--obs-brass-line)',
                      background: 'var(--obs-brass-soft)',
                      color: 'var(--obs-brass)',
                    }
                  : undefined
              }
            >
              全部 {texts.length}
            </button>
            {GENRE_ORDER.map((g) => {
              const n = texts.filter((t) => t.genre === g).length;
              if (!n) return null;
              return (
                <button
                  key={g}
                  className={`obs-mini-btn${genre === g ? ' is-on' : ''}`}
                  onClick={() => setGenre(g)}
                  style={
                    genre === g
                      ? {
                          borderColor: 'var(--obs-brass-line)',
                          background: 'var(--obs-brass-soft)',
                          color: 'var(--obs-brass)',
                        }
                      : undefined
                  }
                >
                  {g} {n}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {list.length === 0 ? (
        <EmptyState
          icon="book"
          title="没有匹配的篇目"
          desc="换个关键词，或切回「全部」"
        />
      ) : (
        GENRE_ORDER.filter((g) => grouped.has(g)).map((g) => (
          <section key={g} className="obs-section">
            <div className="obs-section-head">
              <span className="obs-section-code">{GENRE_CODE[g]}</span>
              <h2>{g}</h2>
              <span
                style={{ marginLeft: 'auto', color: 'var(--obs-ink-3)', fontSize: '0.76rem' }}
              >
                {grouped.get(g)!.length} 篇
              </span>
            </div>
            <div className="obs-table">
              {grouped.get(g)!.map((t, idx) => {
                const total = countByText.get(t.id) ?? 0;
                const done = touchedByText.get(t.id) ?? 0;
                const on = !disabled.has(t.id);
                return (
                  <div
                    key={t.id}
                    className={`obs-table-row${idx % 2 === 1 ? ' obs-row-stripe' : ''}`}
                    role="button"
                    tabIndex={0}
                    onClick={() => navigate(`/text/${t.id}`)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') navigate(`/text/${t.id}`);
                    }}
                    style={{ cursor: 'pointer' }}
                  >
                    <div className="obs-row-main" style={{ flex: 1, minWidth: 0 }}>
                      <div className="obs-row-title">
                        <strong style={{ opacity: on ? 1 : 0.5 }}>{t.title}</strong>
                        {t.excerpt ? (
                          <span className="obs-row-subj" style={{ marginLeft: 6 }}>
                            节选
                          </span>
                        ) : null}
                      </div>
                      <p className="obs-row-sub">
                        {[t.author, t.dynasty, t.source].filter(Boolean).join(' · ')}
                      </p>
                      {t.famousLines?.[0] ? (
                        <p className="obs-row-sub" style={{ fontStyle: 'italic', opacity: 0.8 }}>
                          {t.famousLines[0]}
                        </p>
                      ) : null}
                    </div>
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 14,
                        flexShrink: 0,
                      }}
                    >
                      <span className="obs-row-subj">
                        {total} 题{done > 0 ? ` · 已练 ${done}` : ''}
                      </span>
                      <button
                        className={`obs-mini-btn${on ? ' is-on' : ''}`}
                        aria-pressed={on}
                        aria-label={on ? '停用这篇' : '启用这篇'}
                        onClick={(e) => {
                          e.stopPropagation();
                          setEnabled(t.id, !on);
                        }}
                        onKeyDown={(e) => e.stopPropagation()}
                        style={
                          on
                            ? {
                                borderColor: 'var(--obs-brass-line)',
                                background: 'var(--obs-brass-soft)',
                                color: 'var(--obs-brass)',
                              }
                            : undefined
                        }
                      >
                        {on ? '已启用' : '已停用'}
                      </button>
                      <span style={{ color: 'var(--obs-ink-3)', display: 'inline-flex' }}>
                        <Icon name="chevron-right" size={13} />
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        ))
      )}
    </div>
  );
}
