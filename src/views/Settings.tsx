import { useRef, useState } from 'react';
import { useApp } from '../state/AppState';
import { computeCivilization } from '../engine/game';
import {
  exportJson,
  importJson,
  resetProgress,
  updateSettings,
} from '../engine/store';
import { dateKey, pct, relativeTime } from '../lib/format';
import { navigate } from '../lib/router';
import { Icon } from '../components/Icon';
import { PageHeader, Ring, Sheet } from '../components/ui';
import { CompanionBar } from '../components/CompanionBar';
import { AUDIO_CUES, AUDIO_PACKS, playAudioCue, type AudioCue, type AudioPackId } from '../engine/audio';
import type { Settings as SettingsType } from '../types';

const AUDIO_PACK_LABELS: Record<AudioPackId, string> = {
  quiet: '静默',
  tactical: '战术',
  meme: '搞怪',
  custom: '自定义',
};

const AUDIO_CUE_LABELS: Record<AudioCue, string> = {
  next_question: '切题',
  correct: '答对',
  combo_3: '三连',
  emergent_revenge: '回炉',
  error_lag: '答错',
  ult_3cost: '终推',
  cause_tagged: '归因',
  session_complete: '收尾',
  entropy_alert: '熵增',
};

function Stepper({
  label,
  hint,
  value,
  min,
  max,
  step,
  onChange,
}: {
  label: string;
  hint?: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (value: number) => void;
}) {
  return (
    <div className="obs-table-row" style={{ cursor: 'default' }}>
      <div className="obs-row-main">
        <strong style={{ fontSize: '0.88rem', color: 'var(--obs-ink)' }}>{label}</strong>
        {hint && (
          <span style={{ fontSize: '0.76rem', color: 'var(--obs-ink-3)', marginTop: '2px', display: 'block' }}>
            {hint}
          </span>
        )}
      </div>
      <div className="stepper">
        <button
          className="stepper-btn"
          aria-label={`减少${label}`}
          disabled={value <= min}
          onClick={() => onChange(Math.max(min, value - step))}
        >
          −
        </button>
        <span className="stepper-value">{value}</span>
        <button
          className="stepper-btn"
          aria-label={`增加${label}`}
          disabled={value >= max}
          onClick={() => onChange(Math.min(max, value + step))}
        >
          +
        </button>
      </div>
    </div>
  );
}

function Toggle({
  label,
  hint,
  value,
  onChange,
}: {
  label: string;
  hint?: string;
  value: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <div className="obs-table-row" style={{ cursor: 'default' }}>
      <div className="obs-row-main">
        <strong style={{ fontSize: '0.88rem', color: 'var(--obs-ink)' }}>{label}</strong>
        {hint && (
          <span style={{ fontSize: '0.76rem', color: 'var(--obs-ink-3)', marginTop: '2px', display: 'block' }}>
            {hint}
          </span>
        )}
      </div>
      <button
        className={`switch ${value ? 'is-on' : ''}`}
        role="switch"
        aria-checked={value}
        aria-label={label}
        onClick={() => onChange(!value)}
      >
        <i />
      </button>
    </div>
  );
}

function Segmented<T extends string>({
  label,
  hint,
  value,
  options,
  onChange,
}: {
  label: string;
  hint?: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
}) {
  return (
    <div className="obs-table-row" style={{ cursor: 'default', flexWrap: 'wrap', gap: '12px' }}>
      <div className="obs-row-main" style={{ flex: '1 1 auto', minWidth: 0 }}>
        <strong style={{ fontSize: '0.88rem', color: 'var(--obs-ink)' }}>{label}</strong>
        {hint && (
          <span style={{ fontSize: '0.76rem', color: 'var(--obs-ink-3)', marginTop: '2px', display: 'block' }}>
            {hint}
          </span>
        )}
      </div>
      <div className="segmented">
        {options.map((option) => (
          <button
            key={option.value}
            className={value === option.value ? 'is-on' : ''}
            onClick={() => onChange(option.value)}
          >
            {option.label}
          </button>
        ))}
      </div>
    </div>
  );
}

