import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

/**
 * P4 回归：近两年（2025/2026）重庆卷 / 全国 II 卷真题入库 + 全库卷级/题级标签补齐。
 * 数据层直接读 content/papers 的 JSON（Node 侧无 Vite import.meta.glob）。
 */

const ROOT = process.cwd();
const PAPERS_DIR = path.join(ROOT, 'content', 'papers');
const KNOWLEDGE_DIR = path.join(ROOT, 'content', 'knowledge');

const EXAM_TIERS = ['gaokao-national', 'gaokao-national-2', 'gaokao-provincial', 'yizhen-mock', 'custom'];
const TIERS = ['basic', 'standard', 'finale'];

const SUBJECT_NAMES = {
  chinese: '语文',
  math: '数学',
  english: '英语',
  physics: '物理',
  chemistry: '化学',
  biology: '生物',
  politics: '政治',
  history: '历史',
  geography: '地理',
};

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

function loadPaper(id) {
  const dir = path.join(PAPERS_DIR, id);
  const paper = readJson(path.join(dir, 'paper.json'));
  const questions = paper.questionIds.map((qid) => {
    const m = String(qid).match(/(q\d+)$/);
    assert.ok(m, `${id} 的 questionId 应形如 …-qNN：${qid}`);
    return readJson(path.join(dir, `${m[1]}.json`));
  });
  return { id, paper, questions };
}

function loadAllPapers() {
  return fs
    .readdirSync(PAPERS_DIR, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && fs.existsSync(path.join(PAPERS_DIR, entry.name, 'paper.json')))
    .map((entry) => loadPaper(entry.name))
    .sort((a, b) => a.id.localeCompare(b.id));
}

function loadKpIds() {
  const ids = new Set();
  for (const name of fs.readdirSync(KNOWLEDGE_DIR)) {
    if (!name.endsWith('.json')) continue;
    const list = readJson(path.join(KNOWLEDGE_DIR, name));
    for (const kp of Array.isArray(list) ? list : list.knowledge ?? []) ids.add(kp.id);
  }
  return ids;
}

const ALL = loadAllPapers();
const BY_ID = new Map(ALL.map((entry) => [entry.id, entry]));

/** 2025/2026 重庆卷、全国 II 卷四科覆盖矩阵（paperId 为入库的整卷 id） */
const RECENT_MATRIX = [
  { year: 2025, subjectId: 'math', region: '全国', examTier: 'gaokao-national-2', paperId: 'gk-2025-math', textStructured: true },
  { year: 2026, subjectId: 'math', region: '全国', examTier: 'gaokao-national-2', paperId: 'gk-2026-math', textStructured: true },
  { year: 2025, subjectId: 'physics', region: '重庆', examTier: 'gaokao-provincial', paperId: 'cq-2025-phy', textStructured: true },
  { year: 2026, subjectId: 'physics', region: '重庆', examTier: 'gaokao-provincial', paperId: 'cq-2026-phy', textStructured: true },
  { year: 2025, subjectId: 'chemistry', region: '重庆', examTier: 'gaokao-provincial', paperId: 'cq-2025-chem', textStructured: true },
  // 2026 重庆化学沿用既有图片卷（cq-2026-chem），本轮只补卷级/题级标签
  { year: 2026, subjectId: 'chemistry', region: '重庆', examTier: 'gaokao-provincial', paperId: 'cq-2026-chem', textStructured: false },
  { year: 2025, subjectId: 'politics', region: '重庆', examTier: 'gaokao-provincial', paperId: 'cq-2025-pol', textStructured: true },
  { year: 2026, subjectId: 'politics', region: '重庆', examTier: 'gaokao-provincial', paperId: 'cq-2026-pol', textStructured: true },
];

const NEW_TEXT_PAPERS = RECENT_MATRIX.filter((entry) => entry.textStructured).map((entry) => entry.paperId);

