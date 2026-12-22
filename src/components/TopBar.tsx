import { useLayoutEffect, useRef, useState } from 'react';
import { Icon, type IconName } from './Icon';
import { goBack, navigate } from '../lib/router';
import { useApp } from '../state/AppState';
import { updateSettings } from '../engine/store';
import { isDaytime } from '../lib/theme';
import { SCRATCHPAD_TOGGLE_EVENT } from '../lib/scratchpad';
import { OBSERVATORY_SCENES } from '../data/crew';

interface QuickNav {
  to: string;
  label: string;
  icon: IconName;
  match: (path: string) => boolean;
}

/** 非首页轻量顶栏：只负责「返回 / 回大厅 / 快捷切页 / 场景与校准」，
 *  页面级标题交给各视图自己的 PageHeader，避免双层标题。 */
const QUICK_NAV: QuickNav[] = [
  { to: '/', label: '大厅', icon: 'sun', match: (p) => p === '/' },
  {
    to: '/subjects',
    label: '学科',
    icon: 'grid',
    match: (p) =>
      p === '/subjects' ||
      p.startsWith('/subject/') ||
      p.startsWith('/kp/') ||
      p.startsWith('/paper') ||
      p.startsWith('/text'),
  },
  { to: '/drill', label: '快刷', icon: 'flame', match: (p) => p === '/drill' },
  { to: '/star', label: '星图', icon: 'star', match: (p) => p === '/star' },
  { to: '/wrong', label: '错题', icon: 'bookmark', match: (p) => p === '/wrong' },
  { to: '/stats', label: '记录', icon: 'chart', match: (p) => p === '/stats' },
  { to: '/advisor', label: '参谋', icon: 'target', match: (p) => p === '/advisor' },
  { to: '/battle', label: '勘探', icon: 'compass', match: (p) => p === '/battle' },
];

interface IndicatorState {
  left: number;
  width: number;
  visible: boolean;
  animated: boolean;
}

