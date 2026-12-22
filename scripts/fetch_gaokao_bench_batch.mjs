#!/usr/bin/env node
/**
 * 批量生成 GAOKAO-Bench 2010–2022 文本真题卷（gb-<year>-<subject>）。
 *
 * 从 work/gaokao-cache/ 的 GAOKAO-Bench 结构化数据（Data/Objective_Questions 与
 * Data/Subjective_Questions 的 2010-2022 物化政数 JSON）按「年份 + 卷别」整组抽取：
 *   数学 5 套 · 物理 5 套 · 化学 5 套 · 政治 5 套 = 20 套 / 219 题
 * 每套卷保留源题号（可跳号），题目、选项、官方答案、解析均为文本 + LaTeX。
 *
 * 用法：node scripts/fetch_gaokao_bench_batch.mjs [--dry-run]
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, unlinkSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const CACHE_DIR = join(ROOT, 'work/gaokao-cache');
const LEGACY_DIR = join(ROOT, 'work/gaokao-bench');
const OUT_DIR = join(ROOT, 'content/papers');
const SOURCE_PAGE = 'GAOKAO-Bench';

const SUBJECTS = {
  math: { name: '数学', durationMinutes: 120, sources: ['Math_I_MCQs', 'Math_I_Fill-in-the-Blank', 'Math_I_Open-ended_Questions'] },
  physics: { name: '物理', durationMinutes: 60, sources: ['Physics_MCQs', 'Physics_Open-ended_Questions'] },
  chemistry: { name: '化学', durationMinutes: 50, sources: ['Chemistry_MCQs', 'Chemistry_Open-ended_Questions'] },
  politics: { name: '政治', durationMinutes: 60, sources: ['Political_Science_MCQs', 'Political_Science_Open-ended_Questions'] },
};

/** 20 套：每科 5 个不同年份的完整卷组（排除已由 gk-* 收录的 4 个卷组）。 */
const SELECTED = [
  { subjectId: 'math', year: 2017, category: '（新课标ⅱ）' },
  { subjectId: 'math', year: 2019, category: '（新课标ⅱ）' },
  { subjectId: 'math', year: 2011, category: '（新课标）' },
  { subjectId: 'math', year: 2014, category: '（新课标ⅰ）' },
  { subjectId: 'math', year: 2010, category: '（新课标）' },
  { subjectId: 'physics', year: 2020, category: '（新课标ⅱ）' },
  { subjectId: 'physics', year: 2011, category: '（新课标）' },
  { subjectId: 'physics', year: 2014, category: '（新课标ⅱ）' },
  { subjectId: 'physics', year: 2016, category: '（新课标ⅰ）' },
  { subjectId: 'physics', year: 2019, category: '（新课标ⅲ）' },
  { subjectId: 'chemistry', year: 2012, category: '（新课标）' },
  { subjectId: 'chemistry', year: 2010, category: '（全国卷ⅱ）' },
  { subjectId: 'chemistry', year: 2011, category: '（新课标）' },
  { subjectId: 'chemistry', year: 2014, category: '（新课标ⅰ）' },
  { subjectId: 'chemistry', year: 2015, category: '（新课标ⅱ）' },
  { subjectId: 'politics', year: 2017, category: '（新课标ⅱ）' },
  { subjectId: 'politics', year: 2018, category: '（新课标ⅰ）' },
  { subjectId: 'politics', year: 2014, category: '（新课标ⅰ）' },
  { subjectId: 'politics', year: 2010, category: '（新课标）' },
  { subjectId: 'politics', year: 2011, category: '（新课标）' },
];

const TEXT_FIXES = [
  [/㲴/g, '氘'],
  [/坚直/g, '竖直'],
  [/点晴/g, '点睛'],
  [/领城/g, '领域'],
  [/老昊/g, '老吴'],
  [/吸纳阿亮就业/g, '吸纳就业'],
];

function readJson(file) {
  return JSON.parse(readFileSync(file, 'utf8'));
}

function writeJson(file, data) {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, `${JSON.stringify(data, null, 2)}\n`, 'utf8');
}

function normCategory(value) {
  return String(value ?? '').replace(/\s+/g, '');
}

function fixOcr(text) {
  let out = text;
  for (const [pattern, to] of TEXT_FIXES) out = out.replace(pattern, to);
  return out;
}

function clean(text) {
  return fixOcr(String(text ?? '').replace(/\r\n?/g, '\n').replace(/[ \t]+\n/g, '\n').trim());
}

