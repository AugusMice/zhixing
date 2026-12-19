import { Icon, type IconName } from './Icon';
import { goBack, navigate } from '../lib/router';
import { useApp } from '../state/AppState';
import { updateSettings } from '../engine/store';
import { isDaytime } from '../lib/theme';
import { SCRATCHPAD_TOGGLE_EVENT } from '../lib/scratchpad';

interface QuickNav {
  to: string;
  label: string;
  icon: IconName;
  match: (path: string) => boolean;
}

/** 非首页轻量顶栏：只负责「返回 / 回大厅 / 快捷切页 / 主题与校准」，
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
  { to: '/wrong', label: '偏差', icon: 'bookmark', match: (p) => p === '/wrong' },
  { to: '/stats', label: '记录', icon: 'chart', match: (p) => p === '/stats' },
  { to: '/advisor', label: '参谋', icon: 'target', match: (p) => p === '/advisor' },
  { to: '/battle', label: '勘探', icon: 'compass', match: (p) => p === '/battle' },
];

export function TopBar({ path }: { path: string }) {
  const { data, resolvedTheme, update } = useApp();
  const isLight = resolvedTheme === 'light';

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

          <nav className="topbar-nav" aria-label="快捷切换">
            {QUICK_NAV.map((item) => {
              const on = item.match(path);
              return (
                <button
                  key={item.to}
                  type="button"
                  className={`topbar-link ${on ? 'is-on' : ''}`}
                  aria-current={on ? 'page' : undefined}
                  onClick={() => navigate(item.to)}
                >
                  <Icon name={item.icon} size={15} filled={on} />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="topbar-right">
          <span className="topbar-sync mono" title={data.settings.theme === 'auto' ? '主题：跟随时段' : '主题：手动'}>
            {isLight ? 'DAY' : 'NIGHT'}
          </span>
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
            aria-label={isLight ? '切换到夜幕主题' : '切换到晨曦主题'}
            title={isLight ? '切换到夜幕' : '切换到晨曦'}
          >
            <Icon name="sun" size={16} />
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