export function TopBar({ path }: { path: string }) {
  const { data, resolvedTheme, update } = useApp();
  const isLight = resolvedTheme === 'light';
  const navRef = useRef<HTMLElement | null>(null);
  const wasVisibleRef = useRef(false);
  const [indicator, setIndicator] = useState<IndicatorState>({
    left: 0,
    width: 0,
    visible: false,
    animated: false,
  });

  const activeScene =
    OBSERVATORY_SCENES.find((s) => s.id === data.settings.observatoryScene) ??
    OBSERVATORY_SCENES[0];

  useLayoutEffect(() => {
    const nav = navRef.current;
    if (!nav) return;

    const measure = (allowAnimate: boolean) => {
      const activeEl = nav.querySelector<HTMLButtonElement>('.topbar-link.is-on');
      if (!activeEl) {
        wasVisibleRef.current = false;
        setIndicator((prev) =>
          prev.visible ? { ...prev, visible: false, animated: false } : prev,
        );
        return;
      }

      const left = activeEl.offsetLeft;
      const width = activeEl.offsetWidth;
      const shouldAnimate = allowAnimate && wasVisibleRef.current;
      wasVisibleRef.current = true;
      setIndicator((prev) => {
        if (
          prev.left === left &&
          prev.width === width &&
          prev.visible &&
          prev.animated === shouldAnimate
        ) {
          return prev;
        }
        return { left, width, visible: true, animated: shouldAnimate };
      });
    };

    measure(true);
    let alive = true;
    const rafId = window.requestAnimationFrame(() => {
      if (alive) measure(false);
    });
    const onResize = () => measure(false);
    window.addEventListener('resize', onResize);
    if (typeof document !== 'undefined' && document.fonts?.ready) {
      void document.fonts.ready.then(() => {
        if (alive) measure(false);
      });
    }

    if (typeof ResizeObserver === 'undefined') {
      return () => {
        alive = false;
        window.cancelAnimationFrame(rafId);
        window.removeEventListener('resize', onResize);
      };
    }
    const ro = new ResizeObserver(() => measure(false));
    ro.observe(nav);
    const activeEl = nav.querySelector<HTMLButtonElement>('.topbar-link.is-on');
    if (activeEl) ro.observe(activeEl);
    return () => {
      alive = false;
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', onResize);
      ro.disconnect();
    };
  }, [path]);

  const toggleTheme = () => {
    const nextResolved = isLight ? 'dark' : 'light';
    const natural = isDaytime() ? 'light' : 'dark';
    const next = nextResolved === natural ? 'auto' : nextResolved;
    update((d) => updateSettings(d, { theme: next }));
  };

  return (
    <header className="topbar">
      <div className="topbar-inner">
        <div className="topbar-left">
          <button
            type="button"
            className="topbar-btn topbar-back"
            onClick={() => goBack('/')}
            aria-label="返回上一页"
            title="返回上一页"
          >
            <Icon name="arrow-left" size={16} />
          </button>

          <button
            type="button"
            className="topbar-brand"
            onClick={() => navigate('/')}
            aria-label="返回观测大厅"
            title="观测大厅"
          >
            <span className="topbar-mark" aria-hidden="true">
              <Icon name="sparkles" size={14} filled />
            </span>
            <span className="topbar-brand-text">
              <b>知星</b>
              <small className="mono">ZHISTAR</small>
            </span>
          </button>

          <span className="topbar-divider" aria-hidden="true" />

          <nav className="topbar-nav" ref={navRef} aria-label="快捷切换">
            <span
              className={`topbar-nav-indicator ${indicator.animated ? 'is-animated' : ''}`}
              aria-hidden="true"
              style={{
                width: `${indicator.width}px`,
                transform: `translate3d(${indicator.left}px, 0, 0)`,
                opacity: indicator.visible ? 1 : 0,
              }}
            />
            {QUICK_NAV.map((item) => {
              const on = item.match(path);
              return (
                <button
                  key={item.to}
                  type="button"
                  className={`topbar-link ${on ? 'is-on' : ''}`}
                  aria-current={on ? 'page' : undefined}
                  onClick={() => navigate(item.to)}
                  title={item.label}
                >
                  <Icon name={item.icon} size={15} filled={on} />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="topbar-right">
          <button
            type="button"
            className="topbar-sector"
            onClick={() => navigate('/')}
            title={`当前场景：${activeScene.index} ${activeScene.label}（${activeScene.sector}）· 返回观测大厅`}
            aria-label={`当前场景 ${activeScene.label}，返回观测大厅`}
          >
            <span
              className="topbar-sector-dot"
              style={{ ['--sector-color' as string]: activeScene.swatch }}
              aria-hidden="true"
            />
            <span className="topbar-sector-idx mono">{activeScene.index}</span>
            <span className="topbar-sector-name">{activeScene.label}</span>
          </button>

          <span className="topbar-util-sep" aria-hidden="true" />

          <button
            type="button"
            className="topbar-btn"
            onClick={() => window.dispatchEvent(new CustomEvent(SCRATCHPAD_TOGGLE_EVENT))}
            aria-label="草稿板（Alt+D）"
            title="草稿板（Alt+D）"
          >
            <Icon name="pen" size={16} />
          </button>
          <button
            type="button"
            className="topbar-btn"
            onClick={toggleTheme}
            aria-label={isLight ? '切换到空夜主题' : '切换到晨曦主题'}
            title={
              isLight
                ? `当前：晨曦${data.settings.theme === 'auto' ? '（自动）' : ''} · 切换为空夜`
                : `当前：空夜${data.settings.theme === 'auto' ? '（自动）' : ''} · 切换为晨曦`
            }
          >
            <Icon name={isLight ? 'sun' : 'moon'} size={16} />
          </button>
          <button
            type="button"
            className={`topbar-btn ${path === '/settings' ? 'is-on' : ''}`}
            onClick={() => navigate('/settings')}
            aria-label="系统校准"
            title="系统校准"
          >
            <Icon name="sliders" size={16} />
          </button>
        </div>
      </div>
    </header>
  );
}
