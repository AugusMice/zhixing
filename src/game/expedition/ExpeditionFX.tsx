import { useCallback, useEffect, useRef, useState } from 'react';
import type { CSSProperties, RefObject } from 'react';
import { CARD_COST_LABELS, SUBJECT_LABELS } from './cards.ts';
import type { AlgorithmCard, ExpeditionSubject } from './types.ts';

/* ------------------------------------------------------------------ *
 * 特效状态与调度：所有动效由 React 状态驱动，事件触发后自动回收，
 * 不依赖动画结束事件，避免快速连点或卸载时状态残留。
 * ------------------------------------------------------------------ */

export type FloatKind =
  | 'damage'
  | 'frontier'
  | 'emergence'
  | 'shield'
  | 'player-hit'
  | 'heal'
  | 'info'
  | 'guard';

export type FloatSide = 'player' | 'enemy';

export interface FloatItem {
  id: number;
  text: string;
  kind: FloatKind;
  side: FloatSide;
  offset: number;
}

export interface AttackFx {
  id: number;
  damage: number;
  trueDamage: number;
  frontier: boolean;
  emergence: boolean;
  shield: number;
  heal: number;
}

export interface EnemyAttackFx {
  id: number;
  damage: number;
  blocked: number;
  hpLoss: number;
}

export interface BannerState {
  id: number;
  side: 'player' | 'enemy';
  turn: number;
}

export interface ExpeditionFx {
  floats: FloatItem[];
  attack: AttackFx | null;
  enemyAttack: EnemyAttackFx | null;
  banner: BannerState | null;
  triggerAttack: (payload: Omit<AttackFx, 'id'>) => void;
  triggerEnemyAttack: (payload: Omit<EnemyAttackFx, 'id'>) => void;
  showBanner: (side: 'player' | 'enemy', turn: number) => void;
}

export function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

