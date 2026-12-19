import { useId } from 'react';
import type { ArtifactId, ExpeditionEventId, ExpeditionSubject } from './types.ts';

/* ------------------------------------------------------------------ *
 * 远星勘探 · 极简瑞士科学线稿牌画 × 单色精密仪器造物 SVG
 * - 低饱和建筑印刷色盘，适配空夜深炭与晨曦素白双主题亚克力磨砂卡面
 * - 牌画按「学科 × 费用档位 (0/1/2/3)」精密分化
 * - 所有 SVG ID 使用 useId() 隔离，杜绝多卡并排冲突
 * ------------------------------------------------------------------ */

export interface SubjectPalette {
  stroke: string;
  glow: string;
  soft: string;
  label: string;
}

export const SUBJECT_PALETTE: Record<ExpeditionSubject | 'neutral', SubjectPalette> = {
  chinese: {
    stroke: '#d697a0',
    glow: 'rgba(214, 151, 160, 0.22)',
    soft: 'rgba(214, 151, 160, 0.10)',
    label: '语文',
  },
  math: {
    stroke: '#7da6d6',
    glow: 'rgba(125, 166, 214, 0.22)',
    soft: 'rgba(125, 166, 214, 0.10)',
    label: '数学',
  },
  english: {
    stroke: '#c9b07e',
    glow: 'rgba(201, 176, 126, 0.22)',
    soft: 'rgba(201, 176, 126, 0.10)',
    label: '英语',
  },
  physics: {
    stroke: '#72b7c4',
    glow: 'rgba(114, 183, 196, 0.24)',
    soft: 'rgba(114, 183, 196, 0.10)',
    label: '物理',
  },
  chemistry: {
    stroke: '#9f90c7',
    glow: 'rgba(159, 144, 199, 0.22)',
    soft: 'rgba(159, 144, 199, 0.10)',
    label: '化学',
  },
  politics: {
    stroke: '#cc8f84',
    glow: 'rgba(204, 143, 132, 0.22)',
    soft: 'rgba(204, 143, 132, 0.10)',
    label: '政治',
  },
  geography: {
    stroke: '#76b599',
    glow: 'rgba(118, 181, 153, 0.22)',
    soft: 'rgba(118, 181, 153, 0.10)',
    label: '地理',
  },
  neutral: {
    stroke: '#96a2b2',
    glow: 'rgba(150, 162, 178, 0.18)',
    soft: 'rgba(150, 162, 178, 0.08)',
    label: '通用',
  },
};

/**
 * 剥离描述中与标题/徽章/数值栏重复的前缀：
 * 例如 `[物理·75s] 基础威力 26 / 护盾 +4。铺设洛伦兹场...` → `铺设洛伦兹场...`
 *      `0费免答题：立即抽 1 张算法卡...` → `立即抽 1 张算法卡...`
 */
export function stripCardDescPrefix(description: string): string {
  const cleaned = description
    .replace(/^\s*\[[^\]]+\]\s*(?:基础威力\s*\d+(?:\s*\/\s*护盾\s*\+?\d+)?)?[。.\s]*/u, '')
    .replace(/^\s*0\s*费免答题[:：]\s*/u, '')
    .trim();
  return cleaned || description.trim();
}

export interface CardArtworkSvgProps {
  subject?: ExpeditionSubject;
  cost: number;
  flowId?: string;
}

/**
 * 瑞士极简科学插画 / 精致细线几何仪轨：
 * - 0 费：极简开放准星与单校准轴（调度算子）
 * - 1 费：单轨几何图腾与纯净留白（量化算法）
 * - 2 费：双轨干涉细线与方位微刻度（常规算法）
 * - 3 费：精密同心仪盘与香槟银细刻线（限制算法）
 */
