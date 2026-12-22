import { useEffect, useState, useRef } from 'react';

interface LoadingScreenProps {
  visible: boolean;
}

const DEGREE_TICKS = [0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330];

/**
 * LoadingScreen - 天文光圈校准遮罩
 * 在观测站 Canvas 加载完成前显示，加载完成后以光圈溶解淡出卸载
 */
export function LoadingScreen({ visible }: LoadingScreenProps) {
  const [fading, setFading] = useState(false);
  const prevVisibleRef = useRef(visible);
  const fadeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    // When visible changes from true to false, start fading out
    if (prevVisibleRef.current && !visible) {
      if (fadeTimerRef.current) clearTimeout(fadeTimerRef.current);
      setFading(true);
      // Match 640ms iris dissolve transition + small buffer
      fadeTimerRef.current = setTimeout(() => {
        setFading(false);
      }, 720);
    }
    prevVisibleRef.current = visible;
  }, [visible]);

  useEffect(() => {
    if (visible) {
      // Reset fading when component becomes visible again
      if (fadeTimerRef.current) clearTimeout(fadeTimerRef.current);
      setFading(false);
    }
  }, [visible]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (fadeTimerRef.current) clearTimeout(fadeTimerRef.current);
    };
  }, []);

  if (!visible && !fading) return null;

  return (
    <div
      className={`obs-loading-overlay${fading ? ' fade-out' : ''}`}
      aria-hidden="true"
      role="status"
    >
      <div className="obs-loading-inner">
        <svg
          className="obs-aperture-svg"
          width="92"
          height="92"
          viewBox="0 0 92 92"
          fill="none"
          aria-hidden="true"
        >
          <circle className="obs-aperture-halo" cx="46" cy="46" r="41" />
          <g className="obs-aperture-ring-outer">
            <circle cx="46" cy="46" r="41" strokeWidth="0.8" />
            {DEGREE_TICKS.map((deg) => {
              const cardinal = deg % 90 === 0;
              return (
                <line
                  key={deg}
                  className={cardinal ? 'is-cardinal' : undefined}
                  x1="46"
                  y1={cardinal ? 1.8 : 3.4}
                  x2="46"
                  y2={cardinal ? 7.4 : 6.6}
                  strokeWidth={cardinal ? 1 : 0.75}
                  transform={`rotate(${deg} 46 46)`}
                />
              );
            })}
          </g>
          <g className="obs-aperture-ring-inner">
            <circle
              cx="46"
              cy="46"
              r="29"
              strokeWidth="1"
              strokeDasharray="36 18 8 18"
              strokeLinecap="round"
            />
            <circle className="obs-aperture-gimbal-node" cx="46" cy="17" r="1.4" />
          </g>
          <g className="obs-aperture-cross">
            <line x1="46" y1="26" x2="46" y2="36" strokeWidth="0.75" />
            <line x1="46" y1="56" x2="46" y2="66" strokeWidth="0.75" />
            <line x1="26" y1="46" x2="36" y2="46" strokeWidth="0.75" />
            <line x1="56" y1="46" x2="66" y2="46" strokeWidth="0.75" />
          </g>
          <g className="obs-aperture-core">
            <path d="M46 40.4L47.6 44.4L51.6 46L47.6 47.6L46 51.6L44.4 47.6L40.4 46L44.4 44.4Z" />
            <circle cx="46" cy="46" r="1.7" />
          </g>
        </svg>
        <div className="obs-loading-brand">知星</div>
        <span className="obs-loading-text mono">OBSERVATORY · 正在校准星穹</span>
      </div>
    </div>
  );
}
