import { useCallback, useEffect, useId, useRef, useState } from 'react';
import type { CSSProperties, RefObject } from 'react';
import { CARD_COST_LABELS, SUBJECT_LABELS } from './cards.ts';
import { CardArtworkSvg, SUBJECT_PALETTE, stripCardDescPrefix } from './CardArtwork.tsx';
import type { AlgorithmCard } from './types.ts';

/* ------------------------------------------------------------------ *
 * 特效状态与调度：所有动效由 React 状态驱动，事件触发后自动回收，
 * 不依赖动画结束事件，避免快速连点或卸载时状态残留。
 * 遵循 prefers-reduced-motion 减少动效降级规范。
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
        const offset = (item.side === 'enemy' ? enemyCount++ : playerCount++) * 28;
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
 * 极简精密圆环算力仪表（哑光磨砂圆盘 + SVG 极细刻度弧进度环）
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
  const safeMax = Math.max(1, maxEnergy);
  const ratio = Math.max(0, Math.min(1, energy / safeMax));
  const radius = 37;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - ratio);
  const pips = Array.from({ length: Math.max(0, maxEnergy) }, (_, index) => index < energy);
  const dialTicks = [0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330];

  return (
    <div
      className={`exp-energy-orb${spent ? ' is-spent' : ''}${energy === 0 ? ' is-empty' : ''}`}
      role="img"
      aria-label={`算力 ${energy}/${maxEnergy}`}
    >
      <svg className="exp-energy-orb__svg" viewBox="0 0 88 88" aria-hidden="true">
        <g className="exp-energy-orb__ticks" stroke="currentColor" strokeWidth="1">
          {dialTicks.map((deg) => (
            <line
              key={deg}
              x1="44"
              y1="2"
              x2="44"
              y2={deg % 90 === 0 ? '5.5' : '4'}
              transform={`rotate(${deg} 44 44)`}
            />
          ))}
        </g>
        <circle
          className="exp-energy-orb__track"
          cx="44"
          cy="44"
          r={radius}
          fill="none"
          strokeWidth="2"
        />
        <circle
          className="exp-energy-orb__arc"
          cx="44"
          cy="44"
          r={radius}
          fill="none"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          transform="rotate(-90 44 44)"
        />
      </svg>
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
 * 敌方目标：瑞士天文仪器 × 模拟宇宙极简精密矢量天体构造体
 * - combat: 极简环轨哨站（同心细环 + 倾斜经线 + 静谧棱晶核）
 * - elite: 双轴精密浑天仪（反旋椭圆经纬 + 24 刻方位盘 + 六棱谐振核）
 * - boss: 宏伟日冕奇点星仪（按 enemyCode 优雅分化为 日晷 / 偶极 / 奇点）
 * ------------------------------------------------------------------ */

export type EnemyVariant = 'combat' | 'elite' | 'boss';

