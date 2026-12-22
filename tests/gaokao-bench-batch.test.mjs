import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { composePaperByTags, matchComposeEntries, previewCompose } from '../src/papers/composer.ts';

const ROOT = process.cwd();
const PAPER_DIR = path.join(ROOT, 'content', 'papers');
const SUBJECTS = ['chemistry', 'math', 'politics', 'physics'];

function loadAllEntries() {
  const entries = [];
  for (const dirName of fs.readdirSync(PAPER_DIR)) {
    const dir = path.join(PAPER_DIR, dirName);
    const paperPath = path.join(dir, 'paper.json');
    if (!fs.existsSync(paperPath)) continue;
    const paper = JSON.parse(fs.readFileSync(paperPath, 'utf8'));
    const qFiles = fs.readdirSync(dir).filter((name) => /^q\d+\.json$/.test(name)).sort();
    for (const qFile of qFiles) {
      const question = JSON.parse(fs.readFileSync(path.join(dir, qFile), 'utf8'));
      entries.push({ paper, question });
    }
  }
  return entries;
}

const ALL = loadAllEntries();
const GB = ALL.filter(({ paper }) => paper.id.startsWith('gb-'));
const GB_PAPERS = [...new Set(GB.map(({ paper }) => paper))];

test('GAOKAO-Bench 批量文本卷：20 套 / 219 题，物化政数各 5 套', () => {
  assert.equal(GB.length, 219);
  assert.equal(new Set(GB.map(({ paper }) => paper.id)).size, 20);
  assert.equal(new Set(GB.map(({ paper }) => paper.year)).size, 10);
  assert.equal(GB_PAPERS.reduce((sum, paper) => sum + paper.score, 0), 1528);

  for (const subjectId of SUBJECTS) {
    const rows = GB.filter(({ paper }) => paper.subjectId === subjectId);
    assert.equal(new Set(rows.map(({ paper }) => paper.id)).size, 5, subjectId);
  }
  assert.deepEqual(
    Object.fromEntries(SUBJECTS.map((s) => [s, GB_PAPERS.filter((paper) => paper.subjectId === s).length])),
    { chemistry: 5, math: 5, politics: 5, physics: 5 },
  );
});

test('GAOKAO-Bench 批量文本卷：全部为可判分的文本题，无骨架卷残留', () => {
  for (const { paper, question } of GB) {
    assert.equal(paper.reviewStatus, 'draft', paper.id);
    assert.equal(paper.examTier, 'gaokao-national', paper.id);
    assert.ok(paper.paperTags.includes('高考'), paper.id);
    assert.equal(paper.source.publisher, 'GAOKAO-Bench（OpenLMLab）');
    assert.equal(paper.source.type, 'text-latex');
    assert.equal(paper.questionIds.length, GB.filter(({ paper: p }) => p.id === paper.id).length);
    assert.equal(
      GB.filter(({ paper: p }) => p.id === paper.id).reduce((sum, e) => sum + e.question.score, 0),
      paper.score,
    );

    assert.notEqual(question.type, 'unknown', question.id);
    assert.equal(question.answerKind, 'official', question.id);
    assert.ok(question.stemText?.trim().length > 0, question.id);
    assert.ok(question.analysisText?.trim().length > 0, question.id);
    assert.equal(question.stemImage, undefined, question.id);
    assert.ok(question.kpIds.length > 0, question.id);
    assert.ok(question.tags.length >= 2, question.id);
    assert.ok(question.difficulty >= 1 && question.difficulty <= 5, question.id);
    assert.ok(['basic', 'standard', 'finale'].includes(question.tier), question.id);

    if (question.type === 'single' || question.type === 'multi') {
      assert.equal(question.options.length, 4, question.id);
      assert.deepEqual(question.options.map((o) => o.key), ['A', 'B', 'C', 'D'], question.id);
      assert.ok(question.options.every((o) => o.text.trim().length > 0), question.id);
      assert.match(question.answer, /^[A-D]{1,4}$/, question.id);
    } else {
      assert.ok(question.answerText?.trim().length > 0, question.id);
    }
  }
});

test('GAOKAO-Bench 批量文本卷：真题组卷可抽到新卷', () => {
  const matched = matchComposeEntries(
    { types: ['single', 'multi', 'fill'], subjectIds: ['math'], kpIds: ['math-set'] },
    ALL,
  );
  assert.ok(matched.some(({ question }) => question.id.startsWith('gb-')), 'math-set 应命中 gb 卷');

  const criteria = {
    subjectIds: ['math'],
    types: ['single', 'multi', 'fill'],
    count: 10,
    seed: 'gb-batch-check',
    preferRecentYears: false,
    preferChongqing: false,
  };
  const preview = previewCompose(criteria, ALL);
  assert.equal(preview.totalCount, 10);
  assert.equal(preview.shortfall, 0);

  const composed = composePaperByTags(criteria, ALL);
  assert.equal(composed.totalCount, 10);
  assert.equal(new Set(composed.questions.map((q) => q.id)).size, 10);
  assert.ok(composed.questions.some((q) => q.id.startsWith('gb-')), '组卷结果应包含 gb 新卷');
});
