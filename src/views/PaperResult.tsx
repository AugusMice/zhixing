import { useEffect, useMemo, useRef, useState } from 'react';
import { Icon } from '../components/Icon';
import { KpDeltaBadges } from '../components/KpDeltaBadges';
import { Markdown } from '../components/Markdown';
import { Ring, Sheet } from '../components/ui';
import { computeSessionKpDeltas } from '../engine/mastery';
import { sampleDrillQueue } from '../engine/questionPool';
import { navigate } from '../lib/router';
import {
  assetUrl,
  getPaper,
  paperQuestions,
  type Paper,
  type PaperQuestion,
} from '../papers';
import {
  clearPaperExam,
  gradeObjectiveQuestion,
  loadPaperExam,
  normalizeMultiAnswer,
  objectiveQuestions,
  savePaperExam,
  type AiGradingResult,
  type PaperExamSession,
} from '../papers/exam';
import { applyPaperQuestion, applyPaperSession, buildShortResult, resolveQuestionElapsed } from '../papers/sync';
import { addPaperReport } from '../papers/reports';
import { useApp } from '../state/AppState';
import { PaperImage } from './PaperPreview';

const TYPE_LABEL: Record<string, string> = {
  single: '单选',
  multi: '多选',
  fill: '填空',
  short: '综合',
};

function formatElapsed(ms?: number): string {
  if (typeof ms !== 'number' || !Number.isFinite(ms) || ms <= 0) return '—';
  const total = Math.round(ms / 1000);
  if (total < 60) return `${total} 秒`;
  return `${Math.floor(total / 60)} 分 ${total % 60} 秒`;
}

function fallbackElapsed(question: PaperQuestion): number {
  return Math.min(6 * 60_000, Math.max(60_000, question.score * 60_000));
}