function SubjectMultiSelect({
  label,
  hint,
  value,
  options,
  onChange,
}: {
  label: string;
  hint?: string;
  value: string[];
  options: { value: string; label: string; color?: string }[];
  onChange: (values: string[]) => void;
}) {
  const toggle = (id: string) => {
    const exists = value.includes(id);
    if (exists) onChange(value.filter((v) => v !== id));
    else onChange([...value, id]);
  };
  return (
    <div className="obs-table-row" style={{ cursor: 'default', flexWrap: 'wrap', gap: '12px' }}>
      <div className="obs-row-main" style={{ flex: '1 1 auto', minWidth: 0 }}>
        <strong style={{ fontSize: '0.88rem', color: 'var(--obs-ink)' }}>{label}</strong>
        {hint && (
          <span style={{ fontSize: '0.76rem', color: 'var(--obs-ink-3)', marginTop: '2px', display: 'block' }}>
            {hint}
          </span>
        )}
      </div>
      <div className="segmented" style={{ flexWrap: 'wrap' }}>
        {options.map((opt) => (
          <button
            key={opt.value}
            className={value.includes(opt.value) ? 'is-on' : ''}
            style={{ ['--subject' as string]: opt.color ?? 'var(--obs-brass)' }}
            onClick={() => toggle(opt.value)}
          >
            {opt.label}
          </button>
        ))}
      </div>
    </div>
  );
}