export function EnemyEntity({
  variant,
  hit,
  attacking,
  name,
  enemyCode,
}: {
  variant: EnemyVariant;
  hit: boolean;
  attacking: boolean;
  name: string;
  enemyCode?: string;
}) {
  const uid = useId().replace(/[:]/g, '');
  const auraId = `enemy-aura-${uid}`;
  const coreId = `enemy-core-${uid}`;

  const bossKind: 'sundial' | 'demon' | 'singularity' =
    enemyCode === 'BOSS-02'
      ? 'demon'
      : enemyCode === 'BOSS-03'
        ? 'singularity'
        : 'sundial';

  const coreAccent =
    variant === 'boss'
      ? bossKind === 'demon'
        ? '#72b7c4'
        : bossKind === 'singularity'
          ? '#9f90c7'
          : '#c9b07e'
      : variant === 'elite'
        ? '#9f90c7'
        : '#d6656c';

  const eliteTicks = [0, 15, 30, 45, 60, 75, 90, 105, 120, 135, 150, 165, 180, 195, 210, 225, 240, 255, 270, 285, 300, 315, 330, 345];
  const bossTicks = [0, 11.25, 22.5, 33.75, 45, 56.25, 67.5, 78.75, 90, 101.25, 112.5, 123.75, 135, 146.25, 157.5, 168.75, 180, 191.25, 202.5, 213.75, 225, 236.25, 247.5, 258.75, 270, 281.25, 292.5, 303.75, 315, 326.25, 337.5, 348.75];

  return (
    <div
      className={`exp-enemy-entity exp-enemy-entity--${variant}${hit ? ' is-hit' : ''}${attacking ? ' is-attacking' : ''}`}
      role="img"
      aria-label={`${name} 星体实体`}
    >
      <svg viewBox="0 0 260 260" aria-hidden="true">
        <defs>
          <radialGradient id={auraId} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor={coreAccent} stopOpacity="0.22" />
            <stop offset="52%" stopColor={coreAccent} stopOpacity="0.06" />
            <stop offset="100%" stopColor={coreAccent} stopOpacity="0" />
          </radialGradient>
          <radialGradient id={coreId} cx="46%" cy="44%" r="54%">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0.96" />
            <stop offset="42%" stopColor={coreAccent} stopOpacity="0.78" />
            <stop offset="100%" stopColor={coreAccent} stopOpacity="0.08" />
          </radialGradient>
        </defs>

        {/* 极克制的光学扩散背光 */}
        <circle className="exp-enemy-entity__aura" cx="130" cy="130" r="108" fill={`url(#${auraId})`} />

        {variant === 'combat' && (
          /* 极简环轨哨站 */
          <g className="exp-enemy-construct exp-enemy-construct--combat">
            <g className="exp-enemy-entity__ring exp-enemy-entity__ring--outer">
              <circle className="exp-entity-line-dim" cx="130" cy="130" r="88" strokeWidth="0.9" strokeDasharray="3 6" fill="none" />
              <circle className="exp-entity-line" cx="130" cy="130" r="76" strokeWidth="1" fill="none" />
              {[0, 90, 180, 270].map((deg) => (
                <line
                  key={deg}
                  className="exp-entity-line"
                  x1="130"
                  y1="40"
                  x2="130"
                  y2="52"
                  strokeWidth="1.2"
                  transform={`rotate(${deg} 130 130)`}
                />
              ))}
              <circle cx="130" cy="54" r="2.6" fill={coreAccent} />
              <circle cx="130" cy="206" r="1.8" className="exp-entity-dot" />
            </g>

            {/* 倾斜单轴轨道切面 */}
            <g className="exp-enemy-entity__ring exp-enemy-entity__ring--mid">
              <ellipse
                cx="130"
                cy="130"
                rx="96"
                ry="28"
                transform="rotate(-24 130 130)"
                stroke={coreAccent}
                strokeWidth="1.15"
                strokeOpacity="0.68"
                fill="none"
              />
              <ellipse
                className="exp-entity-line-dim"
                cx="130"
                cy="130"
                rx="64"
                ry="64"
                strokeWidth="0.7"
                strokeDasharray="18 10"
                fill="none"
              />
            </g>

            {/* 静谧中轴标尺与光学棱晶核 */}
            <line className="exp-entity-line-dim" x1="130" y1="30" x2="130" y2="230" strokeWidth="0.75" strokeDasharray="2 5" />
            <line className="exp-entity-line-dim" x1="36" y1="130" x2="224" y2="130" strokeWidth="0.75" strokeDasharray="2 5" />

            <g className="exp-enemy-core-pulse">
              <polygon
                className="exp-entity-glass"
                points="130,84 162,130 130,176 98,130"
                strokeWidth="1.25"
              />
              <polygon
                points="130,98 151,130 130,162 109,130"
                fill={`url(#${coreId})`}
                stroke={coreAccent}
                strokeWidth="1"
              />
              <circle cx="130" cy="130" r="14" className="exp-entity-line" fill="none" strokeWidth="0.8" strokeOpacity="0.7" />
              <circle cx="130" cy="130" r="3.6" fill="#ffffff" />
            </g>

            {/* 精密游标微点 */}
            <g className="exp-enemy-float-slow">
              <line x1="68" y1="68" x2="80" y2="80" stroke={coreAccent} strokeWidth="0.9" strokeOpacity="0.6" />
              <circle cx="64" cy="64" r="2" className="exp-entity-dot" />
              <circle cx="196" cy="196" r="2.2" fill={coreAccent} fillOpacity="0.75" />
            </g>
          </g>
        )}

        {variant === 'elite' && (
          /* 双轴精密浑天仪 */
          <g className="exp-enemy-construct exp-enemy-construct--elite">
            <g className="exp-enemy-entity__ring exp-enemy-entity__ring--outer">
              <circle className="exp-entity-line" cx="130" cy="130" r="98" strokeWidth="1.05" fill="none" />
              <circle className="exp-entity-line-dim" cx="130" cy="130" r="88" strokeWidth="0.75" strokeDasharray="3 5" fill="none" />
              {eliteTicks.map((deg) => (
                <line
                  key={deg}
                  className={deg % 90 === 0 ? 'exp-entity-line' : 'exp-entity-line-dim'}
                  x1="130"
                  y1="26"
                  x2="130"
                  y2={deg % 90 === 0 ? '38' : deg % 45 === 0 ? '34' : '31'}
                  strokeWidth={deg % 90 === 0 ? '1.3' : '0.8'}
                  transform={`rotate(${deg} 130 130)`}
                />
              ))}
            </g>

            {/* 反旋双轴椭圆子午环 */}
            <g className="exp-enemy-entity__ring exp-enemy-entity__ring--mid">
              <ellipse
                cx="130"
                cy="130"
                rx="96"
                ry="34"
                transform="rotate(-28 130 130)"
                stroke={coreAccent}
                strokeWidth="1.2"
                strokeOpacity="0.74"
                fill="none"
              />
              <ellipse
                className="exp-entity-line"
                cx="130"
                cy="130"
                rx="96"
                ry="34"
                transform="rotate(28 130 130)"
                strokeWidth="1"
                strokeOpacity="0.6"
                fill="none"
              />
              <circle cx="48" cy="176" r="2.6" fill={coreAccent} />
              <circle cx="212" cy="84" r="2.6" className="exp-entity-dot" />
            </g>

            {/* 精密六边形星规框架 */}
            <g className="exp-enemy-float-slow">
              <polygon
                className="exp-entity-line-dim"
                points="130,52 197,91 197,169 130,208 63,169 63,91"
                fill="none"
                strokeWidth="0.9"
              />
              <line className="exp-entity-line-dim" x1="130" y1="18" x2="130" y2="242" strokeWidth="0.75" strokeDasharray="2 5" />
            </g>

            {/* 浑天仪光学核心 */}
            <g className="exp-enemy-core-pulse">
              <circle className="exp-entity-glass" cx="130" cy="130" r="36" strokeWidth="1.25" />
              <circle cx="130" cy="130" r="28" fill={`url(#${coreId})`} stroke={coreAccent} strokeWidth="1" strokeOpacity="0.85" />
              <circle cx="130" cy="130" r="16" className="exp-entity-line" fill="none" strokeWidth="0.85" strokeDasharray="4 3" />
              <polygon points="130,118 138,130 130,142 122,130" fill="#ffffff" fillOpacity="0.92" />
            </g>
          </g>
        )}

        {variant === 'boss' && (
          /* 宏伟日冕奇点星仪（按 enemyCode 优雅分化） */
          <g className={`exp-enemy-construct exp-enemy-construct--boss exp-enemy-boss--${bossKind}`}>
            {/* 32 分度精密日冕外环 */}
            <g className="exp-enemy-entity__ring exp-enemy-entity__ring--outer">
              <circle className="exp-entity-line" cx="130" cy="130" r="108" strokeWidth="1.1" fill="none" />
              <circle stroke={coreAccent} strokeOpacity="0.48" cx="130" cy="130" r="98" strokeWidth="0.8" strokeDasharray="8 6" fill="none" />
              {bossTicks.map((deg) => (
                <line
                  key={deg}
                  className={deg % 45 === 0 ? 'exp-entity-line' : 'exp-entity-line-dim'}
                  x1="130"
                  y1={deg % 45 === 0 ? '14' : '18'}
                  x2="130"
                  y2={deg % 90 === 0 ? '28' : '24'}
                  strokeWidth={deg % 90 === 0 ? '1.5' : deg % 45 === 0 ? '1.1' : '0.7'}
                  transform={`rotate(${deg} 130 130)`}
                />
              ))}
            </g>

            {bossKind === 'sundial' && (
              /* BOSS-01 熵增日晷：极简斜置黄道环 + 纤细子午晷针 */
              <>
                <g className="exp-enemy-entity__ring exp-enemy-entity__ring--mid">
                  <ellipse cx="130" cy="130" rx="102" ry="30" transform="rotate(-18 130 130)" stroke={coreAccent} strokeWidth="1.5" strokeOpacity="0.82" fill="none" />
                  <circle className="exp-entity-line-dim" cx="130" cy="130" r="78" strokeWidth="0.85" strokeDasharray="16 8" fill="none" />
                </g>
                <g className="exp-enemy-float-slow">
                  <line x1="130" y1="16" x2="130" y2="244" stroke={coreAccent} strokeWidth="1.2" strokeOpacity="0.7" />
                  <line x1="16" y1="130" x2="244" y2="130" className="exp-entity-line" strokeWidth="1" strokeOpacity="0.55" />
                  <polygon points="130,30 136,130 130,230 124,130" className="exp-entity-glass" strokeWidth="0.9" />
                  <polygon points="44,130 130,125 216,130 130,135" className="exp-entity-glass" strokeWidth="0.8" />
                </g>
              </>
            )}

            {bossKind === 'demon' && (
              /* BOSS-02 麦克斯韦妖核：正交磁偶极轨道 + 晶格参考圆 */
              <>
                <g className="exp-enemy-entity__ring exp-enemy-entity__ring--mid">
                  <ellipse cx="130" cy="130" rx="98" ry="36" transform="rotate(-34 130 130)" stroke="#72b7c4" strokeWidth="1.4" strokeOpacity="0.82" fill="none" />
                  <ellipse cx="130" cy="130" rx="98" ry="36" transform="rotate(34 130 130)" stroke="#d67a84" strokeWidth="1.4" strokeOpacity="0.82" fill="none" />
                  <circle cx="54" cy="176" r="3" fill="#72b7c4" />
                  <circle cx="206" cy="84" r="3" fill="#d67a84" />
                </g>
                <g className="exp-enemy-float-slow">
                  <polygon className="exp-entity-line" points="130,52 198,91 198,169 130,208 62,169 62,91" fill="none" strokeWidth="0.95" strokeOpacity="0.6" />
                  <circle className="exp-entity-line-dim" cx="130" cy="130" r="68" fill="none" strokeWidth="0.8" strokeDasharray="4 4" />
                </g>
              </>
            )}

            {bossKind === 'singularity' && (
              /* BOSS-03 奇点观测者：极宽吸积盘椭圆 + 引力透镜细环 + 精密十字星规 */
              <>
                <g className="exp-enemy-entity__ring exp-enemy-entity__ring--mid">
                  <ellipse cx="130" cy="130" rx="112" ry="22" transform="rotate(-14 130 130)" stroke={coreAccent} strokeWidth="2.2" strokeOpacity="0.52" fill="none" />
                  <ellipse cx="130" cy="130" rx="96" ry="15" transform="rotate(-14 130 130)" className="exp-entity-line" strokeWidth="1" fill="none" />
                </g>
                <circle className="exp-entity-line-dim" cx="130" cy="130" r="72" fill="none" strokeWidth="0.85" strokeDasharray="4 5" />
                <path className="exp-entity-line" d="M130 24 V74 M130 186 V236 M24 130 H74 M186 130 H236" strokeWidth="1.05" strokeOpacity="0.7" />
              </>
            )}

            {/* 日冕奇点光学核 */}
            <g className="exp-enemy-core-pulse">
              <circle className="exp-entity-glass" cx="130" cy="130" r="42" strokeWidth="1.35" />
              <circle cx="130" cy="130" r="34" fill={`url(#${coreId})`} stroke={coreAccent} strokeWidth="1.1" strokeOpacity="0.88" />
              <circle
                cx="130"
                cy="130"
                r={bossKind === 'singularity' ? '20' : '15'}
                fill="#0a0c12"
                stroke="#f5f3ee"
                strokeWidth="1.5"
                strokeOpacity="0.92"
              />
              <circle cx="130" cy="130" r="3" fill="#ffffff" />
            </g>
          </g>
        )}
      </svg>
      <span className="exp-enemy-entity__shimmer" aria-hidden="true" />
    </div>
  );
}

