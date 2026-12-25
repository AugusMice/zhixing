import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { Icon, type IconName } from './Icon';
import { goBack, navigate } from '../lib/router';
import { useApp } from '../state/AppState';
import { updateSettings } from '../engine/store';
import { isDaytime } from '../lib/theme';
import { SCRATCHPAD_TOGGLE_EVENT } from '../lib/scratchpad';
import {
  dispatchOnboardingOpen,
  getOnboardingProgress,
  isExistingStudent,
} from '../lib/onboarding';
import {
  DEFAULT_WARP_ORIGIN,
  OBSERVATORY_SCENES,
  resolveWarpOrigin,
  type ObservatoryScene,
  type WarpPresetId,
} from '../data/crew';
import {
  OBS_FULLSCREEN_STATE_EVENT,
  OBS_TRANSITION_STATE_EVENT,
  dispatchFullscreenToggle,
  dispatchSceneChange,
  dispatchWarpAim,
  dispatchWarpPreview,
  requestHomeFullscreen,
} from '../lib/observatoryEvents';
import type { ObservatoryWarpConfig } from '../types';

interface QuickNav {
  to: string;
  label: string;
  icon: IconName;
  match: (path: string) => boolean;
}

/** 全站统一顶栏：在首页、勘探、设置及所有功能页始终存在并保持一致。 */
const QUICK_NAV: QuickNav[] = [
  { to: '/', label: '首页', icon: 'sun', match: (p) => p === '/' },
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
  { to: '/star', label: '图谱', icon: 'star', match: (p) => p === '/star' },
  { to: '/wrong', label: '错题', icon: 'bookmark', match: (p) => p === '/wrong' },
  { to: '/stats', label: '记录', icon: 'chart', match: (p) => p === '/stats' },
  { to: '/advisor', label: '分析', icon: 'target', match: (p) => p === '/advisor' },
  { to: '/battle', label: '勘探', icon: 'compass', match: (p) => p === '/battle' },
];

const WARP_PRESET_ITEMS: Array<{ id: Exclude<WarpPresetId, 'custom'>; label: string }> = [
  { id: 'screen_center', label: '屏幕中心' },
  { id: 'behind_crew', label: '角色身后' },
  { id: 'sky_center', label: '天空中心' },
  { id: 'celestial_focus', label: '天体焦点' },
];

const WARP_SPIN_ITEMS: Array<{ key: string; label: string; value: number }> = [
  { key: 'ccw', label: '逆旋 ↺', value: -0.75 },
  { key: 'straight', label: '直线', value: 0 },
  { key: 'cw', label: '顺旋 ↻', value: 0.75 },
];

interface IndicatorState {
  left: number;
  width: number;
  visible: boolean;
  animated: boolean;
}

