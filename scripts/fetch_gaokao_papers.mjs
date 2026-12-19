#!/usr/bin/env node
/**
 * 从 GAOKAO-Bench（OpenLMLab/GAOKAO-Bench）结构化真题数据抓取并生成 4 套「文本 + LaTeX」高考真题卷：
 *   物理 2017 新课标Ⅰ · 化学 2016 新课标Ⅱ · 政治 2015 新课标Ⅱ · 数学 2020 全国卷Ⅲ
 *
 * 产物：content/papers/<id>/paper.json + qNN.json（每题绑定 kpIds，可在「试卷预览 / 模拟考试」中直接作答）。
 * 数据源：优先读 work/gaokao-cache/ 与 work/gaokao-bench/ 的本地缓存；缺失时依次尝试
 *   raw.githubusercontent → GitHub Contents API（GITHUB_TOKEN 或 `gh auth token`）
 *   → jsDelivr → git clone --depth=1，并写回 work/gaokao-cache/。
 *
 * 用法：
 *   node scripts/fetch_gaokao_papers.mjs            # 生成 4 套卷（幂等，可重复执行）
 *   node scripts/fetch_gaokao_papers.mjs --dry-run  # 只解析校验并打印摘要，不写文件
 *   node scripts/fetch_gaokao_papers.mjs --force    # 忽略本地缓存，重新下载源 JSON
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, unlinkSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const CACHE_DIR = join(ROOT, 'work/gaokao-cache');
const LEGACY_DIR = join(ROOT, 'work/gaokao-bench');
const OUT_DIR = join(ROOT, 'content/papers');
const REPO = 'OpenLMLab/GAOKAO-Bench';
const BRANCH = 'main';
const SOURCE_PAGE = 'GAOKAO-Bench';

/** 仓库内源数据文件（相对仓库根） */
const SOURCE_FILES = {
  'Physics_MCQs': 'Data/Objective_Questions/2010-2022_Physics_MCQs.json',
  'Physics_Open-ended_Questions': 'Data/Subjective_Questions/2010-2022_Physics_Open-ended_Questions.json',
  'Chemistry_MCQs': 'Data/Objective_Questions/2010-2022_Chemistry_MCQs.json',
  'Chemistry_Open-ended_Questions': 'Data/Subjective_Questions/2010-2022_Chemistry_Open-ended_Questions.json',
  'Political_Science_MCQs': 'Data/Objective_Questions/2010-2022_Political_Science_MCQs.json',
  'Political_Science_Open-ended_Questions': 'Data/Subjective_Questions/2010-2022_Political_Science_Open-ended_Questions.json',
  'Math_I_MCQs': 'Data/Objective_Questions/2010-2022_Math_I_MCQs.json',
  'Math_I_Fill-in-the-Blank': 'Data/Subjective_Questions/2010-2022_Math_I_Fill-in-the-Blank.json',
  'Math_I_Open-ended_Questions': 'Data/Subjective_Questions/2010-2022_Math_I_Open-ended_Questions.json',
};

/**
 * 4 套卷配置：source index 为 GAOKAO-Bench `example[].index`，题号/分值/答案与源数据逐题核对。
 * kpIds 绑定到 content/knowledge 的知识点（脚本启动时校验存在性）。
 */