/* ------------------------------------------------------------------ *
 * 敌方意图（极简磨砂玻璃微浮标 + 护盾抵消预览）
 * ------------------------------------------------------------------ */

export function IntentBadge({
  damage,
  enemyName,
  playerShield = 0,
}: {
  damage: number;
  enemyName: string;
  playerShield?: number;
}) {
  const intentKind =
    damage <= 0 ? 'guard' : damage >= 19 ? 'heavy' : damage >= 12 ? 'strong' : 'attack';
  const blocked = damage > 0 ? Math.min(playerShield, damage) : 0;
  const remaining = Math.max(0, damage - playerShield);
  const fullyBlocked = damage > 0 && remaining === 0;

  const tooltip =
    damage <= 0
      ? `${enemyName} 下回合意图：蓄能强化（当前护盾 ${playerShield}）`
      : fullyBlocked
        ? `${enemyName} 下回合意图：攻击 ${damage} 点 · 当前护盾 ${playerShield}，可全额格挡`
        : `${enemyName} 下回合意图：攻击 ${damage} 点 · 当前护盾 ${playerShield}，仍受 ${remaining} 点舰体伤害`;

  return (
    <div
      className={`exp-intent-badge exp-intent-badge--${intentKind}${fullyBlocked ? ' is-blocked' : ''}`}
      title={tooltip}
    >
      <svg className="exp-intent-badge__icon" viewBox="0 0 24 24" aria-hidden="true">
        {intentKind === 'guard' ? (
          <path d="M12 3.5 L19 6.5 V11.5 C19 16 16 19.3 12 20.8 C8 19.3 5 16 5 11.5 V6.5 Z" />
        ) : intentKind === 'heavy' || intentKind === 'strong' ? (
          <>
            <path d="M5 19 L19 5 M14 5 H19 V10" />
            <path d="M19 19 L5 5 M10 5 H5 V10" />
          </>
        ) : (
          <>
            <path d="M5 19 L18.5 5.5" />
            <path d="M12.5 5.5 H18.5 V11.5" />
          </>
        )}
      </svg>
      <span className="exp-intent-badge__info">
        <span className="exp-intent-badge__row">
          <span className="exp-intent-badge__label">{intentKind === 'guard' ? '蓄能' : '意图'}</span>
          <b className="exp-intent-badge__value">{damage}</b>
        </span>
        {damage > 0 && (
          <em className={`exp-intent-badge__preview${fullyBlocked ? ' is-safe' : ''}`}>
            {fullyBlocked ? '全额格挡' : blocked > 0 ? `穿盾 ${remaining}` : `预计 -${remaining}`}
          </em>
        )}
      </span>
    </div>
  );
}

