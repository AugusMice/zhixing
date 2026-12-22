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

  const genreCounts = useMemo(() => {
    const map = new Map<TextGenre, number>();
    for (const t of texts) {
      map.set(t.genre, (map.get(t.genre) ?? 0) + 1);
    }
    return map;
  }, [texts]);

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
    <div className="obs-view text-view">
      <header className="obs-topbar">
        <div>
          <div className="obs-kicker">
            <span className="obs-kicker-code">TXT-ARCHIVE</span>
            <span className="obs-kicker-sep">/</span>
            <span>古诗文典藏</span>
          </div>
          <h1 className="obs-page-h1 text-serif-heading">古诗文栏目</h1>
        </div>
        <div className="obs-topbar-telemetry">
          <div className="obs-tele-cell">
            <span>篇目</span>
            <strong className="mono">{texts.length}</strong>
          </div>
          <div className="obs-tele-cell">
            <span>配题</span>
            <strong className="mono">{totalQuestions}</strong>
          </div>
          <div className="obs-tele-cell">
            <span>已启用</span>
            <strong className="mono">{enabledCount}</strong>
          </div>
          <button
            type="button"
            className="obs-icon-btn"
            onClick={() => goBack('/subjects')}
            aria-label="返回"
          >
            <Icon name="arrow-left" />
          </button>
        </div>
      </header>

      {/* 默写专项紧凑横幅 */}
      <section className="text-drill-hero" aria-label="默写专项">
        <div className="text-drill-hero-copy">
          <div className="text-drill-hero-kicker">
            <span className="obs-dot obs-dot--brass" />
            <span>DRILL · 默写专项</span>
            <span className="text-drill-hero-count">{drillIds.length} 题 · 随机 20 道 / 组</span>
          </div>
          <p className="text-drill-hero-desc">
            从已启用的 <strong>{enabledCount}</strong> 篇原文抽句，覆盖直接默写与理解性默写。
          </p>
        </div>
        <div className="text-drill-hero-actions">
          <button
            type="button"
            className="obs-btn obs-btn--primary text-btn-compact"
            onClick={startDrill}
            disabled={drillIds.length === 0}
          >
            <Icon name="play" size={14} />
            开始默写
          </button>
          <button
            type="button"
            className="obs-btn obs-btn--ghost text-btn-compact"
            onClick={startEnabledPractice}
          >
            练启用篇目
          </button>
        </div>
      </section>

      {/* 单面板筛选台：搜索 + 启用控制 + 体裁胶囊 */}
      <section className="text-filter-desk" aria-label="篇目筛选">
        <div className="text-filter-top">
          <label className="text-search-box">
            <Icon name="search" size={15} className="text-search-icon" />
            <input
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              placeholder="搜篇名、作者、朝代或名句…"
              inputMode="search"
              aria-label="搜索古诗文"
            />
            {keyword && (
              <button
                type="button"
                className="text-search-clear"
                onClick={() => setKeyword('')}
                aria-label="清空搜索"
              >
                <Icon name="close" size={13} />
              </button>
            )}
          </label>

          <div className="text-filter-controls">
            <div className="text-seg-group" role="group" aria-label="启用状态筛选">
              <button
                type="button"
                className={`text-seg-btn${onlyEnabled ? ' is-on' : ''}`}
                aria-pressed={onlyEnabled}
                onClick={() => setOnlyEnabled((v) => !v)}
              >
                只看启用
              </button>
              <button
                type="button"
                className="text-seg-btn"
                onClick={() => setAllEnabled(true)}
              >
                全启用
              </button>
              <button
                type="button"
                className="text-seg-btn"
                onClick={() => setAllEnabled(false)}
              >
                全停用
              </button>
            </div>
            <span className="text-filter-ratio">
              启用 {enabledCount} / {texts.length}
            </span>
          </div>
        </div>

        <div className="text-genre-strip" role="group" aria-label="按体裁筛选">
          <button
            type="button"
            className={`text-genre-pill${genre === 'all' ? ' is-on' : ''}`}
            aria-pressed={genre === 'all'}
            onClick={() => setGenre('all')}
          >
            <span>全部</span>
            <em>{texts.length}</em>
          </button>
          {GENRE_ORDER.map((g) => {
            const n = genreCounts.get(g) ?? 0;
            if (!n) return null;
            return (
              <button
                key={g}
                type="button"
                className={`text-genre-pill${genre === g ? ' is-on' : ''}`}
                aria-pressed={genre === g}
                onClick={() => setGenre(g)}
              >
                <span>{g}</span>
                <em>{n}</em>
              </button>
            );
          })}
        </div>
      </section>

      {list.length === 0 ? (
        <EmptyState
          icon="book"
          title="没有匹配的篇目"
          desc="换个关键词，或切回「全部」"
        />
      ) : (
        GENRE_ORDER.filter((g) => grouped.has(g)).map((g) => {
          const items = grouped.get(g)!;
          return (
            <section key={g} className="obs-section text-catalog-section">
              <div className="obs-section-head text-catalog-head">
                <div className="text-catalog-title-group">
                  <span className="obs-section-code">{GENRE_CODE[g]}</span>
                  <h2 className="text-serif-heading">{g}</h2>
                </div>
                <span className="text-catalog-count">{items.length} 篇</span>
              </div>

              <div className="text-catalog-list">
                {items.map((t) => {
                  const total = countByText.get(t.id) ?? 0;
                  const done = touchedByText.get(t.id) ?? 0;
                  const on = !disabled.has(t.id);
                  const meta = [t.author, t.dynasty, t.source].filter(Boolean).join(' · ');

                  return (
                    <div
                      key={t.id}
                      className={`text-catalog-row${on ? '' : ' is-off'}`}
                      role="button"
                      tabIndex={0}
                      onClick={() => navigate(`/text/${t.id}`)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          navigate(`/text/${t.id}`);
                        }
                      }}
                    >
                      <div className="text-catalog-main">
                        <div className="text-catalog-heading">
                          <strong className="text-catalog-name">{t.title}</strong>
                          {t.excerpt ? <span className="text-seal-tag">节选</span> : null}
                        </div>
                        {meta ? <p className="text-catalog-meta">{meta}</p> : null}
                        {t.famousLines?.[0] ? (
                          <p className="text-catalog-quote">「{t.famousLines[0]}」</p>
                        ) : null}
                      </div>

                      <div className="text-catalog-side">
                        <span className="text-progress-badge">
                          {total} 题{done > 0 ? ` · 已练 ${done}` : ''}
                        </span>
                        <button
                          type="button"
                          className={`text-toggle${on ? ' is-on' : ''}`}
                          aria-pressed={on}
                          aria-label={on ? `停用《${t.title}》` : `启用《${t.title}》`}
                          onClick={(e) => {
                            e.stopPropagation();
                            setEnabled(t.id, !on);
                          }}
                          onKeyDown={(e) => e.stopPropagation()}
                        >
                          <span className="text-toggle-dot" aria-hidden="true" />
                          <span>{on ? '已启用' : '已停用'}</span>
                        </button>
                        <span className="text-catalog-chevron" aria-hidden="true">
                          <Icon name="chevron-right" size={14} />
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          );
        })
      )}
    </div>
  );
}