export function useExpeditionFx(stageRef: RefObject<HTMLDivElement>): ExpeditionFx {
  const [floats, setFloats] = useState<FloatItem[]>([]);
  const [attack, setAttack] = useState<AttackFx | null>(null);
  const [enemyAttack, setEnemyAttack] = useState<EnemyAttackFx | null>(null);
  const [banner, setBanner] = useState<BannerState | null>(null);

  const seqRef = useRef(0);
  const timersRef = useRef<number[]>([]);
  const shakeTimerRef = useRef<number | null>(null);

  const schedule = useCallback((fn: () => void, ms: number) => {
    const id = window.setTimeout(() => {
      timersRef.current = timersRef.current.filter((timer) => timer !== id);
      fn();
    }, ms);
    timersRef.current.push(id);
  }, []);

  useEffect(
    () => () => {
      timersRef.current.forEach((id) => window.clearTimeout(id));
      timersRef.current = [];
      if (shakeTimerRef.current) window.clearTimeout(shakeTimerRef.current);
    },
    [],
  );

  const shake = useCallback(() => {
    const el = stageRef.current;
    if (!el) return;
    el.classList.remove('is-shaking');
    // 读取布局强制重排，让连续两次屏震都能重新播放关键帧
    void el.offsetWidth;
    el.classList.add('is-shaking');
    if (shakeTimerRef.current) window.clearTimeout(shakeTimerRef.current);
    shakeTimerRef.current = window.setTimeout(() => {
      el.classList.remove('is-shaking');
      shakeTimerRef.current = null;
    }, 480);
  }, [stageRef]);

  const pushFloats = useCallback(
    (items: Array<{ text: string; kind: FloatKind; side: FloatSide }>) => {
      if (items.length === 0) return;
      let enemyCount = 0;
      let playerCount = 0;
      const created: FloatItem[] = items.map((item) => {
        const offset = (item.side === 'enemy' ? enemyCount++ : playerCount++) * 30;
        return { ...item, id: ++seqRef.current, offset };
      });
      setFloats((prev) => [...prev, ...created]);
      const ids = new Set(created.map((item) => item.id));
      schedule(() => {
        setFloats((prev) => prev.filter((item) => !ids.has(item.id)));
      }, 1250);
    },
    [schedule],
  );

  const triggerAttack = useCallback(
    (payload: Omit<AttackFx, 'id'>) => {
      const next: AttackFx = { ...payload, id: ++seqRef.current };
      setAttack(next);
      schedule(() => {
        setAttack((cur) => (cur && cur.id === next.id ? null : cur));
      }, 900);
      if (next.damage > 0 || next.trueDamage > 0) shake();
      const items: Array<{ text: string; kind: FloatKind; side: FloatSide }> = [];
      if (next.damage > 0) {
        if (next.frontier) items.push({ text: `FRONTIER -${next.damage}!`, kind: 'frontier', side: 'enemy' });
        else items.push({ text: `-${next.damage}`, kind: 'damage', side: 'enemy' });
      }
      if (next.emergence && next.trueDamage > 0) {
        items.push({ text: `+${next.trueDamage} TRUE`, kind: 'emergence', side: 'enemy' });
      }
      if (next.shield > 0) items.push({ text: `+${next.shield} 护盾`, kind: 'shield', side: 'player' });
      if (next.heal > 0) items.push({ text: `+${next.heal} 舰体`, kind: 'heal', side: 'player' });
      pushFloats(items);
    },
    [pushFloats, schedule, shake],
  );

  const triggerEnemyAttack = useCallback(
    (payload: Omit<EnemyAttackFx, 'id'>) => {
      const next: EnemyAttackFx = { ...payload, id: ++seqRef.current };
      setEnemyAttack(next);
      schedule(() => {
        setEnemyAttack((cur) => (cur && cur.id === next.id ? null : cur));
      }, 900);
      shake();
      const items: Array<{ text: string; kind: FloatKind; side: FloatSide }> = [];
      if (next.hpLoss > 0) items.push({ text: `-${next.hpLoss}`, kind: 'player-hit', side: 'player' });
      if (next.blocked > 0) items.push({ text: `格挡 ${next.blocked}`, kind: 'guard', side: 'player' });
      if (next.damage === 0 && next.blocked === 0) items.push({ text: '护盾抵消', kind: 'guard', side: 'player' });
      pushFloats(items);
    },
    [pushFloats, schedule, shake],
  );

  const showBanner = useCallback(
    (side: 'player' | 'enemy', turn: number) => {
      const next: BannerState = { id: ++seqRef.current, side, turn };
      setBanner(next);
      schedule(() => {
        setBanner((cur) => (cur && cur.id === next.id ? null : cur));
      }, 760);
    },
    [schedule],
  );

  return { floats, attack, enemyAttack, banner, triggerAttack, triggerEnemyAttack, showBanner };
}

/* ------------------------------------------------------------------ *
 * 能量球
 * ------------------------------------------------------------------ */

export function EnergyOrb({
  energy,
  maxEnergy,
  spent,
}: {
  energy: number;
  maxEnergy: number;
  spent?: boolean;
}) {
  const pips = Array.from({ length: Math.max(0, maxEnergy) }, (_, index) => index < energy);
  return (
    <div
      className={`exp-energy-orb${spent ? ' is-spent' : ''}`}
      role="img"
      aria-label={`算力 ${energy}/${maxEnergy}`}
    >
      <span className="exp-energy-orb__halo" aria-hidden="true" />
      <span className="exp-energy-orb__ring" aria-hidden="true" />
      <span className="exp-energy-orb__core" aria-hidden="true">
        <b>{energy}</b>
        <i>/{maxEnergy}</i>
      </span>
      <span className="exp-energy-orb__pips" aria-hidden="true">
        {pips.map((filled, index) => (
          <i key={index} className={filled ? 'is-filled' : ''} />
        ))}
      </span>
      <span className="exp-energy-orb__label">算力</span>
    </div>
  );
}

/* ------------------------------------------------------------------ *
 * 敌方星体实体：纯 SVG 几何体，按节点类型切换配色与轮廓
 * ------------------------------------------------------------------ */

export type EnemyVariant = 'combat' | 'elite' | 'boss';

