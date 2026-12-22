import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { audit, SUBJECTS, SUBJECT_NAMES, QUESTION_TYPES } from '../scripts/audit-paper-corpus.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PAPER_ID = 'cq-2026-chem';
const PAPER_DIR = path.join(ROOT, 'content', 'papers', PAPER_ID);
const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));
const paper = readJson(path.join(PAPER_DIR, 'paper.json'));
const qFile = (n) => path.join(PAPER_DIR, `q${String(n).padStart(2, '0')}.json`);
const bankFile = (value) => path.join(ROOT, 'paper-bank', 'papers', String(value).replace(/^papers[\\/]/, ''));
const questions = Array.from({ length: 18 }, (_, index) => readJson(qFile(index + 1)));
const hasText = (value) => typeof value === 'string' && value.trim().length > 0;
const expectedLetters = ['A', 'C', 'B', 'A', 'B', 'A', 'B', 'C', 'D', 'D', 'C', 'C', 'D', 'B'];
const expectedReview = ['cq2026-chem-q06', 'cq2026-chem-q11', 'cq2026-chem-q15', 'cq2026-chem-q17', 'cq2026-chem-q18'];

test('cq-2026-chem paper metadata: tier, tags, sections, ordered question ids and draft review state', () => {
  assert.equal(paper.id, PAPER_ID);
  assert.equal(paper.subjectId, 'chemistry');
  assert.equal(paper.subjectName, '化学');
  assert.equal(paper.region, '重庆');
  assert.equal(paper.year, 2026);
  assert.equal(paper.score, 100);
  assert.equal(paper.durationMinutes, 75);
  assert.equal(paper.examTier, 'gaokao-provincial');
  for (const tag of ['高考', '真题', '化学', '重庆', '2026', '重庆卷']) assert.ok(paper.paperTags.includes(tag), `missing paper tag ${tag}`);
  assert.equal(paper.reviewStatus, 'draft');
  assert.equal(paper.assetBase, 'papers/cq-2026-chem');

  const ids = Array.from({ length: 18 }, (_, index) => `cq2026-chem-q${String(index + 1).padStart(2, '0')}`);
  assert.deepEqual(paper.questionIds, ids);
  assert.deepEqual(paper.sections.map((section) => section.id), ['choice', 'comprehensive']);
  assert.deepEqual(paper.sections.map((section) => section.score), [42, 58]);
  assert.deepEqual(paper.sections[0].questionIds, ids.slice(0, 14));
  assert.deepEqual(paper.sections[1].questionIds, ids.slice(14));
  assert.deepEqual(paper.sections.flatMap((section) => section.questionIds), paper.questionIds);
  assert.equal(paper.sections.reduce((sum, section) => sum + section.score, 0), paper.score);
  assert.equal(paper.notes.length, 5);
  assert.ok(paper.notes.some((note) => note.includes('Markdown + LaTeX')));
  assert.ok(paper.notes.some((note) => note.includes('needs-review')));

  // Exactly the 18 expected question files exist (no duplicate/orphan rows).
  const files = fs.readdirSync(PAPER_DIR).filter((file) => /^q\d+\.json$/.test(file)).sort();
  assert.equal(files.length, 18);
  assert.deepEqual(questions.map((q) => q.number), Array.from({ length: 18 }, (_, index) => index + 1));
  assert.deepEqual(questions.map((q) => q.id), ids);
});

test('all 18 questions are fully textified (stem / choice options or short answer / analysis) and keep original crops', () => {
  for (const q of questions) {
    assert.equal(q.paperId, PAPER_ID);
    assert.ok(hasText(q.stemText), `${q.id}: stemText`);
    assert.ok(hasText(q.analysisText), `${q.id}: analysisText`);
    assert.ok(hasText(q.stemImage), `${q.id}: original stem crop retained`);
    assert.ok(hasText(q.analysisImage), `${q.id}: original analysis crop retained`);
    assert.ok(fs.existsSync(bankFile(q.stemImage)), `${q.id}: stem crop exists in private paper bank`);
    assert.ok(fs.existsSync(bankFile(q.analysisImage)), `${q.id}: analysis crop exists in private paper bank`);
    assert.equal(q.answerKind, 'official');
    assert.ok(Array.isArray(q.kpIds) && q.kpIds.length > 0, `${q.id}: kpIds`);
    assert.ok(Array.isArray(q.tags) && q.tags.length >= 2, `${q.id}: tags`);
    assert.ok(['single', 'short'].includes(q.type), `${q.id}: type`);
    assert.ok(Number.isInteger(q.difficulty) && q.difficulty >= 1 && q.difficulty <= 5, `${q.id}: difficulty`);
    assert.ok(['basic', 'standard', 'finale'].includes(q.tier), `${q.id}: tier`);
  }
  assert.ok(questions.length >= 18);
});