function stripNumber(text, number) {
  return text.replace(new RegExp(`^\\s*${number}\\s*[.．、]\\s*`), '').trim();
}

function convertTables(text) {
  return text.replace(/\\begin\{tabular\}(\{[^}]*\})([\s\S]*?)\\end\{tabular\}/g, (_m, spec, body) => {
    const inner = body
      .replace(/\$/g, '')
      .replace(/\\hline/g, '\\hline ')
      .trim();
    return `$$\n\\begin{array}${spec}\n${inner}\n\\end{array}\n$$`;
  });
}

function stripAnalysisMarkers(text) {
  return text.replace(/^【(?:详解|分析|解析)】\}?\s*/u, '').trim();
}

function splitOptions(text, number) {
  const cleaned = stripNumber(clean(text), number);
  const re = /(?:^|[\s\u3000])([A-D])\s*[.．、]/g;
  const markers = [];
  let match;
  while ((match = re.exec(cleaned)) !== null) {
    markers.push({ key: match[1], start: match.index, end: match.index + match[0].length });
  }
  let runStart = -1;
  for (let i = markers.length - 4; i >= 0; i -= 1) {
    if (markers[i].key === 'A' && markers[i + 1].key === 'B' && markers[i + 2].key === 'C' && markers[i + 3].key === 'D') {
      runStart = i;
      break;
    }
  }
  if (runStart < 0) return null;
  const stem = cleaned.slice(0, markers[runStart].start).trim();
  const options = [];
  for (let i = 0; i < 4; i += 1) {
    const marker = markers[runStart + i];
    const next = i < 3 ? markers[runStart + i + 1].start : cleaned.length;
    options.push({ key: marker.key, text: convertTables(cleaned.slice(marker.end, next).trim()) });
  }
  return { stem: convertTables(stem), options };
}

function questionId(paperId, number) {
  return `${paperId}-q${String(number).padStart(2, '0')}`;
}

function leadingNumber(text) {
  const match = String(text ?? '').match(/^[\s\u3000]*(\d+)\s*[.．、]/);
  if (!match) return null;
  return Number(match[1]);
}

function loadSource(name) {
  const files = [join(CACHE_DIR, `${name}.json`), join(LEGACY_DIR, `2010-2022_${name}.json`)];
  for (const file of files) {
    if (existsSync(file)) return readJson(file);
  }
  throw new Error(`缺少 GAOKAO-Bench 源数据：${name}`);
}

function loadKnowledgeMap() {
  const dir = join(ROOT, 'content/knowledge');
  const map = new Map();
  for (const file of readdirSync(dir).filter((f) => f.endsWith('.json'))) {
    for (const kp of readJson(join(dir, file))) map.set(kp.id, kp);
  }
  return map;
}

function prettyCategory(category) {
  const s = normCategory(category)
    .replace(/[（）()]/g, '')
    .replace(/ⅰ/g, 'Ⅰ')
    .replace(/ⅱ/g, 'Ⅱ')
    .replace(/ⅲ/g, 'Ⅲ');
  if (s === '新课标') return '新课标卷';
  if (s.startsWith('新课标') && !s.endsWith('卷')) return `${s}卷`;
  return s;
}