export function EnemyEntity({
  variant,
  hit,
  attacking,
  name,
}: {
  variant: EnemyVariant;
  hit: boolean;
  attacking: boolean;
  name: string;
}) {
  return (
    <div
      className={`exp-enemy-entity exp-enemy-entity--${variant}${hit ? ' is-hit' : ''}${attacking ? ' is-attacking' : ''}`}
      role="img"
      aria-label={`${name} 星体实体`}
    >
      <svg viewBox="0 0 220 220" aria-hidden="true">
        <defs>
          <radialGradient id="exp-enemy-aura" cx="50%" cy="50%" r="50%">
            <stop offset="0%" className="exp-enemy-entity__stop exp-enemy-entity__stop--strong" />
            <stop offset="58%" className="exp-enemy-entity__stop exp-enemy-entity__stop--mid" />
            <stop offset="100%" className="exp-enemy-entity__stop exp-enemy-entity__stop--fade" />
          </radialGradient>
        </defs>
        <circle className="exp-enemy-entity__aura" cx="110" cy="110" r="98" fill="url(#exp-enemy-aura)" />
        <g className="exp-enemy-entity__ring exp-enemy-entity__ring--outer">
          <circle cx="110" cy="110" r="86" />
          {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (
            <line key={deg} x1="110" y1="16" x2="110" y2="27" transform={`rotate(${deg} 110 110)`} />
          ))}
        </g>
        <g className="exp-enemy-entity__ring exp-enemy-entity__ring--mid">
          <ellipse cx="110" cy="110" rx="66" ry="40" />
          <ellipse cx="110" cy="110" rx="40" ry="66" />
        </g>
        <g className="exp-enemy-entity__tentacles">
          <path d="M110 132 C 84 150, 68 176, 50 192" />
          <path d="M110 132 C 136 150, 152 176, 170 192" />
          <path d="M110 136 C 96 162, 92 184, 84 202" />
          <path d="M110 136 C 124 162, 128 184, 136 202" />
        </g>
        {variant === 'elite' && (
          <path className="exp-enemy-entity__crown" d="M78 66 L94 80 L110 54 L126 80 L142 66 L136 94 L84 94 Z" />
        )}
        {variant === 'boss' && (
          <g className="exp-enemy-entity__eclipse">
            <circle cx="110" cy="108" r="38" />
            <circle cx="118" cy="100" r="30" />
          </g>
        )}
        <circle className="exp-enemy-entity__eye" cx="110" cy="108" r="25" />
        <circle className="exp-enemy-entity__pupil" cx="110" cy="108" r="10" />
        <circle className="exp-enemy-entity__glint" cx="103" cy="101" r="3.2" />
      </svg>
      <span className="exp-enemy-entity__shimmer" aria-hidden="true" />
    </div>
  );
}

/* ------------------------------------------------------------------ *
 * 敌方意图
 * ------------------------------------------------------------------ */

export function IntentBadge({ damage, enemyName }: { damage: number; enemyName: string }) {
  const intentKind = damage <= 0 ? 'guard' : damage >= 19 ? 'heavy' : damage >= 12 ? 'strong' : 'attack';
  return (
    <div
      className={`exp-intent-badge exp-intent-badge--${intentKind}`}
      title={`${enemyName} 下回合意图：攻击 ${damage} 点（偏导护盾可优先抵消）`}
    >
      <svg className="exp-intent-badge__icon" viewBox="0 0 36 36" aria-hidden="true">
        {intentKind === 'guard' ? (
          <>
            <path d="M18 4 L29 8.5 V17 C29 24.2 24.4 29 18 32 C11.6 29 7 24.2 7 17 V8.5 Z" />
            <path d="M18 9 V26 M12.5 16.5 H23.5" opacity="0.65" />
          </>
        ) : intentKind === 'heavy' || intentKind === 'strong' ? (
          <>
            <path d="M8 28 L27 7 M21 7 H27 V13" />
            <path d="M28 28 L9 7 M15 7 H9 V13" />
            <path d="M11 21 L15 25 M25 21 L21 25" />
            <circle cx="18" cy="17.5" r="2.2" fill="currentColor" stroke="none" />
          </>
        ) : (
          <>
            <path d="M7 29 L28 8" />
            <path d="M19 8 H28 V17" />
            <path d="M10 19 L17 26" />
            <path d="M6 26 L10 30" />
          </>
        )}
      </svg>
      <span className="exp-intent-badge__label">{intentKind === 'guard' ? '蓄能' : '攻击'}</span>
      <b className="exp-intent-badge__value">{damage}</b>
    </div>
  );
}