test('choice block q01–q14: single answer A–D, four non-empty options, key agreement and scores', () => {
  for (let index = 0; index < 14; index += 1) {
    const q = questions[index];
    assert.equal(q.type, 'single');
    assert.equal(q.section, '选择题');
    assert.equal(q.score, 3);
    assert.equal(q.answer, expectedLetters[index]);
    assert.equal(q.answer, paper.choiceAnswerKey[index]);
    assert.equal(q.options.length, 4, `${q.id}: four options`);
    assert.deepEqual(q.options.map((option) => option.key), ['A', 'B', 'C', 'D']);
    for (const option of q.options) assert.ok(hasText(option.text), `${q.id} option ${option.key}: text`);
    assert.ok(q.options.every((option, i, all) => all.findIndex((other) => other.text === option.text) === i), `${q.id}: distinct option texts`);
    assert.equal(q.answerText, undefined, `${q.id}: choice answer uses the letter, not answerText`);
    assert.equal(q.answerImage, '', `${q.id}: no separate answer crop needed`);
    assert.ok(Number.isInteger(q.difficulty));
  }
  assert.deepEqual(paper.choiceAnswerKey, expectedLetters);
  assert.equal(questions.slice(0, 14).reduce((sum, q) => sum + q.score, 0), 42);
  assert.deepEqual(questions.slice(0, 14).map((q) => q.tier), [
    'basic', 'basic', 'standard', 'standard', 'standard', 'standard', 'standard',
    'finale', 'finale', 'finale', 'finale', 'finale', 'finale', 'finale',
  ]);
});

test('short-answer block q15–q18: answers in answerText, official answer crops retained, scores total 58', () => {
  const expectedScores = [14, 15, 14, 15];
  questions.slice(14).forEach((q, index) => {
    assert.equal(q.type, 'short');
    assert.equal(q.section, '综合题');
    assert.equal(q.score, expectedScores[index]);
    assert.equal(q.answer, null);
    assert.ok(hasText(q.answerText), `${q.id}: answerText`);
    assert.ok(q.answerText.length >= 150, `${q.id}: answerText is a full multi-part answer`);
    assert.ok(hasText(q.answerImage), `${q.id}: answer crop kept`);
    assert.ok(fs.existsSync(bankFile(q.answerImage)), `${q.id}: answer crop exists in private paper bank`);
    assert.equal(q.tier, 'finale');
    assert.equal(q.difficulty, 5);
    assert.equal(q.options, undefined);
    assert.ok(q.analysisText.length >= 800, `${q.id}: full printed analysis`);
  });
  assert.equal(questions.slice(14).reduce((sum, q) => sum + q.score, 0), 58);
  assert.equal(questions.reduce((sum, q) => sum + q.score, 0), 100);
});

test('chemistry kpIds and tags are present and every kpId exists in the knowledge base', () => {
  const knowledge = readJson(path.join(ROOT, 'content', 'knowledge', 'chemistry.json'));
  assert.ok(Array.isArray(knowledge));
  const known = new Set(knowledge.map((item) => item.id));
  assert.equal(known.size, 56);
  for (const q of questions) {
    assert.ok(Array.isArray(q.kpIds) && q.kpIds.length > 0, `${q.id}: kpIds`);
    for (const id of q.kpIds) assert.ok(known.has(id), `${q.id}: unknown kpId ${id}`);
    assert.equal(new Set(q.kpIds).size, q.kpIds.length, `${q.id}: duplicate kpIds`);
    assert.ok(q.tags.length >= 2 && q.tags.every(hasText), `${q.id}: tags`);
    assert.equal(new Set(q.tags).size, q.tags.length, `${q.id}: duplicate tags`);
  }
});

