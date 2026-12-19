import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { NODE_TYPE_LABELS } from './cards.ts';
import type { MapNode, MapNodeType } from './types.ts';

/* ------------------------------------------------------------------ *
 * 极简美术馆级星域航图
 * - 克制天球经纬细线、微亮圆形节点、平滑航线、优雅悬停磨砂浮卡
 * - 保留锐利无描边 `?`、无重复标签、桌面零横向滚动条
 * ------------------------------------------------------------------ */

const MAP_W = 1080;
const MAP_H = 420;
const BOSS_Y = 208;
const START_X = 36;
const ORGANIC_OFFSETS = [-14, 22, -26, 18, -8, 28, -22, 12, 0] as const;

interface Point {
  x: number;
  y: number;
}

const REWARD_HINT: Record<MapNodeType, string> = {
  combat: '真题推演 · 击破奖励 30 ₿ 与算法卡',
  elite: '精英推演 · 击破奖励 55 ₿ 与高阶算法卡',
  event: '待定事件档 · 随机奇遇与抉择',
  rest: '泊驿港 · 修复舰体 30% 或超频升级 1 张算法卡',
  shop: '科考站 · 购卡 / 配置造物 / 精简删牌',
  boss: '神性构造体 · 击破后完成本幕勘探',
};

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

/** 清洗重复前缀/后缀，兼容旧存档中 `尘带 · 未声明区` 或 `待定事件档 · xxx` */
function cleanNodeSublabel(node: MapNode, actName: string): string {
  const typeLabel = NODE_TYPE_LABELS[node.type];
  let cleaned = node.label.trim();
  if (cleaned.startsWith(`${typeLabel} · `)) {
    cleaned = cleaned.slice(typeLabel.length + 3).trim();
  }
  if (cleaned.endsWith(` · ${typeLabel}`)) {
    cleaned = cleaned.slice(0, -(typeLabel.length + 3)).trim();
  }
  if (cleaned === typeLabel || cleaned === actName || cleaned.length === 0) {
    return `第 ${node.step + 1} 航标`;
  }
  return cleaned;
}

function ghostPoint(node: MapNode, point: Point, index: number): Point | null {
  if (node.type === 'boss') return null;
  const mirrorY = MAP_H - point.y;
  const jitter = ((index % 3) - 1) * 18;
  return { x: point.x, y: Math.max(72, Math.min(MAP_H - 86, mirrorY + jitter)) };
}

function curve(from: Point, to: Point): string {
  const dx = Math.max(40, Math.abs(to.x - from.x) * 0.44);
  return `M ${from.x} ${from.y} C ${from.x + dx} ${from.y}, ${to.x - dx} ${to.y}, ${to.x} ${to.y}`;
}

function NodeGlyph({ type, visited }: { type: MapNodeType; visited: boolean }) {
  return (
    <svg className="exp-map-node__glyph" viewBox="-50 -50 100 100" aria-hidden="true">
      <circle className="exp-map-node__halo" r="40" />
      {visited && (
        /* 极简已勘探轨道缺口环 */
        <g className="exp-map-node__stamp">
          <circle r="35" strokeDasharray="16 5 10 5" />
        </g>
      )}
      <circle className="exp-map-node__ring" r="29" />
      <circle className="exp-map-node__core" r="23" />
      <g className="exp-map-node__icon">
        {type === 'combat' && (
          <>
            <path d="M-9.5 -9.5 L9.5 9.5 M9.5 -9.5 L-9.5 9.5" />
            <circle cx="0" cy="0" r="2" className="exp-map-node__icon-fill" />
          </>
        )}
        {type === 'elite' && (
          <>
            <path d="M0 -13 L4 -4 L13 0 L4 4 L0 13 L-4 4 L-13 0 L-4 -4 Z" />
            <circle cx="0" cy="0" r="2" className="exp-map-node__icon-fill" />
          </>
        )}
        {type === 'event' && (
          <>
            <polygon points="0,-15 14,0 0,15 -14,0" opacity="0.32" />
            <text
              className="exp-map-node__text"
              x="0"
              y="6.5"
              textAnchor="middle"
              stroke="none"
              fill="currentColor"
            >
              ?
            </text>
          </>
        )}
        {type === 'rest' && (
          <>
            <path d="M-10 9 H10" />
            <path d="M0 -11 C5 -4 8 0 5.5 5 C4 7.5 2 8.5 0 8.5 C-2 8.5 -4 7.5 -5.5 5 C-8 0 -5 -4 0 -11 Z" />
          </>
        )}
        {type === 'shop' && (
          <>
            <line x1="0" y1="-10.5" x2="0" y2="9.5" />
            <path d="M-10 -4.5 H10 M-5 9.5 H5" />
            <path d="M-7.5 -4.5 L-11 3 H-4 Z M7.5 -4.5 L4 3 H11 Z" />
          </>
        )}
        {type === 'boss' && (
          <>
            <circle cx="0" cy="0" r="12" />
            <circle cx="0" cy="0" r="5" className="exp-map-node__icon-fill" />
            <path d="M0 -20 V-15 M0 15 V20 M-20 0 H-15 M15 0 H20" />
          </>
        )}
      </g>
    </svg>
  );
}