/* ------------------------------------------------------------------ *
 * 杀戮尖塔经典：分段贝塞尔瞄准箭头（悬停/选中手牌指向目标）
 * ------------------------------------------------------------------ */

export interface AimArrowState {
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  width: number;
  height: number;
  kind: 'attack' | 'utility';
}

export function AimArrowLayer({ aim }: { aim: AimArrowState | null }) {
  if (!aim || aim.width <= 0 || aim.height <= 0) return null;
  const { fromX, fromY, toX, toY, width, height, kind } = aim;
  // 控制点向上抬升形成饱满的战术抛物弧线
  const ctrlX = fromX + (toX - fromX) * 0.36;
  const ctrlY = Math.min(fromY, toY) - Math.max(120, Math.abs(toX - fromX) * 0.24);
  const segments = 13;
  const chevrons: Array<{ x: number; y: number; angle: number; scale: number; idx: number }> = [];
  for (let i = 1; i < segments; i++) {
    const t = i / segments;
    const inv = 1 - t;
    const x = inv * inv * fromX + 2 * inv * t * ctrlX + t * t * toX;
    const y = inv * inv * fromY + 2 * inv * t * ctrlY + t * t * toY;
    const dx = 2 * inv * (ctrlX - fromX) + 2 * t * (toX - ctrlX);
    const dy = 2 * inv * (ctrlY - fromY) + 2 * t * (toY - ctrlY);
    const angle = (Math.atan2(dy, dx) * 180) / Math.PI;
    const scale = 0.62 + t * 0.55;
    chevrons.push({ x, y, angle, scale, idx: i });
  }
  const endDx = toX - ctrlX;
  const endDy = toY - ctrlY;
  const endAngle = (Math.atan2(endDy, endDx) * 180) / Math.PI;

  return (
    <svg
      className={`exp-aim-layer exp-aim-layer--${kind}`}
      viewBox={`0 0 ${width} ${height}`}
      aria-hidden="true"
    >
      <path
        className="exp-aim-layer__trail"
        d={`M ${fromX} ${fromY} Q ${ctrlX} ${ctrlY} ${toX} ${toY}`}
      />
      {chevrons.map((seg) => (
        <g
          key={seg.idx}
          className="exp-aim-layer__seg"
          transform={`translate(${seg.x.toFixed(1)}, ${seg.y.toFixed(1)}) rotate(${seg.angle.toFixed(1)}) scale(${seg.scale.toFixed(2)})`}
          style={{ opacity: 0.35 + (seg.idx / segments) * 0.65 }}
        >
          <polygon points="-7,-5.5 8,0 -7,5.5 -3.5,0" />
        </g>
      ))}
      <g
        className="exp-aim-layer__head"
        transform={`translate(${toX.toFixed(1)}, ${toY.toFixed(1)}) rotate(${endAngle.toFixed(1)})`}
      >
        <polygon points="-14,-9 6,0 -14,9 -8,0" />
      </g>
      <g
        className="exp-aim-layer__reticle"
        transform={`translate(${toX.toFixed(1)}, ${toY.toFixed(1)})`}
      >
        <circle r="24" className="exp-aim-layer__ring" />
        <circle r="13" className="exp-aim-layer__ring-inner" />
        <path d="M -30 0 H -18 M 18 0 H 30 M 0 -30 V -18 M 0 18 V 30" />
      </g>
    </svg>
  );
}

/* ------------------------------------------------------------------ *
 * 回合横幅
 * ------------------------------------------------------------------ */