test('need-review flags are explicit and limited to the five verified questions, each with an actionable note', () => {
  const flagged = questions.filter((q) => q.reviewStatus === 'needs-review');
  assert.deepEqual(flagged.map((q) => q.id), expectedReview);
  assert.deepEqual(questions.filter((q) => q.reviewStatus === 'crop-ok').map((q) => q.id), questions.map((q) => q.id).filter((id) => !expectedReview.includes(id)));
  for (const q of flagged) {
    assert.ok(hasText(q.notes), `${q.id}: notes`);
    assert.ok(q.notes.length >= 30, `${q.id}: note explains why human review is needed`);
  }
  for (const q of questions.filter((q) => q.reviewStatus === 'crop-ok')) assert.equal(q.notes, undefined, `${q.id}: crop-ok should carry no review note`);

  assert.ok(flagged.find((q) => q.number === 6).notes.includes('原图'));
  for (const n of [11, 15, 17]) assert.ok(flagged.find((q) => q.number === n).notes.includes('跨'), `q${n}: cross-page source noted`);
  const q18 = flagged.find((q) => q.number === 18);
  for (const token of ['图形', '占位', 'analysisImage', 'answerImage']) assert.ok(q18.notes.includes(token), `q18 note: ${token}`);
  assert.ok(q18.stemText.includes('见原题图'));
  assert.ok(q18.answerText.includes('见答案原图'));
  assert.ok(q18.analysisText.includes('结构简式（略）') || q18.analysisText.includes('结构式略'));
});

test('text fields contain valid balanced Markdown/LaTeX text with no OCR control-character residue', () => {
  const fields = [];
  for (const q of questions) {
    fields.push([`${q.id}.stemText`, q.stemText], [`${q.id}.analysisText`, q.analysisText]);
    if (q.answerText !== undefined) fields.push([`${q.id}.answerText`, q.answerText]);
    for (const option of q.options ?? []) fields.push([`${q.id}.options.${option.key}`, option.text]);
  }
  let mathSegments = 0;
  let textFieldsWithMath = 0;
  for (const [label, text] of fields) {
    assert.equal(typeof text, 'string');
    assert.ok(text.trim().length > 0, label);
    assert.equal(text.includes('\uFFFD'), false, `${label}: replacement character`);
    assert.equal(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/.test(text), false, `${label}: control characters`);
    const dollars = [...text].filter((char) => char === '$').length;
    assert.equal(dollars % 2, 0, `${label}: balanced $ delimiters`);
    assert.equal([...text].filter((char) => char === '{').length, [...text].filter((char) => char === '}').length, `${label}: balanced braces`);
    if (dollars > 0) {
      mathSegments += dollars / 2;
      textFieldsWithMath += 1;
      assert.ok(text.includes('$'), `${label}: math`);
    }
  }
  assert.equal(mathSegments, 364, 'stable count of transcribed math segments');
  assert.ok(textFieldsWithMath >= 25, 'chemistry text uses LaTeX, not plain-text formulas only');

  // Spot-check that textification carries real exam content rather than image-only placeholders.
  const q06 = questions[5];
  assert.ok(q06.options[0].text.includes('\\mathrm{CH_4}') && q06.options[0].text.includes('\\mathrm{PH_4^+}'));
  assert.ok(q06.analysisText.includes('正四面体'));
  const q07 = questions[6];
  assert.ok(q07.options.some((option) => option.text.includes('NaOH')) && q07.options.some((option) => option.text.includes('Cu')));
  const q15 = questions[14];
  for (const token of ['增大接触面积', '加快反应速率', '4Au + O_2', '10']) assert.ok(q15.answerText.includes(token), `q15 answer: ${token}`);
  const q16 = questions[15];
  assert.ok(q16.answerText.includes('圆底烧瓶') && q16.answerText.includes('25w'));
  const q17 = questions[16];
  for (const token of ['0.16', '0.28', '21%', '3∶1']) assert.ok(q17.answerText.includes(token), `q17 answer: ${token}`);
  const q18 = questions[17];
  for (const token of ['甲酸乙酯', '对氯苯甲醛', '还原反应', '38']) assert.ok(q18.answerText.includes(token), `q18 answer: ${token}`);
});