test('近两年真题覆盖：物化政数 × 重庆/全国 II × 2025/2026 八格齐全', () => {
  for (const cell of RECENT_MATRIX) {
    const matches = ALL.filter(
      (entry) =>
        entry.paper.year === cell.year &&
        entry.paper.subjectId === cell.subjectId &&
        entry.paper.region === cell.region &&
        entry.paper.examTier === cell.examTier,
    );
    assert.ok(
      matches.length >= 1,
      `缺少 ${cell.year} 年 ${cell.region} ${cell.subjectId} 卷（examTier=${cell.examTier}）`,
    );
    const entry = BY_ID.get(cell.paperId);
    assert.ok(entry, `缺少整卷 ${cell.paperId}`);
    assert.equal(entry.paper.year, cell.year);
    assert.equal(entry.paper.subjectId, cell.subjectId);
    assert.equal(entry.paper.region, cell.region);
    assert.equal(entry.paper.examTier, cell.examTier);
    assert.equal(entry.paper.subjectName, SUBJECT_NAMES[cell.subjectId]);
    assert.equal(entry.paper.reviewStatus, 'draft');
    assert.ok(entry.paper.title.includes(String(cell.year)), `${cell.paperId} 标题应含年份`);
    assert.ok(entry.questions.length > 0, `${cell.paperId} 无题目`);
  }
});

test('新增 7 张公开源文本卷：逐题结构化（题干/选项/答案/解析/知识点），非图片裁切', () => {
  const kpIds = loadKpIds();
  assert.ok(kpIds.size > 300, '知识点库应可读');
  assert.equal(NEW_TEXT_PAPERS.length, 7);

  for (const id of NEW_TEXT_PAPERS) {
    const { paper, questions } = BY_ID.get(id);
    // 公开来源：不是合成卷，也不是“用户提供的个人材料”
    assert.notEqual(paper.source.type, 'composed');
    assert.ok(paper.source.publisher && paper.source.publisher.trim(), `${id} 缺来源发布方`);
    assert.ok(paper.source.note && paper.source.note.trim(), `${id} 缺来源说明`);
    assert.match(paper.source.note, /github|zizzs|自主选拔在线|公开/, `${id} 来源说明应指向公开出处`);
    assert.ok(!/用户提供|个人备考/.test(paper.source.note), `${id} 不应是个人提供材料`);
    assert.ok(
      paper.notes.some((note) => /来源|转录|转写|抽取|文本层/.test(note)),
      `${id} 备注应说明来源与结构化方式`,
    );
    assert.equal(paper.reviewStatus, 'draft');
    assert.equal(paper.source.type === 'text-latex' || paper.source.type === '公开真题图片', true);

    // 题号严格递增，卷面分 = 题目分值合计 = 板块分值合计
    for (let i = 1; i < questions.length; i += 1) {
      assert.ok(questions[i].number > questions[i - 1].number, `${id} 题号应严格递增`);
    }
    assert.equal(paper.questionIds.length, questions.length);
    assert.equal(questions.reduce((sum, q) => sum + q.score, 0), paper.score, `${id} 题目分值合计应等于卷面分`);
    assert.equal(paper.sections.reduce((sum, s) => sum + s.score, 0), paper.score, `${id} 板块分值合计应等于卷面分`);

    let choiceCount = 0;
    let shortCount = 0;
    for (const q of questions) {
      assert.equal(q.paperId, paper.id);
      assert.ok(EXAM_TIERS.includes(paper.examTier));
      assert.ok(TIERS.includes(q.tier), `${q.id} 缺 tier`);
      assert.ok(q.kpIds.length > 0, `${q.id} 缺知识点`);
      for (const kpId of q.kpIds) assert.ok(kpIds.has(kpId), `${q.id} 引用了不存在的知识点 ${kpId}`);
      assert.equal(q.answerKind, 'official', `${q.id} 应为官方答案`);
      assert.ok(['draft', 'crop-ok'].includes(q.reviewStatus), `${q.id} 审核状态异常`);
      assert.ok(q.analysisText && q.analysisText.trim().length > 0, `${q.id} 缺解析文本`);
      assert.ok(q.stemText && q.stemText.trim().length >= 8, `${q.id} 缺题干文本`);
      assert.ok(!q.stemImage && !q.analysisImage && !q.answerImage, `${q.id} 文本卷不应依赖图片`);

      if (q.type === 'single' || q.type === 'multi') {
        choiceCount += 1;
        assert.equal(q.options?.length, 4, `${q.id} 应有 4 个选项`);
        assert.deepEqual(
          q.options.map((o) => o.key),
          ['A', 'B', 'C', 'D'],
          `${q.id} 选项键应为 A/B/C/D`,
        );
        for (const opt of q.options) assert.ok(opt.text && opt.text.trim().length > 0, `${q.id} 选项文本为空`);
        if (q.type === 'single') assert.match(q.answer, /^[A-D]$/, `${q.id} 单选答案格式`);
        else assert.match(q.answer, /^[A-D]{2,4}$/, `${q.id} 多选答案格式`);
      } else if (q.type === 'fill') {
        assert.ok(String(q.answer ?? '').trim().length > 0, `${q.id} 填空题缺答案`);
      } else if (q.type === 'short') {
        shortCount += 1;
        assert.equal(q.answer, null, `${q.id} 综合题 answer 应为 null`);
        assert.ok(q.answerText && q.answerText.trim().length > 0, `${q.id} 综合题缺参考答案`);
      } else {
        assert.fail(`${q.id} 未知题型 ${q.type}`);
      }
    }
    assert.ok(choiceCount > 0, `${id} 应含选择题`);
    assert.ok(shortCount > 0 || questions.some((q) => q.type === 'fill'), `${id} 应含非选择题`);
  }
});