export function Settings() {
  const {
    data,
    questions,
    kpStats,
    content,
    update,
    toast,
    startSession,
    sync,
    syncNow,
    logout: doLogout,
  } = useApp();
  const civ = computeCivilization(data, questions, kpStats);
  const [confirmReset, setConfirmReset] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const [logoutBusy, setLogoutBusy] = useState(false);
  const [logoutError, setLogoutError] = useState('');

  const account = sync.user;
  const authBusy = !sync.authChecked || logoutBusy;
  const authError = logoutError || sync.authError;

  // v0.9: 星伴工作台与声学预设
  const workspaceMode = data.settings.workspaceMode ?? 'joint';
  const audioPack = data.settings.audioPack ?? 'quiet';
  const muted = data.settings.muted === true;
  const previewSubjectId = data.settings.examSubjects?.[0] ?? content.subjects[0]?.id ?? null;

  const logout = async () => {
    setLogoutBusy(true);
    setLogoutError('');
    try {
      await doLogout();
      toast('已退出登录');
    } catch {
      setLogoutError('退出失败，请重试。');
    } finally {
      setLogoutBusy(false);
    }
  };

  const handleManualSync = async () => {
    const res = await syncNow();
    if (!res.ok) {
      toast(res.error || '同步失败');
      return;
    }
    if (res.pulled && res.pushed) {
      toast('已与云端双向合并同步');
    } else if (res.pulled) {
      toast('已拉取并合并云端最新进度');
    } else if (res.pushed) {
      toast('本地进度已同步到云端');
    } else {
      toast('已是最新，无需更新');
    }
  };

  const syncHint = (() => {
    if (sync.status === 'syncing') return '正在与云端合并同步…';
    if (sync.status === 'error') return sync.message || '同步失败，本机数据不受影响';
    if (sync.dirty) return '有本地改动，等待自动上传';
    if (sync.lastSyncedAt > 0) return `已自动同步 · ${relativeTime(sync.lastSyncedAt)}`;
    return '已开启多设备自动合并同步';
  })();

  const patch = (value: Partial<SettingsType>) => {
    update((d) => updateSettings(d, value));
  };

  const doExport = () => {
    const blob = new Blob([exportJson(data)], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `知星进度-${dateKey(Date.now())}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast('进度已导出');
  };

  const doImport = async (file: File | undefined) => {
    if (!file) return;
    try {
      const text = await file.text();
      const imported = importJson(text);
      update(() => imported);
      toast('进度已导入');
      navigate('/');
    } catch (err) {
      toast(err instanceof Error ? err.message : '导入失败');
    }
  };

  return (
    <div className="obs-view">
      <PageHeader title="我的" subtitle="文明档案与本机设置" />

      {/* Civilization panel */}
      <section className="obs-panel">
        <div style={{ padding: '22px 22px 18px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '20px' }}>
            <Ring
              value={civ.levelNeed === 0 ? 0 : civ.levelInto / civ.levelNeed}
              size={84}
              stroke={6}
              label={`Lv.${civ.level}`}
              sub={`${civ.levelInto}/${civ.levelNeed}`}
              color="var(--obs-brass)"
            />
            <div style={{ flex: 1, minWidth: 0 }}>
              <h2 style={{ margin: '0 0 4px', fontSize: '1.1rem', fontWeight: 500 }}>求知文明</h2>
              <p style={{ margin: '0 0 10px', fontSize: '0.82rem', color: 'var(--obs-ink-2)' }}>
                累计 {civ.totalAnswered} 次作答 · 正确率 {pct(civ.accuracy)}
              </p>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                <span className="badge tone-muted">
                  <Icon name="star" size={12} /> 点亮 {civ.litSystems}/{civ.totalSystems}
                </span>
                <span className="badge tone-muted">
                  <Icon name="sparkles" size={12} /> 舰队战力 {civ.fleetPower}
                </span>
                <span className="badge tone-muted">
                  <Icon name="target" size={12} /> 科技 T{civ.techTier}
                </span>
              </div>
            </div>
          </div>
        </div>
        <div className="obs-console-foot">
          <span className="obs-whisper-dot" />
          <p className="obs-whisper">
            文明等级来自学习经验；之后接入游戏系统时，这份档案会直接变成你的势力初始状态。
          </p>
        </div>
      </section>

      {/* Account & sync */}
      <section className="obs-section">
        <div className="obs-section-head">
          <div>
            <span className="obs-section-code">SYNC</span>
            <h2>账号与同步</h2>
          </div>
        </div>
        <div className="obs-panel">
          <div className="obs-table">
            <div className="obs-table-row" style={{ cursor: 'default' }}>
              <div className="obs-row-main">
                <strong style={{ fontSize: '0.88rem', color: 'var(--obs-ink)' }}>
                  {!sync.authChecked
                    ? '正在检查登录状态…'
                    : account
                    ? account.name || account.login || '已登录'
                    : '未登录'}
                </strong>
                <span style={{ fontSize: '0.76rem', color: 'var(--obs-ink-3)', marginTop: '2px', display: 'block' }}>
                  {account
                    ? '已通过 wris.me 账号登录'
                    : '登录 wris.me 账号以开启多设备云端自动同步。'}
                </span>
              </div>
              {account ? (
                <button
                  className="obs-btn obs-btn--ghost"
                  style={{ fontSize: '0.82rem', padding: '7px 14px' }}
                  disabled={authBusy}
                  onClick={() => void logout()}
                >
                  退出登录
                </button>
              ) : (
                <a
                  className={`obs-btn obs-btn--primary${authBusy ? ' is-disabled' : ''}`}
                  style={{ fontSize: '0.82rem', padding: '7px 14px', textDecoration: 'none' }}
                  href={authBusy ? undefined : '/api/auth/login'}
                  aria-disabled={authBusy}
                >
                  使用 wris.me 登录
                </a>
              )}
            </div>
            {account && (
              <div className="obs-table-row" style={{ cursor: 'default' }}>
                <div className="obs-row-main">
                  <strong style={{ fontSize: '0.88rem', color: 'var(--obs-ink)' }}>云端同步</strong>
                  <span style={{ fontSize: '0.76rem', color: 'var(--obs-ink-3)', marginTop: '2px', display: 'block' }}>
                    {syncHint}
                  </span>
                </div>
                <button
                  className="obs-btn obs-btn--ghost"
                  style={{ fontSize: '0.82rem', padding: '7px 14px' }}
                  disabled={sync.status === 'syncing'}
                  onClick={() => void handleManualSync()}
                >
                  {sync.status === 'syncing' ? '同步中…' : '立即同步'}
                </button>
              </div>
            )}
            {authError && (
              <div style={{ padding: '10px 18px' }}>
                <p
                  className="auth-note"
                  role="status"
                  style={{ margin: 0, fontSize: '0.78rem', color: 'var(--bad)' }}
                >
                  {authError}
                </p>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Learning rhythm */}
      <section className="obs-section">
        <div className="obs-section-head">
          <div>
            <span className="obs-section-code">RHYTHM</span>
            <h2>学习节奏</h2>
          </div>
        </div>
        <div className="obs-panel">
          <div className="obs-table">
            <Stepper
              label="每日新题"
              hint="没做过的题，最多安排这么多"
              value={data.settings.dailyNew}
              min={5}
              max={50}
              step={5}
              onChange={(dailyNew) => patch({ dailyNew })}
            />
            <Stepper
              label="每日复习"
              hint="到期卡片的复习上限"
              value={data.settings.dailyReview}
              min={10}
              max={120}
              step={10}
              onChange={(dailyReview) => patch({ dailyReview })}
            />
            <Toggle
              label="答题计时"
              hint="记录每题用时，影响复习评分"
              value={data.settings.showTimer}
              onChange={(showTimer) => patch({ showTimer })}
            />
            <Toggle
              label="答对自动下一题"
              hint="仅即时反馈模式，1 秒后自动继续"
              value={data.settings.autoNext}
              onChange={(autoNext) => patch({ autoNext })}
            />
            <Toggle
              label="启用选科筛选"
              hint="开启后仅在已选科目中抽题与复习"
              value={data.settings.selectedSubjects?.length ? true : false}
              onChange={(enabled) => {
                const current = data.settings.selectedSubjects ?? ['physics', 'chemistry', 'politics'];
                patch({ selectedSubjects: enabled ? current : [] });
              }}
            />
            {data.settings.selectedSubjects?.length ? (
              <SubjectMultiSelect
                label="已选科目"
                hint="多选：在双轨抽题与错题本中仅显示这些科目的题"
                value={data.settings.selectedSubjects}
                options={content.subjects.map((s) => ({ value: s.id, label: s.name, color: s.color }))}
                onChange={(vals) => patch({ selectedSubjects: vals })}
              />
            ) : null}
          </div>
        </div>
      </section>

      {/* Companion & acoustics */}
      <section className="obs-section">
        <div className="obs-section-head">
          <div>
            <span className="obs-section-code">COMPANION</span>
            <h2>星伴与声学</h2>
          </div>
        </div>
        <div className="obs-panel">
          <div className="obs-table">
            <Segmented
              label="工作台模式"
              hint="常规测算：安静低干扰，只留一个小徽章；联合观测：星伴立绘、台词与连击全程陪跑"
              value={workspaceMode}
              options={[
                { value: 'routine', label: '常规测算' },
                { value: 'joint', label: '联合观测' },
              ]}
              onChange={(workspaceMode) => patch({ workspaceMode })}
            />
            <Segmented
              label="音效包"
              hint="九槽位声学：切题 / 答对 / 三连 / 回炉 / 答错 / 终推 / 归因 / 收尾 / 熵增"
              value={audioPack}
              options={AUDIO_PACKS.map((id) => ({ value: id, label: AUDIO_PACK_LABELS[id] }))}
              onChange={(audioPack) => patch({ audioPack })}
            />
            <Toggle
              label="静音陪伴音效"
              hint="只关闭音效，星伴台词与立绘不受影响"
              value={muted}
              onChange={(muted) => patch({ muted })}
            />
            <div
              className="obs-table-row"
              style={{ cursor: 'default', flexWrap: 'wrap', gap: '12px' }}
            >
              <div className="obs-row-main" style={{ flex: '1 1 auto', minWidth: 0 }}>
                <strong style={{ fontSize: '0.88rem', color: 'var(--obs-ink)' }}>音效试听</strong>
                <span style={{ fontSize: '0.76rem', color: 'var(--obs-ink-3)', marginTop: '2px', display: 'block' }}>
                  按当前音效包逐个试听九个槽位，试听不受静音开关限制
                </span>
              </div>
              <div className="cue-chips">
                {AUDIO_CUES.map((cueId) => (
                  <button
                    key={cueId}
                    type="button"
                    className="cue-chip"
                    aria-label={`试听${AUDIO_CUE_LABELS[cueId]}音效`}
                    onClick={() => {
                      void playAudioCue(cueId, { pack: audioPack, volume: 0.7 });
                    }}
                  >
                    {AUDIO_CUE_LABELS[cueId]}
                  </button>
                ))}
              </div>
            </div>
          </div>
          <div className="companion-preview">
            <CompanionBar
              subjectId={previewSubjectId}
              activeCrewId={data.settings.activeCrewId}
              workspaceMode={workspaceMode}
              onToggleWorkspaceMode={() =>
                patch({ workspaceMode: workspaceMode === 'routine' ? 'joint' : 'routine' })
              }
              audioPack={audioPack}
              muted={muted}
              onToggleMute={() => patch({ muted: !muted })}
              mood="praise"
              streak={3}
            />
            <p className="companion-preview__hint">
              预览：刷题页顶部通讯栏的真实形态，随上面的模式与音效包即时变化。
            </p>
          </div>
        </div>
      </section>

      {/* Display */}
      <section className="obs-section">
        <div className="obs-section-head">
          <div>
            <span className="obs-section-code">DISPLAY</span>
            <h2>外观</h2>
          </div>
        </div>
        <div className="obs-panel">
          <div className="obs-table">
            <Segmented
              label="主题"
              hint="自动模式按时间切换：06:00–18:00 为白天晨曦，18:00–06:00 为夜间空夜"
              value={data.settings.theme}
              options={[
                { value: 'auto', label: '自动' },
                { value: 'light', label: '晨曦' },
                { value: 'dark', label: '空夜' },
              ]}
              onChange={(theme) => patch({ theme })}
            />
            <Segmented
              label="字号"
              value={data.settings.fontSize}
              options={[
                { value: 'sm', label: '小' },
                { value: 'md', label: '中' },
                { value: 'lg', label: '大' },
              ]}
              onChange={(fontSize) => patch({ fontSize })}
            />
          </div>
        </div>
      </section>

      {/* Tools */}
      <section className="obs-section">
        <div className="obs-section-head">
          <div>
            <span className="obs-section-code">TOOLS</span>
            <h2>学习工具</h2>
          </div>
        </div>
        <div className="obs-panel">
          <div className="obs-table">
            <button
              className="obs-table-row"
              style={{ width: '100%', textAlign: 'left', opacity: data.favorites.length === 0 ? 0.5 : 1 }}
              disabled={data.favorites.length === 0}
              onClick={() => {
                const ok = startSession('favorite', {
                  label: '收藏练习',
                  count: Math.min(10, data.favorites.length),
                  reveal: 'immediate',
                });
                if (!ok) toast('还没有收藏题目');
              }}
            >
              <div className="obs-row-main">
                <strong style={{ fontSize: '0.88rem', color: 'var(--obs-ink)' }}>收藏练习</strong>
                <span style={{ fontSize: '0.76rem', color: 'var(--obs-ink-3)', marginTop: '2px', display: 'block' }}>
                  {data.favorites.length > 0
                    ? `${data.favorites.length} 道收藏，练一组 ${Math.min(10, data.favorites.length)} 题`
                    : '在科目题库里点星标即可收藏'}
                </span>
              </div>
              <Icon name="star" style={{ color: 'var(--obs-brass)' }} />
            </button>
          </div>
        </div>
      </section>

      {/* Data management */}
      <section className="obs-section">
        <div className="obs-section-head">
          <div>
            <span className="obs-section-code">DATA</span>
            <h2>数据</h2>
          </div>
        </div>
        <div className="obs-panel">
          <div className="obs-table">
            <button className="obs-table-row" style={{ width: '100%', textAlign: 'left' }} onClick={doExport}>
              <div className="obs-row-main">
                <strong style={{ fontSize: '0.88rem', color: 'var(--obs-ink)' }}>导出进度</strong>
                <span style={{ fontSize: '0.76rem', color: 'var(--obs-ink-3)', marginTop: '2px', display: 'block' }}>
                  下载一个 JSON 备份文件
                </span>
              </div>
              <Icon name="download" style={{ color: 'var(--obs-ink-3)' }} />
            </button>
            <button
              className="obs-table-row"
              style={{ width: '100%', textAlign: 'left' }}
              onClick={() => fileRef.current?.click()}
            >
              <div className="obs-row-main">
                <strong style={{ fontSize: '0.88rem', color: 'var(--obs-ink)' }}>导入进度</strong>
                <span style={{ fontSize: '0.76rem', color: 'var(--obs-ink-3)', marginTop: '2px', display: 'block' }}>
                  会覆盖当前设备上的记录
                </span>
              </div>
              <Icon name="upload" style={{ color: 'var(--obs-ink-3)' }} />
            </button>
            <button
              className="obs-table-row"
              style={{ width: '100%', textAlign: 'left' }}
              onClick={() => setConfirmReset(true)}
            >
              <div className="obs-row-main">
                <strong style={{ fontSize: '0.88rem', color: 'var(--bad)' }}>清空学习记录</strong>
                <span style={{ fontSize: '0.76rem', color: 'var(--obs-ink-3)', marginTop: '2px', display: 'block' }}>
                  保留自定义题目与设置
                </span>
              </div>
              <Icon name="trash" style={{ color: 'var(--bad)' }} />
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="application/json,.json"
              hidden
              onChange={(e) => {
                void doImport(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
          </div>
        </div>
      </section>

      {/* About */}
      <section className="obs-section">
        <div className="obs-section-head">
          <div>
            <span className="obs-section-code">ABOUT</span>
            <h2>关于</h2>
          </div>
        </div>
        <div className="obs-panel">
          <div className="obs-table">
            <div className="obs-table-row" style={{ cursor: 'default' }}>
              <div className="obs-row-main">
                <strong style={{ fontSize: '0.88rem', color: 'var(--obs-ink)' }}>题库内容</strong>
                <span style={{ fontSize: '0.76rem', color: 'var(--obs-ink-3)', marginTop: '2px', display: 'block' }}>
                  {content.subjects.length} 个科目 · {content.kps.length} 个知识点 · {questions.length} 道题
                </span>
              </div>
              <span style={{ fontSize: '0.76rem', color: 'var(--obs-ink-3)' }}>内置</span>
            </div>
            <div className="obs-table-row" style={{ cursor: 'default' }}>
              <div className="obs-row-main">
                <strong style={{ fontSize: '0.88rem', color: 'var(--obs-ink)' }}>内容校对</strong>
                <span style={{ fontSize: '0.76rem', color: 'var(--obs-ink-3)', marginTop: '2px', display: 'block' }}>
                  知识体系为 AI 辅助整理，请以教材与课标为准；真题来源待逐步补齐。
                </span>
              </div>
            </div>
            <div className="obs-table-row" style={{ cursor: 'default' }}>
              <div className="obs-row-main">
                <strong style={{ fontSize: '0.88rem', color: 'var(--obs-ink)' }}>游戏系统</strong>
                <span style={{ fontSize: '0.76rem', color: 'var(--obs-ink-3)', marginTop: '2px', display: 'block' }}>
                  尚未接入；学习数据与文明档案已按接口预留
                </span>
              </div>
              <span className="badge tone-muted">施工中</span>
            </div>
            <div className="obs-table-row" style={{ cursor: 'default' }}>
              <div className="obs-row-main">
                <strong style={{ fontSize: '0.88rem', color: 'var(--obs-ink)' }}>知星</strong>
                <span style={{ fontSize: '0.76rem', color: 'var(--obs-ink-3)', marginTop: '2px', display: 'block' }}>
                  离线优先 · wris.me 账号登录 · 学习进度与真题记录云端同步
                </span>
              </div>
              <span style={{ fontSize: '0.76rem', color: 'var(--obs-ink-3)' }}>v0.8</span>
            </div>
          </div>
        </div>
      </section>

      <div className="obs-console-foot" style={{ marginTop: '8px' }}>
        <span className="obs-whisper-dot" />
        <p className="obs-whisper">
          把不会的题做对两次，它就会从错题本毕业；让薄弱的知识点亮起来，星图会记住你走过的路。
        </p>
      </div>

      <Sheet
        open={confirmReset}
        onClose={() => setConfirmReset(false)}
        title="清空学习记录？"
        footer={
          <div className="sheet-actions">
            <button className="obs-btn obs-btn--ghost" onClick={() => setConfirmReset(false)}>
              取消
            </button>
            <button
              className="btn btn--danger"
              onClick={() => {
                update(resetProgress);
                setConfirmReset(false);
                toast('学习记录已清空');
                navigate('/');
              }}
            >
              确认清空
            </button>
          </div>
        }
      >
        <p className="sheet-text">
          这会删除所有复习卡片、作答记录、错题本和统计数据，且无法恢复。自定义题目和设置会保留。
        </p>
        <p className="sheet-text quiet">建议先导出进度备份。</p>
      </Sheet>
    </div>
  );
}