test('audit() reports whole-corpus type/text/review/answerKind totals from the 52 papers on disk', () => {
  const report = audit(ROOT);
  assert.equal(report.papers.length, 52);
  assert.deepEqual(report.totals, {
    papers: 52,
    questions: 514,
    stemText: 406,
    options: 281,
    answerText: 125,
    analysisText: 406,
    stemImage: 126,
    types: { single: 263, multi: 18, fill: 29, short: 96, unknown: 108 },
    reviewStatus: { 'crop-ok': 401, 'needs-review': 113 },
    answerKind: { official: 406, missing: 108 },
    textificationRate: 406 / 514,
    analysisRate: 406 / 514,
    structuralIssues: 216,
  });
  assert.deepEqual(Object.keys(report.totals.types), QUESTION_TYPES);
  assert.equal(report.totals.types.unknown, report.totals.answerKind.missing);
  assert.equal(report.totals.reviewStatus['needs-review'], 113);
});

test('audit() row for cq-2026-chem shows 18/18 textified while retaining all original stem crops', () => {
  const report = audit(ROOT);
  const row = report.papers.find((entry) => entry.id === PAPER_ID);
  assert.ok(row);
  assert.equal(row.subject, 'chemistry');
  assert.equal(row.region, '重庆');
  assert.equal(row.year, 2026);
  assert.equal(row.examTier, 'gaokao-provincial');
  assert.equal(row.total, 18);
  assert.equal(row.stemText, 18);
  assert.equal(row.textificationRate, 1);
  assert.equal(row.options, 14);
  assert.equal(row.answerText, 4);
  assert.equal(row.analysisText, 18);
  assert.equal(row.stemImage, 18);
  assert.deepEqual(row.types, { single: 14, multi: 0, fill: 0, short: 4, unknown: 0 });
  assert.deepEqual(row.reviewStatus, { 'crop-ok': 13, 'needs-review': 5 });
  assert.deepEqual(row.answerKind, { official: 18 });
  assert.deepEqual(row.needsReviewQuestions, expectedReview);
  assert.deepEqual(row.issues, []);
});

test('audit() distinguishes twenty image-only skeleton papers from the 406 textified questions', () => {
  const report = audit(ROOT);
  const skeletons = report.papers.filter((row) => row.stemText === 0);
  assert.deepEqual(skeletons.map((row) => row.id), [
    't51-ah-2025-chemistry', 't51-ah-2025-physics', 't51-bj-2025-politics',
    't51-cq-2025-math', 't51-cq-2026-math', 't51-gd-2025-chemistry',
    't51-ha-2025-chemistry', 't51-ha-2025-physics', 't51-he-2025-politics',
    't51-hn-2025-physics', 't51-jl-2025-politics', 't51-js-2025-chemistry',
    't51-js-2025-physics', 't51-ln-2025-politics', 't51-sh-2025-math',
    't51-shx-2026-chemistry', 't51-shx-2026-physics', 't51-shx-2026-politics',
    't51-sx-2026-politics', 't51-tj-2025-math',
  ]);
  for (const row of skeletons) {
    const total = ['t51-cq-2025-math', 't51-cq-2026-math', 't51-shx-2026-physics', 't51-shx-2026-politics'].includes(row.id) ? 7 : 5;
    assert.equal(row.total, total);
    assert.equal(row.stemImage, total);
    assert.equal(row.textificationRate, 0);
    assert.equal(row.options, 0);
    assert.equal(row.answerText, 0);
    assert.equal(row.analysisText, 0);
    assert.deepEqual(row.types, { single: 0, multi: 0, fill: 0, short: 0, unknown: total });
    assert.deepEqual(row.reviewStatus, { 'needs-review': total });
    assert.deepEqual(row.answerKind, { missing: total });
    assert.equal(row.issues.filter((issue) => issue.endsWith(': no answer')).length, total);
    assert.equal(row.issues.filter((issue) => issue.endsWith(': no analysis')).length, total);
  }
  assert.equal(report.papers.filter((row) => row.stemText === row.total).length, 32);
  assert.equal(report.papers.filter((row) => row.stemText === row.total).reduce((sum, row) => sum + row.stemText, 0), 406);
});

