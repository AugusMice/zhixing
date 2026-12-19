import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import katex from 'katex';
import {
  CHOICE_EXAM_MINUTES,
  choiceQuestions,
  gradePaperExam,
  makePaperExam,
  officialChoiceAnswer,
} from '../src/papers/exam.ts';

const ROOT = process.cwd();
const PAPERS_DIR = path.join(ROOT, 'content', 'papers');
const GK_IDS = ['gk-2015-pol', 'gk-2016-chem', 'gk-2017-phy', 'gk-2020-math'];

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

function loadPaper(id) {
  const dir = path.join(PAPERS_DIR, id);
  const paper = readJson(path.join(dir, 'paper.json'));
  const questions = paper.questionIds.map((qid) => readJson(path.join(dir, `${qid.replace(`${id}-`, '')}.json`)));
  return { paper, questions };
}

function loadKpIds() {
  const dir = path.join(ROOT, 'content', 'knowledge');
  const ids = new Set();
  for (const name of fs.readdirSync(dir)) {
    if (!name.endsWith('.json')) continue;
    const list = readJson(path.join(dir, name));
    for (const kp of Array.isArray(list) ? list : list.knowledge ?? []) ids.add(kp.id);
  }
  return ids;
}

const MATH_RE = /\$\$([\s\S]*?)\$\$|\$([^$\n][^$]*?)\$/g;

test('文本真题卷：物化政数 4 套卷齐全，分值/板块/题号/知识点自洽', () => {
  const kpIds = loadKpIds();
  assert.ok(kpIds.size > 300, '知识点库应可读');
  const seenSubjects = new Set();
  for (const id of GK_IDS) {
    const { paper, questions } = loadPaper(id);
    assert.equal(paper.id, id);
    assert.ok(paper.title && paper.shortTitle, `${id} 缺标题`);
    assert.ok(paper.subjectId && paper.subjectName, `${id} 缺学科`);
    assert.ok(paper.region && paper.year, `${id} 缺地区/年份`);
    assert.equal(paper.reviewStatus, 'draft');
    assert.equal(paper.source.type, 'text-latex');
    assert.ok(paper.notes && paper.notes.length > 0, `${id} 缺 notes`);
    seenSubjects.add(paper.subjectId);

    assert.ok(questions.length > 0, `${id} 无题目`);
    const scoreSum = questions.reduce((sum, q) => sum + q.score, 0);
    assert.equal(scoreSum, paper.score, `${id} 题目分值合计应等于卷面分`);
    assert.equal(paper.questionIds.length, questions.length);

    const sectionIds = new Set();
    let sectionScore = 0;
    for (const section of paper.sections) {
      sectionIds.add(section.id);
      assert.ok(section.title, `${id} 板块缺标题`);
      for (const qid of section.questionIds) assert.ok(paper.questionIds.includes(qid), `${id} 板块引用了不存在的题`);
      // 沿用图片卷约定：question.section 存板块短标题（去掉「一、」等序号）
      const sectionLabel = section.title.replace(/^[一二三四五六七八九十]+、/, '');
      for (const qid of section.questionIds) {
        const q = questions.find((x) => x.id === qid);
        assert.equal(q.section, sectionLabel, `${id} ${qid} 的 section 应与板块标题一致`);
      }
      sectionScore += section.score;
    }
    assert.equal(sectionScore, paper.score, `${id} 板块分值合计应等于卷面分`);

    // 题号严格递增且不重复（文本卷允许不连续，如数学卷 1-7,9-12,14,16,17,18,21,22,23）
    for (let i = 1; i < questions.length; i += 1) {
      assert.ok(questions[i].number > questions[i - 1].number, `${id} 题号应严格递增`);
    }

    for (const q of questions) {
      assert.equal(q.paperId, id);
      assert.equal(q.answerKind, 'official', `${q.id} 应为官方答案`);
      assert.equal(q.reviewStatus, 'crop-ok');
      assert.ok(q.stemText && q.stemText.trim().length > 0, `${q.id} 缺 stemText`);
      assert.ok(q.analysisText && q.analysisText.trim().length > 0, `${q.id} 缺 analysisText`);
      assert.ok(Array.isArray(q.tags) && q.tags.length > 0, `${q.id} 缺 tags`);
      assert.ok(Array.isArray(q.kpIds) && q.kpIds.length > 0, `${q.id} 缺 kpIds`);
      for (const kp of q.kpIds) assert.ok(kpIds.has(kp), `${q.id} 的 kpId ${kp} 不在知识点库`);
      assert.ok(Number.isInteger(q.difficulty) && q.difficulty >= 1 && q.difficulty <= 5, `${q.id} difficulty 非法`);
      // 文本卷不应带图片字段
      assert.equal(q.stemImage, undefined, `${q.id} 文本卷不应有 stemImage`);
      assert.equal(q.analysisImage, undefined, `${q.id} 文本卷不应有 analysisImage`);
      assert.equal(q.answerImage, undefined, `${q.id} 文本卷不应有 answerImage`);
      if (q.type === 'single') {
        assert.ok(Array.isArray(q.options) && q.options.length === 4, `${q.id} 应有 4 个选项`);
        assert.deepEqual(q.options.map((o) => o.key), ['A', 'B', 'C', 'D']);
        for (const o of q.options) assert.ok(o.text && o.text.trim().length > 0, `${q.id} 选项 ${o.key} 为空`);
        assert.match(String(q.answer), /^[A-D]$/, `${q.id} 单选答案应为 A-D`);
      } else if (q.type === 'fill') {
        assert.ok(q.answer && String(q.answer).trim().length > 0, `${q.id} 填空缺答案`);
        assert.ok(q.answerText && q.answerText.trim().length > 0, `${q.id} 填空缺 answerText`);
      } else {
        assert.equal(q.type, 'short', `${q.id} 题型非法`);
        assert.equal(q.answer, null, `${q.id} 主观题 answer 应为 null`);
        assert.ok(q.answerText && q.answerText.trim().length > 0, `${q.id} 主观题缺 answerText`);
      }
    }
  }
  assert.deepEqual([...seenSubjects].sort(), ['chemistry', 'math', 'physics', 'politics']);
});