/* ------------------------------------------------------------------ *
 * 极简光学瞄准轨迹（丝滑细贝塞尔弧线 + 微光虚节点 + 精密十字准星环）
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
  const ctrlX = fromX + (toX - fromX) * 0.38;
  const ctrlY = Math.min(fromY, toY) - Math.max(108, Math.abs(toX - fromX) * 0.2);
  const pathD = `M ${fromX} ${fromY} Q ${ctrlX} ${ctrlY} ${toX} ${toY}`;

  const nodeCount = 9;
  const nodes: Array<{ x: number; y: number; r: number; opacity: number; idx: number }> = [];
  for (let i = 1; i < nodeCount; i += 1) {
    const t = i / nodeCount;
    const inv = 1 - t;
    const x = inv * inv * fromX + 2 * inv * t * ctrlX + t * t * toX;
    const y = inv * inv * fromY + 2 * inv * t * ctrlY + t * t * toY;
    nodes.push({ x, y, r: 1.4 + t * 1.4, opacity: 0.22 + t * 0.65, idx: i });
  }

  return (
    <svg
      className={`exp-aim-layer exp-aim-layer--${kind}`}
      viewBox={`0 0 ${width} ${height}`}
      aria-hidden="true"
    >
      <path className="exp-aim-layer__casing" d={pathD} />
      <path className="exp-aim-layer__trail" d={pathD} />
      {nodes.map((n) => (
        <circle
          key={n.idx}
          className="exp-aim-layer__node"
          cx={n.x.toFixed(1)}
          cy={n.y.toFixed(1)}
          r={n.r.toFixed(2)}
          style={{ opacity: n.opacity }}
        />
      ))}
      <g
        className="exp-aim-layer__reticle"
        transform={`translate(${toX.toFixed(1)}, ${toY.toFixed(1)})`}
      >
        <circle r="26" className="exp-aim-layer__ring-casing" />
        <circle r="26" className="exp-aim-layer__ring" />
        <circle r="13" className="exp-aim-layer__ring-inner" />
        <circle r="2.2" className="exp-aim-layer__node" />
        <path d="M -34 0 H -19 M 19 0 H 34 M 0 -34 V -19 M 0 19 V 34" />
      </g>
    </svg>
  );
}

/* ------------------------------------------------------------------ *
 * 回合横幅（极简细线排版）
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
 * 极简光学光束 / 谐振环层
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
          <path className="exp-beam__glow" d="M 260 225 L 740 192" />
          <path className="exp-beam__core" d="M 260 225 L 740 192" />
          <path className="exp-slash" d="M 656 96 Q 752 134 794 238" />
          <circle className="exp-impact" cx="744" cy="192" r="46" />
          <circle className="exp-impact exp-impact--inner" cx="744" cy="192" r="20" />
        </g>
      )}
      {attackActive && attack?.emergence && (
        <g key={`e-${attack.id}`} className="exp-beam-group exp-beam-group--true">
          <path className="exp-beam__glow" d="M 260 236 L 740 198" />
          <path className="exp-beam__core" d="M 260 236 L 740 198" />
          <circle className="exp-impact exp-impact--true" cx="744" cy="196" r="60" />
        </g>
      )}
      {enemyActive && enemyAttack && (
        <g key={`n-${enemyAttack.id}`} className="exp-beam-group exp-beam-group--enemy">
          <path className="exp-beam__glow" d="M 744 192 L 260 225" />
          <path className="exp-beam__core" d="M 744 192 L 260 225" />
          <circle className="exp-shockwave" cx="744" cy="192" r="60" />
          <circle className="exp-impact exp-impact--red" cx="260" cy="225" r="50" />
        </g>
      )}
    </svg>
  );
}

/* ------------------------------------------------------------------ *
 * 高定亚克力磨砂卡面（0/1/2/3 费精致布局分化 · 无厚重铆钉 · 完整说明）
 * ------------------------------------------------------------------ */

