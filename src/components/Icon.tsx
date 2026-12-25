import type { ReactNode, SVGProps } from 'react';

export type IconName =
  | 'sun'
  | 'moon'
  | 'grid'
  | 'star'
  | 'bookmark'
  | 'user'
  | 'play'
  | 'arrow-left'
  | 'chevron-right'
  | 'chevron-up'
  | 'chevron-down'
  | 'close'
  | 'check'
  | 'x'
  | 'timer'
  | 'flame'
  | 'sparkles'
  | 'download'
  | 'upload'
  | 'trash'
  | 'sliders'
  | 'target'
  | 'chart'
  | 'plus'
  | 'refresh'
  | 'book'
  | 'search'
  | 'git-branch'
  | 'compass'
  | 'palette'
  | 'copy'
  | 'eye'
  | 'wand'
  | 'layers'
  | 'type'
  | 'bug'
  | 'crosshair'
  | 'volume'
  | 'undo'
  | 'activity'
  | 'external-link'
  | 'help'
  | 'pen';

const paths: Record<IconName, ReactNode> = {
  sun: (
    <>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
    </>
  ),
  moon: (
    <path d="M20.4 14.2A8.5 8.5 0 1 1 9.8 3.6a6.7 6.7 0 0 0 10.6 10.6z" />
  ),
  grid: (
    <>
      <rect x="3" y="3" width="7" height="7" rx="1.8" />
      <rect x="14" y="3" width="7" height="7" rx="1.8" />
      <rect x="3" y="14" width="7" height="7" rx="1.8" />
      <rect x="14" y="14" width="7" height="7" rx="1.8" />
    </>
  ),
  star: (
    <path d="M12 3.2l2.6 5.4 5.9.9-4.3 4.2 1 5.9-5.2-2.8-5.2 2.8 1-5.9-4.3-4.2 5.9-.9L12 3.2z" />
  ),
  bookmark: <path d="M6.5 3h11a1 1 0 0 1 1 1v17l-6.5-4-6.5 4V4a1 1 0 0 1 1-1z" />,
  user: (
    <>
      <circle cx="12" cy="8" r="4" />
      <path d="M4.5 21c0-4 3.4-6.2 7.5-6.2s7.5 2.2 7.5 6.2" />
    </>
  ),
  play: <path d="M8 5.2v13.6L19 12 8 5.2z" />,
  'arrow-left': <path d="M19 12H5M12 19l-7-7 7-7" />,
  'chevron-right': <path d="M9 18l6-6-6-6" />,
  'chevron-up': <path d="M6 15l6-6 6 6" />,
  'chevron-down': <path d="M6 9l6 6 6-6" />,
  close: <path d="M18 6L6 18M6 6l12 12" />,
  check: <path d="M20 6L9 17l-5-5" />,
  x: <path d="M18 6L6 18M6 6l12 12" />,
  timer: (
    <>
      <circle cx="12" cy="13" r="8" />
      <path d="M12 9v4l2.6 2M9 2h6" />
    </>
  ),
  flame: (
    <path d="M12 22c4.1 0 7-2.8 7-6.7 0-3.6-2.5-5.6-4-8.6-1 2-2 3-3 3.6C11 7.2 10.2 4.6 8.6 3 8.1 6 5 8.2 5 15.3 5 19.2 7.9 22 12 22z" />
  ),
  sparkles: (
    <>
      <path d="M12 3l1.9 5 5 1.9-5 1.9L12 17l-1.9-5.2-5-1.9 5-1.9L12 3z" />
      <path d="M19 15l.9 2.1L22 18l-2.1.9L19 21l-.9-2.1L16 18l2.1-.9L19 15z" />
    </>
  ),
  download: <path d="M12 3v12M7 10l5 5 5-5M5 21h14" />,
  upload: <path d="M12 21V9M7 14l5-5 5 5M5 3h14" />,
  trash: <path d="M3 6h18M8 6V4h8v2M6 6l1 15h10l1-15M10 11v6M14 11v6" />,
  sliders: (
    <>
      <path d="M4 6h16M4 12h16M4 18h16" />
      <circle cx="9" cy="6" r="2" fill="var(--panel-solid)" />
      <circle cx="15" cy="12" r="2" fill="var(--panel-solid)" />
      <circle cx="7" cy="18" r="2" fill="var(--panel-solid)" />
    </>
  ),
  target: (
    <>
      <circle cx="12" cy="12" r="9" />
      <circle cx="12" cy="12" r="5" />
      <circle cx="12" cy="12" r="1.4" />
    </>
  ),
  chart: <path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />,
  plus: <path d="M12 5v14M5 12h14" />,
  refresh: <path d="M20 11a8 8 0 1 0-2.3 6M20 5v6h-6" />,
  book: (
    <>
      <path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H11v16H6.5A2.5 2.5 0 0 0 4 21.5v-16z" />
      <path d="M20 5.5A2.5 2.5 0 0 0 17.5 3H13v16h4.5a2.5 2.5 0 0 1 2.5 2.5v-16z" />
    </>
  ),
  search: (
    <>
      <circle cx="11" cy="11" r="6.5" />
      <path d="M16 16l4.5 4.5" />
    </>
  ),
  'git-branch': (
    <>
      <circle cx="6" cy="5" r="2.2" />
      <circle cx="6" cy="19" r="2.2" />
      <circle cx="18" cy="7" r="2.2" />
      <path d="M6 7.2v9.6M8.2 5h5.4A4.4 4.4 0 0 1 18 9.4V10" />
    </>
  ),
  compass: (
    <>
      <circle cx="12" cy="12" r="9" />
      <polygon points="15.8 8.2 13.7 13.7 8.2 15.8 10.3 10.3 15.8 8.2" />
    </>
  ),
  palette: (
    <>
      <path d="M12 3a9 9 0 1 0 0 18h1.4a2.2 2.2 0 0 0 1.6-3.7 2.1 2.1 0 0 1 1.5-3.6H18a3 3 0 0 0 3-3A7.7 7.7 0 0 0 12 3z" />
      <circle cx="7.5" cy="11.5" r="1" fill="currentColor" stroke="none" />
      <circle cx="10.2" cy="7.8" r="1" fill="currentColor" stroke="none" />
      <circle cx="14.6" cy="7.8" r="1" fill="currentColor" stroke="none" />
      <circle cx="16.8" cy="11" r="1" fill="currentColor" stroke="none" />
    </>
  ),
  copy: (
    <>
      <rect x="9" y="9" width="11" height="11" rx="2" />
      <path d="M5 15H4.8A1.8 1.8 0 0 1 3 13.2V4.8A1.8 1.8 0 0 1 4.8 3h8.4A1.8 1.8 0 0 1 15 4.8V5" />
    </>
  ),
  eye: (
    <>
      <path d="M2.5 12s3.6-6.5 9.5-6.5 9.5 6.5 9.5 6.5-3.6 6.5-9.5 6.5S2.5 12 2.5 12z" />
      <circle cx="12" cy="12" r="2.8" />
    </>
  ),
  wand: (
    <>
      <path d="M4 20L15.5 8.5M13.5 6.5l4 4" />
      <path d="M17.5 3v3M16 4.5h3M20 9.5v2M19 10.5h2M9.5 3.5v2M8.5 4.5h2" />
    </>
  ),
  layers: (
    <>
      <polygon points="12 3 3 8 12 13 21 8 12 3" />
      <path d="M3 12.5L12 17.5l9-5" />
      <path d="M3 16.5L12 21.5l9-5" />
    </>
  ),
  type: (
    <>
      <path d="M5 6.5V4.5h14v2" />
      <path d="M12 4.5v15" />
      <path d="M9 19.5h6" />
    </>
  ),
  bug: (
    <>
      <rect x="8" y="8" width="8" height="11" rx="4" />
      <path d="M9.5 8V6.5a2.5 2.5 0 0 1 5 0V8" />
      <path d="M9 3.5l1.2 1.7M15 3.5l-1.2 1.7" />
      <path d="M4 11h4M16 11h4M4.5 16l3.5-1M19.5 16l-3.5-1M5 7.5L8.2 9.5M19 7.5l-3.2 2" />
      <path d="M12 11v8" />
    </>
  ),
  crosshair: (
    <>
      <circle cx="12" cy="12" r="7.5" />
      <path d="M12 2.5v3.5M12 18v3.5M2.5 12H6M18 12h3.5" />
      <circle cx="12" cy="12" r="1.5" />
    </>
  ),
  volume: (
    <>
      <path d="M11 5.5L6.5 9.2H3.5a1 1 0 0 0-1 1v3.6a1 1 0 0 0 1 1h3L11 18.5V5.5z" />
      <path d="M15.2 9.2a4.2 4.2 0 0 1 0 5.6" />
      <path d="M18.2 6.8a7.6 7.6 0 0 1 0 10.4" />
    </>
  ),
  undo: (
    <>
      <path d="M8.5 6.5L4 11l4.5 4.5" />
      <path d="M4 11h10a5 5 0 1 1 0 10h-3" />
    </>
  ),
  activity: (
    <path d="M2.5 12h4.2l2.6-6.5 4.6 13 2.8-6.5h4.8" />
  ),
  'external-link': (
    <>
      <path d="M15 3h6v6" />
      <path d="M10 14L21 3" />
      <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
    </>
  ),
  pen: (
    <>
      <path d="M4 20l4.2-.9L19 8.3a2.2 2.2 0 0 0-3.1-3.1L5.1 15.8 4 20z" />
      <path d="M13.8 7.2l3 3" />
    </>
  ),
  help: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M9.4 9.3a2.7 2.7 0 0 1 5.2.9c0 1.8-2.6 2.3-2.6 3.7" />
      <circle cx="12" cy="17.2" r="0.8" fill="currentColor" stroke="none" />
    </>
  ),
};

const FILLABLE_ICONS = new Set<IconName>([
  'grid',
  'star',
  'bookmark',
  'flame',
  'sparkles',
  'play',
  'moon',
]);

export function Icon({
  name,
  size = 20,
  filled = false,
  ...rest
}: {
  name: IconName;
  size?: number;
  filled?: boolean;
} & SVGProps<SVGSVGElement>) {
  const useFill = filled && FILLABLE_ICONS.has(name);
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={useFill ? 'currentColor' : 'none'}
      stroke={useFill ? 'none' : 'currentColor'}
      strokeWidth={filled && !useFill ? 2.15 : 1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...rest}
    >
      {paths[name]}
    </svg>
  );
}