export function TurnBanner({ banner }: { banner: BannerState | null }) {
  if (!banner) return null;
  const isPlayer = banner.side === 'player';
  return (
    <div
      key={banner.id}
      className={`exp-turn-banner ${isPlayer ? 'exp-turn-banner--player' : 'exp-turn-banner--enemy'}`}
      role="status"
      aria-live="polite"
    >
      <span className="exp-turn-banner__line" aria-hidden="true" />
      <strong className="exp-turn-banner__text">
        {isPlayer ? 'PLAYER TURN' : 'ENEMY TURN'}
        <em> · 第 {banner.turn} 回合</em>
      </strong>
      <span className="exp-turn-banner__line" aria-hidden="true" />
    </div>
  );
}

/* ------------------------------------------------------------------ *
 * 飘字
 * ------------------------------------------------------------------ */

export function FloatLayer({ floats }: { floats: FloatItem[] }) {
  return (
    <div className="exp-float-layer" aria-hidden="true">
      {floats.map((item) => (
        <span
          key={item.id}
          className={`exp-float exp-float--${item.kind} exp-float--${item.side}`}
          style={{ marginLeft: `${item.offset}px` }}
        >
          {item.text}
        </span>
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ *
 * 光束 / 斩击 / 冲击波层
 * ------------------------------------------------------------------ */

export function BeamLayer({
  attack,
  enemyAttack,
}: {
  attack: AttackFx | null;
  enemyAttack: EnemyAttackFx | null;
}) {
  const attackActive = Boolean(attack && (attack.damage > 0 || attack.trueDamage > 0));
  const enemyActive = Boolean(enemyAttack && enemyAttack.damage > 0);
  if (!attackActive && !enemyActive) return null;
  return (
    <svg
      className="exp-beam-layer"
      viewBox="0 0 1000 420"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      {attackActive && attack && (
        <g key={`a-${attack.id}`} className={`exp-beam-group${attack.frontier ? ' is-frontier' : ''}`}>
          <path className="exp-beam__glow" d="M 250 225 L 748 190" />
          <path className="exp-beam__core" d="M 250 225 L 748 190" />
          <path className="exp-slash" d="M 640 70 Q 760 120 812 250" />
          <circle className="exp-impact" cx="752" cy="190" r="54" />
          <circle className="exp-impact exp-impact--inner" cx="752" cy="190" r="24" />
        </g>
      )}
      {attackActive && attack?.emergence && (
        <g key={`e-${attack.id}`} className="exp-beam-group exp-beam-group--true">
          <path className="exp-beam__glow" d="M 250 240 L 748 196" />
          <path className="exp-beam__core" d="M 250 240 L 748 196" />
          <circle className="exp-impact exp-impact--true" cx="752" cy="192" r="66" />
        </g>
      )}
      {enemyActive && enemyAttack && (
        <g key={`n-${enemyAttack.id}`} className="exp-beam-group exp-beam-group--enemy">
          <path className="exp-beam__glow" d="M 752 190 L 250 225" />
          <path className="exp-beam__core" d="M 752 190 L 250 225" />
          <circle className="exp-shockwave" cx="752" cy="190" r="70" />
          <circle className="exp-impact exp-impact--red" cx="250" cy="225" r="58" />
        </g>
      )}
    </svg>
  );
}

/* ------------------------------------------------------------------ *
 * 手牌卡面：费用宝石 / 学科色条 / 徽记 / 数值 / 角标
 * ------------------------------------------------------------------ */

const COST_EMBLEM: Record<number, string> = {
  0: '✧',
  1: '◈',
  2: '✦',
  3: '❖',
};

const SUBJECT_COLOR: Record<ExpeditionSubject, string> = {
  chinese: '#f29b9b',
  math: '#7fb4ff',
  english: '#b79bff',
  physics: '#6fe3ff',
  chemistry: '#7be0a8',
  politics: '#f5c66b',
  geography: '#8fe3c8',
};

function CardArtworkSvg({ subject, cost }: { subject?: ExpeditionSubject; cost: number }) {
  const ringDash = cost === 3 ? '4 2' : cost === 2 ? '6 3' : undefined;
  return (
    <svg viewBox="0 0 160 84" focusable="false" className="exp-card__art-svg">
      <g className="exp-card__art-bg" opacity="0.28">
        <line x1="0" y1="42" x2="160" y2="42" strokeDasharray="2 5" strokeWidth="0.9" />
        <line x1="80" y1="0" x2="80" y2="84" strokeDasharray="2 5" strokeWidth="0.9" />
        <circle cx="24" cy="18" r="1.4" fill="currentColor" stroke="none" />
        <circle cx="136" cy="22" r="1.8" fill="currentColor" stroke="none" />
        <circle cx="128" cy="66" r="1.2" fill="currentColor" stroke="none" />
        <circle cx="32" cy="64" r="1.5" fill="currentColor" stroke="none" />
      </g>
      {subject === 'physics' ? (
        <g>
          <ellipse cx="80" cy="42" rx="60" ry="18" transform="rotate(-14 80 42)" />
          <ellipse cx="80" cy="42" rx="60" ry="18" transform="rotate(14 80 42)" opacity="0.65" />
          <circle cx="80" cy="42" r="24" strokeDasharray={ringDash} />
          <path d="M 18 42 Q 48 14, 80 42 T 142 42" strokeWidth="1.6" />
          <circle cx="80" cy="42" r="6.5" fill="currentColor" fillOpacity="0.32" />
          <circle cx="118" cy="30" r="3" fill="currentColor" stroke="none" />
        </g>
      ) : subject === 'chemistry' ? (
        <g>
          <polygon points="80,14 104,28 104,56 80,70 56,56 56,28" fill="currentColor" fillOpacity="0.12" />
          <polygon points="80,23 96,32 96,52 80,61 64,52 64,32" opacity="0.7" />
          <line x1="56" y1="28" x2="34" y2="18" />
          <line x1="104" y1="28" x2="126" y2="18" />
          <line x1="56" y1="56" x2="34" y2="66" />
          <line x1="104" y1="56" x2="126" y2="66" />
          <circle cx="34" cy="18" r="4" fill="currentColor" fillOpacity="0.4" />
          <circle cx="126" cy="18" r="4" fill="currentColor" fillOpacity="0.4" />
          <circle cx="126" cy="66" r="3.5" />
          <circle cx="34" cy="66" r="3.5" />
          <circle cx="80" cy="42" r="5" fill="currentColor" stroke="none" />
        </g>
      ) : subject === 'politics' ? (
        <g>
          <path d="M 32 30 H 128" strokeWidth="2.2" />
          <line x1="80" y1="14" x2="80" y2="68" strokeWidth="2" />
          <path d="M 62 68 H 98" strokeWidth="2.2" />
          <path d="M 42 30 L 30 50 H 54 Z" fill="currentColor" fillOpacity="0.16" />
          <path d="M 118 30 L 106 50 H 130 Z" fill="currentColor" fillOpacity="0.16" />
          <circle cx="80" cy="18" r="7" fill="currentColor" fillOpacity="0.28" />
          <circle cx="80" cy="42" r="30" opacity="0.35" strokeDasharray="3 4" />
        </g>
      ) : subject === 'math' ? (
        <g>
          <path d="M 22 68 Q 80 -4, 138 68" strokeWidth="2" />
          <path d="M 28 20 Q 80 76, 132 20" opacity="0.55" />
          <polygon points="80,14 108,62 52,62" fill="currentColor" fillOpacity="0.14" />
          <circle cx="80" cy="44" r="14" strokeDasharray={ringDash} />
          <circle cx="80" cy="44" r="3.5" fill="currentColor" stroke="none" />
        </g>
      ) : subject === 'chinese' ? (
        <g>
          <circle cx="80" cy="42" r="27" fill="currentColor" fillOpacity="0.1" />
          <path d="M 92 17 A 25 25 0 1 0 92 67 A 19 25 0 1 1 92 17 Z" fill="currentColor" fillOpacity="0.3" />
          <path d="M 24 58 C 52 44, 108 44, 136 58" opacity="0.7" />
          <rect x="108" y="24" width="12" height="18" rx="1.5" opacity="0.85" />
        </g>
      ) : subject === 'english' ? (
        <g>
          <polyline points="26,56 54,26 84,48 112,20 136,44" strokeWidth="1.9" />
          <polyline points="54,26 80,66 112,20" opacity="0.55" />
          <circle cx="26" cy="56" r="3.5" fill="currentColor" stroke="none" />
          <circle cx="54" cy="26" r="4.5" fill="currentColor" stroke="none" />
          <circle cx="84" cy="48" r="4" fill="currentColor" stroke="none" />
          <circle cx="112" cy="20" r="4.5" fill="currentColor" stroke="none" />
          <circle cx="136" cy="44" r="3.5" fill="currentColor" stroke="none" />
          <circle cx="80" cy="66" r="3" />
        </g>
      ) : subject === 'geography' ? (
        <g>
          <circle cx="80" cy="42" r="28" fill="currentColor" fillOpacity="0.1" />
          <ellipse cx="80" cy="42" rx="14" ry="28" />
          <ellipse cx="80" cy="42" rx="28" ry="10" />
          <line x1="56" y1="14" x2="104" y2="70" strokeWidth="1.6" />
          <circle cx="80" cy="42" r="4" fill="currentColor" stroke="none" />
        </g>
      ) : (
        <g>
          <polygon points="80,11 112,42 80,73 48,42" fill="currentColor" fillOpacity="0.14" />
          <polygon points="80,22 100,42 80,62 60,42" opacity="0.78" />
          <circle cx="80" cy="42" r="32" strokeDasharray="3 5" opacity="0.55" />
          <path d="M 24 42 H 48 M 112 42 H 136" />
          <circle cx="80" cy="42" r="5" fill="currentColor" stroke="none" />
        </g>
      )}
    </svg>
  );
}

export function ExpeditionCardFace({
  card,
  frontier,
}: {
  card: AlgorithmCard;
  frontier?: boolean;
}) {
  const subject = card.subject;
  const subjectLabel = subject ? SUBJECT_LABELS[subject] : '通用';
  const title = card.name.split(' · ')[0] + (card.upgraded && !card.name.split(' · ')[0].endsWith('+') ? '+' : '');
  const style = {
    '--subj': subject ? SUBJECT_COLOR[subject] : '#9fb3d9',
  } as CSSProperties;
  return (
    <>
      <span className="exp-card__glow" aria-hidden="true" />
      <span className="exp-card__frame" aria-hidden="true" />
      <span className="exp-card__gem" aria-hidden="true">
        <b>{card.cost}</b>
      </span>
      <span className="exp-card__namebar">
        <strong className="exp-card__title" title={card.name}>{title}</strong>
      </span>
      <span className="exp-card__artwork" style={style} aria-hidden="true">
        <CardArtworkSvg subject={subject} cost={card.cost} />
      </span>
      <span className="exp-card__type-ribbon" style={style}>
        {CARD_COST_LABELS[card.cost]}
      </span>
      <span className="exp-card__subject" style={style}>
        <span className="exp-card__emblem" aria-hidden="true">
          {COST_EMBLEM[card.cost] ?? '✦'}
        </span>
        <span className="exp-card__subject-name">{subjectLabel}</span>
        <span className="exp-card__subject-bar" aria-hidden="true">
          <i />
        </span>
      </span>
      <span className="exp-card__desc">{card.description}</span>
      <span className="exp-card__stats">
        <span>
          <i>威力</i>
          <b>{card.power}</b>
        </span>
        <span>
          <i>护盾</i>
          <b>{card.shieldGain}</b>
        </span>
        {card.drawCount > 0 && (
          <span>
            <i>抽牌</i>
            <b>{card.drawCount}</b>
          </span>
        )}
      </span>
      <span className="exp-card__badges">
        {card.cost === 3 && <em className="exp-card__badge exp-card__badge--resonance">共鸣</em>}
        {card.upgraded && <em className="exp-card__badge exp-card__badge--overclock">超频</em>}
        {frontier && <em className="exp-card__badge exp-card__badge--frontier">前沿</em>}
      </span>
      <span className="exp-card__cta">点击出牌 ▸</span>
    </>
  );
}