export function ExpeditionCardFace({
  card,
  frontier,
}: {
  card: AlgorithmCard;
  frontier?: boolean;
}) {
  const subject = card.subject;
  const palette = SUBJECT_PALETTE[subject ?? 'neutral'];
  const subjectLabel = subject ? SUBJECT_LABELS[subject] : '通用';
  const baseTitle = card.name.split(' · ')[0];
  const title = `${baseTitle}${card.upgraded && !baseTitle.endsWith('+') ? '+' : ''}`;
  const cleanDesc = stripCardDescPrefix(card.description);
  const timeTag = card.timeLimitSec > 0 ? `${card.timeLimitSec}s` : '即时';
  const hasStats = card.power > 0 || card.shieldGain > 0 || card.drawCount > 0;
  const style = {
    '--subj': palette.stroke,
    '--subj-glow': palette.glow,
    '--subj-soft': palette.soft,
  } as CSSProperties;

  return (
    <>
      <span className="exp-card__glow" aria-hidden="true" />
      <span className="exp-card__frame" aria-hidden="true" />
      {card.cost === 3 && <span className="exp-card__crest" aria-hidden="true" />}
      <span className="exp-card__gem" aria-hidden="true">
        <b>{card.cost}</b>
      </span>
      <span className="exp-card__namebar">
        <strong className="exp-card__title" title={card.name}>
          {title}
        </strong>
      </span>
      <span className="exp-card__artwork" style={style} aria-hidden="true">
        <CardArtworkSvg subject={subject} cost={card.cost} flowId={card.flowId} />
      </span>
      <span className="exp-card__subject" style={style}>
        <span className="exp-card__subject-pill">{subjectLabel}</span>
        <span className="exp-card__type-chip">{CARD_COST_LABELS[card.cost]}</span>
        <span className="exp-card__time-pill">{timeTag}</span>
        <span className="exp-card__subject-bar" aria-hidden="true">
          <i />
        </span>
      </span>
      <span className="exp-card__desc">{cleanDesc}</span>
      {hasStats && (
        <span className="exp-card__stats">
          {card.power > 0 && (
            <span className="exp-card__stat exp-card__stat--power" title={`基础威力 ${card.power}`}>
              <svg viewBox="0 0 16 16" aria-hidden="true">
                <path d="M2.5 13.5 L12.8 3.2 M9.5 3.2 H12.8 V6.5" />
              </svg>
              <b>{card.power}</b>
            </span>
          )}
          {card.shieldGain > 0 && (
            <span className="exp-card__stat exp-card__stat--shield" title={`偏导护盾 +${card.shieldGain}`}>
              <svg viewBox="0 0 16 16" aria-hidden="true">
                <path d="M8 2 L13 4 V7.8 C13 11 10.8 13.2 8 14.3 C5.2 13.2 3 11 3 7.8 V4 Z" />
              </svg>
              <b>+{card.shieldGain}</b>
            </span>
          )}
          {card.drawCount > 0 && (
            <span className="exp-card__stat exp-card__stat--draw" title={`抽牌 +${card.drawCount}`}>
              <svg viewBox="0 0 16 16" aria-hidden="true">
                <rect x="4" y="2.5" width="8.5" height="10.5" rx="1.4" />
                <path d="M2.5 5 V13.5 H9.5" />
              </svg>
              <b>+{card.drawCount}</b>
            </span>
          )}
        </span>
      )}
      <span className="exp-card__badges">
        {card.cost === 3 && <em className="exp-card__badge exp-card__badge--resonance">共鸣</em>}
        {card.upgraded && <em className="exp-card__badge exp-card__badge--overclock">超频</em>}
        {frontier && <em className="exp-card__badge exp-card__badge--frontier">前沿</em>}
      </span>
      <span className="exp-card__cta">出牌 ▸</span>
    </>
  );
}