function ResultRow({
  paper,
  question,
  picked,
  elapsedMs,
}: {
  paper: Paper;
  question: PaperQuestion;
  picked?: string;
  elapsedMs?: number;
}) {
  const [stemOpen, setStemOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [message, setMessage] = useState('');
  const [sent, setSent] = useState(false);
  const [sending, setSending] = useState(false);
  const grade = gradeObjectiveQuestion(question, picked, paper.choiceAnswerKey);
  const official = grade.correctAnswer;
  const answered = typeof picked === 'string' && picked.trim() !== '';
  const pickedDisplay = !answered
    ? ''
    : question.type === 'multi'
      ? normalizeMultiAnswer(picked)
      : picked;
  const correct = grade.correct;
  const partial = grade.partial;
  const badgeText = correct ? '正确' : partial ? '部分正确' : answered ? '错误' : '未答';
  const answerMismatch = Boolean(
    question.type === 'single' && question.answer && official && question.answer !== official,
  );

  const submitReport = async () => {
    if (!message.trim() || sending) return;
    setSending(true);
    await addPaperReport({
      paperId: paper.id,
      questionId: question.id,
      number: question.number,
      message: message.trim(),
    });
    setSending(false);
    setSent(true);
  };

  return (
    <article className={`exam-result-row ${correct ? 'is-correct' : partial ? 'is-partial' : 'is-wrong'}`}>
      <div className="exam-result-row-main">
        <span className="exam-result-no">{question.number}</span>
        <button type="button" className="exam-report-trigger" onClick={() => setReportOpen(true)}>
          报错
        </button>
        <div className="exam-result-q">
          <strong>第 {question.number} 题 · {TYPE_LABEL[question.type] ?? '单选'} · {question.score} 分</strong>
          <span>
            你的答案：{pickedDisplay || '未作答'} · 正确答案：{official || '—'}
            {partial ? '（漏选，得一半分）' : ''}
          </span>
          <span className="exam-result-sub">
            得分 {grade.score}/{grade.maxScore} · 用时 {formatElapsed(elapsedMs)}
          </span>
        </div>
        <span className={`exam-result-badge ${correct ? 'is-correct' : partial ? 'is-partial' : 'is-wrong'}`}>
          {badgeText}
        </span>
      </div>

      <div className="exam-result-tools">
        <details className="exam-result-detail">
          <summary>看答案解析</summary>
          {question.analysisText ? (
            <div className="paper-text paper-text--analysis exam-result-text">
              <Markdown source={question.analysisText} />
            </div>
          ) : question.analysisImage ? (
            <PaperImage
              src={assetUrl(question.analysisImage)}
              alt={`第 ${question.number} 题解析`}
            />
          ) : null}
        </details>
        <button type="button" className="exam-result-link" onClick={() => setStemOpen(true)}>
          <Icon name="book" size={13} /> 看原题
        </button>
      </div>

      <Sheet open={stemOpen} onClose={() => setStemOpen(false)} title={`第 ${question.number} 题 · 原题`}>
        {question.stemText ? (
          <div className="paper-text paper-text--stem exam-result-text">
            <Markdown source={question.stemText} />
          </div>
        ) : question.stemImage ? (
          <PaperImage src={assetUrl(question.stemImage)} alt={`第 ${question.number} 题题干`} />
        ) : null}
      </Sheet>

      <Sheet
        open={reportOpen}
        onClose={() => setReportOpen(false)}
        title={`报告第 ${question.number} 题`}
        footer={
          sent ? (
            <button type="button" className="obs-btn obs-btn--primary" style={{ width: '100%' }} onClick={() => setReportOpen(false)}>
              知道了
            </button>
          ) : (
            <button
              type="button"
              className="obs-btn obs-btn--primary"
              style={{ width: '100%' }}
              disabled={!message.trim() || sending}
              onClick={() => void submitReport()}
            >
              {sending ? '正在提交…' : '提交问题'}
            </button>
          )
        }
      >
        {sent ? (
          <div className="exam-report-done">
            <p>已记录这道题的问题，会进入本地复核队列。</p>
            <p className="exam-report-note">
              当前判分以官方答案表为准{answerMismatch ? '；检测到题库答案与答案表不一致，已标记。' : '。'}
            </p>
          </div>
        ) : (
          <>
            <p className="exam-report-hint">
              答案或解析哪里有问题？写清楚你的判断，提交后会记录在本地。
            </p>
            {answerMismatch && (
              <p className="exam-report-warn">
                自动核对：题库答案 {question.answer}，官方答案表 {official}。
              </p>
            )}
            <textarea
              className="exam-report-input"
              value={message}
              onChange={(event) => setMessage(event.target.value)}
              placeholder="例如：这题选错误项，D 才是错误项，题库答案标成了 B。"
              rows={5}
            />
          </>
        )}
      </Sheet>
    </article>
  );
}

function SelfGradeCard({
  paper,
  question,
  savedScore,
  elapsedMs,
  onSave,
}: {
  paper: Paper;
  question: PaperQuestion;
  savedScore?: number;
  elapsedMs?: number;
  onSave: (score: number, missedRubricTexts?: string[]) => void;
}) {
  const [score, setScore] = useState(savedScore ?? Math.round(question.score * 0.5));
  const [checkedPoints, setCheckedPoints] = useState<string[]>([]);
  const [answerOpen, setAnswerOpen] = useState(false);
  const [stemOpen, setStemOpen] = useState(false);
  const saved = typeof savedScore === 'number';
  const rubricPoints = question.rubricPoints ?? [];

  const togglePoint = (pointId: string, pointScore: number) => {
    setCheckedPoints((current) => {
      const next = current.includes(pointId)
        ? current.filter((id) => id !== pointId)
        : [...current, pointId];
      const total = rubricPoints
        .filter((point) => next.includes(point.id))
        .reduce((sum, point) => sum + point.score, 0);
      setScore(Math.max(0, Math.min(question.score, total)));
      return next;
    });
  };

  const handleSave = () => {
    const missed = rubricPoints
      .filter((point) => !checkedPoints.includes(point.id))
      .map((point) => point.text);
    onSave(score, rubricPoints.length > 0 && missed.length > 0 ? missed : undefined);
  };

  return (
    <article className="self-grade-card">
      <header className="self-grade-head">
        <span className="exam-result-no">{question.number}</span>
        <div className="self-grade-title">
          <strong>第 {question.number} 题 · {question.score} 分</strong>
          <span>
            {saved ? `已记入 ${savedScore} 分` : '对照答案，给自己打分'}
            {' · '}用时 {formatElapsed(elapsedMs)}
          </span>
        </div>
        <button type="button" className="exam-result-link" onClick={() => setStemOpen(true)}>
          <Icon name="book" size={13} /> 原题
        </button>
        <button type="button" className="exam-result-link" onClick={() => setAnswerOpen(true)}>
          答案
        </button>
      </header>

      {rubricPoints.length > 0 && (
        <div className="self-grade-rubric" aria-label={`第 ${question.number} 题采分点`}>
          <span className="self-grade-rubric-label">采分点（勾选即得分）</span>
          <div className="self-grade-rubric-list">
            {rubricPoints.map((point) => {
              const checked = checkedPoints.includes(point.id);
              return (
                <label key={point.id} className={`self-grade-rubric-item${checked ? ' is-checked' : ''}`}>
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => togglePoint(point.id, point.score)}
                  />
                  <span>{point.text}</span>
                  <em>{point.score} 分</em>
                </label>
              );
            })}
          </div>
        </div>
      )}

      <div className="self-grade-body">
        <input
          className="self-grade-range"
          type="range"
          min={0}
          max={question.score}
          step={1}
          value={score}
          onChange={(event) => setScore(Number(event.target.value))}
          aria-label={`第 ${question.number} 题自评得分`}
        />
        <span className="self-grade-value">
          {score} <em>/ {question.score}</em>
        </span>
        <button
          type="button"
          className="obs-btn obs-btn--primary"
          style={{ fontSize: '0.82rem', padding: '5px 12px' }}
          onClick={handleSave}
        >
          {saved ? '重新记入' : '记入'}
        </button>
      </div>

      <Sheet open={stemOpen} onClose={() => setStemOpen(false)} title={`第 ${question.number} 题 · 原题`}>
        {question.stemText ? (
          <div className="paper-text paper-text--stem exam-result-text">
            <Markdown source={question.stemText} />
          </div>
        ) : question.stemImage ? (
          <PaperImage src={assetUrl(question.stemImage)} alt={`第 ${question.number} 题题干`} />
        ) : null}
      </Sheet>
      <Sheet open={answerOpen} onClose={() => setAnswerOpen(false)} title={`第 ${question.number} 题 · 答案与解析`}>
        {question.answerText && (
          <div className="paper-text paper-text--answer exam-result-text">
            <Markdown source={question.answerText} />
          </div>
        )}
        {question.analysisText && (
          <div className="paper-text paper-text--analysis exam-result-text">
            <Markdown source={question.analysisText} />
          </div>
        )}
        {question.answerImage && (
          <PaperImage src={assetUrl(question.answerImage)} alt={`第 ${question.number} 题答案`} />
        )}
        {question.analysisImage && (
          <PaperImage src={assetUrl(question.analysisImage)} alt={`第 ${question.number} 题解析`} />
        )}
      </Sheet>
    </article>
  );
}

