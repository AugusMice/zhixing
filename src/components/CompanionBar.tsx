import { useEffect, useMemo, useRef, useState } from 'react';
import { CREW, crewAsset, crewForSubject, type CrewMember, type PoseKey } from '../data/crew';
import type { AudioPackId } from '../engine/audio';
import '../styles-companion.css';

export type WorkspaceMode = 'routine' | 'joint';
export type CompanionMood = 'focus' | 'praise' | 'guide' | 'ult' | 'revenge' | 'idle';

export interface CompanionBarProps {
  subjectId?: string | null;
  /** Optional current roster selection used when no subject-specific seat is selected. */
  activeCrewId?: string | null;
  workspaceMode?: WorkspaceMode;
  onToggleWorkspaceMode?: () => void;
  audioPack?: AudioPackId;
  muted?: boolean;
  onToggleMute?: () => void;
  mood?: CompanionMood;
  streak?: number;
  isRevenge?: boolean;
  customLine?: string;
  answering?: boolean;
}

const PACK_LABELS: Record<AudioPackId, string> = {
  quiet: '静谧',
  tactical: '仪表',
  tactile: '手感',
  meme_cn: '中文梗',
  meme_global: '外网梗',
  meme: '中文梗',
  custom: '自定义',
};

const POSE_FOR_MOOD: Record<CompanionMood, PoseKey> = {
  focus: 'pose_focus', praise: 'pose_praise', guide: 'pose_guide',
  ult: 'pose_ult', revenge: 'pose_ult', idle: 'base',
};

function lineForMood(member: CrewMember, mood: CompanionMood): string {
  if (mood === 'praise' || mood === 'ult' || mood === 'revenge') return member.praiseLines[0] ?? member.idleLines[0];
  if (mood === 'guide') return member.guideLines[0] ?? member.idleLines[0];
  if (mood === 'focus') return member.clickLines[0] ?? member.idleLines[0];
  return member.idleLines[0];
}

/** Character companion dock with quiet routine and expressive joint-observation states. */
export function CompanionBar({
  subjectId,
  activeCrewId,
  workspaceMode = 'routine',
  onToggleWorkspaceMode,
  audioPack = 'quiet',
  muted = false,
  onToggleMute,
  mood = 'idle',
  streak = 0,
  isRevenge = false,
  customLine,
  answering = false,
}: CompanionBarProps) {
  const [localMode, setLocalMode] = useState<WorkspaceMode>(workspaceMode);
  const isControlled = typeof onToggleWorkspaceMode === 'function';
  const mode = isControlled ? workspaceMode : localMode;
  const member = useMemo<CrewMember>(() => {
    const bySubject = subjectId ? crewForSubject(subjectId) : null;
    const selected = activeCrewId ? CREW.find((candidate) => candidate.id === activeCrewId) : null;
    return bySubject ?? selected ?? CREW[0];
  }, [subjectId, activeCrewId]);
  const line = customLine ?? lineForMood(member, mood);
  const compact = answering;
  const showStreak = mode === 'joint' && streak >= 3;
  const showRevenge = mode === 'joint' && (isRevenge || mood === 'revenge');
  const portraitSrc = crewAsset(member, POSE_FOR_MOOD[mood]);
  const portraitRef = useRef<HTMLImageElement | null>(null);
  const [portraitState, setPortraitState] = useState<'loading' | 'loaded' | 'error'>('loading');

  useEffect(() => {
    const img = portraitRef.current;
    if (img && img.complete) {
      setPortraitState(img.naturalWidth > 0 ? 'loaded' : 'error');
    } else {
      setPortraitState('loading');
    }
  }, [portraitSrc, mode, compact]);

  const toggleMode = () => {
    if (isControlled) {
      onToggleWorkspaceMode();
    } else {
      setLocalMode((prev) => (prev === 'routine' ? 'joint' : 'routine'));
    }
  };

  return (
    <aside
      className={`companion-bar companion-bar--${mode}${compact ? ' companion-bar--compact' : ''}${showStreak ? ' companion-bar--streak' : ''}${showRevenge ? ' companion-bar--revenge' : ''}`}
      style={{ '--crew-color': member.color } as React.CSSProperties}
      aria-label="角色陪伴栏"
      data-audio-pack={audioPack}
    >
      <div className={`companion-bar__avatar-wrap${mode === 'joint' && !compact && portraitState === 'loading' ? ' is-loading' : ''}`}>
        {mode === 'joint' && !compact && portraitState !== 'error' ? (
          <>
            {portraitState === 'loading' && (
              <span className="companion-bar__avatar-skeleton" aria-hidden="true">
                <span className="companion-bar__avatar-spin" />
              </span>
            )}
            <img
              ref={portraitRef}
              className={`companion-bar__portrait${portraitState === 'loaded' ? ' is-loaded' : ''}`}
              src={portraitSrc}
              alt={`${member.name}陪伴中`}
              draggable={false}
              onLoad={() => setPortraitState('loaded')}
              onError={() => setPortraitState('error')}
            />
          </>
        ) : (
          <span className="companion-bar__badge" style={{ '--crew-color': member.color } as React.CSSProperties} aria-hidden="true">{member.code.slice(-2)}</span>
        )}
      </div>

      <div className="companion-bar__identity">
        <strong>
          {member.name}
          <span className="companion-bar__title">
            {' '}· {mode === 'routine' ? '简洁模式' : '陪伴模式'} · {muted ? '已静音' : (PACK_LABELS[audioPack] ?? audioPack)}
          </span>
        </strong>
        {mode === 'joint' && !compact && <span className="companion-bar__trait">{member.title}</span>}
      </div>

      {!compact && mode === 'joint' && (
        <div className="companion-bar__line" aria-live="polite">
          <span>{line}</span>
          {showRevenge && <b className="companion-bar__revenge-tag">错题攻克</b>}
          {showStreak && <b className="companion-bar__streak-tag">连击 ×{streak}</b>}
        </div>
      )}

      {compact && <span className="companion-bar__compact-line">{mode === 'joint' ? line : '专注答题中'}</span>}

      <div className="companion-bar__actions">
        {showStreak && <span className="companion-bar__streak-dot" aria-label={`${streak} 连击`} />}
        <button type="button" className="companion-bar__icon-button" onClick={onToggleMute} aria-pressed={muted} aria-label={muted ? '开启答题音效' : '静音答题音效'} title={`${PACK_LABELS[audioPack] ?? audioPack} · ${muted ? '已静音' : '音效开启'}`}>
          {muted ? (
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M11 5L6.5 9H3v6h3l5 4V5z" />
              <line x1="22" y1="9" x2="16" y2="15" />
              <line x1="16" y1="9" x2="22" y2="15" />
            </svg>
          ) : (
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M11 5L6.5 9H3v6h3l5 4V5z" />
              <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
              <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
            </svg>
          )}
        </button>
        <button type="button" className="companion-bar__mode-button" onClick={toggleMode} aria-label={mode === 'routine' ? '切换到陪伴模式' : '切换为简洁模式'}>
          {mode === 'routine' ? '陪伴模式' : '简洁模式'}
        </button>
      </div>
    </aside>
  );
}