export function TopBar({ path }: { path: string }) {
  const { data, resolvedTheme, update } = useApp();
  const isHome = path === '/';
  const isLight = resolvedTheme === 'light';
  const navRef = useRef<HTMLElement | null>(null);
  const warpPadRef = useRef<HTMLDivElement | null>(null);
  const wasVisibleRef = useRef(false);
  const [indicator, setIndicator] = useState<IndicatorState>({
    left: 0,
    width: 0,
    visible: false,
    animated: false,
  });

  const [showScenePicker, setShowScenePicker] = useState(false);
  const [isDraggingPad, setIsDraggingPad] = useState(false);
  const [isAdjustingAngle, setIsAdjustingAngle] = useState(false);
  const [isSceneTransitioning, setIsSceneTransitioning] = useState(false);
  const [isPreviewingWarp, setIsPreviewingWarp] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const scene: ObservatoryScene = data.settings.observatoryScene ?? 'planet_orbit';
  const activeScene = useMemo(
    () => OBSERVATORY_SCENES.find((s) => s.id === scene) ?? OBSERVATORY_SCENES[0],
    [scene],
  );
  const resolvedWarp = useMemo(
    () => resolveWarpOrigin(data.settings.observatoryWarp, scene),
    [data.settings.observatoryWarp, scene],
  );
  const guideProgress = useMemo(() => getOnboardingProgress(data), [data]);
  const showGuideBadge =
    !guideProgress.allDone &&
    (!isExistingStudent(data) || Boolean(data.settings.onboarding));
  const isDefaultWarp =
    resolvedWarp.preset === DEFAULT_WARP_ORIGIN.preset &&
    Math.abs(resolvedWarp.x - DEFAULT_WARP_ORIGIN.x) < 0.001 &&
    Math.abs(resolvedWarp.y - DEFAULT_WARP_ORIGIN.y) < 0.001 &&
    Math.abs(resolvedWarp.angle - DEFAULT_WARP_ORIGIN.angle) < 0.01 &&
    Math.abs(resolvedWarp.spin - DEFAULT_WARP_ORIGIN.spin) < 0.01;

  // Sync fullscreen & warp transition state from Home
  useEffect(() => {
    const onFullscreenState = (e: Event) => {
      const detail = (e as CustomEvent<{ active?: boolean }>).detail;
      setIsFullscreen(Boolean(detail?.active));
      if (detail?.active) setShowScenePicker(false);
    };
    const onTransitionState = (e: Event) => {
      const detail = (e as CustomEvent<{ transitioning?: boolean; previewing?: boolean }>).detail;
      setIsSceneTransitioning(Boolean(detail?.transitioning));
      setIsPreviewingWarp(Boolean(detail?.previewing));
    };
    window.addEventListener(OBS_FULLSCREEN_STATE_EVENT, onFullscreenState);
    window.addEventListener(OBS_TRANSITION_STATE_EVENT, onTransitionState);
    return () => {
      window.removeEventListener(OBS_FULLSCREEN_STATE_EVENT, onFullscreenState);
      window.removeEventListener(OBS_TRANSITION_STATE_EVENT, onTransitionState);
    };
  }, []);

  // Close scene popover on route switch
  useEffect(() => {
    setShowScenePicker(false);
    setIsDraggingPad(false);
    setIsAdjustingAngle(false);
  }, [path]);

  // Broadcast warp reticle aiming state when dragging pad or angle slider on Home
  useEffect(() => {
    const aiming = isHome && showScenePicker && !isPreviewingWarp && (isDraggingPad || isAdjustingAngle);
    dispatchWarpAim(aiming);
  }, [isHome, showScenePicker, isPreviewingWarp, isDraggingPad, isAdjustingAngle]);

  useEffect(() => {
    if (!isAdjustingAngle) return;
    const release = () => setIsAdjustingAngle(false);
    window.addEventListener('pointerup', release);
    window.addEventListener('pointercancel', release);
    return () => {
      window.removeEventListener('pointerup', release);
      window.removeEventListener('pointercancel', release);
    };
  }, [isAdjustingAngle]);

  // Close scene picker on outside click or Escape
  useEffect(() => {
    if (!showScenePicker) return;
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target || !target.closest('.topbar-scene-switcher')) {
        setShowScenePicker(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowScenePicker(false);
    };
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [showScenePicker]);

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

  const commitWarpConfig = useCallback(
    (next: ObservatoryWarpConfig) => {
      update((d) => updateSettings(d, { observatoryWarp: next }));
    },
    [update],
  );

  const handleSelectScene = (nextScene: ObservatoryScene) => {
    setShowScenePicker(false);
    setIsDraggingPad(false);
    setIsAdjustingAngle(false);
    if (nextScene === scene) return;
    if (isHome) {
      dispatchSceneChange(nextScene);
    } else {
      update((d) => updateSettings(d, { observatoryScene: nextScene }));
    }
  };

  const applyWarpPreset = (preset: Exclude<WarpPresetId, 'custom'>) => {
    const nextResolved = resolveWarpOrigin(
      { preset, angle: resolvedWarp.angle, spin: resolvedWarp.spin },
      scene,
    );
    commitWarpConfig({
      preset,
      x: Math.round(nextResolved.x * 1000) / 1000,
      y: Math.round(nextResolved.y * 1000) / 1000,
      angle: nextResolved.angle,
      spin: nextResolved.spin,
    });
  };

  const updateWarpAngle = (angle: number) => {
    const clamped = Math.max(-90, Math.min(90, Math.round(angle)));
    commitWarpConfig({
      preset: resolvedWarp.preset,
      x: Math.round(resolvedWarp.x * 1000) / 1000,
      y: Math.round(resolvedWarp.y * 1000) / 1000,
      angle: clamped,
      spin: resolvedWarp.spin,
    });
  };

  const updateWarpSpin = (spin: number) => {
    commitWarpConfig({
      preset: resolvedWarp.preset,
      x: Math.round(resolvedWarp.x * 1000) / 1000,
      y: Math.round(resolvedWarp.y * 1000) / 1000,
      angle: resolvedWarp.angle,
      spin,
    });
  };

  const resetWarpConfig = () => {
    commitWarpConfig({ ...DEFAULT_WARP_ORIGIN });
  };

  const updateWarpFromPointer = useCallback(
    (clientX: number, clientY: number) => {
      const el = warpPadRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const rawX = (clientX - rect.left) / rect.width;
      const rawY = (clientY - rect.top) / rect.height;
      const x = Math.round(Math.max(0.08, Math.min(0.92, rawX)) * 1000) / 1000;
      const y = Math.round(Math.max(0.08, Math.min(0.88, rawY)) * 1000) / 1000;
      commitWarpConfig({
        preset: 'custom',
        x,
        y,
        angle: resolvedWarp.angle,
        spin: resolvedWarp.spin,
      });
    },
    [commitWarpConfig, resolvedWarp.angle, resolvedWarp.spin],
  );

  const handleWarpPadPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (isSceneTransitioning) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsDraggingPad(true);
    updateWarpFromPointer(e.clientX, e.clientY);
  };

  const handleWarpPadPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!isDraggingPad) return;
    updateWarpFromPointer(e.clientX, e.clientY);
  };

  const handleWarpPadPointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    setIsDraggingPad(false);
  };

  const handleWarpPadKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (isSceneTransitioning) return;
    const step = e.shiftKey ? 0.05 : 0.02;
    let dx = 0;
    let dy = 0;
    if (e.key === 'ArrowLeft') dx = -step;
    else if (e.key === 'ArrowRight') dx = step;
    else if (e.key === 'ArrowUp') dy = -step;
    else if (e.key === 'ArrowDown') dy = step;
    else return;
    e.preventDefault();
    const x = Math.round(Math.max(0.08, Math.min(0.92, resolvedWarp.x + dx)) * 1000) / 1000;
    const y = Math.round(Math.max(0.08, Math.min(0.88, resolvedWarp.y + dy)) * 1000) / 1000;
    commitWarpConfig({
      preset: 'custom',
      x,
      y,
      angle: resolvedWarp.angle,
      spin: resolvedWarp.spin,
    });
  };

  const handlePreviewWarp = () => {
    if (isSceneTransitioning) return;
    if (!isHome) {
      setShowScenePicker(false);
      navigate('/');
      window.setTimeout(() => dispatchWarpPreview(), 120);
      return;
    }
    dispatchWarpPreview();
  };

  const handleToggleFullscreen = () => {
    if (isSceneTransitioning) return;
    setShowScenePicker(false);
    if (isHome) {
      dispatchFullscreenToggle();
    } else {
      requestHomeFullscreen();
      navigate('/');
    }
  };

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
            disabled={isHome}
            onClick={() => goBack('/')}
            aria-label="返回上一页"
            title={isHome ? '当前已在首页' : '返回上一页'}
          >
            <Icon name="arrow-left" size={16} />
          </button>

          <button
            type="button"
            className="topbar-brand"
            onClick={() => navigate('/')}
            aria-label="返回首页"
            title="知星首页"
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

          <nav className="topbar-nav" ref={navRef} aria-label="主导航">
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
          {/* 统一背景场景切换与动效微调弹层 */}
          <div className="topbar-scene-switcher">
            <button
              type="button"
              className={`topbar-sector ${showScenePicker ? 'is-active' : ''}`}
              aria-expanded={showScenePicker}
              disabled={isSceneTransitioning}
              onClick={() => {
                if (!isSceneTransitioning) setShowScenePicker((v) => !v);
              }}
              title={`背景场景：${activeScene.label}（点击切换场景或调整动效）`}
              aria-label={`当前背景场景 ${activeScene.label}，点击切换`}
            >
              <span
                className="topbar-sector-dot"
                style={{ ['--sector-color' as string]: activeScene.swatch }}
                aria-hidden="true"
              />
              <span className="topbar-sector-name">{activeScene.label}</span>
              <Icon name="chevron-down" size={12} />
            </button>

            {showScenePicker && (
              <div
                className={`topbar-scene-popover obs-scene-picker--studio${
                  isPreviewingWarp ? ' is-previewing-warp' : ''
                }`}
                role="dialog"
                aria-label="背景场景与切换动效"
              >
                <div className="obs-scene-list" role="radiogroup" aria-label="背景场景">
                  <div className="obs-scene-pane-head">
                    <span className="obs-scene-pane-title">背景场景</span>
                    <kbd className="obs-scene-kbd mono" title="在首页使用 [ / ] 键切换场景">
                      [ / ]
                    </kbd>
                  </div>
                  <div className="obs-scene-options">
                    {OBSERVATORY_SCENES.map((s) => (
                      <button
                        type="button"
                        key={s.id}
                        role="radio"
                        aria-checked={s.id === scene}
                        className={`obs-scene-option ${s.id === scene ? 'is-active' : ''}`}
                        style={{ ['--scene-swatch' as string]: s.swatch }}
                        disabled={isSceneTransitioning}
                        onClick={() => handleSelectScene(s.id)}
                      >
                        <span className="obs-scene-opt-meta">
                          <span className="obs-scene-swatch" aria-hidden="true" />
                          <span className="obs-scene-idx mono">{s.index}</span>
                          <span className="obs-scene-sector mono">{s.sector}</span>
                        </span>
                        <strong>{s.label}</strong>
                        <span className="obs-scene-hint">{s.hint}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <span className="obs-scene-studio-divider" aria-hidden="true" />

                <div className="obs-scene-diy" aria-label="切换动效微调">
                  <div className="obs-scene-pane-head">
                    <span className="obs-scene-pane-title">切换动效微调</span>
                    <button
                      type="button"
                      className="hl-diy-reset"
                      disabled={isDefaultWarp || isSceneTransitioning}
                      onClick={resetWarpConfig}
                      title="重置焦点与旋转参数"
                    >
                      重置
                    </button>
                  </div>

                  <section className="hl-diy-section" aria-label="焦点位置与旋转">
                    <div className="hl-diy-section-head">
                      <span className="hl-diy-section-title">焦点位置与旋转</span>
                      <span className="hl-diy-section-tag mono">
                        {resolvedWarp.preset === 'custom'
                          ? '自定义'
                          : resolvedWarp.preset === 'celestial_focus'
                            ? '追踪'
                            : '预设'}
                      </span>
                    </div>

                    <div
                      ref={warpPadRef}
                      className={`hl-warp-pad${isDraggingPad ? ' is-dragging' : ''}`}
                      role="slider"
                      tabIndex={0}
                      aria-label="动效焦点二维微调板，拖动或使用方向键调整坐标"
                      aria-valuemin={8}
                      aria-valuemax={92}
                      aria-valuenow={Math.round(resolvedWarp.x * 100)}
                      aria-valuetext={`X ${Math.round(resolvedWarp.x * 100)}%，Y ${Math.round(
                        resolvedWarp.y * 100,
                      )}%`}
                      style={{
                        ['--scene-swatch' as string]: activeScene.swatch,
                        ['--warp-x' as string]: `${resolvedWarp.x * 100}%`,
                        ['--warp-y' as string]: `${resolvedWarp.y * 100}%`,
                        ['--warp-angle' as string]: `${resolvedWarp.angle}deg`,
                        ['--celestial-x' as string]: `${activeScene.celestialCenter[0] * 100}%`,
                        ['--celestial-y' as string]: `${activeScene.celestialCenter[1] * 100}%`,
                      }}
                      onPointerDown={handleWarpPadPointerDown}
                      onPointerMove={handleWarpPadPointerMove}
                      onPointerUp={handleWarpPadPointerUp}
                      onPointerCancel={() => setIsDraggingPad(false)}
                      onLostPointerCapture={() => setIsDraggingPad(false)}
                      onKeyDown={handleWarpPadKeyDown}
                    >
                      <span className="hl-warp-pad-sky" aria-hidden="true" />
                      <span className="hl-warp-pad-grid-h" aria-hidden="true" />
                      <span className="hl-warp-pad-grid-v" aria-hidden="true" />
                      <span className="hl-warp-pad-floor" aria-hidden="true" />
                      <span className="hl-warp-pad-crew" aria-hidden="true" />
                      <span className="hl-warp-pad-celestial" aria-hidden="true" />
                      <span className="hl-warp-pad-axis" aria-hidden="true" />
                      {Math.abs(resolvedWarp.spin) > 0.05 && (
                        <span
                          className={`hl-warp-pad-spin ${
                            resolvedWarp.spin < 0 ? 'is-ccw' : 'is-cw'
                          }`}
                          aria-hidden="true"
                        >
                          <svg viewBox="0 0 36 36" width="32" height="32">
                            <path
                              d={
                                resolvedWarp.spin > 0
                                  ? 'M18 5 A13 13 0 0 1 31 18'
                                  : 'M18 5 A13 13 0 0 0 5 18'
                              }
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="1.4"
                              strokeLinecap="round"
                              strokeDasharray="2.5 2.5"
                            />
                            <path
                              d={
                                resolvedWarp.spin > 0
                                  ? 'M18 31 A13 13 0 0 1 5 18'
                                  : 'M18 31 A13 13 0 0 0 31 18'
                              }
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="1.4"
                              strokeLinecap="round"
                              strokeDasharray="2.5 2.5"
                            />
                          </svg>
                        </span>
                      )}
                      <span className="hl-warp-pad-handle" aria-hidden="true" />
                    </div>

                    <div className="hl-warp-readout mono">
                      <span>
                        X {Math.round(resolvedWarp.x * 100)}% · Y {Math.round(resolvedWarp.y * 100)}%
                      </span>
                      <span>
                        倾角 {resolvedWarp.angle > 0 ? '+' : ''}
                        {resolvedWarp.angle}°
                      </span>
                    </div>

                    <div className="hl-diy-presets" role="group" aria-label="焦点位置预设">
                      {WARP_PRESET_ITEMS.map((item) => {
                        const isActive = resolvedWarp.preset === item.id;
                        return (
                          <button
                            type="button"
                            key={item.id}
                            className={`hl-diy-preset-btn${isActive ? ' is-active' : ''}`}
                            aria-pressed={isActive}
                            disabled={isSceneTransitioning}
                            onClick={() => applyWarpPreset(item.id)}
                          >
                            {item.label}
                          </button>
                        );
                      })}
                    </div>

                    <div className="hl-diy-controls">
                      <div className="hl-diy-slider-row">
                        <div className="hl-diy-row-head">
                          <label htmlFor="topbar-warp-angle-slider" className="hl-diy-label">
                            倾角
                          </label>
                          <button
                            type="button"
                            className={`hl-diy-val-btn mono${resolvedWarp.angle === 0 ? ' is-zero' : ''}`}
                            disabled={isSceneTransitioning}
                            onClick={() => updateWarpAngle(0)}
                            title="点击重置倾角为 0°"
                          >
                            {resolvedWarp.angle > 0 ? '+' : ''}
                            {resolvedWarp.angle}°
                          </button>
                        </div>
                        <div className="hl-diy-range-wrap">
                          <span className="hl-diy-range-zero" aria-hidden="true" />
                          <input
                            id="topbar-warp-angle-slider"
                            type="range"
                            className="hl-diy-range"
                            min={-90}
                            max={90}
                            step={5}
                            value={resolvedWarp.angle}
                            disabled={isSceneTransitioning}
                            onPointerDown={() => setIsAdjustingAngle(true)}
                            onPointerUp={() => setIsAdjustingAngle(false)}
                            onPointerCancel={() => setIsAdjustingAngle(false)}
                            onBlur={() => setIsAdjustingAngle(false)}
                            onChange={(e) => updateWarpAngle(Number(e.target.value))}
                          />
                        </div>
                      </div>

                      <div className="hl-diy-spin-row">
                        <span className="hl-diy-label">旋转</span>
                        <div className="hl-diy-segmented" role="group" aria-label="旋转方向">
                          {WARP_SPIN_ITEMS.map((opt) => {
                            const isActive =
                              opt.value === 0
                                ? Math.abs(resolvedWarp.spin) <= 0.1
                                : opt.value < 0
                                  ? resolvedWarp.spin < -0.1
                                  : resolvedWarp.spin > 0.1;
                            return (
                              <button
                                type="button"
                                key={opt.key}
                                className={`hl-diy-seg-btn${isActive ? ' is-active' : ''}`}
                                aria-pressed={isActive}
                                disabled={isSceneTransitioning}
                                onClick={() => updateWarpSpin(opt.value)}
                              >
                                {opt.label}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      className="hl-diy-preview-btn"
                      disabled={isSceneTransitioning}
                      onClick={handlePreviewWarp}
                    >
                      <Icon name="sparkles" size={13} />
                      <span>预览动效</span>
                    </button>
                  </section>
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            className={`topbar-fullscreen-btn ${isFullscreen ? 'is-active' : ''}`}
            aria-pressed={isFullscreen}
            disabled={isSceneTransitioning}
            onClick={handleToggleFullscreen}
            title={isFullscreen ? '退出全屏模式 (ESC / H)' : '全屏背景模式 (H 切换 · ESC 退出)'}
            aria-label="全屏模式"
          >
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.9"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M8 3H5a2 2 0 0 0-2 2v3" />
              <path d="M21 8V5a2 2 0 0 0-2-2h-3" />
              <path d="M3 16v3a2 2 0 0 0 2 2h3" />
              <path d="M16 21h3a2 2 0 0 0 2-2v-3" />
            </svg>
            <span className="topbar-fullscreen-label">全屏模式</span>
          </button>

          <span className="topbar-util-sep" aria-hidden="true" />

          <button
            type="button"
            className={`topbar-guide-btn ${showGuideBadge ? 'has-progress' : ''}`}
            onClick={() => dispatchOnboardingOpen({ type: 'hub' })}
            aria-label={
              showGuideBadge
                ? `新手教程与启航清单（已完成 ${guideProgress.completed}/${guideProgress.total}）`
                : '新手教程与本页导览'
            }
            title={
              showGuideBadge
                ? `备考启航清单 ${guideProgress.completed}/${guideProgress.total} · 点击查看当前页导览`
                : '新手教程与当前页导览'
            }
          >
            <Icon name="help" size={16} />
            {showGuideBadge && (
              <span className="topbar-guide-badge mono">
                {guideProgress.completed}/{guideProgress.total}
              </span>
            )}
          </button>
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
            aria-label={isLight ? '切换到深色主题' : '切换到浅色主题'}
            title={
              isLight
                ? `当前：浅色${data.settings.theme === 'auto' ? '（自动）' : ''} · 切换为深色`
                : `当前：深色${data.settings.theme === 'auto' ? '（自动）' : ''} · 切换为浅色`
            }
          >
            <Icon name={isLight ? 'sun' : 'moon'} size={16} />
          </button>
          <button
            type="button"
            className={`topbar-btn ${path === '/settings' ? 'is-on' : ''}`}
            onClick={() => navigate('/settings')}
            aria-label="设置"
            title="设置"
          >
            <Icon name="sliders" size={16} />
          </button>
        </div>
      </div>
    </header>
  );
}