/** 知识点关键词（按学科）；命中多个时取前 3 个，未命中回退到该科宽泛知识点。 */
const KP_RULES = {
  math: [
    [/集合|交集|并集|补集|子集/, ['math-set']],
    [/复数|虚部|共轭/, ['math-complex']],
    [/向量/, ['math-vector', 'math-vector-dot']],
    [/不等式|线性规划|最大值.*最小值/, ['math-inequality']],
    [/导数|切线|极值|单调|零点/, ['math-derivative']],
    [/三角函数|正弦|余弦|三角形|解三角形/, ['math-trig', 'math-triangle']],
    [/数列|等差|等比|前.?项和/, ['math-sequence']],
    [/三棱|四棱|棱锥|棱柱|圆锥|圆柱|球|空间几何|立体/, ['math-solid']],
    [/椭圆|双曲线|抛物线|离心率|直线与圆|圆的方程/, ['math-conic-def']],
    [/概率|随机|分布列|期望|方差/, ['math-probability', 'math-random-var']],
    [/统计|频率|中位数|平均数|回归|独立性检验/, ['math-statistics']],
    [/排列|组合|二项式/, ['math-counting']],
    [/程序框图|算法/, ['math-logic']],
  ],
  physics: [
    [/动量|碰撞|反冲/, ['phy-momentum', 'phy-momentum-conservation']],
    [/带电粒子|洛伦兹/, ['phy-lorentz', 'phy-charged-particle']],
    [/电磁感应|法拉第|楞次/, ['phy-induction', 'phy-faraday']],
    [/电场|电势|电容|库仑/, ['phy-electric-field', 'phy-potential']],
    [/磁场|安培/, ['phy-magnetic-field', 'phy-ampere']],
    [/圆周运动/, ['phy-circular']],
    [/万有引力|天体|卫星/, ['phy-gravity', 'phy-space']],
    [/牛顿|加速度|受力|平衡|摩擦力/, ['phy-newton', 'phy-force-balance']],
    [/机械能|动能定理|功率/, ['phy-mechanical-energy', 'phy-work']],
    [/机械波|波的/, ['phy-mechanical-wave', 'phy-wave-properties']],
    [/简谐|振动/, ['phy-shm']],
    [/光电|光子/, ['phy-photoelectric']],
    [/原子|能级/, ['phy-atomic']],
    [/核反应|核能|衰变/, ['phy-nuclear']],
    [/折射|全反射|光的干涉|几何光学/, ['phy-geometric-optics']],
    [/热力学|内能|分子动理论/, ['phy-thermal-basic', 'phy-thermo-first']],
    [/气体/, ['phy-gas-laws']],
    [/电路|电阻|欧姆/, ['phy-circuit', 'phy-ohm']],
    [/变压器|远距离输电/, ['phy-transformer']],
    [/交变电流/, ['phy-ac']],
    [/平抛/, ['phy-projectile']],
    [/匀变速|直线运动|运动学/, ['phy-kinematics']],
  ],
  chemistry: [
    [/化学式|化合价/, ['chem-formula']],
    [/物质的量|摩尔|阿伏加德罗/, ['chem-mole']],
    [/离子方程式|离子共存|离子检验/, ['chem-ion-equation', 'chem-ions']],
    [/氧化还原/, ['chem-redox']],
    [/元素周期表|周期律|原子结构|核素/, ['chem-periodic-law', 'chem-atomic-structure']],
    [/化学键|分子结构|晶体/, ['chem-chemical-bond', 'chem-crystal']],
    [/反应热|焓变|盖斯定律/, ['chem-enthalpy', 'chem-hess']],
    [/反应速率/, ['chem-rate']],
    [/化学平衡/, ['chem-equilibrium', 'chem-equilibrium-shift']],
    [/电解|原电池|电极反应|电化学/, ['chem-electrochem', 'chem-galvanic']],
    [/有机物|有机化学|烃|醇|醛|羧酸|酯|同分异构/, ['chem-organic-basic', 'chem-organic-reaction']],
    [/实验|装置|操作|分离|提纯/, ['chem-experiment-design', 'chem-separation']],
    [/工艺流程|流程题/, ['chem-process-basic']],
    [/水解|电离|pH|水的电离/, ['chem-water-ionization', 'chem-salt-hydrolysis']],
    [/沉淀|Ksp|溶度积/, ['chem-precipitation']],
    [/化学平衡常数|平衡常数/, ['chem-equilibrium-calc']],
  ],
  politics: [
    [/经济|市场|企业|消费|财政|税收|金融|价格|产业|发展理念/, ['pol-m2']],
    [/政治|政府|中国共产党|人大|政协|民族|基层|法治|依法治国|国家性质/, ['pol-m3']],
    [/哲学|物质|意识|规律|联系|发展观|矛盾|实践|真理|价值|文化/, ['pol-m4']],
    [/国际|主权|联合国|世界多极化|外交|全球化|国际组织/, ['pol-m5']],
    [/法律|合同|侵权|婚姻|劳动|诉讼|民事/, ['pol-m6']],
    [/逻辑|思维|判断|推理|概念/, ['pol-m7']],
    [/中国特色社会主义|新时代|改革开放|社会主义|中国梦/, ['pol-m1']],
  ],
};

const KP_FALLBACK = {
  math: ['math-func'],
  physics: ['phy-kinematics'],
  chemistry: ['chem-basic'],
  politics: ['pol-m1'],
};