test('文本真题卷：官方答案与 GAOKAO-Bench 源一致（抽样）', () => {
  const { paper: phyPaper, questions: phy } = loadPaper('gk-2017-phy');
  assert.deepEqual(phy.filter((q) => q.type === 'single').map((q) => q.answer), ['A', 'C', 'B', 'B']);
  assert.deepEqual(phyPaper.choiceAnswerKey, ['A', 'C', 'B', 'B']);
  assert.equal(phy.find((q) => q.number === 11).score, 12);
  assert.equal(phy.find((q) => q.number === 12).score, 20);

  const { paper: chemPaper, questions: chem } = loadPaper('gk-2016-chem');
  assert.deepEqual(chem.filter((q) => q.type === 'single').map((q) => q.answer), ['B', 'B', 'A', 'C', 'B', 'C', 'D']);
  assert.deepEqual(chemPaper.choiceAnswerKey, ['B', 'B', 'A', 'C', 'B', 'C', 'D']);
  assert.equal(chem.find((q) => q.number === 8).score, 14);
  assert.equal(chem.find((q) => q.number === 10).score, 15);

  const { paper: polPaper, questions: pol } = loadPaper('gk-2015-pol');
  assert.deepEqual(pol.filter((q) => q.type === 'single').map((q) => q.answer), [
    'A', 'C', 'A', 'C', 'A', 'C', 'D', 'B', 'D', 'A', 'B', 'D',
  ]);
  assert.deepEqual(polPaper.choiceAnswerKey, ['A', 'C', 'A', 'C', 'A', 'C', 'D', 'B', 'D', 'A', 'B', 'D']);
  assert.equal(pol.find((q) => q.number === 13).score, 26);
  assert.equal(pol.find((q) => q.number === 14).score, 26);

  const { paper: mathPaper, questions: math } = loadPaper('gk-2020-math');
  // 数学卷题号不连续，不设 choiceAnswerKey，判分回退到题面 answer
  assert.equal(mathPaper.choiceAnswerKey, undefined);
  const mathByNumber = new Map(math.map((q) => [q.number, q]));
  assert.deepEqual(
    [1, 2, 3, 4, 5, 6, 7, 9, 10, 11, 12].map((n) => mathByNumber.get(n).answer),
    ['C', 'D', 'B', 'C', 'B', 'D', 'A', 'D', 'D', 'A', 'A'],
  );
  assert.equal(mathByNumber.get(14).answer, '240');
  assert.equal(mathByNumber.get(16).answer, '(2)(3)');
  for (const n of [17, 18, 21, 22, 23]) assert.equal(mathByNumber.get(n).type, 'short');
  assert.deepEqual([...mathByNumber.keys()].sort((a, b) => a - b), [1, 2, 3, 4, 5, 6, 7, 9, 10, 11, 12, 14, 16, 17, 18, 21, 22, 23]);
});

test('文本真题卷：所有数学片段可被 KaTeX 渲染，无残留 tabular', () => {
  let segments = 0;
  const failures = [];
  for (const id of GK_IDS) {
    const { questions } = loadPaper(id);
    for (const q of questions) {
      const fields = [
        ['stemText', q.stemText],
        ['answer', q.answer],
        ['answerText', q.answerText],
        ['analysisText', q.analysisText],
        ...(q.options ?? []).map((o) => [`option ${o.key}`, o.text]),
      ];
      for (const [field, text] of fields) {
        if (!text) continue;
        if (text.includes('\\begin{tabular}')) failures.push(`${q.id} ${field}: 残留 tabular`);
        for (const m of text.matchAll(MATH_RE)) {
          segments += 1;
          const display = m[1] !== undefined;
          const tex = display ? m[1] : m[2];
          try {
            katex.renderToString(tex, { throwOnError: true, displayMode: display, strict: 'ignore' });
          } catch (err) {
            failures.push(`${q.id} ${field}: ${err.message.split('\n')[0]} | ${tex.slice(0, 80)}`);
          }
        }
      }
    }
  }
  assert.equal(failures.length, 0, failures.slice(0, 5).join('\n'));
  assert.ok(segments > 400, `应覆盖大量数学片段，实际 ${segments}`);
});