/** AI 评卷槽位：Phase 2 接入后读取 session.aiGradings；未接入时展示预留占位。 */
function AiGradingCard({
  question,
  ai,
}: {
  question: PaperQuestion;
  ai?: AiGradingResult;
}) {
  if (!ai) {
    return (
      <article className="ai-grading-card ai-grading-card--placeholder" aria-label={`第 ${question.number} 题 AI 评卷预留`}>
        <header className="ai-grading-head">
          <span className="ai-grading-title">
            <Icon name="target" size={13} /> AI 评卷 · 第 {question.number} 题
          </span>
          <span className="ai-grading-badge">Phase 2 预留</span>
        </header>
        <p className="ai-grading-hint">
          槽位已就绪（<code>session.aiGradings[questionId]</code>）：接入评卷模型后，将按采分点自动给出得分、命中 / 遗漏点与讲评。
        </p>
      </article>
    );
  }
  return (
    <article className={`ai-grading-card ai-grading-card--${ai.status}`} aria-label={`第 ${question.number} 题 AI 评卷`}>
      <header className="ai-grading-head">
        <span className="ai-grading-title">
          <Icon name="target" size={13} /> AI 评卷 · 第 {question.number} 题
        </span>
        <span className="ai-grading-score">
          {ai.score} <em>/ {ai.maxScore}</em>
        </span>
      </header>
      {ai.status === 'pending' && <p className="ai-grading-hint">AI 正在评卷…</p>}
      {ai.status === 'error' && <p className="ai-grading-hint">AI 评卷暂时失败，可稍后重试或先按采分点自评。</p>}
      {ai.status === 'ready' && (
        <>
          {ai.matchedPoints.length > 0 && (
            <p className="ai-grading-points ai-grading-points--matched">
              <strong>命中：</strong>{ai.matchedPoints.join('；')}
            </p>
          )}
          {ai.missedPoints.length > 0 && (
            <p className="ai-grading-points ai-grading-points--missed">
              <strong>遗漏：</strong>{ai.missedPoints.join('；')}
            </p>
          )}
          {ai.feedback && <p className="ai-grading-feedback">{ai.feedback}</p>}
          <p className="ai-grading-meta">
            {ai.model ? `模型 ${ai.model}` : 'AI 评卷'}
            {typeof ai.confidence === 'number' ? ` · 置信度 ${Math.round(ai.confidence * 100)}%` : ''}
          </p>
        </>
      )}
    </article>
  );
}