function pickKpIds(subjectId, haystack) {
  const hits = [];
  for (const [pattern, ids] of KP_RULES[subjectId]) {
    if (pattern.test(haystack)) {
      for (const id of ids) if (!hits.includes(id)) hits.push(id);
      if (hits.length >= 3) break;
    }
  }
  return hits.length ? hits.slice(0, 3) : KP_FALLBACK[subjectId];
}

function inferDifficulty(type, index, total) {
  const ratio = total <= 1 ? 0 : index / (total - 1);
  if (type === 'short') return ratio >= 0.75 ? 4 : 3;
  if (type === 'multi') return 3;
  if (type === 'fill') return 3;
  if (ratio < 0.3) return 1;
  if (ratio < 0.7) return 2;
  return 3;
}

function baseQuestion(raw, item, paper) {
  return {
    id: questionId(paper.id, item.number),
    paperId: paper.id,
    number: item.number,
    section: item.section,
    type: item.type,
    score: item.score,
    answerKind: 'official',
    sourcePage: SOURCE_PAGE,
    analysisPage: SOURCE_PAGE,
    reviewStatus: 'crop-ok',
    tags: [...item.tags],
    kpIds: [...item.kpIds],
    difficulty: item.difficulty,
    tier: item.difficulty <= 2 ? 'basic' : item.difficulty >= 4 ? 'finale' : 'standard',
  };
}

function buildChoice(raw, item, paper) {
  const parsed = splitOptions(raw.question, item.number);
  if (!parsed) throw new Error(`${paper.id} 第 ${item.number} 题：未能解析 A/B/C/D 选项`);
  const rawAnswer = Array.isArray(raw.answer) ? raw.answer.join('') : String(raw.answer ?? '');
  const answer = [...new Set(rawAnswer.toUpperCase().replace(/[^A-D]/g, ''))].sort().join('');
  if (item.type === 'single' && !/^[A-D]$/.test(answer)) {
    throw new Error(`${paper.id} 第 ${item.number} 题：单选答案不是 A–D（${JSON.stringify(raw.answer)}）`);
  }
  if (item.type === 'multi' && !/^[A-D]{2,4}$/.test(answer)) {
    throw new Error(`${paper.id} 第 ${item.number} 题：多选答案非法（${JSON.stringify(raw.answer)}）`);
  }
  return {
    ...baseQuestion(raw, item, paper),
    stemText: parsed.stem,
    options: parsed.options,
    answer,
    analysisText: convertTables(stripAnalysisMarkers(clean(raw.analysis))),
  };
}

function buildFill(raw, item, paper) {
  const stem = convertTables(stripNumber(clean(raw.question), item.number));
  const answer = clean(raw.answer);
  if (!answer) throw new Error(`${paper.id} 第 ${item.number} 题：填空题缺少答案`);
  return {
    ...baseQuestion(raw, item, paper),
    stemText: stem,
    answer,
    answerText: answer,
    analysisText: convertTables(stripAnalysisMarkers(clean(raw.analysis))),
  };
}

function buildShort(raw, item, paper) {
  const stem = convertTables(stripNumber(clean(raw.question), item.number));
  const answer = clean(raw.answer);
  let answerText;
  let analysisText;
  if (paper.subjectId === 'math') {
    const marker = '【详解】';
    const at = answer.indexOf(marker);
    answerText = (at >= 0 ? answer.slice(at + marker.length) : stripAnalysisMarkers(answer)).trim();
    analysisText = stripAnalysisMarkers(clean(raw.analysis));
  } else {
    answerText = answer;
    analysisText = clean(raw.analysis);
  }
  if (!answerText) throw new Error(`${paper.id} 第 ${item.number} 题：解答题缺少答案文本`);
  if (!analysisText) throw new Error(`${paper.id} 第 ${item.number} 题：解答题缺少解析文本`);
  return {
    ...baseQuestion(raw, item, paper),
    stemText: stem,
    answer: null,
    answerText: convertTables(answerText),
    analysisText: convertTables(analysisText),
  };
}

function sectionPlan(subjectId) {
  if (subjectId === 'math') {
    return [
      { id: 'choice', title: '一、选择题', types: ['single', 'multi'] },
      { id: 'fill', title: '二、填空题', types: ['fill'] },
      { id: 'calc', title: '三、解答题', types: ['short'] },
    ];
  }
  return [
    { id: 'choice', title: '一、选择题', types: ['single', 'multi'] },
    { id: 'calc', title: '二、非选择题', types: ['short'] },
  ];
}

