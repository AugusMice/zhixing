import { useEffect, useState, useRef } from 'react';

interface LoadingScreenProps {
  visible: boolean;
}

/**
 * LoadingScreen - 全屏加载遮罩组件
 * 在观测站 Canvas 加载完成前显示，加载完成后淡出卸载
 */
export function LoadingScreen({ visible }: LoadingScreenProps) {
  const [fading, setFading] = useState(false);
  const prevVisibleRef = useRef(visible);
  const fadeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    // When visible changes from true to false, start fading out
    if (prevVisibleRef.current && !visible) {
      setFading(true);
      // After transition completes (0.7s + small buffer), remove from DOM
      fadeTimerRef.current = setTimeout(() => {
        setFading(false);
      }, 800);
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
        <div className="obs-loading-orb" />
        <span className="obs-loading-text mono">正在校准观测站</span>
      </div>
    </div>
  );
}
