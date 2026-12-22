import { Icon, type IconName } from './Icon';
import { navigate } from '../lib/router';

const TABS: { to: string; label: string; icon: IconName }[] = [
  { to: '/', label: '大厅', icon: 'sun' },
  { to: '/subjects', label: '学科', icon: 'grid' },
  { to: '/advisor', label: '参谋', icon: 'target' },
  { to: '/battle', label: '勘探', icon: 'compass' },
  { to: '/wrong', label: '错题', icon: 'bookmark' },
];

export function BottomNav({ active }: { active: string }) {
  return (
    <nav className="bottom-nav" aria-label="主导航">
      <div className="bottom-nav-inner">
        {TABS.map((tab) => {
          const on = active === tab.to;
          return (
            <button
              key={tab.to}
              type="button"
              className={`nav-item ${on ? 'is-on' : ''}`}
              aria-current={on ? 'page' : undefined}
              onClick={() => navigate(tab.to)}
            >
              <span className="nav-icon" aria-hidden="true">
                <Icon name={tab.icon} size={20} filled={on} />
              </span>
              <span className="nav-label">{tab.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