export function CardArtworkSvg({ subject, cost }: CardArtworkSvgProps) {
  const uid = useId().replace(/[:]/g, '');
  const palette = SUBJECT_PALETTE[subject ?? 'neutral'];
  const tier = Math.max(0, Math.min(3, Math.round(cost)));
  const washGrad = `art-wash-${uid}`;

  const ticks = tier >= 2 ? [0, 45, 90, 135, 180, 225, 270, 315] : [];
  const fineTicks = tier === 3 ? [0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330] : [];

  return (
    <svg
      viewBox="0 0 180 88"
      focusable="false"
      className={`exp-card__art-svg exp-card__art-svg--tier-${tier}`}
      aria-hidden="true"
    >
      <defs>
        <radialGradient id={washGrad} cx="50%" cy="50%" r="58%">
          <stop offset="0%" stopColor={palette.stroke} stopOpacity={tier === 3 ? 0.16 : tier === 2 ? 0.12 : 0.08} />
          <stop offset="100%" stopColor={palette.stroke} stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* 极克制的中心微透色晕 */}
      <rect x="0" y="0" width="180" height="88" fill={`url(#${washGrad})`} />

      {/* 精密天球参考基准线（跟随主题墨色低透明自适应） */}
      <g className="exp-art__grid" fill="none" stroke="currentColor" strokeWidth="0.6">
        <line x1="14" y1="44" x2="166" y2="44" strokeDasharray="1.5 4" />
        <line x1="90" y1="8" x2="90" y2="80" strokeDasharray="1.5 4" />
        {tier >= 2 && <circle cx="90" cy="44" r="32" strokeDasharray="1.5 3.5" />}
        {tier === 3 && <circle cx="90" cy="44" r="37" className="exp-art__crest" strokeWidth="0.7" />}
      </g>

      {/* 2 费方位微刻度 */}
      {tier === 2 && (
        <g className="exp-art__grid" stroke="currentColor" strokeWidth="0.65">
          {ticks.map((deg) => (
            <line
              key={deg}
              x1="90"
              y1="10"
              x2="90"
              y2={deg % 90 === 0 ? '15' : '13'}
              transform={`rotate(${deg} 90 44)`}
            />
          ))}
        </g>
      )}

      {/* 3 费细密分度盘与极点星标 */}
      {tier === 3 && (
        <g className="exp-art__crest" stroke="currentColor" strokeWidth="0.75" fill="none">
          {fineTicks.map((deg) => (
            <line
              key={deg}
              x1="90"
              y1="5"
              x2="90"
              y2={deg % 90 === 0 ? '12' : '9'}
              transform={`rotate(${deg} 90 44)`}
            />
          ))}
          <line x1="18" y1="44" x2="36" y2="44" />
          <line x1="144" y1="44" x2="162" y2="44" />
          <circle cx="90" cy="44" r="2.2" fill="currentColor" stroke="none" opacity="0.65" />
        </g>
      )}

      {/* 学科核心极简科学仪轨 */}
      <g
        className="exp-art__glyph"
        stroke="currentColor"
        fill="none"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {subject === 'physics' ? (
          <>
            {/* 物理：简谐波 + 偏转椭圆轨道 */}
            <path d="M 22 44 Q 56 16, 90 44 T 158 44" strokeWidth={tier === 3 ? '1.35' : '1.1'} stroke={palette.stroke} />
            {tier >= 2 && (
              <path d="M 22 44 Q 56 72, 90 44 T 158 44" strokeWidth="0.85" opacity="0.45" />
            )}
            <ellipse cx="90" cy="44" rx={tier === 1 ? 42 : 56} ry={tier === 1 ? 13 : 16} transform="rotate(-15 90 44)" strokeWidth="0.95" />
            {tier >= 2 && (
              <ellipse cx="90" cy="44" rx="56" ry="16" transform="rotate(15 90 44)" strokeWidth="0.8" opacity="0.55" />
            )}
            {tier === 3 && (
              <ellipse cx="90" cy="44" rx="18" ry="33" stroke={palette.stroke} strokeWidth="0.9" strokeDasharray="3 2.5" opacity="0.8" />
            )}
            <circle cx="90" cy="44" r={tier === 3 ? 5.5 : 3.8} fill={palette.stroke} fillOpacity="0.22" stroke={palette.stroke} strokeWidth="1" />
            <circle cx="132" cy="32" r="2" fill={palette.stroke} stroke="none" />
          </>
        ) : subject === 'chemistry' ? (
          <>
            {/* 化学：六元环键轨 / 共轭晶格 */}
            {tier >= 2 && (
              <g opacity="0.4" strokeWidth="0.8">
                <polygon points="48,32 61,24.5 74,32 74,47 61,54.5 48,47" />
                <polygon points="106,32 119,24.5 132,32 132,47 119,54.5 106,47" />
              </g>
            )}
            <polygon
              points="90,18 113,31 113,57 90,70 67,57 67,31"
              fill={palette.soft}
              stroke={palette.stroke}
              strokeWidth={tier === 3 ? '1.35' : '1.1'}
            />
            <circle cx="90" cy="44" r="14" strokeWidth="0.85" strokeDasharray={tier === 1 ? undefined : '4 2.5'} opacity="0.72" />
            {tier === 1 && (
              <>
                <line x1="67" y1="31" x2="48" y2="21" strokeWidth="0.9" />
                <line x1="113" y1="57" x2="132" y2="67" strokeWidth="0.9" />
                <circle cx="48" cy="21" r="2.2" fill={palette.stroke} stroke="none" />
                <circle cx="132" cy="67" r="2.2" fill={palette.stroke} stroke="none" />
              </>
            )}
            {tier === 3 && (
              <polygon
                points="90,9 124,26.5 124,61.5 90,79 56,61.5 56,26.5"
                strokeWidth="0.75"
                strokeDasharray="3 3"
                opacity="0.65"
              />
            )}
            <circle cx="90" cy="44" r="3" fill={palette.stroke} stroke="none" />
          </>
        ) : subject === 'politics' ? (
          <>
            {/* 政治：建筑感平衡天平 */}
            {tier >= 2 && <circle cx="90" cy="44" r={tier === 3 ? 31 : 25} strokeWidth="0.7" strokeDasharray="2 3.5" opacity="0.48" />}
            <line x1="90" y1="16" x2="90" y2="70" strokeWidth="1.15" />
            <line x1="46" y1="29" x2="134" y2="29" stroke={palette.stroke} strokeWidth="1.25" />
            <line x1="72" y1="70" x2="108" y2="70" strokeWidth="1.15" />
            <path d="M 52 29 L 40 50 H 64 Z" fill={palette.soft} strokeWidth="0.95" />
            <path d="M 128 29 L 116 50 H 140 Z" fill={palette.soft} strokeWidth="0.95" />
            {tier === 3 && (
              <polygon points="90,11 95,20 90,29 85,20" fill={palette.soft} stroke={palette.stroke} strokeWidth="0.9" />
            )}
            <circle cx="90" cy="29" r="3.2" fill={palette.stroke} stroke="none" />
          </>
        ) : subject === 'math' ? (
          <>
            {/* 数学：解析抛物曲线与几何内切圆 */}
            <path d="M 28 70 Q 90 -6, 152 70" stroke={palette.stroke} strokeWidth={tier === 3 ? '1.35' : '1.1'} />
            {tier >= 2 && (
              <path d="M 30 18 Q 90 88, 150 18" strokeWidth="0.85" opacity="0.46" />
            )}
            <polygon points="90,18 119,65 61,65" fill={palette.soft} strokeWidth="0.95" />
            <circle cx="90" cy="48" r={tier === 3 ? 17 : 12} strokeWidth="0.85" strokeDasharray={tier === 2 ? '3 2' : undefined} />
            {tier === 3 && (
              <>
                <circle cx="90" cy="48" r="27" strokeWidth="0.7" strokeDasharray="2 3" opacity="0.6" />
                <circle cx="61" cy="65" r="2" fill={palette.stroke} stroke="none" />
                <circle cx="119" cy="65" r="2" fill={palette.stroke} stroke="none" />
              </>
            )}
            <circle cx="90" cy="48" r="2.8" fill={palette.stroke} stroke="none" />
          </>
        ) : subject === 'chinese' ? (
          <>
            {/* 语文：弦月弧与竖式朱印矩形 */}
            <circle cx="90" cy="44" r={tier === 3 ? 29 : 24} strokeWidth="0.8" opacity="0.5" />
            <path
              d="M 98 21 A 23 23 0 1 0 98 67 A 16.5 23 0 1 1 98 21 Z"
              fill={palette.soft}
              stroke={palette.stroke}
              strokeWidth="1.15"
            />
            <path d="M 28 57 C 60 46, 120 46, 152 57" strokeWidth="0.9" opacity="0.65" />
            {tier >= 2 && (
              <path d="M 36 65 C 64 55, 116 55, 144 65" strokeWidth="0.75" opacity="0.4" />
            )}
            <rect x="114" y="25" width="10" height="19" rx="1" fill={palette.soft} stroke={palette.stroke} strokeWidth="1" />
          </>
        ) : subject === 'english' ? (
          <>
            {/* 英语：语篇节点星链 */}
            <polyline points="26,56 58,28 90,50 122,22 154,46" stroke={palette.stroke} strokeWidth={tier === 3 ? '1.3' : '1.05'} />
            {tier >= 2 && (
              <polyline points="38,28 70,62 110,30 142,60" strokeWidth="0.8" opacity="0.45" />
            )}
            {tier === 3 && (
              <ellipse cx="90" cy="44" rx="58" ry="22" strokeWidth="0.75" strokeDasharray="3 3" opacity="0.6" />
            )}
            {[
              [26, 56, 2.2],
              [58, 28, 3.0],
              [90, 50, 2.8],
              [122, 22, 3.2],
              [154, 46, 2.3],
            ].map(([cx, cy, r], i) => (
              <circle key={i} cx={cx} cy={cy} r={r} fill={palette.stroke} stroke="none" />
            ))}
            <circle cx="90" cy="50" r="8" strokeWidth="0.75" opacity="0.5" />
          </>
        ) : subject === 'geography' ? (
          <>
            {/* 地理：极简经纬仪球体 */}
            <circle cx="90" cy="44" r={tier === 3 ? 28 : 24} fill={palette.soft} stroke={palette.stroke} strokeWidth="1.15" />
            <ellipse cx="90" cy="44" rx="12" ry={tier === 3 ? 28 : 24} strokeWidth="0.85" />
            <ellipse cx="90" cy="44" rx={tier === 3 ? 28 : 24} ry="8.5" strokeWidth="0.85" />
            <line x1="65" y1="14" x2="115" y2="74" strokeWidth="1" opacity="0.72" />
            {tier >= 2 && (
              <ellipse cx="90" cy="44" rx="50" ry="11" transform="rotate(-14 90 44)" strokeWidth="0.8" opacity="0.55" />
            )}
            {tier === 3 && (
              <ellipse cx="90" cy="44" rx="54" ry="14" transform="rotate(14 90 44)" stroke={palette.stroke} strokeWidth="0.8" strokeDasharray="3 2.5" opacity="0.6" />
            )}
            <circle cx="90" cy="44" r="2.6" fill={palette.stroke} stroke="none" />
          </>
        ) : (
          <>
            {/* 0 费调度算子 / 通用星规 */}
            <circle cx="90" cy="44" r="24" strokeDasharray="2 3.5" strokeWidth="0.8" opacity="0.5" />
            <polygon points="90,19 115,44 90,69 65,44" fill={palette.soft} stroke={palette.stroke} strokeWidth="1.1" />
            <polygon points="90,29 105,44 90,59 75,44" strokeWidth="0.8" opacity="0.65" />
            <path d="M 34 44 H 60 M 120 44 H 146" strokeWidth="0.85" opacity="0.55" />
            <circle cx="90" cy="44" r="2.6" fill={palette.stroke} stroke="none" />
          </>
        )}
      </g>

      {/* 四角微细测量角标 */}
      <g className="exp-art__grid" stroke="currentColor" strokeWidth="0.75" fill="none">
        <path d="M 8 13 V 8 H 13" />
        <path d="M 172 13 V 8 H 167" />
        <path d="M 8 75 V 80 H 13" />
        <path d="M 172 75 V 80 H 167" />
      </g>
    </svg>
  );
}

