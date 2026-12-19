import { useEffect, useMemo, useRef, useState } from 'react';
import { Icon } from '../components/Icon';
import { Markdown } from '../components/Markdown';
import { Sheet } from '../components/ui';
import { navigate } from '../lib/router';
import { assetUrl, getPaper, paperQuestions } from '../papers';
import {
  CHOICE_EXAM_MINUTES,
  formatRemaining,
  gradePaperExam,
  loadPaperExam,
  makePaperExam,
  normalizeMultiAnswer,
  objectiveQuestions,
  remainingMs,
  savePaperExam,
  type PaperExamSession,
} from '../papers/exam';
import { applyPaperSession } from '../papers/sync';
import { useApp } from '../state/AppState';
import { PaperImage } from './PaperPreview';

const OPTION_KEYS = ['A', 'B', 'C', 'D'] as const;
const TYPE_LABEL: Record<string, string> = {
  single: '单选',
  multi: '多选',
  fill: '填空',
  short: '综合',
};

export function PaperExam({ paperId }: { paperId: string }) {
  const { data, update, toast } = useApp();
  const dataRef = useRef(data);
  dataRef.current = data;

  const paper = getPaper(paperId);
  const questions = useMemo(
    () => (paper ? objectiveQuestions(paperQuestions(paper)) : []),
    [paper],
  );

  const [session, setSession] = useState<PaperExamSession | null>(null);
  const [loading, setLoading] = useState(true);
  const [index, setIndex] = useState(0);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [remaining, setRemaining] = useState(0);
  const [finishing, setFinishing] = useState(false);

  const sessionRef = useRef<PaperExamSession | null>(null);
  const finishingRef = useRef(false);
  sessionRef.current = session;

  // 单题真实耗时：仅在题目可见且没有弹层/交卷确认时累计；切题、交卷时落账。
  const timingsRef = useRef<Record<string, number>>({});
  const activeRef = useRef<{ id: string; since: number } | null>(null);

  const flushActive = () => {
    const active = activeRef.current;
    if (!active) return;
    const now = Date.now();
    const delta = Math.max(0, now - active.since);
    activeRef.current = { id: active.id, since: now };
    if (delta <= 0) return;
    timingsRef.current = {
      ...timingsRef.current,
      [active.id]: (timingsRef.current[active.id] ?? 0) + delta,
    };
  };

  useEffect(() => {
    if (!paper) {
      setLoading(false);
      return;
    }
    let alive = true;
    void (async () => {
      const stored = await loadPaperExam(paper.id);
      if (!alive) return;
      if (stored && stored.status === 'submitted') {
        navigate(`/paper/${paper.id}/result`, true);
        return;
      }
      if (stored && stored.endsAt > Date.now()) {
        timingsRef.current = { ...(stored.questionTimingsMs ?? {}) };
        setSession(stored);
        setRemaining(remainingMs(stored));
        setLoading(false);
        return;
      }
      if (stored) {
        const graded = gradePaperExam(stored, questions, paper.choiceAnswerKey);
        await savePaperExam(graded);
        if (!alive) return;
        navigate(`/paper/${paper.id}/result`, true);
        return;
      }
      const fresh = makePaperExam(paper, questions, paper.durationMinutes || CHOICE_EXAM_MINUTES);
      await savePaperExam(fresh);
      if (!alive) return;
      timingsRef.current = {};
      setSession(fresh);
      setRemaining(remainingMs(fresh));
      setLoading(false);
    })();
    return () => {
      alive = false;
    };
  }, [paper, questions]);

  useEffect(() => {
    if (session?.status === 'doing') void savePaperExam(session);
  }, [session]);

  const current = questions[index];

  // 单题计时：题目可见且无弹层时开始计；切题 / 弹层 / 交卷 / 卸载时结算到 timingsRef 并同步 session。
  useEffect(() => {
    if (!session || session.status !== 'doing' || !current) return;
    if (sheetOpen || confirmOpen) return;
    const id = current.id;
    activeRef.current = { id, since: Date.now() };
    return () => {
      const active = activeRef.current;
      if (!active || active.id !== id) return;
      activeRef.current = null;
      const delta = Math.max(0, Date.now() - active.since);
      if (delta <= 0) return;
      timingsRef.current = {
        ...timingsRef.current,
        [id]: (timingsRef.current[id] ?? 0) + delta,
      };
      setSession((value) =>
        value ? { ...value, questionTimingsMs: { ...timingsRef.current } } : value,
      );
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current?.id, session?.status, sheetOpen, confirmOpen]);

  const finish = async () => {
    const currentSession = sessionRef.current;
    if (!currentSession || currentSession.status !== 'doing' || finishingRef.current) return;
    finishingRef.current = true;
    setFinishing(true);
    flushActive();
    const timed: PaperExamSession = {
      ...currentSession,
      questionTimingsMs: { ...timingsRef.current },
    };
    const graded = gradePaperExam(timed, questions, paper?.choiceAnswerKey);
    if (paper) {
      const { data: synced, summary } = applyPaperSession(dataRef.current, paper, graded);
      graded.applied = true;
      update(() => synced);
      if (summary.recorded > 0) {
        toast(`已计入学习记录：${summary.recorded} 题，答对 ${summary.correct} 题`);
      }
    }
    await savePaperExam(graded);
    if (paper) navigate(`/paper/${paper.id}/result`, true);
  };

  useEffect(() => {
    if (!session || session.status !== 'doing') return;
    const tick = () => {
      const left = remainingMs(session);
      setRemaining(left);
      if (left <= 0) void finish();
    };
    tick();
    const timer = window.setInterval(tick, 500);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session?.id, session?.endsAt, session?.status]);

  const setAnswer = (value: string) => {
    if (!current || session?.status !== 'doing') return;
    setSession((value2) =>
      value2
        ? { ...value2, answers: { ...value2.answers, [current.id]: value } }
        : value2,
    );
  };

  const select = (key: string) => {
    if (!current) return;
    if (current.type === 'multi') {
      const prev = normalizeMultiAnswer(sessionRef.current?.answers[current.id] ?? '');
      const next = prev.includes(key) ? prev.replace(key, '') : normalizeMultiAnswer(prev + key);
      setAnswer(next);
      return;
    }
    setAnswer(key);
  };

  const go = (delta: number) => {
    if (!questions.length) return;
    if (delta > 0 && index === questions.length - 1) {
      setConfirmOpen(true);
      return;
    }
    setIndex((value) => Math.max(0, Math.min(questions.length - 1, value + delta)));
  };

  useEffect(() => {
    if (!session || session.status !== 'doing' || confirmOpen || sheetOpen) return;
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.tagName === 'INPUT' || target?.tagName === 'TEXTAREA') return;
      const question = questions[index];
      const objectiveChoice = question && (question.type === 'single' || question.type === 'multi');
      if (event.key === 'ArrowLeft') {
        event.preventDefault();
        go(-1);
      } else if (event.key === 'ArrowRight') {
        event.preventDefault();
        go(1);
      } else if (objectiveChoice && /^[1-4]$/.test(event.key)) {
        event.preventDefault();
        select(OPTION_KEYS[Number(event.key) - 1]);
      } else if (objectiveChoice && /^[a-dA-D]$/.test(event.key)) {
        event.preventDefault();
        select(event.key.toUpperCase());
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session?.status, index, confirmOpen, sheetOpen, questions.length]);

  if (!paper) {
    return (
      <div className="obs-view exam-view">
        <div className="obs-topbar">
          <div>
            <span className="obs-kicker">
              <Icon name="target" size={13} />
              <span>真题模拟</span>
            </span>
            <h1 className="obs-page-h1">没有找到这套卷子</h1>
          </div>
        </div>
        <section className="obs-panel" style={{ textAlign: 'center', padding: '48px 24px' }}>
          <p style={{ color: 'var(--obs-ink-2)', marginBottom: 20 }}>这套卷子可能还未入库。</p>
          <button className="obs-btn obs-btn--primary" onClick={() => navigate('/subjects')}>
            返回科目
          </button>
        </section>
      </div>
    );
  }

  if (loading || !session || !current) {
    return (
      <div className="obs-view exam-view exam-loading">
        <div className="splash-mark" />
        <p>正在准备答题卡…</p>
      </div>
    );
  }

  const answeredCount = Object.values(session.answers).filter(
    (value) => typeof value === 'string' && value.trim() !== '',
  ).length;
  const selected = session.answers[current.id] ?? '';
  const selectedLetters = current.type === 'multi' ? normalizeMultiAnswer(selected) : selected;
  const optionText = (key: string) =>
    current.options?.find((option) => option.key === key)?.text ?? '';
  const isChoiceQuestion = current.type === 'single' || current.type === 'multi';

  return (
    <div className="obs-view exam-view">
      {/* 顶部考试栏 */}
      <header className="obs-topbar exam-top">
        <button
          type="button"
          className="obs-icon-btn exam-back"
          onClick={() => navigate(`/paper/${paper.id}`)}
          aria-label="返回试卷预览"
        >
          <Icon name="arrow-left" size={18} />
        </button>
        <div className="exam-title">
          <strong>真题模拟</strong>
          <span>{paper.shortTitle} · {questions.length} 题 · 满分 {session.maxScore ?? 42}</span>
        </div>
        <div className={`exam-clock ${remaining < 5 * 60_000 ? 'is-warn' : ''}`}>
          <Icon name="timer" size={15} />
          {formatRemaining(remaining)}
        </div>
        <button
          type="button"
          className="obs-btn obs-btn--primary exam-submit"
          onClick={() => setConfirmOpen(true)}
          style={{ fontSize: '0.82rem', padding: '6px 14px' }}
        >
          交卷
        </button>
      </header>

      <main className="exam-main">
        <div className="exam-q-head">
          <span className="exam-q-no">第 {current.number} 题</span>
          <span className="exam-q-meta">
            {current.section} · {TYPE_LABEL[current.type] ?? '单选'} · {current.score} 分
          </span>
          <span className="exam-progress">{index + 1} / {questions.length}</span>
        </div>

        {current.stemText ? (
          <div className="paper-text paper-text--stem exam-text-stem">
            <Markdown source={current.stemText} />
          </div>
        ) : current.stemImage ? (
          <PaperImage src={assetUrl(current.stemImage)} alt={`第 ${current.number} 题题干`} />
        ) : null}

        {isChoiceQuestion ? (
          <div
            className={`exam-options ${current.options?.length ? 'exam-options--text' : ''}`}
            role="group"
            aria-label={current.type === 'multi' ? '选择答案（多选）' : '选择答案'}
          >
            {OPTION_KEYS.map((key) => {
              const text = optionText(key);
              const isSelected = current.type === 'multi'
                ? selectedLetters.includes(key)
                : selected === key;
              return (
                <button
                  key={key}
                  type="button"
                  className={`exam-option ${isSelected ? 'is-selected' : ''} ${text ? 'exam-option--text' : ''}`}
                  onClick={() => select(key)}
                  aria-pressed={isSelected}
                >
                  <span>{key}</span>
                  <em>{text ? <Markdown inline source={text} /> : `选项 ${key}`}</em>
                </button>
              );
            })}
          </div>
        ) : current.type === 'fill' ? (
          <div className="exam-fill">
            <textarea
              className="exam-fill-input"
              rows={2}
              value={selected}
              onChange={(event) => setAnswer(event.target.value)}
              placeholder="在此填写答案（数字 / 表达式 / 文本）"
              aria-label={`第 ${current.number} 题作答`}
            />
            <p className="exam-hint">填空题按规范化文本比对自动判分，数字或公式写法均可。</p>
          </div>
        ) : null}

        {current.type === 'multi' && (
          <p className="exam-hint">多选题：选出全部正确选项；全对得满分，漏选得一半分，错选不得分。</p>
        )}

        <div className="exam-actions">
          <button
            type="button"
            className="obs-btn obs-btn--ghost"
            disabled={index === 0}
            onClick={() => go(-1)}
          >
            <Icon name="arrow-left" size={14} /> 上一题
          </button>
          <button
            type="button"
            className="obs-btn obs-btn--ghost exam-sheet-btn"
            onClick={() => setSheetOpen(true)}
          >
            <Icon name="grid" size={14} /> 答题卡 {answeredCount}/{questions.length}
          </button>
          <button
            type="button"
            className="obs-btn obs-btn--primary"
            onClick={() => go(1)}
          >
            {index === questions.length - 1 ? '交卷' : '下一题'}
            <Icon name="chevron-right" size={14} />
          </button>
        </div>
      </main>

      <Sheet open={sheetOpen} onClose={() => setSheetOpen(false)} title="答题卡">
        <div className="exam-sheet-grid">
          {questions.map((question, questionIndex) => (
            <button
              key={question.id}
              type="button"
              className={`exam-sheet-cell ${session.answers[question.id] ? 'is-answered' : ''} ${questionIndex === index ? 'is-current' : ''}`}
              onClick={() => {
                setIndex(questionIndex);
                setSheetOpen(false);
              }}
            >
              {question.number}
            </button>
          ))}
        </div>
        <div className="exam-sheet-legend">
          <span><i className="is-answered" /> 已答</span>
          <span><i /> 未答</span>
          <span><i className="is-current" /> 当前题</span>
        </div>
      </Sheet>

      <Sheet
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        title="确认交卷"
        footer={
          <div className="exam-confirm-actions">
            <button
              type="button"
              className="obs-btn obs-btn--ghost"
              onClick={() => setConfirmOpen(false)}
            >
              继续答题
            </button>
            <button
              type="button"
              className="obs-btn obs-btn--primary"
              disabled={finishing}
              onClick={() => void finish()}
            >
              {finishing ? '正在交卷…' : '确认交卷'}
            </button>
          </div>
        }
      >
        <p className="exam-confirm-text">
          还有 <strong>{questions.length - answeredCount}</strong> 题未作答。交卷后将立即判分，不能修改答案。
        </p>
      </Sheet>
    </div>
  );
}