test('audit() coverage matrix: 2025/2026 × physics/chemistry/politics/math × Chongqing/National II', () => {
  const report = audit(ROOT);
  assert.deepEqual(SUBJECTS, ['physics', 'chemistry', 'politics', 'math']);
  assert.deepEqual(SUBJECTS.map((subject) => SUBJECT_NAMES[subject]), ['物理', '化学', '政治', '数学']);
  assert.deepEqual(report.matrix.map((track) => track.key), ['cq', 'gk2']);
  assert.deepEqual(report.matrix.map((track) => track.regions), [['重庆'], ['全国', '全国II', '全国 II']]);
  assert.deepEqual(report.matrix.map((track) => track.tiers), [['gaokao-provincial'], ['gaokao-national-2']]);
  for (const track of report.matrix) {
    assert.equal(track.cells.length, 8, `${track.key}: 2 years × 4 subjects`);
    assert.deepEqual(track.cells.map((cell) => `${cell.year}:${cell.subject}`), [
      '2025:physics', '2025:chemistry', '2025:politics', '2025:math',
      '2026:physics', '2026:chemistry', '2026:politics', '2026:math',
    ]);
  }
  const cells = Object.fromEntries(report.matrix.flatMap((track) => track.cells.map((cell) => [`${track.key}/${cell.year}/${cell.subject}`, cell])));

  const chongqing2025 = ['cq-2025-phy', 'cq-2025-chem', 'cq-2025-pol', 't51-cq-2025-math'];
  const chongqing2026 = ['cq-2026-phy', 'cq-2026-chem', 'cq-2026-pol', 't51-cq-2026-math'];
  for (const [year, expected] of [[2025, chongqing2025], [2026, chongqing2026]]) {
    SUBJECTS.forEach((subject, index) => {
      const cell = cells[`cq/${year}/${subject}`];
      assert.deepEqual(cell.papers, [expected[index]]);
      assert.equal(cell.status, 'present');
      assert.equal(cell.subjectName, SUBJECT_NAMES[subject]);
      if (subject === 'math') {
        assert.equal(cell.total, 7);
        assert.equal(cell.stemText, 0);
        assert.equal(cell.textReady, false);
        assert.equal(cell.textificationRate, 0);
      } else {
        assert.equal(cell.stemText, cell.total);
        assert.ok(cell.total >= 15);
        assert.equal(cell.textificationRate, 1);
        assert.equal(cell.textReady, true);
      }
    });
  }
  for (const year of [2025, 2026]) {
    for (const subject of ['physics', 'chemistry', 'politics']) {
      const cell = cells[`gk2/${year}/${subject}`];
      assert.deepEqual(cell.papers, []);
      assert.equal(cell.status, 'missing');
      assert.equal(cell.total, 0);
      assert.equal(cell.stemText, 0);
      assert.equal(cell.textReady, false);
    }
    const math = cells[`gk2/${year}/math`];
    assert.equal(math.status, 'present');
    assert.equal(math.textReady, true);
    assert.ok(['gk-2025-math', 'gk-2026-math'].includes(math.papers[0]));
    assert.equal(math.papers.length, 1);
    assert.ok(math.total >= 19);
    assert.equal(math.stemText, math.total);
    assert.ok(math.answerText > 0 && math.analysisText === math.total);
  }
});

test('audit() gap report: 6 missing National II cells, 2 image-only Chongqing math cells, 108 untextified questions', () => {
  const report = audit(ROOT);
  assert.deepEqual(report.gaps.coverage.map((gap) => `${gap.track}/${gap.year}/${gap.subject}`), [
    'gk2/2025/physics', 'gk2/2025/chemistry', 'gk2/2025/politics',
    'gk2/2026/physics', 'gk2/2026/chemistry', 'gk2/2026/politics',
  ]);
  assert.equal(report.gaps.coverage.length, 6);

  assert.deepEqual(report.gaps.partialCoverage.map((gap) => `${gap.track}/${gap.year}/${gap.subject}`), ['cq/2025/math', 'cq/2026/math']);
  for (const gap of report.gaps.partialCoverage) {
    assert.equal(gap.trackLabel, '重庆');
    assert.equal(gap.subjectName, '数学');
    assert.equal(gap.total, 7);
    assert.equal(gap.stemText, 0);
    assert.equal(gap.papers.length, 1);
  }

  assert.deepEqual(report.gaps.textification.map((gap) => [gap.paperId, gap.stemText, gap.total, gap.missing]), [
    ['t51-ah-2025-chemistry', 0, 5, 5], ['t51-ah-2025-physics', 0, 5, 5], ['t51-bj-2025-politics', 0, 5, 5],
    ['t51-cq-2025-math', 0, 7, 7], ['t51-cq-2026-math', 0, 7, 7], ['t51-gd-2025-chemistry', 0, 5, 5],
    ['t51-ha-2025-chemistry', 0, 5, 5], ['t51-ha-2025-physics', 0, 5, 5], ['t51-he-2025-politics', 0, 5, 5],
    ['t51-hn-2025-physics', 0, 5, 5], ['t51-jl-2025-politics', 0, 5, 5], ['t51-js-2025-chemistry', 0, 5, 5],
    ['t51-js-2025-physics', 0, 5, 5], ['t51-ln-2025-politics', 0, 5, 5], ['t51-sh-2025-math', 0, 5, 5],
    ['t51-shx-2026-chemistry', 0, 5, 5], ['t51-shx-2026-physics', 0, 7, 7], ['t51-shx-2026-politics', 0, 7, 7],
    ['t51-sx-2026-politics', 0, 5, 5], ['t51-tj-2025-math', 0, 5, 5],
  ]);
  assert.equal(report.gaps.textification.reduce((sum, gap) => sum + gap.missing, 0), 108);
});

