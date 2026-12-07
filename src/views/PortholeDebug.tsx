/**
 * src/views/PortholeDebug.tsx
 * 舷窗全屏调试视图
 * 支持场景切换、实时参数调整、性能监控
 */

import { useState, useRef, useEffect } from 'react';
import { ObservatoryViewport } from '../components/ObservatoryViewport';
import type { ObservatoryScene } from '../data/crew';
import { OBSERVATORY_SCENES } from '../data/crew';

function getInitialScene(): ObservatoryScene {
  try {
    const hash = window.location.hash; // e.g. #/porthole-debug?scene=event_horizon
    const q = hash.includes('?') ? hash.split('?')[1] : '';
    const params = new URLSearchParams(q);
    const s = params.get('scene');
    if (s && OBSERVATORY_SCENES.some((sc) => sc.id === s)) return s as ObservatoryScene;
  } catch {}
  return 'planet_orbit';
}

function getInitialTheme(): 'dark' | 'light' {
  try {
    const hash = window.location.hash;
    const q = hash.includes('?') ? hash.split('?')[1] : '';
    const params = new URLSearchParams(q);
    if (params.get('theme') === 'light') return 'light';
  } catch {}
  return 'dark';
}

export function PortholeDebug() {
  const [scene, setScene] = useState<ObservatoryScene>(getInitialScene);
  const [theme, setTheme] = useState<'dark' | 'light'>(getInitialTheme);
  const [fps, setFps] = useState(0);
  const fpsRef = useRef({ frameCount: 0, lastTime: Date.now() });

  useEffect(() => {
    const interval = setInterval(() => {
      const now = Date.now();
      const delta = now - fpsRef.current.lastTime;
      if (delta >= 1000) {
        setFps(Math.round((fpsRef.current.frameCount * 1000) / delta));
        fpsRef.current.frameCount = 0;
        fpsRef.current.lastTime = now;
      }
    }, 100);

    let rafId: number;
    const countFrame = () => {
      fpsRef.current.frameCount++;
      rafId = requestAnimationFrame(countFrame);
    };
    rafId = requestAnimationFrame(countFrame);

    return () => {
      clearInterval(interval);
      cancelAnimationFrame(rafId);
    };
  }, []);

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        width: '100vw',
        height: '100vh',
        backgroundColor: '#000',
        overflow: 'hidden',
      }}
    >
      <div style={{ flex: 1, position: 'relative', overflow: 'hidden' }}>
        <ObservatoryViewport
          scene={scene}
          theme={theme}
          opacity={1}
          className="porthole-canvas"
        />

        <div
          style={{
            position: 'absolute',
            top: 20,
            left: 20,
            backgroundColor: 'rgba(0, 0, 0, 0.7)',
            color: '#0f0',
            fontFamily: 'monospace',
            padding: '12px',
            borderRadius: '4px',
            fontSize: '12px',
            zIndex: 100,
          }}
        >
          <div>Scene: {scene}</div>
          <div>Theme: {theme}</div>
          <div>FPS: {fps}</div>
          <div>WebGL2 Ready</div>
        </div>

        <div
          style={{
            position: 'absolute',
            bottom: 20,
            left: 20,
            display: 'flex',
            gap: 8,
            flexWrap: 'wrap',
            maxWidth: '50%',
          }}
        >
          <button
            onClick={() => setTheme(t => t === 'dark' ? 'light' : 'dark')}
            style={{
              padding: '8px 12px',
              backgroundColor: 'rgba(255, 255, 255, 0.2)',
              color: '#0f0',
              border: '1px solid #0f0',
              borderRadius: '4px',
              cursor: 'pointer',
              fontSize: '12px',
            }}
          >
            Toggle Theme
          </button>
          {OBSERVATORY_SCENES.map((s) => (
            <button
              key={s.id}
              onClick={() => setScene(s.id)}
              style={{
                padding: '8px 12px',
                backgroundColor: scene === s.id ? '#0f0' : 'rgba(255, 255, 255, 0.2)',
                color: scene === s.id ? '#000' : '#0f0',
                border: '1px solid #0f0',
                borderRadius: '4px',
                cursor: 'pointer',
                fontSize: '12px',
                fontWeight: 'bold',
                transition: 'all 0.2s',
              }}
            >
              {s.label}
            </button>
          ))}
        </div>

        <div
          style={{
            position: 'absolute',
            bottom: 20,
            right: 20,
            backgroundColor: 'rgba(0, 0, 0, 0.7)',
            color: '#0f0',
            fontFamily: 'monospace',
            padding: '12px',
            borderRadius: '4px',
            fontSize: '11px',
            maxWidth: '300px',
            lineHeight: '1.6',
          }}
        >
          <div style={{ fontWeight: 'bold', marginBottom: '8px' }}>WebGL2 Shader Porthole</div>
          <div>• Multi-layer 3D Ray-marching</div>
          <div>• Relativistic Accretion Disk</div>
          <div>• 3D Crater Relief</div>
          <div>• Real-time Atmospheric Scattering</div>
          <div style={{ marginTop: '8px', fontSize: '10px', opacity: 0.7 }}>
            按 ESC 关闭调试视图
          </div>
        </div>
      </div>
    </div>
  );
}