test('文本卷引擎：选择题按 choiceAnswerKey 判分，缺省回退题面 answer', () => {
  assert.equal(CHOICE_EXAM_MINUTES, 30);
  const { paper: phyPaper, questions: phy } = loadPaper('gk-2017-phy');
  const phyChoice = choiceQuestions(phy);
  assert.equal(phyChoice.length, 4);
  const phySession = makePaperExam(phyPaper, phyChoice);
  assert.equal(phySession.durationMinutes, 30);
  assert.equal(phySession.maxScore, 24);
  // 答对 3 题（q01 A、q02 C、q04 B），q03 答 A 但官方答案 B
  const phyGraded = gradePaperExam(
    { ...phySession, answers: { 'gk-2017-phy-q01': 'A', 'gk-2017-phy-q02': 'C', 'gk-2017-phy-q03': 'A', 'gk-2017-phy-q04': 'B' } },
    phyChoice,
    phyPaper.choiceAnswerKey,
  );
  assert.equal(phyGraded.status, 'submitted');
  assert.equal(phyGraded.score, 18);
  assert.equal(phyGraded.correctCount, 3);
  assert.equal(phyGraded.maxScore, 24);

  const { paper: mathPaper, questions: math } = loadPaper('gk-2020-math');
  const mathChoice = choiceQuestions(math);
  assert.equal(mathChoice.length, 11);
  const mathSession = makePaperExam(mathPaper, mathChoice);
  assert.equal(mathSession.maxScore, 55);
  const mathAnswers = Object.fromEntries(mathChoice.map((q) => [q.id, q.answer]));
  const mathGraded = gradePaperExam({ ...mathSession, answers: mathAnswers }, mathChoice, mathPaper.choiceAnswerKey);
  assert.equal(mathGraded.score, 55);
  assert.equal(mathGraded.correctCount, 11);
  const mathEmpty = gradePaperExam({ ...mathSession, answers: {} }, mathChoice, mathPaper.choiceAnswerKey);
  assert.equal(mathEmpty.score, 0);
  // 题号不连续时不能按索引错位取值：q09 的答案应取自 question.answer 而非 answerKey[8]
  const q09 = mathChoice.find((q) => q.number === 9);
  assert.equal(officialChoiceAnswer(q09, undefined), q09.answer);
  assert.equal(officialChoiceAnswer(q09, mathPaper.choiceAnswerKey), q09.answer);
});

test('文本卷引擎接线：三视图与适配层均支持文本字段且保留图片卷路径', () => {
  const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
  const index = read('src/papers/index.ts');
  for (const field of ['stemText', 'analysisText', 'answerText', 'options?: PaperOption[]']) {
    assert.ok(index.includes(field), `src/papers/index.ts 应声明 ${field}`);
  }
  assert.match(index, /interface PaperOption\s*\{[^}]*key: string;[^}]*text: string;/s);

  const adapt = read('src/papers/adapt.ts');
  assert.match(adapt, /stemText/);
  assert.match(adapt, /answerText/);
  assert.match(adapt, /analysisText/);
  assert.match(adapt, /options/);
  // 图片卷路径仍保留
  assert.match(adapt, /stemImage/);
  assert.match(adapt, /analysisImage/);

  const preview = read('src/views/PaperPreview.tsx');
  assert.match(preview, /<Markdown source=\{question\.stemText\} \/>/);
  assert.match(preview, /<Markdown source=\{question\.answerText\} \/>/);
  assert.match(preview, /<Markdown source=\{question\.analysisText\} \/>/);
  assert.match(preview, /question\.options\?\.length/);
  assert.match(preview, /<Markdown inline source=\{option\.text\} \/>/);
  assert.match(preview, /paper-option-key/);
  assert.match(preview, /stemImage/);
  assert.match(preview, /analysisImage/);
  assert.match(preview, /answerImage/);

  const exam = read('src/views/PaperExam.tsx');
  assert.match(exam, /<Markdown source=\{current\.stemText\} \/>/);
  assert.match(exam, /<Markdown inline source=\{text\} \/>/);
  assert.match(exam, /optionText/);
  assert.match(exam, /CHOICE_EXAM_MINUTES/);

  const result = read('src/views/PaperResult.tsx');
  assert.match(result, /<Markdown source=\{question\.stemText\} \/>/);
  assert.match(result, /<Markdown source=\{question\.answerText\} \/>/);
  assert.match(result, /<Markdown source=\{question\.analysisText\} \/>/);

  const check = read('scripts/check-content.mjs');
  assert.match(check, /stemText/);
  assert.match(check, /answerText/);
  assert.match(check, /analysisText/);
  assert.match(check, /options/);
  // 图片卷仍要求题干图
  assert.match(check, /缺题干图/);
});