export function PaperResult({ paperId }: { paperId: string }) {
  const {
    data,
    content,
    questions: allBankQuestions,
    questionPool,
    taxonomyIndex,
    kpStats,
    update,
    startDrillQueue,
    toast,
  } = useApp();
  const dataRef = useRef(data);
  dataRef.current = data;

  const paper = getPaper(paperId);
  const allQuestions = useMemo(() => (paper ? paperQuestions(paper) : []), [paper]);
  const questions = useMemo(() => objectiveQuestions(allQuestions), [allQuestions]);
  const shortQuestions = useMemo(
    () => allQuestions.filter((question) => question.type === 'short'),
    [allQuestions],
  );

  const [session, setSession] = useState<PaperExamSession | null>(null);
  const [loading, setLoading] = useState(true);

  const paperDeltas = useMemo(
    () =>
      session
        ? computeSessionKpDeltas(data.attempts, allBankQuestions, content.kps, session.id)
        : [],
    [data.attempts, allBankQuestions, content.kps, session],
  );

  const handleDrillWeak = (kpIds: string[]) => {
    if (kpIds.length === 0) return;
    const sampled = sampleDrillQueue(questionPool, {
      kpIds,
      count: Math.min(15, Math.max(5, kpIds.length * 3)),
      weakFirst: true,
      kpStats,
      preferRecent: true,
      preferChongqing: true,
      taxonomyIndex,
    });
    if (sampled.queue.length === 0) {
      navigate(`/drill?kp=${encodeURIComponent(kpIds[0])}`);
      return;
    }
    const ok = startDrillQueue(`真题补漏 · ${kpIds.length} 个下降知识点`, sampled.queue, {
      kpIds,
      weakFirst: true,
      preferRecent: true,
      preferChongqing: true,
    });
    if (!ok) toast('当前知识点暂无可刷题目');
  };

  useEffect(() => {
    let alive = true;
    void (async () => {
      if (!paper) {
        setLoading(false);
        return;
      }
      let stored = await loadPaperExam(paper.id);
      if (!alive) return;
      if (!stored || stored.status !== 'submitted') {
        navigate(`/paper/${paper.id}/take`, true);
        return;
      }
      // 兜底：交卷时如果没写进学习数据（例如中途刷新），这里补一次
      if (!stored.applied) {
        const { data: synced } = applyPaperSession(dataRef.current, paper, stored);
        stored = { ...stored, applied: true };
        update(() => synced);
        await savePaperExam(stored);
        if (!alive) return;
      }
      setSession(stored);
      setLoading(false);
    })();
    return () => {
      alive = false;
    };
  }, [paper, update]);

  const saveSelfScore = (question: PaperQuestion, score: number, missedRubricTexts?: string[]) => {
    if (!paper || !session) return;
    const next: PaperExamSession = {
      ...session,
      selfScores: { ...(session.selfScores ?? {}), [question.id]: score },
      applied: true,
    };
    const elapsed = resolveQuestionElapsed(session, question.id, fallbackElapsed(question));
    const { data: synced } = applyPaperQuestion(
      dataRef.current,
      paper,
      question,
      buildShortResult(question, score, elapsed, missedRubricTexts),
      next.id,
    );
    update(() => synced);
    void savePaperExam(next);
    setSession(next);
    toast(`第 ${question.number} 题已记入 ${score} 分`);
  };

  if (!paper) {
    return (
      <div className="obs-view exam-view">
        <div className="obs-topbar">
          <div>
            <span className="obs-kicker">
              <Icon name="target" size={13} />
              <span>考试结果</span>
            </span>
            <h1 className="obs-page-h1">没有找到这套卷子</h1>
          </div>
        </div>
        <section className="obs-panel" style={{ textAlign: 'center', padding: '48px 24px' }}>
          <button className="obs-btn obs-btn--primary" onClick={() => navigate('/subjects')}>
            返回科目
          </button>
        </section>
      </div>
    );
  }

  if (loading || !session) {
    return (
      <div className="obs-view exam-view exam-loading">
        <div className="splash-mark" />
        <p>正在整理成绩…</p>
      </div>
    );
  }

  const maxScore = session.maxScore ?? questions.reduce((sum, question) => sum + question.score, 0);
  const score = session.score ?? 0;
  const rate = maxScore ? score / maxScore : 0;
  const usedSeconds = Math.min(
    (session.durationMinutes ?? 30) * 60,
    Math.max(0, Math.round(((session.submittedAt ?? Date.now()) - session.startedAt) / 1000)),
  );
  const usedText = `${Math.floor(usedSeconds / 60)} 分 ${usedSeconds % 60} 秒`;
  const selfTotal = shortQuestions.reduce(
    (sum, question) => sum + (session.selfScores?.[question.id] ?? 0),
    0,
  );
  const selfSaved = shortQuestions.filter(
    (question) => typeof session.selfScores?.[question.id] === 'number',
  ).length;
  const partialCount = session.partialCount ?? 0;

  return (
    <div className="obs-view exam-view exam-result-view">
      {/* 顶部标题栏 */}
      <div className="obs-topbar">
        <div>
          <span className="obs-kicker">
            <Icon name="target" size={13} />
            <span>真题模拟</span>
            <span className="obs-kicker-sep">·</span>
            <span>已交卷</span>
          </span>
          <h1 className="obs-page-h1">{paper.shortTitle}</h1>
        </div>
        <button
          className="obs-icon-btn"
          onClick={() => navigate(`/paper/${paper.id}`)}
          aria-label="返回试卷预览"
        >
          <Icon name="arrow-left" size={16} />
        </button>
      </div>

      {/* 成绩卡 */}
      <section className="obs-panel">
        <div className="obs-panel-head">
          <div className="obs-panel-tag">
            <div className="obs-dot" style={{ background: rate >= 0.7 ? 'var(--obs-brass)' : undefined }} />
            <span>本次得分</span>
          </div>
          <div className="obs-panel-meta">
            {rate >= 0.9 ? '优秀' : rate >= 0.7 ? '良好' : '待提升'}
          </div>
        </div>
        <div className="obs-console-body">
          <div className="exam-score-card">
            <Ring value={rate} size={124} stroke={10} label={`${score}`} sub={`/ ${maxScore}`} />
            <div className="exam-score-copy">
              <strong>{rate >= 0.9 ? '这一套很稳。' : rate >= 0.7 ? '基础不错，继续补洞。' : '先把错题弄懂，再刷新纪录。'}</strong>
              <p>
                答对 {session.correctCount ?? 0} / {session.questionCount ?? questions.length} 题
                {partialCount > 0 ? ` · 部分得分 ${partialCount} 题` : ''} · 用时 {usedText}
              </p>
              {shortQuestions.length > 0 && (
                <p className="exam-result-synced">
                  <Icon name="check" size={13} /> 综合题自评 {selfTotal} 分（已记入 {selfSaved}/{shortQuestions.length} 题）
                </p>
              )}
              <p className="exam-result-synced">
                <Icon name="check" size={13} /> 已计入学习记录（复习队列、错题本、掌握度）
              </p>
              <div className="exam-score-actions">
                <button
                  type="button"
                  className="obs-btn obs-btn--primary"
                  style={{ fontSize: '0.82rem', padding: '6px 14px' }}
                  onClick={() => {
                    void clearPaperExam(paper.id).then(() => navigate(`/paper/${paper.id}/take`));
                  }}
                >
                  再考一次
                </button>
                <button
                  type="button"
                  className="obs-btn obs-btn--ghost"
                  style={{ fontSize: '0.82rem', padding: '6px 14px' }}
                  onClick={() => navigate(`/paper/${paper.id}`)}
                >
                  返回预览
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      <KpDeltaBadges
        deltas={paperDeltas}
        variant="summary"
        title="本卷理论知识进度变化"
        emptyText="本卷暂无关联知识点的掌握分变化（提交作答或自评大题后自动测算）"
        onDrillWeakKps={handleDrillWeak}
      />

      {/* 逐题回顾 */}
      <div className="obs-section">
        <div className="obs-section-head">
          <div>
            <span className="obs-section-code">REVIEW</span>
            <h2>逐题回顾</h2>
          </div>
          <div className="obs-section-actions">
            <span style={{ fontSize: '0.78rem', color: 'var(--obs-ink-3)' }}>单选 / 多选 / 填空自动判分 · 含单题耗时</span>
          </div>
        </div>
        <div className="exam-result-list">
          {questions.map((question) => (
            <ResultRow
              key={question.id}
              paper={paper}
              question={question}
              picked={session.answers[question.id]}
              elapsedMs={resolveQuestionElapsed(
                session,
                question.id,
                fallbackElapsed(question),
              )}
            />
          ))}
        </div>
      </div>

      {shortQuestions.length > 0 && (
        <div className="obs-section">
          <div className="obs-section-head">
            <div>
              <span className="obs-section-code">SELF GRADE</span>
              <h2>综合题自评</h2>
            </div>
            <div className="obs-section-actions">
              <span style={{ fontSize: '0.78rem', color: 'var(--obs-ink-3)' }}>
                {selfSaved > 0 ? `已记入 ${selfSaved} 题 · ${selfTotal} 分` : '对照答案，按踩到的给分点打分'}
              </span>
            </div>
          </div>
          <div className="exam-result-list">
            {shortQuestions.map((question) => (
              <div key={question.id} className="exam-short-item">
                <SelfGradeCard
                  paper={paper}
                  question={question}
                  savedScore={session.selfScores?.[question.id]}
                  elapsedMs={resolveQuestionElapsed(
                    session,
                    question.id,
                    fallbackElapsed(question),
                  )}
                  onSave={(value, missed) => saveSelfScore(question, value, missed)}
                />
                <AiGradingCard question={question} ai={session.aiGradings?.[question.id]} />
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