export interface ExpeditionMapProps {
  nodes: readonly MapNode[];
  visitedNodeIds: readonly string[];
  availableNodeIds: readonly string[];
  currentNodeId: string | null;
  actName: string;
  onEnterNode: (nodeId: string) => void;
  /** 战斗 / 事件进行中打开航图预览时锁定节点，避免中途跃迁 */
  readOnly?: boolean;
}

export function ExpeditionMap({
  nodes,
  visitedNodeIds,
  availableNodeIds,
  currentNodeId,
  actName,
  onEnterNode,
  readOnly = false,
}: ExpeditionMapProps) {
  const uid = useId().replace(/[:]/g, '');
  const nebulaId = `exp-map-nebula-${uid}`;

  const ordered = useMemo(
    () => [...nodes].sort((a, b) => a.step - b.step || a.lane - b.lane),
    [nodes],
  );

  const positions = useMemo(() => {
    const map = new Map<string, Point>();
    const count = Math.max(1, ordered.length);
    const span = MAP_W - 196;
    ordered.forEach((node, index) => {
      const ratio = count === 1 ? 0.5 : index / (count - 1);
      const x = Math.round(98 + ratio * span);
      const baseLaneY = node.lane === 0 ? 132 : 276;
      const offset = ORGANIC_OFFSETS[index % ORGANIC_OFFSETS.length];
      const y = node.type === 'boss' ? BOSS_Y : Math.max(92, Math.min(MAP_H - 102, baseLaneY + offset));
      map.set(node.id, { x, y });
    });
    return map;
  }, [ordered]);

  const visited = useMemo(() => new Set(visitedNodeIds), [visitedNodeIds]);
  const available = useMemo(() => new Set(availableNodeIds), [availableNodeIds]);

  const [warpTarget, setWarpTarget] = useState<string | null>(null);
  const timersRef = useRef<number[]>([]);

  useEffect(
    () => () => {
      timersRef.current.forEach((id) => window.clearTimeout(id));
      timersRef.current = [];
    },
    [],
  );

  const clearTimers = () => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  };

  const handleSelect = (nodeId: string) => {
    if (readOnly) return;
    if (warpTarget) return;
    if (prefersReducedMotion() || !positions.has(nodeId)) {
      onEnterNode(nodeId);
      return;
    }
    setWarpTarget(nodeId);
    timersRef.current.push(
      window.setTimeout(() => {
        onEnterNode(nodeId);
      }, 560),
    );
    timersRef.current.push(
      window.setTimeout(() => {
        setWarpTarget(null);
      }, 900),
    );
  };

  useEffect(() => {
    clearTimers();
    setWarpTarget(null);
  }, [currentNodeId]);

  const stars = useMemo(() => {
    let seed = 7;
    for (const ch of actName) seed = (seed * 31 + ch.charCodeAt(0)) % 9973;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
    return Array.from({ length: 48 }, () => ({
      x: 20 + rand() * (MAP_W - 40),
      y: 20 + rand() * (MAP_H - 40),
      r: 0.6 + rand() * 1.15,
      o: 0.14 + rand() * 0.36,
    }));
  }, [actName]);

  const edges = useMemo(() => {
    const list: Array<{ key: string; d: string; cls: string }> = [];
    ordered.forEach((node) => {
      const from = positions.get(node.id);
      if (!from) return;
      node.nextIds.forEach((nextId) => {
        const to = positions.get(nextId);
        if (!to) return;
        const traversed = visited.has(node.id) && visited.has(nextId);
        const next = available.has(nextId) && (visited.has(node.id) || node.id === currentNodeId);
        const cls = traversed ? 'is-traversed' : next ? 'is-next' : 'is-locked';
        list.push({ key: `${node.id}->${nextId}`, d: curve(from, to), cls });
      });
    });
    for (let i = 0; i < ordered.length - 1; i += 1) {
      const a = ordered[i];
      const b = ordered[i + 1];
      const pa = positions.get(a.id);
      const pb = positions.get(b.id);
      if (!pa || !pb) continue;
      const ga = ghostPoint(a, pa, i);
      const gb = ghostPoint(b, pb, i + 1);
      if (ga && gb) {
        list.push({ key: `g-${i}-chain`, d: curve(ga, gb), cls: 'is-ghost' });
        list.push({ key: `g-${i}-a`, d: curve(pa, gb), cls: 'is-ghost' });
        list.push({ key: `g-${i}-b`, d: curve(ga, pb), cls: 'is-ghost' });
      } else if (ga) {
        list.push({ key: `g-${i}-boss`, d: curve(ga, pb), cls: 'is-ghost' });
      } else if (gb) {
        list.push({ key: `g-${i}-boss2`, d: curve(pa, gb), cls: 'is-ghost' });
      }
    }
    return list;
  }, [ordered, positions, visited, available, currentNodeId]);

  const ghostDots = useMemo(() => {
    const dots: Array<{ key: string; x: number; y: number }> = [];
    ordered.forEach((node, index) => {
      const point = positions.get(node.id);
      if (!point) return;
      const ghost = ghostPoint(node, point, index);
      if (ghost) dots.push({ key: `ghost-${node.id}`, x: ghost.x, y: ghost.y });
    });
    return dots;
  }, [ordered, positions]);

  const currentPoint = currentNodeId ? positions.get(currentNodeId) ?? null : null;
  const warpPoint = warpTarget ? positions.get(warpTarget) ?? null : null;
  const shipPoint: Point = warpPoint ?? currentPoint ?? { x: START_X, y: BOSS_Y };
  const shipLabel = currentNodeId ? '当前位置' : '起点';

  const degreeTicks = useMemo(
    () => Array.from({ length: 36 }, (_, i) => i * 10),
    [],
  );

  return (
    <div className={`exp-map-wrap${readOnly ? ' is-readonly' : ''}`}>
      <div className="exp-map-scroll">
        <div className={`exp-map${warpTarget ? ' is-warping' : ''}`}>
          {/* 极细四角定位标 */}
          <span className="exp-map__corner exp-map__corner--tl" aria-hidden="true" />
          <span className="exp-map__corner exp-map__corner--tr" aria-hidden="true" />
          <span className="exp-map__corner exp-map__corner--bl" aria-hidden="true" />
          <span className="exp-map__corner exp-map__corner--br" aria-hidden="true" />

          <svg
            className="exp-map__svg"
            viewBox={`0 0 ${MAP_W} ${MAP_H}`}
            role="img"
            aria-label={`${actName} 星域航路图`}
          >
            <defs>
              <radialGradient id={nebulaId} cx="50%" cy="48%" r="60%">
                <stop offset="0%" className="exp-map__nebula-stop exp-map__nebula-stop--a" />
                <stop offset="60%" className="exp-map__nebula-stop exp-map__nebula-stop--b" />
                <stop offset="100%" className="exp-map__nebula-stop exp-map__nebula-stop--c" />
              </radialGradient>
            </defs>

            <rect className="exp-map__space" x="0" y="0" width={MAP_W} height={MAP_H} rx="12" />
            <rect
              className="exp-map__nebula"
              x="0"
              y="0"
              width={MAP_W}
              height={MAP_H}
              rx="12"
              fill={`url(#${nebulaId})`}
            />

            {/* 克制极细天球经纬线与方位刻度 */}
            <g className="exp-map__astrolabe" aria-hidden="true">
              <circle cx={MAP_W / 2} cy={MAP_H / 2} r="172" className="exp-map__astro-ring" />
              <circle cx={MAP_W / 2} cy={MAP_H / 2} r="286" className="exp-map__astro-ring exp-map__astro-ring--dash" />
              <ellipse cx={MAP_W / 2} cy={MAP_H / 2} rx="448" ry="156" className="exp-map__astro-ring exp-map__astro-ring--soft" />
              <line x1="28" y1={MAP_H / 2} x2={MAP_W - 28} y2={MAP_H / 2} className="exp-map__astro-axis" />
              <line x1={MAP_W / 2} y1="24" x2={MAP_W / 2} y2={MAP_H - 24} className="exp-map__astro-axis" />
              {degreeTicks.map((deg) => (
                <line
                  key={deg}
                  x1={MAP_W / 2}
                  y1={MAP_H / 2 - 172}
                  x2={MAP_W / 2}
                  y2={MAP_H / 2 - (deg % 90 === 0 ? 160 : deg % 30 === 0 ? 164 : 168)}
                  className="exp-map__astro-tick"
                  transform={`rotate(${deg} ${MAP_W / 2} ${MAP_H / 2})`}
                />
              ))}
              <text x={MAP_W / 2} y="18" textAnchor="middle" className="exp-map__deg">00°</text>
              <text x={MAP_W - 18} y={MAP_H / 2 + 3.5} textAnchor="end" className="exp-map__deg">90°</text>
              <text x={MAP_W / 2} y={MAP_H - 10} textAnchor="middle" className="exp-map__deg">180°</text>
              <text x="18" y={MAP_H / 2 + 3.5} textAnchor="start" className="exp-map__deg">270°</text>
            </g>

            <g className="exp-map__stars">
              {stars.map((star, index) => (
                <circle
                  key={index}
                  cx={star.x}
                  cy={star.y}
                  r={star.r}
                  opacity={star.o}
                  className="exp-map__star"
                  style={{ animationDelay: `${(index % 7) * 420}ms` }}
                />
              ))}
            </g>

            <g className="exp-map__edges">
              {edges.map((edge) => (
                <path key={edge.key} d={edge.d} className={`exp-map-edge ${edge.cls}`} />
              ))}
            </g>

            <g className="exp-map__ghosts">
              {ghostDots.map((dot) => (
                <circle key={dot.key} className="exp-map-ghost-dot" cx={dot.x} cy={dot.y} r="2.2" />
              ))}
            </g>

            {warpTarget && warpPoint && currentPoint && (
              <line
                key={`warp-${warpTarget}`}
                className="exp-map-warp-trail"
                x1={currentPoint.x}
                y1={currentPoint.y}
                x2={warpPoint.x}
                y2={warpPoint.y}
              />
            )}
            {warpTarget && warpPoint && (
              <circle
                key={`ripple-${warpTarget}`}
                className="exp-map-warp-ripple"
                cx={warpPoint.x}
                cy={warpPoint.y}
                r="22"
              />
            )}

            <g
              className={`exp-map-ship${warpTarget ? ' is-warping' : ''}`}
              style={{ transform: `translate(${shipPoint.x}px, ${shipPoint.y}px)` }}
            >
              <circle className="exp-map-ship__halo" r="20" />
              <circle className="exp-map-ship__ring" r="12" />
              <path
                className="exp-map-ship__body"
                d="M 10 0 L -6.5 -6 L -3.5 0 L -6.5 6 Z"
              />
              <circle className="exp-map-ship__core" r="2" />
            </g>
          </svg>

          <span
            className="exp-map-ship-tag"
            style={{ left: `${(shipPoint.x / MAP_W) * 100}%`, top: `${(shipPoint.y / MAP_H) * 100}%` }}
          >
            {shipLabel}
          </span>

          {ordered.map((node, index) => {
            const point = positions.get(node.id);
            if (!point) return null;
            const isVisited = visited.has(node.id);
            const isAvailable = available.has(node.id);
            const isCurrent = node.id === currentNodeId;
            const sublabel = cleanNodeSublabel(node, actName);
            const statusText = isCurrent
              ? '当前位置'
              : isVisited
                ? '已勘探'
                : isAvailable
                  ? '可跃迁'
                  : '待解锁';
            const cls = [
              'exp-map-node',
              `exp-map-node--${node.type}`,
              isVisited ? 'is-visited' : '',
              isAvailable ? 'is-available' : '',
              isCurrent ? 'is-current' : '',
              isAvailable && !isCurrent ? 'is-pulse' : '',
            ]
              .filter(Boolean)
              .join(' ');
            return (
              <button
                key={node.id}
                type="button"
                className={cls}
                style={{
                  left: `${(point.x / MAP_W) * 100}%`,
                  top: `${(point.y / MAP_H) * 100}%`,
                  animationDelay: `${index * 65}ms`,
                }}
                disabled={readOnly || !isAvailable || Boolean(warpTarget)}
                aria-label={`${NODE_TYPE_LABELS[node.type]} · ${sublabel} · ${statusText}`}
                aria-current={isCurrent ? 'location' : undefined}
                onClick={() => handleSelect(node.id)}
              >
                <span className="exp-map-node__step" aria-hidden="true">
                  {String(node.step + 1).padStart(2, '0')}
                </span>
                <NodeGlyph type={node.type} visited={isVisited} />
                <span className="exp-map-node__caption" aria-hidden="true">
                  <b>{NODE_TYPE_LABELS[node.type]}</b>
                  <i>{sublabel}</i>
                </span>
                <span className="exp-map-node__tip" role="tooltip">
                  <b className="exp-map-node__tip-kind">{NODE_TYPE_LABELS[node.type]}</b>
                  <span className="exp-map-node__tip-label">{sublabel}</span>
                  <em className="exp-map-node__tip-reward">{REWARD_HINT[node.type]}</em>
                  <i className="exp-map-node__tip-status">{statusText}</i>
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="exp-map-legend" aria-hidden="true">
        <span className="exp-map-legend__item exp-map-legend__item--visited">
          <i /> 已勘探
        </span>
        <span className="exp-map-legend__item exp-map-legend__item--available">
          <i /> 可跃迁
        </span>
        <span className="exp-map-legend__item exp-map-legend__item--locked">
          <i /> 待解锁
        </span>
        <span className="exp-map-legend__item exp-map-legend__item--current">
          <i /> 当前位置
        </span>
      </div>
    </div>
  );
}