function buildPaper(spec, sources, knowledgeIds) {
  const meta = SUBJECTS[spec.subjectId];
  const id = `gb-${spec.year}-${spec.subjectId}`;
  const examples = [];
  for (const sourceName of meta.sources) {
    for (const example of sources[sourceName].example) {
      if (String(example.year) === String(spec.year) && normCategory(example.category) === normCategory(spec.category)) {
        examples.push({ example, sourceName });
      }
    }
  }
  if (!examples.length) throw new Error(`${id}：找不到 year=${spec.year} category=${spec.category} 的源数据`);

  const rows = examples.map(({ example, sourceName }) => {
    const number = leadingNumber(example.question);
    if (!number) throw new Error(`${id}：无法解析题号 ${JSON.stringify(String(example.question).slice(0, 60))}`);
    let type;
    if (sourceName.endsWith('_MCQs')) {
      const rawAnswer = Array.isArray(example.answer) ? example.answer.join('') : String(example.answer ?? '');
      const normalized = [...new Set(rawAnswer.toUpperCase().replace(/[^A-D]/g, ''))].sort().join('');
      type = normalized.length > 1 ? 'multi' : 'single';
    } else if (sourceName.includes('Fill-in-the-Blank')) type = 'fill';
    else type = 'short';
    return { example, number, type };
  });
  rows.sort((a, b) => a.number - b.number);
  for (let i = 1; i < rows.length; i += 1) {
    if (rows[i].number === rows[i - 1].number) throw new Error(`${id}：题号重复 ${rows[i].number}`);
  }

  const questionRecords = [];
  for (let index = 0; index < rows.length; index += 1) {
    const row = rows[index];
    const haystack = [row.example.question, row.example.answer, row.example.analysis].join(' ');
    const kpIds = pickKpIds(spec.subjectId, haystack);
    for (const kpId of kpIds) if (!knowledgeIds.has(kpId)) throw new Error(`${id} 第 ${row.number} 题：kpId 不存在 ${kpId}`);
    const kpNames = kpIds.map((kpId) => knowledgeIds.get(kpId)?.name).filter(Boolean);
    const kpGroups = kpIds.map((kpId) => knowledgeIds.get(kpId)?.group).filter(Boolean);
    const topicTags = [...new Set([...kpNames, ...kpGroups])].slice(0, 4);
    if (topicTags.length < 2) throw new Error(`${id} 第 ${row.number} 题：题目级主题标签不足 2 个`);
    const section = row.type === 'short'
      ? (spec.subjectId === 'math' ? '解答题' : '非选择题')
      : row.type === 'fill' ? '填空题' : '选择题';
    questionRecords.push({
      raw: row.example,
      number: row.number,
      type: row.type,
      section,
      score: Number(row.example.score),
      kpIds,
      tags: topicTags,
      difficulty: inferDifficulty(row.type, index, rows.length),
    });
  }

  const paper = {
    id,
    title: `${spec.year} 年普通高等学校招生全国统一考试（${prettyCategory(spec.category)}）· ${meta.name}`,
    shortTitle: `${spec.year} ${prettyCategory(spec.category)} · ${meta.name}`,
    subjectId: spec.subjectId,
    subjectName: meta.name,
    region: '全国',
    year: spec.year,
    score: questionRecords.reduce((sum, q) => sum + q.score, 0),
    durationMinutes: meta.durationMinutes,
    examTier: 'gaokao-national',
    paperTags: ['高考', '真题', meta.name, '全国', String(spec.year), '全国卷'],
    assetBase: `papers/${id}`,
    source: {
      publisher: 'GAOKAO-Bench（OpenLMLab）',
      type: 'text-latex',
      note: '数据来源：github.com/OpenLMLab/GAOKAO-Bench（Data/ 下 2010–2022 结构化真题 JSON），按年份 + 卷别整组抽取；题干/选项/答案/解析均为文本 + LaTeX，非图片裁切。',
    },
    sections: [],
    questionIds: [],
    reviewStatus: 'draft',
    notes: [],
  };

  for (const plan of sectionPlan(spec.subjectId)) {
    const members = questionRecords.filter((q) => plan.types.includes(q.type));
    if (!members.length) continue;
    const sectionScore = members.reduce((sum, q) => sum + q.score, 0);
    const scores = new Set(members.map((q) => q.score));
    const hint = scores.size === 1
      ? `共 ${members.length} 小题，每小题 ${[...scores][0]} 分，共 ${sectionScore} 分。`
      : `共 ${members.length} 小题，共 ${sectionScore} 分。`;
    paper.sections.push({
      id: plan.id,
      title: plan.title,
      hint,
      score: sectionScore,
      questionIds: members.map((q) => questionId(id, q.number)),
    });
  }

  const questions = questionRecords.map((record) => {
    const item = { number: record.number, type: record.type, section: record.section, score: record.score, kpIds: record.kpIds, tags: record.tags, difficulty: record.difficulty };
    if (record.type === 'single' || record.type === 'multi') return buildChoice(record.raw, item, paper);
    if (record.type === 'fill') return buildFill(record.raw, item, paper);
    return buildShort(record.raw, item, paper);
  });
  paper.questionIds = questions.map((q) => q.id);

  const numbers = questions.map((q) => q.number);
  const contiguous = numbers.every((n, i) => i === 0 || n === numbers[i - 1] + 1);
  const singleCount = questions.filter((q) => q.type === 'single').length;
  const singleScore = questions.filter((q) => q.type === 'single').reduce((sum, q) => sum + q.score, 0);
  const multiCount = questions.filter((q) => q.type === 'multi').length;
  paper.notes = [
    '文本 + LaTeX 真题卷：题干、选项、官方答案与解析来自 GAOKAO-Bench（OpenLMLab/GAOKAO-Bench）结构化数据，非图片裁切，可在「试卷预览」直接阅读与公式渲染。',
    `选择题模拟（30 分钟）只抽取本卷单选题（${singleCount} 题，满分 ${singleScore} 分）${multiCount ? `；另有 ${multiCount} 道多选题，请在「试卷预览」中查看` : ''}。`,
    ...(contiguous ? [] : [`源数据题号不连续（${numbers.join('、')}），本卷保留原题号，故不设 choiceAnswerKey（判分回退到每题 answer）。`]),
    `建议作答时长 ${meta.durationMinutes} 分钟为本卷建议时长（非官方公布）。`,
  ];

  if (paper.sections.reduce((n, s) => n + s.questionIds.length, 0) !== questions.length) {
    throw new Error(`${id}：sections 题目数不等于题目总数`);
  }
  if (paper.sections.reduce((n, s) => n + s.score, 0) !== paper.score) throw new Error(`${id}：sections 分值不等于总分`);
  return { paper, questions };
}

