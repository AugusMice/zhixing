import { Icon, type IconName } from './Icon';
import { navigate } from '../lib/router';
import { useApp } from '../state/AppState';
import { updateSettings } from '../engine/store';
import { planDaily } from '../engine/planner';
import { isDaytime } from '../lib/theme';

interface NavEntry {
  to: string;
  code: string;
  label: string;
  sub: string;
  icon: IconName;
  match?: (path: string) => boolean;
}

const PRIMARY_NAV: NavEntry[] = [
  {
    to: '/',
    code: '01',
    label: '观测大厅',
    sub: '今日常务',
    icon: 'sun',
    match: (p) => p === '/',
  },
  {
    to: '/subjects',
    code: '02',
    label: '学科星域',
    sub: '题库与理论',
    icon: 'grid',
    match: (p) =>
      p === '/subjects' ||
      p.startsWith('/subject/') ||
      p.startsWith('/kp/') ||
      p.startsWith('/paper') ||
      p.startsWith('/text'),
  },
  {
    to: '/star',
    code: '03',
    label: '知识星图',
    sub: '全科拓扑',
    icon: 'star',
    match: (p) => p === '/star',
  },
  {
    to: '/wrong',
    code: '04',
    label: '偏差档案',
    sub: '错题回溯',
    icon: 'bookmark',
    match: (p) => p === '/wrong',
  },
  {
    to: '/stats',
    code: '05',
    label: '测算记录',
    sub: '效率与分布',
    icon: 'chart',
    match: (p) => p === '/stats',
  },
  {
    to: '/advisor',
    code: '06',
    label: '一诊参谋',
    sub: '估分与提分',
    icon: 'target',
    match: (p) => p === '/advisor',
  },
];

const SECONDARY_NAV: NavEntry[] = [
  {
    to: '/battle',
    code: 'EX',
    label: '远星勘探',
    sub: '试验舱',
    icon: 'target',
    match: (p) => p === '/battle',
  },
  {
    to: '/settings',
    code: 'CF',
    label: '系统校准',
    sub: '主题与同步',
    icon: 'sliders',
    match: (p) => p === '/settings',
  },
];

export function SideRail({ active }: { active: string }) {
  const { data, resolvedTheme, planCtx, update, sync } = useApp();
  const plan = planDaily(planCtx);
  const wrongCount = Object.keys(data.wrong).length;
  const activeSession = data.session && !data.session.finishedAt ? data.session : null;

  const isLight = resolvedTheme === 'light';
  const isAuto = data.settings.theme === 'auto';

  const toggleTheme = () => {
    const nextResolved = isLight ? 'dark' : 'light';
    const natural = isDaytime() ? 'light' : 'dark';
    const next = nextResolved === natural ? 'auto' : nextResolved;
    update((d) => updateSettings(d, { theme: next }));
  };

  return (
    <aside className="obs-rail" aria-label="主导航">
      <div className="obs-rail-brand" onClick={() => navigate('/')} role="button" tabIndex={0}>
        <div className="obs-emblem" aria-hidden="true">
          <svg viewBox="0 0 28 28" width="24" height="24" fill="none">
            <circle cx="14" cy="14" r="11.5" stroke="currentColor" strokeOpacity="0.26" strokeWidth="0.9" />
            <ellipse
              cx="14"
              cy="14"
              rx="11.5"
              ry="4.8"
              transform="rotate(-28 14 14)"
              stroke="currentColor"
              strokeOpacity="0.48"
              strokeWidth="0.9"
            />
            <path
              d="M14 5.2L15.45 12.55L22.8 14L15.45 15.45L14 22.8L12.55 15.45L5.2 14L12.55 12.55Z"
              fill="currentColor"
            />
          </svg>
        </div>
        <div className="obs-brand-copy">
          <span className="obs-brand-zh">知星</span>
          <span className="obs-brand-en">ZHISTAR // OBS</span>
        </div>
      </div>

      <div className="obs-rail-section">
        <div className="obs-rail-heading">
          <span>MAIN CONSOLE</span>
          <i>01–05</i>
        </div>
        <nav className="obs-rail-list">
          {PRIMARY_NAV.map((item) => {
            const on = item.match ? item.match(active) : active === item.to;
            const badge =
              item.to === '/' && plan.dueTotal > 0
                ? String(plan.dueTotal)
                : item.to === '/wrong' && wrongCount > 0
                  ? String(wrongCount)
                  : null;
            return (
              <button
                key={item.to}
                type="button"
                className={`obs-rail-item ${on ? 'is-on' : ''}`}
                aria-current={on ? 'page' : undefined}
                onClick={() => navigate(item.to)}
              >
                <span className="obs-rail-code">{item.code}</span>
                <span className="obs-rail-icon">
                  <Icon name={item.icon} size={16} />
                </span>
                <span className="obs-rail-label">
                  <strong>{item.label}</strong>
                  <small>{item.sub}</small>
                </span>
                {badge && <span className="obs-rail-count">{badge}</span>}
              </button>
            );
          })}
        </nav>
      </div>

      {activeSession && (
        <div className="obs-rail-resume">
          <button
            type="button"
            className="obs-resume-btn"
            onClick={() => navigate('/session')}
          >
            <span className="obs-live-dot" />
            <span className="obs-resume-copy">
              <strong>测算进行中</strong>
              <small>
                {activeSession.config.label} · {Object.keys(activeSession.answers).length}/
                {activeSession.queue.length}
              </small>
            </span>
            <Icon name="chevron-right" size={14} />
          </button>
        </div>
      )}

      <div className="obs-rail-section obs-rail-section--sub">
        <div className="obs-rail-heading">
          <span>AUXILIARY</span>
          <i>SYS</i>
        </div>
        <nav className="obs-rail-list">
          {SECONDARY_NAV.map((item) => {
            const on = item.match ? item.match(active) : active === item.to;
            return (
              <button
                key={item.to}
                type="button"
                className={`obs-rail-item ${on ? 'is-on' : ''}`}
                aria-current={on ? 'page' : undefined}
                onClick={() => navigate(item.to)}
              >
                <span className="obs-rail-code">{item.code}</span>
                <span className="obs-rail-icon">
                  <Icon name={item.icon} size={16} />
                </span>
                <span className="obs-rail-label">
                  <strong>{item.label}</strong>
                  <small>{item.sub}</small>
                </span>
              </button>
            );
          })}
        </nav>
      </div>

      <div className="obs-rail-foot">
        <button
          type="button"
          className="obs-theme-toggle"
          onClick={toggleTheme}
          title={isAuto ? '当前按时间自动切换昼夜主题，点击手动切换' : '点击切换主题（切回当前时段将恢复自动）'}
        >
          <span className="obs-theme-indicator" />
          <span className="obs-theme-name">
            {isLight ? '晨曦 · DAWN' : '空夜 · VOID'}
            {isAuto ? ' (自动)' : ''}
          </span>
          <span className="obs-theme-act">切换</span>
        </button>

        {/* ZS-00「星」的静默在场标尺：不喧宾夺主，仅以纯白微光标记汇聚原点 */}
        <div className="obs-origin-mark" title="九束光谱最终归于同一原点">
          <span className="obs-origin-point" aria-hidden="true" />
          <span className="obs-origin-code">ZS-00 // 星</span>
          <span className="obs-origin-state">
            {sync.user ? 'SYNC' : 'LOCAL'}
          </span>
        </div>
      </div>
    </aside>
  );
}
