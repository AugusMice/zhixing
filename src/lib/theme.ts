export type ThemeSetting = 'dark' | 'light' | 'auto';
export type ResolvedTheme = 'dark' | 'light';

/** 白天主题生效时段：06:00（含）至 18:00（不含） */
export const DAY_START_HOUR = 6;
export const NIGHT_START_HOUR = 18;

export function isDaytime(now: Date = new Date()): boolean {
  const hour = now.getHours();
  return hour >= DAY_START_HOUR && hour < NIGHT_START_HOUR;
}

export function resolveTheme(setting: ThemeSetting, now: Date = new Date()): ResolvedTheme {
  if (setting === 'light' || setting === 'dark') return setting;
  return isDaytime(now) ? 'light' : 'dark';
}

/** 计算距离下一次 06:00 或 18:00 自动切换边界的毫秒数 */
export function msUntilNextThemeSwitch(now: Date = new Date()): number {
  const next = new Date(now.getTime());
  const hour = now.getHours();
  if (hour < DAY_START_HOUR) {
    next.setHours(DAY_START_HOUR, 0, 0, 500);
  } else if (hour < NIGHT_START_HOUR) {
    next.setHours(NIGHT_START_HOUR, 0, 0, 500);
  } else {
    next.setDate(next.getDate() + 1);
    next.setHours(DAY_START_HOUR, 0, 0, 500);
  }
  return Math.max(1000, next.getTime() - now.getTime());
}
