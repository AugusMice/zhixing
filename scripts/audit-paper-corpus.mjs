// Read-only P7 corpus audit. Usage: node scripts/audit-paper-corpus.mjs [--json]
// Never writes: reads content/papers/*/paper.json + qNN.json and reports textification / coverage gaps.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const YEARS = [2025, 2026];
// Order follows the P7 brief: physics → chemistry → politics → math.
export const SUBJECTS = ['physics', 'chemistry', 'politics', 'math'];
export const SUBJECT_NAMES = { physics: '物理', chemistry: '化学', politics: '政治', math: '数学' };
export const QUESTION_TYPES = ['single', 'multi', 'fill', 'short', 'unknown'];
export const TRACKS = [
  { key: 'cq', label: '重庆', regions: ['重庆'], tiers: ['gaokao-provincial'] },
  { key: 'gk2', label: '全国 II', regions: ['全国', '全国II', '全国 II'], tiers: ['gaokao-national-2'] },
];

const hasText = (value) => typeof value === 'string' && value.trim().length > 0;
const hasAnswerValue = (value) =>
  hasText(value) || (typeof value === 'number' && Number.isFinite(value)) || (Array.isArray(value) && value.length > 0);
const hasNotes = (value) => (Array.isArray(value) ? value.some(hasText) : hasText(value));
const rate = (part, total) => (total ? part / total : 0);
const addCounts = (target, source) => {
  for (const [key, value] of Object.entries(source)) target[key] = (target[key] ?? 0) + value;
  return target;
};
const fmtCounts = (counts, labels = {}) => Object.entries(counts).map(([key, n]) => `${labels[key] ?? key} ${n}`).join(' · ');
const pct = (value) => `${(value * 100).toFixed(2)}%`;