test('audit() review and structural queues are explicit, with no false alarm for notes-documented t51 reviews', () => {
  const report = audit(ROOT);
  assert.deepEqual(report.gaps.review.map((gap) => [gap.paperId, gap.count]), [
    [PAPER_ID, 5], ['t51-ah-2025-chemistry', 5], ['t51-ah-2025-physics', 5], ['t51-bj-2025-politics', 5],
    ['t51-cq-2025-math', 7], ['t51-cq-2026-math', 7], ['t51-gd-2025-chemistry', 5],
    ['t51-ha-2025-chemistry', 5], ['t51-ha-2025-physics', 5], ['t51-he-2025-politics', 5],
    ['t51-hn-2025-physics', 5], ['t51-jl-2025-politics', 5], ['t51-js-2025-chemistry', 5],
    ['t51-js-2025-physics', 5], ['t51-ln-2025-politics', 5], ['t51-sh-2025-math', 5],
    ['t51-shx-2026-chemistry', 5], ['t51-shx-2026-physics', 7], ['t51-shx-2026-politics', 7],
    ['t51-sx-2026-politics', 5], ['t51-tj-2025-math', 5],
  ]);
  assert.deepEqual(report.gaps.review[0].questions, expectedReview);
  assert.equal(report.gaps.review.reduce((sum, gap) => sum + gap.count, 0), 113);

  assert.equal(report.gaps.structural.length, 216);
  assert.equal(report.gaps.structural.filter((issue) => issue.endsWith(': no answer')).length, 108);
  assert.equal(report.gaps.structural.filter((issue) => issue.endsWith(': no analysis')).length, 108);
  assert.equal(report.gaps.structural.some((issue) => issue.startsWith(`${PAPER_ID}:`)), false);
  assert.equal(report.gaps.structural.some((issue) => issue.includes('unresolved review lacks notes')), false);
  assert.equal(report.gaps.structural.some((issue) => issue.includes('score sum') || issue.includes('section questionIds') || issue.includes('differ from files')), false);
});

test('CLI --json is parseable, read-only and identical to the exported audit() report', () => {
  const stdout = execFileSync(process.execPath, ['scripts/audit-paper-corpus.mjs', '--json'], { cwd: ROOT, encoding: 'utf8' });
  const cli = JSON.parse(stdout);
  assert.deepEqual(cli, audit(ROOT));
  assert.equal(cli.totals.papers, 52);
  assert.equal(cli.totals.questions, 514);
  assert.equal(cli.papers.find((row) => row.id === PAPER_ID).textificationRate, 1);

  const human = execFileSync(process.execPath, ['scripts/audit-paper-corpus.mjs'], { cwd: ROOT, encoding: 'utf8' });
  for (const heading of ['真题语料审计（只读）', '全库：52 卷 / 514 题', '题型分布：', '审核状态：', '答案状态：', '各卷明细', '覆盖矩阵', '缺口报告', '[覆盖缺口] 6 格', '[部分/仅图片] 2 格', '[文本化缺口] 20 卷共 108 题', '[复核队列] 21 卷共 113 题', '[结构问题] 216 条']) {
    assert.ok(human.includes(heading), `human report should include ${heading}`);
  }
  assert.ok(human.includes('全国 II 2026｜物理:缺失 ｜ 化学:缺失 ｜ 政治:缺失 ｜ 数学:gk-2026-math 19/19'));
  assert.ok(human.includes('重庆 2026｜物理:cq-2026-phy 15/15 ｜ 化学:cq-2026-chem 18/18 ｜ 政治:cq-2026-pol 18/18 ｜ 数学:t51-cq-2026-math 0/7（未完成文本化）'));
});