function main() {
  const dryRun = process.argv.includes('--dry-run');
  const knowledgeIds = loadKnowledgeMap();
  const sourceNames = [...new Set(SELECTED.flatMap((spec) => SUBJECTS[spec.subjectId].sources))];
  const sources = Object.fromEntries(sourceNames.map((name) => [name, loadSource(name)]));

  const seen = new Set();
  for (const spec of SELECTED) {
    const id = `gb-${spec.year}-${spec.subjectId}`;
    if (seen.has(id)) throw new Error(`重复的卷 id：${id}`);
    seen.add(id);
  }
  const built = SELECTED.map((spec) => buildPaper(spec, sources, knowledgeIds));
  const totalQuestions = built.reduce((sum, b) => sum + b.questions.length, 0);

  for (const { paper, questions } of built) {
    const types = questions.reduce((acc, q) => ((acc[q.type] = (acc[q.type] || 0) + 1), acc), {});
    console.log(`${paper.id} | ${paper.title} | ${questions.length} 题 / ${paper.score} 分 | ${JSON.stringify(types)} | kp=${new Set(questions.flatMap((q) => q.kpIds)).size}`);
  }
  console.log(`共 ${built.length} 套 / ${totalQuestions} 题`);

  if (dryRun) return;
  // 清理不在本次选择里的旧 gb-* 卷（例如替换候选组后遗留的目录）。
  for (const name of readdirSync(OUT_DIR)) {
    if (name.startsWith('gb-') && !seen.has(name)) rmSync(join(OUT_DIR, name), { recursive: true, force: true });
  }
  for (const { paper, questions } of built) {
    const dir = join(OUT_DIR, paper.id);
    if (existsSync(dir)) {
      for (const file of readdirSync(dir)) if (/^q\d+\.json$/.test(file)) unlinkSync(join(dir, file));
    }
    writeJson(join(dir, 'paper.json'), paper);
    for (const question of questions) writeJson(join(dir, `q${String(question.number).padStart(2, '0')}.json`), question);
  }
  console.log(`已写入 ${built.length} 套 gb-* 文本真题卷到 content/papers/`);
}

main();