const PAPERS = [
  {
    id: 'gk-2017-phy',
    title: '2017 年普通高等学校招生全国统一考试（新课标Ⅰ卷）· 物理',
    shortTitle: '2017 新课标Ⅰ · 物理',
    subjectId: 'physics',
    subjectName: '物理',
    region: '全国',
    year: 2017,
    category: '（新课标ⅰ）',
    score: 56,
    durationMinutes: 60,
    choiceAnswerKey: ['A', 'C', 'B', 'B'],
    notes: [
      '文本 + LaTeX 真题卷：题干、选项、官方答案与解析来自 GAOKAO-Bench（OpenLMLab/GAOKAO-Bench）结构化数据，非图片裁切，可在「试卷预览」直接阅读与公式渲染。',
      '选择题模拟（30 分钟）只抽取本卷单选题（第 1–4 题，满分 24 分）；第 11、12 计算题请在「试卷预览」中查看。',
      '建议作答时长 60 分钟为本卷建议时长（非官方公布）。',
    ],
    sections: [
      { id: 'choice', title: '一、选择题', hint: '共 4 小题，每小题 6 分，共 24 分。', score: 24 },
      { id: 'calc', title: '二、计算题', hint: '共 2 小题，共 32 分。', score: 32 },
    ],
    items: [
      { src: 'Physics_MCQs', index: 30, number: 1, sectionId: 'choice', section: '选择题', type: 'single', score: 6, kpIds: ['phy-momentum-conservation', 'phy-momentum'], difficulty: 2 },
      { src: 'Physics_MCQs', index: 31, number: 2, sectionId: 'choice', section: '选择题', type: 'single', score: 6, kpIds: ['phy-projectile', 'phy-relative-motion'], difficulty: 2 },
      { src: 'Physics_MCQs', index: 32, number: 3, sectionId: 'choice', section: '选择题', type: 'single', score: 6, kpIds: ['phy-electric-field', 'phy-lorentz', 'phy-force-balance'], difficulty: 3 },
      { src: 'Physics_MCQs', index: 33, number: 4, sectionId: 'choice', section: '选择题', type: 'single', score: 6, kpIds: ['phy-nuclear'], difficulty: 2 },
      { src: 'Physics_Open-ended_Questions', index: 28, number: 11, sectionId: 'calc', section: '计算题', type: 'short', score: 12, kpIds: ['phy-mechanical-energy', 'phy-work', 'phy-kinetic-energy'], difficulty: 3 },
      { src: 'Physics_Open-ended_Questions', index: 29, number: 12, sectionId: 'calc', section: '计算题', type: 'short', score: 20, kpIds: ['phy-electric-field', 'phy-newton', 'phy-kinematics'], difficulty: 4 },
    ],
  },
  {
    id: 'gk-2016-chem',
    title: '2016 年普通高等学校招生全国统一考试（新课标Ⅱ卷）· 化学',
    shortTitle: '2016 新课标Ⅱ · 化学',
    subjectId: 'chemistry',
    subjectName: '化学',
    region: '全国',
    year: 2016,
    category: '（新课标ⅱ）',
    score: 71,
    durationMinutes: 50,
    choiceAnswerKey: ['B', 'B', 'A', 'C', 'B', 'C', 'D'],
    notes: [
      '文本 + LaTeX 真题卷：题干、选项、官方答案与解析来自 GAOKAO-Bench（OpenLMLab/GAOKAO-Bench）结构化数据，非图片裁切，可在「试卷预览」直接阅读与公式渲染。',
      '选择题模拟（30 分钟）只抽取本卷单选题（第 1–7 题，满分 42 分）；第 8、10 非选择题请在「试卷预览」中查看。',
      '第 7 题的实验操作与目的表格为 LaTeX array 渲染；建议作答时长 50 分钟为本卷建议时长（非官方公布）。',
    ],
    sections: [
      { id: 'choice', title: '一、选择题', hint: '共 7 小题，每小题 6 分，共 42 分。', score: 42 },
      { id: 'calc', title: '二、非选择题', hint: '共 2 小题，共 29 分。', score: 29 },
    ],
    items: [
      { src: 'Chemistry_MCQs', index: 50, number: 1, sectionId: 'choice', section: '选择题', type: 'single', score: 6, kpIds: ['chem-basic', 'chem-enthalpy'], difficulty: 1 },
      { src: 'Chemistry_MCQs', index: 51, number: 2, sectionId: 'choice', section: '选择题', type: 'single', score: 6, kpIds: ['chem-organic-reaction', 'chem-hydrocarbon'], difficulty: 1 },
      { src: 'Chemistry_MCQs', index: 52, number: 3, sectionId: 'choice', section: '选择题', type: 'single', score: 6, kpIds: ['chem-periodic-law', 'chem-atomic-structure'], difficulty: 2 },
      { src: 'Chemistry_MCQs', index: 53, number: 4, sectionId: 'choice', section: '选择题', type: 'single', score: 6, kpIds: ['chem-isomer'], difficulty: 2 },
      { src: 'Chemistry_MCQs', index: 54, number: 5, sectionId: 'choice', section: '选择题', type: 'single', score: 6, kpIds: ['chem-galvanic', 'chem-electrode-equation'], difficulty: 2 },
      { src: 'Chemistry_MCQs', index: 55, number: 6, sectionId: 'choice', section: '选择题', type: 'single', score: 6, kpIds: ['chem-qualitative', 'chem-ions'], difficulty: 2 },
      { src: 'Chemistry_MCQs', index: 56, number: 7, sectionId: 'choice', section: '选择题', type: 'single', score: 6, kpIds: ['chem-experiment-design', 'chem-separation'], difficulty: 2 },
      { src: 'Chemistry_Open-ended_Questions', index: 6, number: 8, sectionId: 'calc', section: '非选择题', type: 'short', score: 14, kpIds: ['chem-formula', 'chem-hess', 'chem-weak-electrolyte', 'chem-redox'], difficulty: 4 },
      { src: 'Chemistry_Open-ended_Questions', index: 7, number: 10, sectionId: 'calc', section: '非选择题', type: 'short', score: 15, kpIds: ['chem-redox', 'chem-qualitative', 'chem-experiment-design'], difficulty: 3 },
    ],
  },
  {
    id: 'gk-2015-pol',
    title: '2015 年普通高等学校招生全国统一考试（新课标Ⅱ卷）· 思想政治',
    shortTitle: '2015 新课标Ⅱ · 政治',
    subjectId: 'politics',
    subjectName: '政治',
    region: '全国',
    year: 2015,
    category: '（新课标ⅱ）',
    score: 100,
    durationMinutes: 60,
    choiceAnswerKey: ['A', 'C', 'A', 'C', 'A', 'C', 'D', 'B', 'D', 'A', 'B', 'D'],
    notes: [
      '文本 + LaTeX 真题卷：题干、选项、官方答案与解析来自 GAOKAO-Bench（OpenLMLab/GAOKAO-Bench）结构化数据，非图片裁切，可在「试卷预览」直接阅读。',
      '选择题模拟（30 分钟）只抽取本卷单选题（第 1–12 题，满分 48 分）；第 13、14 非选择题请在「试卷预览」中查看。',
      '源数据为 2015 年旧教材（经济生活/政治生活/文化生活/生活与哲学）试题，kpIds 已按现行知识树近似映射；建议作答时长 60 分钟为本卷建议时长（非官方公布）。',
    ],
    sections: [
      { id: 'choice', title: '一、选择题', hint: '共 12 小题，每小题 4 分，共 48 分。', score: 48 },
      { id: 'calc', title: '二、非选择题', hint: '共 2 小题，共 52 分。', score: 52 },
    ],
    items: [
      { src: 'Political_Science_MCQs', index: 96, number: 1, sectionId: 'choice', section: '选择题', type: 'single', score: 4, kpIds: ['pol-m2-market', 'pol-m2-socialmarket'], difficulty: 2 },
      { src: 'Political_Science_MCQs', index: 97, number: 2, sectionId: 'choice', section: '选择题', type: 'single', score: 4, kpIds: ['pol-m2-market', 'pol-m3-law'], difficulty: 2 },
      { src: 'Political_Science_MCQs', index: 98, number: 3, sectionId: 'choice', section: '选择题', type: 'single', score: 4, kpIds: ['pol-m2-socialmarket', 'pol-m2-market'], difficulty: 2 },
      { src: 'Political_Science_MCQs', index: 99, number: 4, sectionId: 'choice', section: '选择题', type: 'single', score: 4, kpIds: ['pol-m2-market'], difficulty: 2 },
      { src: 'Political_Science_MCQs', index: 100, number: 5, sectionId: 'choice', section: '选择题', type: 'single', score: 4, kpIds: ['pol-m3-grassroots', 'pol-m3-democracy'], difficulty: 2 },
      { src: 'Political_Science_MCQs', index: 101, number: 6, sectionId: 'choice', section: '选择题', type: 'single', score: 4, kpIds: ['pol-m3-justice-obey', 'pol-m3-law'], difficulty: 2 },
      { src: 'Political_Science_MCQs', index: 102, number: 7, sectionId: 'choice', section: '选择题', type: 'single', score: 4, kpIds: ['pol-m3-ethnic', 'pol-m3-law'], difficulty: 2 },
      { src: 'Political_Science_MCQs', index: 103, number: 8, sectionId: 'choice', section: '选择题', type: 'single', score: 4, kpIds: ['pol-m4-history', 'pol-m4-culture'], difficulty: 3 },
      { src: 'Political_Science_MCQs', index: 104, number: 9, sectionId: 'choice', section: '选择题', type: 'single', score: 4, kpIds: ['pol-m4-culture', 'pol-m5-power'], difficulty: 2 },
      { src: 'Political_Science_MCQs', index: 105, number: 10, sectionId: 'choice', section: '选择题', type: 'single', score: 4, kpIds: ['pol-m4-development', 'pol-m4-contradiction'], difficulty: 3 },
      { src: 'Political_Science_MCQs', index: 106, number: 11, sectionId: 'choice', section: '选择题', type: 'single', score: 4, kpIds: ['pol-m4-material', 'pol-m4-practice'], difficulty: 3 },
      { src: 'Political_Science_MCQs', index: 107, number: 12, sectionId: 'choice', section: '选择题', type: 'single', score: 4, kpIds: ['pol-m4-practice', 'pol-m4-truth'], difficulty: 3 },
      { src: 'Political_Science_Open-ended_Questions', index: 16, number: 13, sectionId: 'calc', section: '非选择题', type: 'short', score: 26, kpIds: ['pol-m3-law', 'pol-m3-npc', 'pol-m2-nonpublic', 'pol-m2-distribution'], difficulty: 4 },
      { src: 'Political_Science_Open-ended_Questions', index: 17, number: 14, sectionId: 'calc', section: '非选择题', type: 'short', score: 26, kpIds: ['pol-m4-consciousness', 'pol-m4-culture', 'pol-m4-confidence'], difficulty: 4 },
    ],
  },
  {
    id: 'gk-2020-math',
    title: '2020 年普通高等学校招生全国统一考试（全国卷Ⅲ）· 理科数学',
    shortTitle: '2020 全国卷Ⅲ · 理科数学',
    subjectId: 'math',
    subjectName: '数学',
    region: '全国',
    year: 2020,
    category: '（全国卷Ⅲ）',
    score: 121,
    durationMinutes: 120,
    // 数学卷源数据题号不连续（选择题 1–7、9–12；填空题 14、16；解答题 17、18、21、22、23），
    // choiceAnswerKey 按「题号-1」索引会错位，因此不写官方答案键；每题自带 answer 仍可正常判分。
    notes: [
      '文本 + LaTeX 真题卷：题干、选项、官方答案与解析来自 GAOKAO-Bench（OpenLMLab/GAOKAO-Bench）结构化数据，非图片裁切，可在「试卷预览」直接阅读与公式渲染。',
      '选择题模拟（30 分钟）只抽取本卷单选题（11 题，满分 55 分）；填空题与解答题请在「试卷预览」中查看。',
      '源数据题号不连续（选择题 1–7、9–12；填空题 14、16；解答题 17、18、21、22、23），本卷保留原题号，故不设 choiceAnswerKey（判分回退到每题 answer）。',
      '建议作答时长 120 分钟为本卷建议时长（非官方公布）。',
    ],
    sections: [
      { id: 'choice', title: '一、选择题', hint: '共 11 小题，每小题 5 分，共 55 分。', score: 55 },
      { id: 'fill', title: '二、填空题', hint: '共 2 小题，每小题 5 分，共 10 分。', score: 10 },
      { id: 'calc', title: '三、解答题', hint: '共 5 小题，共 56 分。', score: 56 },
    ],
    items: [
      { src: 'Math_I_MCQs', index: 154, number: 1, sectionId: 'choice', section: '选择题', type: 'single', score: 5, kpIds: ['math-set'], difficulty: 1 },
      { src: 'Math_I_MCQs', index: 155, number: 2, sectionId: 'choice', section: '选择题', type: 'single', score: 5, kpIds: ['math-complex'], difficulty: 1 },
      { src: 'Math_I_MCQs', index: 156, number: 3, sectionId: 'choice', section: '选择题', type: 'single', score: 5, kpIds: ['math-statistics'], difficulty: 1 },
      { src: 'Math_I_MCQs', index: 157, number: 4, sectionId: 'choice', section: '选择题', type: 'single', score: 5, kpIds: ['math-func', 'math-basic-elem'], difficulty: 2 },
      { src: 'Math_I_MCQs', index: 158, number: 5, sectionId: 'choice', section: '选择题', type: 'single', score: 5, kpIds: ['math-parabola', 'math-vector-dot'], difficulty: 2 },
      { src: 'Math_I_MCQs', index: 159, number: 6, sectionId: 'choice', section: '选择题', type: 'single', score: 5, kpIds: ['math-vector-dot', 'math-vector-coord'], difficulty: 2 },
      { src: 'Math_I_MCQs', index: 160, number: 7, sectionId: 'choice', section: '选择题', type: 'single', score: 5, kpIds: ['math-triangle'], difficulty: 2 },
      { src: 'Math_I_MCQs', index: 161, number: 9, sectionId: 'choice', section: '选择题', type: 'single', score: 5, kpIds: ['math-trig-identity'], difficulty: 2 },
      { src: 'Math_I_MCQs', index: 162, number: 10, sectionId: 'choice', section: '选择题', type: 'single', score: 5, kpIds: ['math-derivative-geo', 'math-line'], difficulty: 2 },
      { src: 'Math_I_MCQs', index: 163, number: 11, sectionId: 'choice', section: '选择题', type: 'single', score: 5, kpIds: ['math-hyperbola', 'math-conic-def'], difficulty: 3 },
      { src: 'Math_I_MCQs', index: 164, number: 12, sectionId: 'choice', section: '选择题', type: 'single', score: 5, kpIds: ['math-basic-elem', 'math-func-property'], difficulty: 3 },
      { src: 'Math_I_Fill-in-the-Blank', index: 63, number: 14, sectionId: 'fill', section: '填空题', type: 'fill', score: 5, kpIds: ['math-binomial'], difficulty: 2 },
      { src: 'Math_I_Fill-in-the-Blank', index: 64, number: 16, sectionId: 'fill', section: '填空题', type: 'fill', score: 5, kpIds: ['math-trig-graph', 'math-func-property'], difficulty: 3 },
      { src: 'Math_I_Open-ended_Questions', index: 88, number: 17, sectionId: 'calc', section: '解答题', type: 'short', score: 12, kpIds: ['math-sequence', 'math-seq-comprehensive', 'math-seq-sum'], difficulty: 3 },
      { src: 'Math_I_Open-ended_Questions', index: 89, number: 18, sectionId: 'calc', section: '解答题', type: 'short', score: 12, kpIds: ['math-probability', 'math-statistics', 'math-regression'], difficulty: 3 },
      { src: 'Math_I_Open-ended_Questions', index: 90, number: 21, sectionId: 'calc', section: '解答题', type: 'short', score: 12, kpIds: ['math-derivative', 'math-derivative-geo', 'math-derivative-extrema'], difficulty: 4 },
      { src: 'Math_I_Open-ended_Questions', index: 91, number: 22, sectionId: 'calc', section: '解答题', type: 'short', score: 10, kpIds: ['math-conic-def', 'math-line'], difficulty: 3 },
      { src: 'Math_I_Open-ended_Questions', index: 92, number: 23, sectionId: 'calc', section: '解答题', type: 'short', score: 10, kpIds: ['math-ineq-comprehensive', 'math-abs-ineq'], difficulty: 3 },
    ],
  },
];