test('全库卷级标签：examTier 合法、paperTags 含学科/地区/年份/卷型且与 examTier 一致', () => {
  assert.equal(ALL.length, 16, '真题整卷应为 16 张');
  const tierBySubject = new Map();
  for (const { id, paper } of ALL) {
    assert.ok(EXAM_TIERS.includes(paper.examTier), `${id} examTier 非法：${paper.examTier}`);
    assert.notEqual(paper.source.type, 'composed', `${id} 应为整卷而非合成卷`);
    assert.ok(paper.source.publisher && paper.source.publisher.trim(), `${id} 缺来源发布方`);
    assert.ok(Array.isArray(paper.paperTags) && paper.paperTags.length >= 6, `${id} 缺 paperTags`);
    for (const tag of paper.paperTags) {
      assert.equal(typeof tag, 'string');
      assert.ok(tag.trim().length > 0, `${id} 存在空标签`);
    }
    assert.equal(new Set(paper.paperTags).size, paper.paperTags.length, `${id} paperTags 有重复`);
    for (const required of ['高考', '真题', paper.subjectName, paper.region, String(paper.year)]) {
      assert.ok(paper.paperTags.includes(required), `${id} paperTags 缺「${required}」`);
    }
    const expectedTierTag =
      paper.examTier === 'gaokao-national'
        ? '全国卷'
        : paper.examTier === 'gaokao-national-2'
          ? '全国II'
          : paper.examTier === 'gaokao-provincial'
            ? `${paper.region}卷`
            : null;
    if (expectedTierTag) assert.ok(paper.paperTags.includes(expectedTierTag), `${id} paperTags 缺卷型「${expectedTierTag}」`);
    if (paper.examTier === 'gaokao-national-2') assert.ok(paper.paperTags.includes('新高考'), `${id} 全国 II 卷应带「新高考」`);
    // 卷型与学科组合唯一：同一学科同一卷型同一地区同一年的卷只应有一张
    const key = [paper.subjectId, paper.examTier, paper.region, paper.year].join('|');
    const seen = tierBySubject.get(key) ?? [];
    seen.push(id);
    tierBySubject.set(key, seen);
  }
  for (const [key, ids] of tierBySubject) {
    assert.equal(ids.length, 1, `卷型组合重复：${key} → ${ids.join(', ')}`);
  }
  // 明确的卷型归属
  for (const id of ['gk-2015-pol', 'gk-2016-chem', 'gk-2017-phy', 'gk-2020-math']) {
    assert.equal(BY_ID.get(id).paper.examTier, 'gaokao-national', `${id} 应为全国卷`);
  }
  for (const id of ['gk-2025-math', 'gk-2026-math']) {
    assert.equal(BY_ID.get(id).paper.examTier, 'gaokao-national-2', `${id} 应为全国 II 卷`);
  }
  for (const id of ['cq-2025-chem', 'cq-2025-phy', 'cq-2025-pol', 'cq-2026-chem', 'cq-2026-phy', 'cq-2026-pol', 't51-cq-2025-math', 't51-cq-2026-math', 't51-shx-2026-physics', 't51-shx-2026-politics']) {
    assert.equal(BY_ID.get(id).paper.examTier, 'gaokao-provincial', `${id} 应为省级卷`);
  }
});