export function audit(root = ROOT) {
  const papersDir = path.join(root, 'content', 'papers');
  const paperDirs = fs.readdirSync(papersDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && fs.existsSync(path.join(papersDir, entry.name, 'paper.json')))
    .map((entry) => entry.name)
    .sort();

  const rows = paperDirs.map((id) => {
    const dir = path.join(papersDir, id);
    const paper = JSON.parse(fs.readFileSync(path.join(dir, 'paper.json'), 'utf8'));
    const questions = fs.readdirSync(dir)
      .filter((file) => /^q\d+\.json$/.test(file))
      .map((file) => ({ file, q: JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8')) }))
      .sort((a, b) => (a.q.number ?? Number.MAX_SAFE_INTEGER) - (b.q.number ?? Number.MAX_SAFE_INTEGER) || a.file.localeCompare(b.file))
      .map(({ q }) => q);

    const types = Object.fromEntries(QUESTION_TYPES.map((type) => [type, 0]));
    const reviewStatus = {};
    const answerKind = {};
    const issues = [];
    const textified = questions.filter((q) => hasText(q.stemText));
    const isChoice = (q) => q.type === 'single' || q.type === 'multi';
    const questionIds = questions.map((q) => q.id);

    if (!hasText(paper.examTier)) issues.push('missing examTier');
    if (!Array.isArray(paper.paperTags) || !paper.paperTags.some(hasText)) issues.push('missing paperTags');
    if (JSON.stringify(paper.questionIds ?? []) !== JSON.stringify(questionIds)) issues.push('questionIds differ from files');
    const sections = Array.isArray(paper.sections) ? paper.sections : [];
    const sectionIds = sections.flatMap((section) => section.questionIds ?? []);
    if (JSON.stringify(sectionIds) !== JSON.stringify(paper.questionIds ?? [])) issues.push('section questionIds differ from paper.questionIds');
    const scoreSum = questions.reduce((sum, q) => sum + (Number(q.score) || 0), 0);
    const sectionScoreSum = sections.reduce((sum, section) => sum + (Number(section.score) || 0), 0);
    if (scoreSum !== paper.score) issues.push(`question score sum ${scoreSum} differs from paper.score ${paper.score}`);
    if (sectionScoreSum !== paper.score) issues.push(`section score sum ${sectionScoreSum} differs from paper.score ${paper.score}`);

    for (const q of questions) {
      const tag = q.id ?? `q${String(q.number).padStart(2, '0')}`;
      const type = QUESTION_TYPES.includes(q.type) ? q.type : 'unknown';
      types[type] += 1;
      const review = hasText(q.reviewStatus) ? q.reviewStatus : 'missing';
      const kind = hasText(q.answerKind) ? q.answerKind : 'missing';
      reviewStatus[review] = (reviewStatus[review] ?? 0) + 1;
      answerKind[kind] = (answerKind[kind] ?? 0) + 1;

      if (!hasText(q.stemText) && !hasText(q.stemImage)) issues.push(`${tag}: no stem`);
      if (!hasAnswerValue(q.answer) && !hasText(q.answerText) && !hasText(q.answerImage)) issues.push(`${tag}: no answer`);
      if (!hasText(q.analysisText) && !hasText(q.analysisImage)) issues.push(`${tag}: no analysis`);
      if (q.type === 'single' && !/^[A-D]$/.test(q.answer ?? '')) issues.push(`${tag}: invalid single answer`);
      if (q.type === 'multi' && !/^[A-D]{2,4}$/.test(q.answer ?? '')) issues.push(`${tag}: invalid multi answer`);
      // A paper-level note (e.g. t51 skeleton papers) is enough context for a question-level needs-review flag.
      if (q.reviewStatus === 'needs-review' && !(hasText(q.notes) || hasText(q.reviewNotes) || hasNotes(paper.notes))) {
        issues.push(`${tag}: unresolved review lacks notes`);
      }
      if (hasText(q.stemText)) {
        if (!hasText(q.analysisText)) issues.push(`${tag}: missing analysisText`);
        if ((q.type === 'short' || q.type === 'fill') && !hasText(q.answerText) && !hasText(q.answerImage)) {
          issues.push(`${tag}: missing answerText`);
        }
        if (isChoice(q)) {
          if (!Array.isArray(q.options) || q.options.map((option) => option.key).join('') !== 'ABCD' || q.options.some((option) => !hasText(option.text))) {
            issues.push(`${tag}: incomplete options`);
          }
        }
      }
    }

    const stemText = textified.length;
    const total = questions.length;
    return {
      id,
      subject: paper.subjectId,
      region: paper.region,
      year: paper.year,
      examTier: paper.examTier,
      total,
      stemText,
      textificationRate: rate(stemText, total),
      options: questions.filter((q) => hasText(q.stemText) && isChoice(q) && q.options?.length === 4).length,
      answerText: questions.filter((q) => hasText(q.answerText)).length,
      analysisText: questions.filter((q) => hasText(q.analysisText)).length,
      stemImage: questions.filter((q) => hasText(q.stemImage)).length,
      types,
      reviewStatus,
      answerKind,
      needsReviewQuestions: questions.filter((q) => q.reviewStatus === 'needs-review').map((q) => q.id),
      issues,
    };
  });

  const totals = {
    papers: rows.length,
    questions: rows.reduce((sum, row) => sum + row.total, 0),
    stemText: rows.reduce((sum, row) => sum + row.stemText, 0),
    options: rows.reduce((sum, row) => sum + row.options, 0),
    answerText: rows.reduce((sum, row) => sum + row.answerText, 0),
    analysisText: rows.reduce((sum, row) => sum + row.analysisText, 0),
    stemImage: rows.reduce((sum, row) => sum + row.stemImage, 0),
    types: QUESTION_TYPES.reduce((acc, type) => addCounts(acc, { [type]: rows.reduce((sum, row) => sum + row.types[type], 0) }), {}),
    reviewStatus: rows.reduce((acc, row) => addCounts(acc, row.reviewStatus), {}),
    answerKind: rows.reduce((acc, row) => addCounts(acc, row.answerKind), {}),
  };
  totals.textificationRate = rate(totals.stemText, totals.questions);
  totals.analysisRate = rate(totals.analysisText, totals.questions);

  const matrix = TRACKS.map((track) => ({
    ...track,
    cells: YEARS.flatMap((year) => SUBJECTS.map((subject) => {
      const matches = rows.filter((row) =>
        row.year === year && row.subject === subject && track.regions.includes(row.region) && track.tiers.includes(row.examTier));
      const total = matches.reduce((sum, row) => sum + row.total, 0);
      const stemText = matches.reduce((sum, row) => sum + row.stemText, 0);
      return {
        year,
        subject,
        subjectName: SUBJECT_NAMES[subject],
        papers: matches.map((row) => row.id),
        total,
        stemText,
        answerText: matches.reduce((sum, row) => sum + row.answerText, 0),
        analysisText: matches.reduce((sum, row) => sum + row.analysisText, 0),
        textificationRate: rate(stemText, total),
        status: matches.length ? 'present' : 'missing',
        textReady: matches.length > 0 && total > 0 && stemText === total,
      };
    })),
  }));

  const coverage = [];
  const partialCoverage = [];
  for (const track of matrix) {
    for (const cell of track.cells) {
      const common = { track: track.key, trackLabel: track.label, year: cell.year, subject: cell.subject, subjectName: cell.subjectName };
      if (cell.status === 'missing') coverage.push({ ...common, reason: '没有入库整卷' });
      else if (!cell.textReady) partialCoverage.push({ ...common, papers: cell.papers, total: cell.total, stemText: cell.stemText, textificationRate: cell.textificationRate });
    }
  }
  const gaps = {
    coverage,
    partialCoverage,
    textification: rows.filter((row) => row.stemText < row.total).map((row) => ({
      paperId: row.id, total: row.total, stemText: row.stemText, missing: row.total - row.stemText, textificationRate: row.textificationRate,
    })),
    review: rows.filter((row) => row.needsReviewQuestions.length > 0).map((row) => ({
      paperId: row.id, count: row.needsReviewQuestions.length, questions: row.needsReviewQuestions,
    })),
    structural: rows.flatMap((row) => row.issues.map((issue) => `${row.id}: ${issue}`)),
  };
  totals.structuralIssues = gaps.structural.length;

  return { papers: rows, totals, matrix, gaps };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const report = audit();
  if (process.argv.includes('--json')) {
    console.log(JSON.stringify(report, null, 2));
  } else {
    const t = report.totals;
    console.log('真题语料审计（只读）');
    console.log(`全库：${t.papers} 卷 / ${t.questions} 题；题干文本化 ${t.stemText}/${t.questions}（${pct(t.textificationRate)}）；解析文本 ${t.analysisText}/${t.questions}（${pct(t.analysisRate)}）`);
    console.log(`题型分布：${fmtCounts(t.types, { single: '单选', multi: '多选', fill: '填空', short: '综合', unknown: '未知(图片骨架)' })}`);
    console.log(`审核状态：${fmtCounts(t.reviewStatus)}`);
    console.log(`答案状态：${fmtCounts(t.answerKind)}`);

    console.log('\n各卷明细（文本数 / 总题数）：');
    for (const row of report.papers) {
      console.log(`- ${row.id}｜${row.total} 题｜题干 ${row.stemText}/${row.total}（${pct(row.textificationRate)}）｜选项文本 ${row.options}｜答案全文 ${row.answerText}｜解析文本 ${row.analysisText}｜保留题干图 ${row.stemImage}｜审核 ${fmtCounts(row.reviewStatus)}｜答案 ${fmtCounts(row.answerKind)}｜结构问题 ${row.issues.length}`);
    }

    console.log('\n近两年 物化政数 × 重庆 / 全国 II 覆盖矩阵（列顺序：物理、化学、政治、数学；格式：整卷 id 题干文本数/总题数）：');
    for (const track of report.matrix) {
      for (const year of YEARS) {
        const cells = track.cells.filter((cell) => cell.year === year);
        console.log(`${track.label} ${year}｜${cells.map((cell) => cell.status === 'missing' ? `${cell.subjectName}:缺失` : `${cell.subjectName}:${cell.papers.join('+')} ${cell.stemText}/${cell.total}${cell.textReady ? '' : '（未完成文本化）'}`).join(' ｜ ')}`);
      }
    }

    console.log('\n缺口报告：');
    console.log(`[覆盖缺口] ${report.gaps.coverage.length} 格无入库整卷`);
    for (const gap of report.gaps.coverage) console.log(`  - ${gap.year} ${gap.trackLabel} ${gap.subjectName}（${gap.subject}）：${gap.reason}`);
    console.log(`[部分/仅图片] ${report.gaps.partialCoverage.length} 格已有整卷但未完成题干文本化`);
    for (const gap of report.gaps.partialCoverage) console.log(`  - ${gap.year} ${gap.trackLabel} ${gap.subjectName}：${gap.papers.join(', ')} 完成 ${gap.stemText}/${gap.total}`);
    const missingText = report.gaps.textification.reduce((sum, gap) => sum + gap.missing, 0);
    console.log(`[文本化缺口] ${report.gaps.textification.length} 卷共 ${missingText} 题无题干文本`);
    for (const gap of report.gaps.textification) console.log(`  - ${gap.paperId}：${gap.stemText}/${gap.total}（${pct(gap.textificationRate)}）`);
    const reviewCount = report.gaps.review.reduce((sum, gap) => sum + gap.count, 0);
    console.log(`[复核队列] ${report.gaps.review.length} 卷共 ${reviewCount} 题 needs-review`);
    for (const gap of report.gaps.review) console.log(`  - ${gap.paperId}（${gap.count}）：${gap.questions.join(', ')}`);
    console.log(`[结构问题] ${report.gaps.structural.length} 条`);
    for (const issue of report.gaps.structural) console.log(`  - ${issue}`);
  }
}