const args = new Set(process.argv.slice(2));
const DRY_RUN = args.has('--dry-run');
const FORCE = args.has('--force');
const VERBOSE = args.has('--verbose');

// ---------------------------------------------------------------------------
// 基础工具
// ---------------------------------------------------------------------------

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

/** GAOKAO-Bench 源数据为 OCR 识别结果，少量明显错字在此统一修正（只改错字，不改题意） */
const TEXT_FIXES = [
  [/㲴/g, '氘'],
  [/坚直/g, '竖直'],
  [/点晴/g, '点睛'],
  [/领城/g, '领域'],
  [/老昊/g, '老吴'],
  [/吸纳阿亮就业/g, '吸纳就业'],
];

function fixOcr(text) {
  let out = text;
  for (const [pattern, to] of TEXT_FIXES) out = out.replace(pattern, to);
  return out;
}

function clean(text) {
  return fixOcr(String(text ?? '').replace(/\r\n?/g, '\n').replace(/[ \t]+\n/g, '\n').trim());
}

/** 去掉题首题号：「12. 」「3．」「5、」 */
function stripNumber(text, number) {
  return text.replace(new RegExp(`^\\s*${number}\\s*[.．、]\\s*`), '').trim();
}

/** 文本里若含 LaTeX tabular（GAOKAO-Bench 中 chem-7、math-18），转成 KaTeX 可渲染的 $$ \begin{array}...$$ */
function convertTables(text) {
  return text.replace(/\\begin\{tabular\}(\{[^}]*\})([\s\S]*?)\\end\{tabular\}/g, (_m, spec, body) => {
    const inner = body
      .replace(/\$/g, '')
      .replace(/\\hline/g, '\\hline ')
      .trim();
    return `$$\n\\begin{array}${spec}\n${inner}\n\\end{array}\n$$`;
  });
}