test('全库题级标签：tier 与难度一致、tags 为题目级主题标签、kpIds 合法、无空标签/重复', () => {
  const kpIds = loadKpIds();
  let totalQuestions = 0;
  for (const { id, paper, questions } of ALL) {
    for (const q of questions) {
      totalQuestions += 1;
      assert.ok(TIERS.includes(q.tier), `${q.id} tier 非法：${q.tier}`);
      const expectedTier = q.difficulty <= 2 ? 'basic' : q.difficulty === 3 ? 'standard' : 'finale';
      assert.equal(q.tier, expectedTier, `${q.id} tier 应随 difficulty=${q.difficulty} 取 ${expectedTier}`);
      assert.ok(Array.isArray(q.tags) && q.tags.length >= 2, `${q.id} 缺题目级 tags`);
      for (const tag of q.tags) {
        assert.equal(typeof tag, 'string');
        assert.ok(tag.trim().length > 0, `${q.id} 存在空标签`);
      }
      assert.equal(new Set(q.tags).size, q.tags.length, `${q.id} tags 有重复`);
      assert.ok(!q.tags.includes('高考') && !q.tags.includes('真题'), `${q.id} tags 不应混入卷级通用标签`);
      assert.ok(
        q.tags.some((tag) => !paper.paperTags.includes(tag)),
        `${q.id} 至少应有一个题目级主题标签（当前 ${JSON.stringify(q.tags)}）`,
      );
      assert.ok(q.kpIds.length > 0, `${q.id} 缺知识点`);
      for (const kpId of q.kpIds) assert.ok(kpIds.has(kpId), `${q.id} 引用了不存在的知识点 ${kpId}`);
    }
  }
  assert.equal(totalQuestions, 215, '真题题目总数应为 215');
});

test('近两年卷的答案状态：新增文本卷全为官方答案，t51 待核验卷保持 needs-review', () => {
  for (const id of NEW_TEXT_PAPERS) {
    const { paper, questions } = BY_ID.get(id);
    assert.notEqual(paper.reviewStatus, 'needs-review', `${id} 不应停在待核验`);
    assert.ok(questions.every((q) => q.answerKind === 'official'), `${id} 应全部为官方答案`);
  }
  for (const id of ['t51-cq-2025-math', 't51-cq-2026-math', 't51-shx-2026-physics', 't51-shx-2026-politics']) {
    const { paper, questions } = BY_ID.get(id);
    assert.equal(paper.reviewStatus, 'needs-review', `${id} 图片骨架卷应保持 needs-review`);
    assert.ok(questions.every((q) => q.tags.includes('待人工核验')), `${id} 应保留待人工核验标签`);
  }
});
