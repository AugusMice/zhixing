import { useMemo, useState } from 'react';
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
  const [localMode, setLocalMode] = useState(workspaceMode);
  const mode = workspaceMode === 'routine' && localMode === 'joint' ? localMode : workspaceMode;
  const member = useMemo<CrewMember>(() => {
    const bySubject = subjectId ? crewForSubject(subjectId) : null;
    const selected = activeCrewId ? CREW.find((candidate) => candidate.id === activeCrewId) : null;
    return bySubject ?? selected ?? CREW[0];
  }, [subjectId, activeCrewId]);
  const line = customLine ?? lineForMood(member, mood);
  const compact = answering;

  const toggleMode = () => {
    setLocalMode(mode === 'routine' ? 'joint' : 'routine');
    onToggleWorkspaceMode?.();
  };

  return (
    <aside
      className={`companion-bar companion-bar--${mode}${compact ? ' companion-bar--compact' : ''}${streak >= 3 ? ' companion-bar--streak' : ''}${isRevenge || mood === 'revenge' ? ' companion-bar--revenge' : ''}`}
      aria-label="星伴通讯栏"
      data-audio-pack={audioPack}
    >
      <div className="companion-bar__avatar-wrap">
        {mode === 'joint' && !compact ? (
          <img className="companion-bar__portrait" src={crewAsset(member, POSE_FOR_MOOD[mood])} alt={`${member.name}陪伴中`} />
        ) : (
          <span className="companion-bar__badge" style={{ '--crew-color': member.color } as React.CSSProperties} aria-hidden="true">{member.code.slice(-2)}</span>
        )}
      </div>

      <div className="companion-bar__identity">
        <strong>{member.name}<span className="companion-bar__title"> · {mode === 'routine' ? '常务测算' : '联合观测'} · {PACK_LABELS[audioPack] ?? audioPack}</span></strong>
        {mode === 'joint' && !compact && <span className="companion-bar__trait">{member.title}</span>}
      </div>

      {!compact && mode === 'joint' && (
        <div className="companion-bar__line" aria-live="polite">
          <span>{line}</span>
          {(isRevenge || mood === 'revenge') && <b className="companion-bar__revenge-tag">正向涌现</b>}
          {streak >= 3 && <b className="companion-bar__streak-tag">连击 ×{streak}</b>}
        </div>
      )}

      {compact && <span className="companion-bar__compact-line">{mode === 'joint' ? line : '专注测算中'}</span>}

      <div className="companion-bar__actions">
        {streak >= 3 && <span className="companion-bar__streak-dot" aria-label={`${streak} 连击`} />}
        <button type="button" className="companion-bar__icon-button" onClick={onToggleMute} aria-pressed={muted} aria-label={muted ? '开启陪伴音效' : '静音陪伴音效'} title={`${PACK_LABELS[audioPack] ?? audioPack} · ${muted ? '已静音' : '音效开启'}`}>
          {muted ? '静' : '♫'}
        </button>
        <button type="button" className="companion-bar__mode-button" onClick={toggleMode} aria-label={mode === 'routine' ? '切换到联合观测' : '切回常务测算'}>
          {mode === 'routine' ? '联合观测' : '常务测算'}
        </button>
      </div>
    </aside>
  );
}