/** 去掉解析开头的「【详解】」「【分析】}」「【解析】}」标记 */
function stripAnalysisMarkers(text) {
  return text.replace(/^【(?:详解|分析|解析)】\}?\s*/u, '').trim();
}

/**
 * 拆分选择题题干与 A/B/C/D 选项。
 * 选项标记可能出现在表格/公式里（如 chem-7 的表格行「A. & …」），取最后一段连续的 A→B→C→D 作为真选项。
 */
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

// ---------------------------------------------------------------------------
// 源数据加载（本地缓存优先；缺失时多通道下载并写回 work/gaokao-cache/）
// ---------------------------------------------------------------------------

function githubToken() {
  if (process.env.GITHUB_TOKEN) return process.env.GITHUB_TOKEN.trim();
  try {
    return execFileSync('gh', ['auth', 'token'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch {
    return '';
  }
}

async function fetchText(url, headers = {}) {
  const res = await fetch(url, { headers, signal: AbortSignal.timeout(30000) });
  if (!res.ok) throw new Error(`HTTP ${res.status} ${res.statusText}`);
  return res.text();
}

async function downloadSource(name, repoPath) {
  const errors = [];
  const encoded = repoPath.split('/').map(encodeURIComponent).join('/');
  const token = githubToken();

  // 1) raw.githubusercontent.com（无需 token）
  try {
    const text = await fetchText(`https://raw.githubusercontent.com/${REPO}/${BRANCH}/${encoded}`);
    console.log(`   ↓ raw.githubusercontent（${name}）`);
    return text;
  } catch (error) {
    errors.push(`raw: ${error.message}`);
  }

  // 2) GitHub Contents API（支持 GITHUB_TOKEN / gh auth token，5000 次/小时）
  try {
    const headers = { Accept: 'application/vnd.github.raw+json' };
    if (token) headers.Authorization = `Bearer ${token}`;
    const text = await fetchText(`https://api.github.com/repos/${REPO}/contents/${encoded}?ref=${BRANCH}`, headers);
    console.log(`   ↓ api.github.com${token ? '（token）' : ''}（${name}）`);
    return text;
  } catch (error) {
    errors.push(`api: ${error.message}`);
  }

  // 3) jsDelivr CDN
  try {
    const text = await fetchText(`https://cdn.jsdelivr.net/gh/${REPO}@${BRANCH}/${encoded}`);
    console.log(`   ↓ cdn.jsdelivr.net（${name}）`);
    return text;
  } catch (error) {
    errors.push(`jsdelivr: ${error.message}`);
  }

  // 4) git clone --depth=1 兜底
  try {
    const repoDir = join(CACHE_DIR, 'repo');
    if (!existsSync(repoDir)) {
      mkdirSync(CACHE_DIR, { recursive: true });
      execFileSync('git', ['clone', '--depth=1', '--branch', BRANCH, `https://github.com/${REPO}.git`, repoDir], { stdio: 'ignore' });
    }
    const text = readFileSync(join(repoDir, repoPath), 'utf8');
    console.log(`   ↓ git clone（${name}）`);
    return text;
  } catch (error) {
    errors.push(`git: ${error.message}`);
  }

  throw new Error(`无法获取源数据 ${name}（${repoPath}）：\n  - ${errors.join('\n  - ')}`);
}

async function loadSource(name) {
  if (!FORCE) {
    const legacyFile = join(LEGACY_DIR, SOURCE_FILES[name].split('/').pop());
    for (const file of [join(CACHE_DIR, `${name}.json`), legacyFile]) {
      if (existsSync(file)) return readJson(file);
    }
  }
  const repoPath = SOURCE_FILES[name];
  if (!repoPath) throw new Error(`未配置源文件路径：${name}`);
  console.log(`下载 ${name} …`);
  const text = await downloadSource(name, repoPath);
  mkdirSync(CACHE_DIR, { recursive: true });
  writeFileSync(join(CACHE_DIR, `${name}.json`), text, 'utf8');
  return JSON.parse(text);
}

// ---------------------------------------------------------------------------
// 题目构建
// ---------------------------------------------------------------------------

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
    tags: ['高考', '真题', paper.subjectName, paper.region, String(paper.year)],
    kpIds: [...item.kpIds],
    difficulty: item.difficulty,
  };
}

function buildSingle(raw, item, paper) {
  const parsed = splitOptions(raw.question, item.number);
  if (!parsed) throw new Error(`${paper.id} 第 ${item.number} 题：未能解析 A/B/C/D 选项`);
  const answer = clean(raw.answer);
  if (!/^[A-D]$/.test(answer)) throw new Error(`${paper.id} 第 ${item.number} 题：答案不是 A–D（${JSON.stringify(answer)}）`);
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
    // 数学解答题：answer = 「【解析】} 【分析】} 分析… 【详解】详解…」；analysis = 「【分析】} 分析…」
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

// ---------------------------------------------------------------------------
// 校验：kpIds 存在性、学科存在性、分值/答案一致性
// ---------------------------------------------------------------------------

function loadKnowledgeIds() {
  const dir = join(ROOT, 'content/knowledge');
  const ids = new Set();
  for (const file of readdirSync(dir).filter((f) => f.endsWith('.json'))) {
    for (const kp of readJson(join(dir, file))) ids.add(kp.id);
  }
  return ids;
}

function loadSubjectIds() {
  const raw = readJson(join(ROOT, 'content/subjects.json'));
  const list = Array.isArray(raw) ? raw : raw.subjects ?? [];
  return new Map(list.map((s) => [s.id, s.name]));
}

function assertConfig(paper, knowledgeIds, subjectNames) {
  if (!subjectNames.has(paper.subjectId)) throw new Error(`${paper.id}：未知学科 ${paper.subjectId}`);
  if (subjectNames.get(paper.subjectId) !== paper.subjectName) {
    throw new Error(`${paper.id}：学科名 ${paper.subjectName} 与 content/subjects.json 中 ${subjectNames.get(paper.subjectId)} 不一致`);
  }
  if (!paper.items.length) throw new Error(`${paper.id}：没有题目`);
  const sum = paper.items.reduce((n, item) => n + item.score, 0);
  if (sum !== paper.score) throw new Error(`${paper.id}：题目分值合计 ${sum} ≠ 卷面总分 ${paper.score}`);
  const sectionSum = paper.sections.reduce((n, section) => n + section.score, 0);
  if (sectionSum !== paper.score) throw new Error(`${paper.id}：大题分值合计 ${sectionSum} ≠ 卷面总分 ${paper.score}`);
  const numbers = paper.items.map((item) => item.number);
  if (new Set(numbers).size !== numbers.length) throw new Error(`${paper.id}：题号重复`);
  for (let i = 1; i < numbers.length; i += 1) {
    if (numbers[i] <= numbers[i - 1]) throw new Error(`${paper.id}：题号必须严格递增（${numbers.join(',')}）`);
  }
  const sectionIds = new Set(paper.sections.map((s) => s.id));
  for (const item of paper.items) {
    if (!sectionIds.has(item.sectionId)) throw new Error(`${paper.id} 第 ${item.number} 题：未知大题 ${item.sectionId}`);
    if (!item.kpIds.length) throw new Error(`${paper.id} 第 ${item.number} 题：kpIds 为空`);
    for (const kpId of item.kpIds) {
      if (!knowledgeIds.has(kpId)) throw new Error(`${paper.id} 第 ${item.number} 题：kpId 不存在 ${kpId}`);
    }
    if (!Number.isInteger(item.difficulty) || item.difficulty < 1 || item.difficulty > 5) {
      throw new Error(`${paper.id} 第 ${item.number} 题：difficulty 需为 1~5 整数`);
    }
  }
}

function buildPaper(spec, sources, knowledgeIds, subjectNames) {
  assertConfig(spec, knowledgeIds, subjectNames);
  const questions = [];
  const idsBySection = new Map(spec.sections.map((s) => [s.id, []]));
  for (const item of spec.items) {
    const source = sources[item.src];
    if (!source) throw new Error(`${spec.id} 第 ${item.number} 题：缺少源数据 ${item.src}`);
    const raw = source.example.find(
      (ex) => String(ex.year) === String(spec.year) && normCategory(ex.category) === normCategory(spec.category) && ex.index === item.index,
    );
    if (!raw) {
      throw new Error(`${spec.id} 第 ${item.number} 题：${item.src} 中找不到 year=${spec.year} category=${spec.category} index=${item.index}`);
    }
    if (Number(raw.score) !== item.score) {
      throw new Error(`${spec.id} 第 ${item.number} 题：源数据分值 ${raw.score} 与配置 ${item.score} 不一致`);
    }
    let question;
    if (item.type === 'single') question = buildSingle(raw, item, spec);
    else if (item.type === 'fill') question = buildFill(raw, item, spec);
    else question = buildShort(raw, item, spec);
    questions.push(question);
    idsBySection.get(item.sectionId).push(question.id);
  }

  if (spec.choiceAnswerKey) {
    if (spec.choiceAnswerKey.length !== spec.items.filter((item) => item.type === 'single').length) {
      throw new Error(`${spec.id}：choiceAnswerKey 长度与单选题数量不一致`);
    }
    for (const question of questions.filter((q) => q.type === 'single')) {
      const key = spec.choiceAnswerKey[question.number - 1];
      if (!key) throw new Error(`${spec.id} 第 ${question.number} 题：choiceAnswerKey 缺位（题号需从 1 连续）`);
      if (key !== question.answer) {
        throw new Error(`${spec.id} 第 ${question.number} 题：choiceAnswerKey=${key} 与题目答案 ${question.answer} 不一致`);
      }
    }
  }

  const paper = {
    id: spec.id,
    title: spec.title,
    shortTitle: spec.shortTitle,
    subjectId: spec.subjectId,
    subjectName: spec.subjectName,
    region: spec.region,
    year: spec.year,
    score: spec.score,
    durationMinutes: spec.durationMinutes,
    ...(spec.choiceAnswerKey ? { choiceAnswerKey: spec.choiceAnswerKey } : {}),
    assetBase: `papers/${spec.id}`,
    source: {
      publisher: 'GAOKAO-Bench（OpenLMLab）',
      type: 'text-latex',
      note: '数据来源：github.com/OpenLMLab/GAOKAO-Bench（Data/ 下 2010–2022 结构化真题 JSON），按年份 + 卷别 + index 抽取；题干/选项/答案/解析均为文本 + LaTeX，非图片裁切。',
    },
    sections: spec.sections.map((section) => ({
      id: section.id,
      title: section.title,
      hint: section.hint,
      score: section.score,
      questionIds: idsBySection.get(section.id),
    })),
    questionIds: questions.map((q) => q.id),
    reviewStatus: 'draft',
    notes: spec.notes,
  };

  // 与 scripts/check-content.mjs 相同的结构不变量，提前在生成阶段拦住
  const sectioned = paper.sections.reduce((n, section) => n + section.questionIds.length, 0);
  if (sectioned !== questions.length) throw new Error(`${spec.id}：sections 内题目数 ${sectioned} ≠ 题目总数 ${questions.length}`);

  return { paper, questions };
}

// ---------------------------------------------------------------------------
// 主流程
// ---------------------------------------------------------------------------

async function main() {
  const knowledgeIds = loadKnowledgeIds();
  const subjectNames = loadSubjectIds();
  const sources = {};
  for (const name of new Set(PAPERS.flatMap((paper) => paper.items.map((item) => item.src)))) {
    sources[name] = await loadSource(name);
  }

  const built = PAPERS.map((spec) => buildPaper(spec, sources, knowledgeIds, subjectNames));

  if (DRY_RUN) {
    for (const { paper, questions } of built) {
      console.log(`\n=== ${paper.id} | ${paper.shortTitle} | ${paper.score} 分 / ${paper.durationMinutes} 分钟 | ${questions.length} 题 ===`);
      console.log(`    sections: ${paper.sections.map((s) => `${s.title}(${s.questionIds.length}题/${s.score}分)`).join('，')}`);
      console.log(`    kpIds: ${[...new Set(questions.flatMap((q) => q.kpIds))].length} 个不同知识点`);
      for (const q of questions) {
        const head = (q.stemText ?? '').replace(/\s+/g, ' ').slice(0, 46);
        const opt = q.options ? q.options.map((o) => `${o.key}:${o.text.replace(/\s+/g, ' ').slice(0, 12)}`).join(' ') : '';
        console.log(`    q${String(q.number).padStart(2, '0')} ${q.type.padEnd(6)} ${String(q.score).padStart(2)}分 ans=${q.answer ?? '-'} | ${head}${VERBOSE ? '' : '…'}`);
        if (opt) console.log(`         ${opt}`);
      }
    }
    console.log(`\n[dry-run] ${built.length} 套卷解析校验通过，未写文件。`);
    return;
  }

  for (const { paper, questions } of built) {
    const dir = join(OUT_DIR, paper.id);
    if (existsSync(dir)) {
      for (const file of readdirSync(dir)) {
        if (/^q\d+\.json$/.test(file)) unlinkSync(join(dir, file));
      }
    }
    writeJson(join(dir, 'paper.json'), paper);
    for (const question of questions) {
      writeJson(join(dir, `q${String(question.number).padStart(2, '0')}.json`), question);
    }
    console.log(`✓ ${paper.id}：${questions.length} 题，${paper.score} 分 → content/papers/${paper.id}/`);
  }
  console.log(`\n完成：${built.length} 套文本真题卷已写入 content/papers/。可继续执行 npm run check:content 校验。`);
}

main().catch((error) => {
  console.error(`\n✗ 生成失败：${error.message}`);
  process.exit(1);
});
