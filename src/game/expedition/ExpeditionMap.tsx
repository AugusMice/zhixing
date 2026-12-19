import { useEffect, useMemo, useRef, useState } from 'react';
import { NODE_TYPE_LABELS } from './cards.ts';
import type { MapNode, MapNodeType } from './types.ts';

/* ------------------------------------------------------------------ *
 * 星域航路图：SVG 连线/分支/舰标 + 绝对定位的 HTML 节点按钮（可聚焦、可点按）
 * 数据层仍为单链（engine.generateActMap 产出 nextIds 链），因此用「幽灵分支」
 * 把另一条未选航道画成暗色虚线，形成分支星图的观感而不改动引擎。
 * ------------------------------------------------------------------ */

const MAP_W = 1040;
const MAP_H = 380;
const LANE_Y = [118, 250] as const;
const BOSS_Y = 184;
const START_X = 34;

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

function ghostPoint(node: MapNode, point: Point): Point | null {
  if (node.type === 'boss') return null;
  return { x: point.x, y: MAP_H - point.y };
}

function curve(from: Point, to: Point): string {
  const dx = Math.max(38, Math.abs(to.x - from.x) * 0.42);
  return `M ${from.x} ${from.y} C ${from.x + dx} ${from.y}, ${to.x - dx} ${to.y}, ${to.x} ${to.y}`;
}

function NodeGlyph({ type }: { type: MapNodeType }) {
  return (
    <svg className="exp-map-node__glyph" viewBox="-50 -50 100 100" aria-hidden="true">
      <circle className="exp-map-node__halo" r="46" />
      <circle className="exp-map-node__ring" r="34" />
      <circle className="exp-map-node__core" r="27" />
      <g className="exp-map-node__icon">
        {type === 'combat' && (
          <>
            <path d="M-11 -12 L11 12 M11 -12 L-11 12" />
            <path d="M-15 8 L-8 15 M15 8 L8 15" />
          </>
        )}
        {type === 'elite' && <path d="M0 -15 L4 -4 L15 0 L4 4 L0 15 L-4 4 L-15 0 L-4 -4 Z" />}
        {type === 'event' && (
          <text className="exp-map-node__text" x="0" y="7" textAnchor="middle">
            ?
          </text>
        )}
        {type === 'rest' && <path d="M-4 -12 H4 V-4 H12 V4 H4 V12 H-4 V4 H-12 V-4 H-4 Z" />}
        {type === 'shop' && (
          <>
            <path d="M0 -13 L11 -6 L11 6 L0 13 L-11 6 L-11 -6 Z" />
            <circle cx="0" cy="0" r="4" />
          </>
        )}
        {type === 'boss' && (
          <>
            <circle cx="0" cy="0" r="14" />
            <circle className="exp-map-node__icon-fill" cx="4" cy="-4" r="8" />
            <path d="M0 -22 V-18 M0 18 V22 M-22 0 H-18 M18 0 H22" />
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
  const ordered = useMemo(
    () => [...nodes].sort((a, b) => a.step - b.step || a.lane - b.lane),
    [nodes],
  );
  const positions = useMemo(() => {
    const map = new Map<string, Point>();
    ordered.forEach((node, index) => {
      const x = 96 + index * 101;
      const y = node.type === 'boss' ? BOSS_Y : LANE_Y[node.lane === 0 ? 0 : 1];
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
    return Array.from({ length: 54 }, () => ({
      x: 12 + rand() * (MAP_W - 24),
      y: 12 + rand() * (MAP_H - 24),
      r: 0.7 + rand() * 1.5,
      o: 0.22 + rand() * 0.55,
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
      const ga = ghostPoint(a, pa);
      const gb = ghostPoint(b, pb);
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
    ordered.forEach((node) => {
      const point = positions.get(node.id);
      if (!point) return;
      const ghost = ghostPoint(node, point);
      if (ghost) dots.push({ key: `ghost-${node.id}`, x: ghost.x, y: ghost.y });
    });
    return dots;
  }, [ordered, positions]);

  const currentPoint = currentNodeId ? positions.get(currentNodeId) ?? null : null;
  const warpPoint = warpTarget ? positions.get(warpTarget) ?? null : null;
  const shipPoint: Point = warpPoint ?? currentPoint ?? { x: START_X, y: BOSS_Y };
  const shipLabel = currentNodeId ? '当前位置' : '起点';

  return (
    <div className={`exp-map-wrap${readOnly ? ' is-readonly' : ''}`}>
      <div className="exp-map-scroll">
        <div className={`exp-map${warpTarget ? ' is-warping' : ''}`}>
          <svg
            className="exp-map__svg"
            viewBox={`0 0 ${MAP_W} ${MAP_H}`}
            role="img"
            aria-label={`${actName} 星域航路图`}
          >
            <defs>
              <radialGradient id="exp-map-nebula" cx="50%" cy="46%" r="62%">
                <stop offset="0%" className="exp-map__nebula-stop exp-map__nebula-stop--a" />
                <stop offset="55%" className="exp-map__nebula-stop exp-map__nebula-stop--b" />
                <stop offset="100%" className="exp-map__nebula-stop exp-map__nebula-stop--c" />
              </radialGradient>
              <linearGradient id="exp-map-ship-gradient" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#fff3c4" />
                <stop offset="100%" stopColor="#f3b24d" />
              </linearGradient>
            </defs>
            <rect className="exp-map__space" x="0" y="0" width={MAP_W} height={MAP_H} rx="18" />
            <rect
              className="exp-map__nebula"
              x="0"
              y="0"
              width={MAP_W}
              height={MAP_H}
              rx="18"
              fill="url(#exp-map-nebula)"
            />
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
                <circle key={dot.key} className="exp-map-ghost-dot" cx={dot.x} cy={dot.y} r="3.4" />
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
              <circle className="exp-map-ship__halo" r="22" />
              <circle className="exp-map-ship__ring" r="14" />
              <path
                className="exp-map-ship__body"
                d="M 13 0 L -8 -8 L -4 0 L -8 8 Z"
                fill="url(#exp-map-ship-gradient)"
              />
              <circle className="exp-map-ship__core" r="2.6" />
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
                  animationDelay: `${index * 70}ms`,
                }}
                disabled={readOnly || !isAvailable || Boolean(warpTarget)}
                aria-label={`${NODE_TYPE_LABELS[node.type]} · ${node.label} · ${statusText}`}
                aria-current={isCurrent ? 'location' : undefined}
                onClick={() => handleSelect(node.id)}
              >
                <span className="exp-map-node__step" aria-hidden="true">
                  {String(node.step + 1).padStart(2, '0')}
                </span>
                <NodeGlyph type={node.type} />
                <span className="exp-map-node__caption" aria-hidden="true">
                  <b>{NODE_TYPE_LABELS[node.type]}</b>
                  <i>{node.label}</i>
                </span>
                <span className="exp-map-node__tip" role="tooltip">
                  <b className="exp-map-node__tip-kind">{NODE_TYPE_LABELS[node.type]}</b>
                  <span className="exp-map-node__tip-label">{node.label}</span>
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