/* ------------------------------------------------------------------ *
 * 单色精密细线造物 SVG RelicIcon（适配暗夜 / 晨曦双主题，零浮夸渐变）
 * ------------------------------------------------------------------ */

export type RelicIconId = ArtifactId | ExpeditionEventId;

export function RelicIcon({
  id,
  size = 18,
  className,
}: {
  id: RelicIconId;
  size?: number;
  className?: string;
}) {
  const accent =
    id === 'cinnabar_mirror'
      ? '#d6656c'
      : id === 'entanglement_core'
        ? '#72b7c4'
        : id === 'autopsy'
          ? '#53b98e'
          : id === 'overload_lens'
            ? '#9f90c7'
            : id === 'le_chatelier_scale'
              ? '#7da6d6'
              : '#c9b07e';

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      className={className ? `exp-relic-svg ${className}` : 'exp-relic-svg'}
      aria-hidden="true"
    >
      {id === 'metronome' && (
        <g fill="none" stroke="currentColor" strokeWidth="1.45" strokeLinecap="round" strokeLinejoin="round">
          <path d="M10 25.5 L13.5 6.5 H18.5 L22 25.5 Z" />
          <line x1="7.5" y1="25.5" x2="24.5" y2="25.5" />
          <line x1="16" y1="22.5" x2="21.5" y2="10" stroke={accent} strokeWidth="1.35" />
          <circle cx="20" cy="13.5" r="1.8" fill={accent} stroke="none" />
        </g>
      )}

      {id === 'autopsy' && (
        <g fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="16" cy="16" r="10" />
          <circle cx="16" cy="16" r="5.5" strokeDasharray="2.5 2" opacity="0.6" />
          <path d="M16 4 V8 M16 24 V28 M4 16 H8 M24 16 H28" strokeWidth="1.25" />
          <path d="M11 16 H14 L15.4 12.6 L16.8 19.4 L18.2 16 H21" stroke={accent} strokeWidth="1.5" />
        </g>
      )}

      {id === 'cinnabar_mirror' && (
        <g fill="none" stroke="currentColor" strokeWidth="1.45" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="16" cy="14" r="9" />
          <circle cx="16" cy="14" r="5" stroke={accent} />
          <circle cx="16" cy="14" r="1.6" fill={accent} stroke="none" />
          <path d="M12.5 22.5 L10.5 27 H21.5 L19.5 22.5" />
        </g>
      )}

      {id === 'entanglement_core' && (
        <g fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round">
          <ellipse cx="16" cy="16" rx="11" ry="4.5" transform="rotate(-32 16 16)" />
          <ellipse cx="16" cy="16" rx="11" ry="4.5" transform="rotate(32 16 16)" />
          <ellipse cx="16" cy="16" rx="11" ry="4.5" transform="rotate(90 16 16)" opacity="0.55" />
          <circle cx="16" cy="16" r="2.6" fill={accent} stroke="none" />
        </g>
      )}

      {id === 'overload_lens' && (
        <g fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
          <polygon points="16,4.5 25.5,11 25.5,21 16,27.5 6.5,21 6.5,11" />
          <circle cx="16" cy="16" r="4.5" stroke={accent} />
          <path d="M16 4.5 V9 M16 23 V27.5 M6.5 16 H10.5 M21.5 16 H25.5" opacity="0.65" />
          <circle cx="16" cy="16" r="1.4" fill={accent} stroke="none" />
        </g>
      )}

      {id === 'le_chatelier_scale' && (
        <g fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
          <line x1="16" y1="6.5" x2="16" y2="25.5" />
          <line x1="10.5" y1="25.5" x2="21.5" y2="25.5" />
          <path d="M6.5 11.5 H25.5" />
          <path d="M8 11.5 L5.5 18 H10.5 Z" />
          <path d="M24 11.5 L21.5 18 H26.5 Z" />
          <circle cx="16" cy="8.5" r="2" fill={accent} stroke="none" />
        </g>
      )}

      {id === 'lost_fragment' && (
        <g fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
          <polygon points="16,4 24.5,11.5 20.5,26.5 9.5,22.5 6.5,11.5" />
          <path d="M16 4 L14.5 15 L24.5 11.5 M14.5 15 L20.5 26.5 M14.5 15 L6.5 11.5" opacity="0.65" />
          <circle cx="14.5" cy="15" r="2" fill={accent} stroke="none" />
        </g>
      )}

      {id === 'sisters_bench' && (
        <g fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round">
          <circle cx="12.5" cy="16" r="6.8" />
          <circle cx="19.5" cy="16" r="6.8" />
          <circle cx="16" cy="16" r="2" fill={accent} stroke="none" />
        </g>
      )}

      {id === 'silent_archive' && (
        <g fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
          <rect x="7.5" y="6.5" width="17" height="19" rx="2" />
          <line x1="11.5" y1="11.5" x2="20.5" y2="11.5" />
          <line x1="11.5" y1="16" x2="20.5" y2="16" />
          <line x1="11.5" y1="20.5" x2="16.5" y2="20.5" />
          <circle cx="21" cy="20.5" r="1.5" fill={accent} stroke="none" />
        </g>
      )}
    </svg>
  );
}
