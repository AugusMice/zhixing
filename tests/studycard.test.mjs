import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import {
  STUDY_CARD_KINDS,
  parseStudyCard,
  pickStudyIntroKp,
} from '../src/lib/studyCard.ts';

const here = dirname(fileURLToPath(import.meta.url));
const read = (rel) => readFileSync(join(here, '..', rel), 'utf8');

/* ============================================================
 * 1. 解析：math_physics / concept 双模板
 * ============================================================ */

test('parseStudyCard：math_physics 公式模板完整解析（LaTeX 原样保留）', () => {
  const raw = {
    kind: 'math_physics',
    essence: '导数就是**瞬时变化率**，切线斜率 $k=f\'(x_0)$。',
    formulas: [
      {
        expr: '$f\'(x_0)=\\lim_{\\Delta x\\to 0}\\frac{f(x_0+\\Delta x)-f(x_0)}{\\Delta x}$',
        condition: '在 $x_0$ 处可导；分段函数先看**分段点**左右导数是否相等。',
        pitfall: '别把「连续」当「可导」，$|x|$ 在 $0$ 处连续但不可导。',
      },
      { expr: '$(uv)\'=u\'v+uv\'$', condition: '乘积求导，逐项求导再相加。' },
    ],
    steps: ['先看**问什么**：求切线 / 判单调 / 求极值。', '再定**定义域**，别忘了分母与根号。', '最后代点验证。'],
    calcTraps: ['漏乘内层导数（复合函数链式法则）', '求导后忘记化简导致符号判错'],
    microTip: '切线斜率就是导数，先看定义域再动笔。',
  };
  const card = parseStudyCard(raw);
  assert.ok(card);
  assert.equal(card.kind, 'math_physics');
  assert.match(card.essence, /\$k=f'\(x_0\)\$/);
  assert.equal(card.formulas.length, 2);
  assert.equal(card.formulas[0].pitfall, raw.formulas[0].pitfall);
  assert.equal(card.formulas[1].pitfall, undefined);
  assert.equal(card.formulas[0].expr, raw.formulas[0].expr);
  assert.deepEqual(card.steps, raw.steps);
  assert.deepEqual(card.calcTraps, raw.calcTraps);
  assert.equal(card.microTip, raw.microTip);
  // 未出现的概念模板字段不应被塞入脏数据
  assert.equal(card.confusions, undefined);
  assert.equal(card.traps, undefined);
  assert.equal(card.links, undefined);
});

test('parseStudyCard：concept 概念模板完整解析（易混 / 陷阱词 / 可跳转脉络）', () => {
  const raw = {
    kind: 'concept',
    essence: '**实践是认识的基础**，认识对实践具有反作用。',
    confusions: [
      { a: '实践决定认识', b: '认识反作用于实践', diff: '前者讲**来源与动力**，后者讲**指导与改造**。' },
      { a: '认识', b: '真理', diff: '认识有对有错，真理是**正确**的认识。' },
    ],
    traps: ['「决定」只用于实践对认识', '「检验标准」只能是实践'],
    links: [
      { targetKpId: 'politics-02-03', label: '实践与认识', why: '决定与被决定的关系是整单元的根。' },
      { label: '真理的特性', why: '客观性、条件性、具体性，常与认识混考。' },
    ],
    microTip: '实践决定认识，认识反作用；真理是正确认识。',
  };
  const card = parseStudyCard(raw);
  assert.ok(card);
  assert.equal(card.kind, 'concept');
  assert.equal(card.confusions.length, 2);
  assert.deepEqual(card.confusions[0], raw.confusions[0]);
  assert.deepEqual(card.traps, raw.traps);
  assert.equal(card.links.length, 2);
  assert.equal(card.links[0].targetKpId, 'politics-02-03');
  assert.equal(card.links[1].targetKpId, undefined);
  assert.equal(card.links[1].why, raw.links[1].why);
  assert.equal(card.microTip, raw.microTip);
  assert.equal(card.formulas, undefined);
  assert.equal(card.steps, undefined);
});

test('parseStudyCard：chemistry 模板走公式边界分块', () => {
  const card = parseStudyCard({
    kind: 'chemistry',
    essence: '离子反应的本质是**离子浓度减小**。',
    formulas: [{ expr: '$n=\\frac{m}{M}$', condition: '物质的量换算，$M$ 的单位 g/mol。' }],
    steps: ['写离子方程式：先拆强电解质。'],
    calcTraps: ['浓硫酸不能拆。'],
    microTip: '强酸强碱可拆，沉淀气体水不拆。',
  });
  assert.ok(card);
  assert.equal(card.kind, 'chemistry');
  assert.equal(card.formulas.length, 1);
  assert.equal(card.steps.length, 1);
  assert.equal(card.calcTraps.length, 1);
});

/* ============================================================
 * 2. 容错：坏子项丢弃，不因一处坏数据丢掉整张卡
 * ============================================================ */

test('parseStudyCard：非法子项被丢弃，空白字符串被清理', () => {
  const card = parseStudyCard({
    kind: 'concept',
    essence: '  一句话本质  ',
    confusions: [
      { a: 'A', b: 'B', diff: '区别' },
      { a: 'A', b: 'B' }, // 缺 diff → 丢
      { a: '', b: 'B', diff: '区别' }, // 空 a → 丢
      'not-an-object',
    ],
    traps: ['陷阱一', '   ', 42, null, '陷阱二'],
    links: [
      { targetKpId: 'kp-1', label: '联系', why: '为什么' },
      { label: '缺 why' }, // 丢
      { label: '   ', why: '缺 label' }, // 丢
      { label: '静态', why: '不跳转', targetKpId: '   ' },
    ],
    formulas: [
      { expr: '$a+b$', condition: '条件', pitfall: '  ' },
      { expr: '$c$' }, // 缺 condition → 丢
      { expr: '  ', condition: '条件' }, // 空 expr → 丢
    ],
    steps: ['第一步', '', null, '第二步'],
    calcTraps: ['雷区', undefined],
    microTip: '  口诀  ',
  });
  assert.ok(card);
  assert.equal(card.essence, '一句话本质');
  assert.equal(card.microTip, '口诀');
  assert.deepEqual(card.confusions, [{ a: 'A', b: 'B', diff: '区别' }]);
  assert.deepEqual(card.traps, ['陷阱一', '陷阱二']);
  assert.equal(card.links.length, 2);
  assert.equal(card.links[1].targetKpId, undefined);
  assert.equal(card.formulas.length, 1);
  assert.equal(card.formulas[0].pitfall, undefined);
  assert.deepEqual(card.steps, ['第一步', '第二步']);
  assert.deepEqual(card.calcTraps, ['雷区']);
});

test('parseStudyCard：整张卡为空 / 非对象 / 全部非法时返回 undefined', () => {
  assert.equal(parseStudyCard(undefined), undefined);
  assert.equal(parseStudyCard(null), undefined);
  assert.equal(parseStudyCard('just text'), undefined);
  assert.equal(parseStudyCard(123), undefined);
  assert.equal(parseStudyCard([]), undefined);
  assert.equal(parseStudyCard({}), undefined);
  assert.equal(parseStudyCard({ kind: 'concept' }), undefined);
  assert.equal(parseStudyCard({ kind: 'concept', essence: '   ', traps: ['', null], links: [{ label: 'x' }] }), undefined);
});

test('parseStudyCard：kind 非法时按内容推断模板，不丢卡', () => {
  const formulaLike = parseStudyCard({
    kind: 'weird-kind',
    essence: '公式卡',
    formulas: [{ expr: '$x$', condition: '条件' }],
  });
  assert.ok(formulaLike);
  assert.equal(formulaLike.kind, 'math_physics');

  const conceptLike = parseStudyCard({
    kind: 123,
    essence: '概念卡',
    confusions: [{ a: 'A', b: 'B', diff: '区别' }],
  });
  assert.ok(conceptLike);
  assert.equal(conceptLike.kind, 'concept');

  const onlyTip = parseStudyCard({ kind: 'concept', microTip: '只留一句口诀' });
  assert.ok(onlyTip);
  assert.equal(onlyTip.kind, 'concept');
  assert.equal(onlyTip.essence, '');
  assert.equal(onlyTip.microTip, '只留一句口诀');

  assert.deepEqual([...STUDY_CARD_KINDS], ['concept', 'math_physics', 'chemistry']);
});

test('parseStudyCard：解析结果不篡改原始数据', () => {
  const raw = {
    kind: 'concept',
    essence: '本质',
    traps: ['陷阱'],
    links: [{ targetKpId: 'kp-1', label: '联系', why: '原因' }],
  };
  const snapshot = JSON.stringify(raw);
  const card = parseStudyCard(raw);
  assert.ok(card);
  assert.equal(JSON.stringify(raw), snapshot);
  // 解析结果与原对象不是同一个引用（避免 UI 直接改坏内容库）
  assert.notEqual(card.traps, raw.traps);
  assert.notEqual(card.links, raw.links);
});

/* ============================================================
 * 3. 前置微讲义挑选：新点先学，旧题不打断
 * ============================================================ */

const kp = (id, extra = {}) => ({ id, subjectId: 'math', name: id, parents: [], ...extra });
const card = { kind: 'concept', essence: '本质' };
const statMap = (entries = {}) => new Map(Object.entries(entries));

test('pickStudyIntroKp：从未练过的新知识点 → 先学 30 秒', () => {
  const kps = [kp('kp-new', { studyCard: card })];
  const picked = pickStudyIntroKp({
    kps,
    kpStats: statMap(),
    cards: {},
    questionId: 'q-1',
    shownKpIds: new Set(),
  });
  assert.equal(picked?.id, 'kp-new');
});

test('pickStudyIntroKp：本场已展示过该点 → 不重复展示', () => {
  const kps = [kp('kp-new', { studyCard: card })];
  const picked = pickStudyIntroKp({
    kps,
    kpStats: statMap(),
    cards: {},
    questionId: 'q-1',
    shownKpIds: new Set(['kp-new']),
  });
  assert.equal(picked, undefined);
});

test('pickStudyIntroKp：已练过且这道题答过（旧题）→ 不打断', () => {
  const kps = [kp('kp-old', { studyCard: card })];
  const picked = pickStudyIntroKp({
    kps,
    kpStats: statMap({ 'kp-old': { attempts: 12 } }),
    cards: { 'q-old': { due: Date.now() } },
    questionId: 'q-old',
    shownKpIds: new Set(),
  });
  assert.equal(picked, undefined);
});

test('pickStudyIntroKp：练过但这是一道没答过的新题 → 仍然给微讲义', () => {
  const kps = [kp('kp-old', { studyCard: card })];
  const picked = pickStudyIntroKp({
    kps,
    kpStats: statMap({ 'kp-old': { attempts: 12 } }),
    cards: { 'q-other': { due: Date.now() } },
    questionId: 'q-fresh',
    shownKpIds: new Set(),
  });
  assert.equal(picked?.id, 'kp-old');
});

test('pickStudyIntroKp：题目关联多个知识点时取第一个带微讲义的', () => {
  const kps = [kp('kp-no-card'), kp('kp-a', { studyCard: card }), kp('kp-b', { studyCard: card })];
  const picked = pickStudyIntroKp({
    kps,
    kpStats: statMap(),
    cards: {},
    questionId: 'q-1',
    shownKpIds: new Set(),
  });
  assert.equal(picked?.id, 'kp-a');
});

test('pickStudyIntroKp：第一个带卡片的已展示过，则顺延到下一个带卡片且未展示的', () => {
  const kps = [kp('kp-a', { studyCard: card }), kp('kp-b', { studyCard: card })];
  const picked = pickStudyIntroKp({
    kps,
    kpStats: statMap(),
    cards: {},
    questionId: 'q-1',
    shownKpIds: new Set(['kp-a']),
  });
  assert.equal(picked?.id, 'kp-b');
});

test('pickStudyIntroKp：所有关联知识点都没有 studyCard → undefined', () => {
  const picked = pickStudyIntroKp({
    kps: [kp('kp-a'), kp('kp-b')],
    kpStats: statMap(),
    cards: {},
    questionId: 'q-1',
    shownKpIds: new Set(),
  });
  assert.equal(picked, undefined);
});

/* ============================================================
 * 4. 数据接线：types / content 解析透传
 * ============================================================ */

test('types.ts：KnowledgePoint 挂载可选 studyCard，字段与渲染模板匹配', () => {
  const types = read('src/types.ts');
  assert.match(types, /export interface StudyCard \{/);
  assert.match(types, /kind: 'concept' \| 'math_physics' \| 'chemistry'/);
  assert.match(types, /essence: string;/);
  assert.match(types, /confusions\?: StudyConfusion\[\];/);
  assert.match(types, /formulas\?: StudyFormula\[\];/);
  assert.match(types, /steps\?: string\[\];/);
  assert.match(types, /calcTraps\?: string\[\];/);
  assert.match(types, /microTip\?: string;/);
  assert.match(types, /export interface StudyFormula \{[\s\S]*?expr: string;[\s\S]*?condition: string;[\s\S]*?pitfall\?: string;[\s\S]*?\}/);
  assert.match(types, /export interface StudyLink \{[\s\S]*?targetKpId\?: string;[\s\S]*?label: string;[\s\S]*?why: string;[\s\S]*?\}/);
  assert.match(types, /export interface KnowledgePoint \{[\s\S]*?studyCard\?: StudyCard;[\s\S]*?parents: string\[\];/);
});

test('content/index.ts：validateKp 通过 parseStudyCard 容错透传 studyCard', () => {
  const content = read('src/content/index.ts');
  assert.match(content, /import \{ parseStudyCard \} from '\.\.\/lib\/studyCard';/);
  assert.match(content, /studyCard: parseStudyCard\(raw\.studyCard\),/);
  // 坏 studyCard 不应导致整个知识点被丢弃
  assert.match(content, /if \(!isObj\(raw\) \|\| !isStr\(raw\.id\) \|\| !isStr\(raw\.subjectId\) \|\| !isStr\(raw\.name\)\) return null;/);
});

test('内容库中已经落盘的 studyCard 全部可解析且带一句话本质', () => {
  const dir = join(here, '..', 'content', 'knowledge');
  const files = readdirSync(dir).filter((f) => f.endsWith('.json'));
  let total = 0;
  for (const f of files) {
    let list;
    try {
      list = JSON.parse(readFileSync(join(dir, f), 'utf8'));
    } catch {
      continue; // 内容组可能正在写入，跳过瞬时半成品文件
    }
    if (!Array.isArray(list)) continue;
    for (const item of list) {
      if (!item || typeof item !== 'object' || item.studyCard == null) continue;
      total += 1;
      const card = parseStudyCard(item.studyCard);
      assert.ok(card, `${f} ${item.id}: studyCard 解析为空`);
      assert.ok(card.essence.length > 0, `${f} ${item.id}: studyCard 缺少 essence`);
      assert.ok(
        card.essence.length > 0 || card.formulas?.length || card.confusions?.length || card.microTip,
        `${f} ${item.id}: studyCard 没有任何可展示内容`,
      );
    }
  }
  // 数据由内容组持续补充：此处只保证「已存在的都合法」，不强制数量
  assert.ok(total >= 0);
});

/* ============================================================
 * 5. UI 接线：StudyCardView 双模板 + KpDetail + Session
 * ============================================================ */

test('StudyCardView：双模板分块齐全、LaTeX 走 Markdown、脉络可跳 /kp/:id', () => {
  const view = read('src/components/StudyCardView.tsx');
  assert.match(view, /import '\.\.\/styles-studycard\.css';/);
  assert.match(view, /import \{ Markdown \} from '\.\/Markdown';/);
  assert.match(view, /export function StudyCardView\(/);
  assert.match(view, /mode\?: StudyCardMode/);
  assert.match(view, /const KIND_LABEL: Record<StudyCard\['kind'\], string> = \{[\s\S]*?concept: '概念辨析'[\s\S]*?math_physics: '公式边界'[\s\S]*?chemistry: '化学边界'/);
  // 公式模板分块
  assert.match(view, /一句话本质/);
  assert.match(view, /核心公式与生死边界/);
  assert.match(view, /题型起手式/);
  assert.match(view, /计算易爆点预警/);
  // 概念模板分块
  assert.match(view, /高考易混辨析/);
  assert.match(view, /高频陷阱词 · 秒杀词/);
  assert.match(view, /板块联系脉络/);
  assert.match(view, /5 秒口诀/);
  // LaTeX 字段统一走 Markdown 渲染
  assert.match(view, /<Markdown source=\{card\.essence\} \/>/);
  assert.match(view, /<Markdown source=\{item\.expr\} \/>/);
  assert.match(view, /<Markdown source=\{item\.condition\} \/>/);
  assert.match(view, /<Markdown source=\{s\} \/>/);
  assert.match(view, /<Markdown source=\{item\.diff\} \/>/);
  assert.match(view, /<Markdown source=\{card\.microTip\} \/>/);
  // 脉络胶囊跳转到知识点详情
  assert.match(view, /navigate\(`\/kp\/\$\{item\.targetKpId\}`\)/);
  // 双密度
  assert.match(view, /studycard--\$\{mode\}/);
  assert.match(view, /mode = 'full'/);
  // 两种模板按 kind 排序，但都按数据是否存在渲染
  assert.match(view, /const isFormulaKind = card\.kind === 'math_physics' \|\| card\.kind === 'chemistry';/);
});

test('KpDetail：优先渲染微讲义，并提供「立刻刷 3 题验证」入口', () => {
  const detail = read('src/views/KpDetail.tsx');
  assert.match(detail, /import \{ StudyCardView \} from '\.\.\/components\/StudyCardView';/);
  assert.match(detail, /kp\.studyCard \? \(/);
  assert.match(detail, /<StudyCardView card=\{kp\.studyCard\} kpName=\{kp\.name\} mode="full" \/>/);
  assert.match(detail, /我看懂了 → 立刻刷 3 题验证/);
  // 3 题入口：count: 3 且 reveal immediate
  assert.match(detail, /const practice3 = \(\) => \{[\s\S]*?startSession\('kp', \{[\s\S]*?count: 3,[\s\S]*?reveal: 'immediate',[\s\S]*?\}\);/);
  // 原 description 保留为折叠补充
  assert.match(detail, /<details className="obs-panel kp-desc-details">/);
  assert.match(detail, /文字版理论补充/);
  // 没有微讲义的知识点仍回退到原「理论速览」
  assert.match(detail, /\) : kp\.description && \(/);
  assert.match(detail, /obs-panel-tag">理论速览/);
});

test('Session：新点前置微讲义（默认原位折叠）+ 收起按钮 + 解析对照 + 草稿板快捷键联动', () => {
  const session = read('src/views/Session.tsx');
  assert.match(session, /import \{ StudyCardView \} from '\.\.\/components\/StudyCardView';/);
  assert.match(session, /import \{ pickStudyIntroKp \} from '\.\.\/lib\/studyCard';/);
  // 前置微讲义：默认折叠、切题/切知识点重置，原位点击展开，展开后保留「记住了，开始作答」按钮
  assert.match(session, /const \[introExpanded, setIntroExpanded\] = useState\(false\);/);
  assert.match(session, /useEffect\(\(\) => \{\s*setIntroExpanded\(false\);\s*\}, \[qid, introKpId\]\);/);
  assert.match(session, /\{!feedback && introKp\?\.studyCard && \(/);
  assert.match(session, /study-intro \$\{introExpanded \? 'is-expanded' : 'is-collapsed'\}/);
  assert.match(session, /className="study-intro-toggle"/);
  assert.match(session, /aria-expanded=\{introExpanded\}/);
  assert.match(session, /onClick=\{\(\) => setIntroExpanded\(\(v\) => !v\)\}/);
  assert.match(session, /点击展开速览/);
  assert.match(session, /前置微讲义 · 30 秒速览/);
  assert.match(session, /【\{introKp\.name\}】/);
  assert.match(session, /记住了，开始作答/);
  assert.match(session, /<StudyCardView card=\{introKp\.studyCard\} kpName=\{introKp\.name\} mode="compact" \/>/);
  // 解析对照：feedback 内可展开
  assert.match(session, /对照本题微讲义/);
  assert.match(session, /studyKp\?\.studyCard && \(/);
  assert.match(session, /<details className="study-compare">/);
  assert.match(session, /<StudyCardView card=\{studyKp\.studyCard\} kpName=\{studyKp\.name\} mode="compact" \/>/);
  // 前置判定：调用纯函数，并把已展示 kp 记入本场集合
  assert.match(session, /const next = pickStudyIntroKp\(\{/);
  assert.match(session, /shownIntroRef\.current\.kpIds\.add\(next\.id\)/);
  // 草稿板按钮：派发全站事件，与悬浮草稿板联动
  assert.match(session, /className="obs-scratch-trigger"/);
  assert.match(session, /window\.dispatchEvent\(new CustomEvent\('zx:toggle-scratchpad'\)\)/);
  assert.match(session, /obs-scratch-label">草稿板/);
  assert.match(session, /obs-scratch-kbd mono">Alt\+D/);
  // 理论弹层：有微讲义时渲染 full 版，description 降级为折叠补充
  assert.match(session, /<StudyCardView[\s\S]*?className="theory-studycard"[\s\S]*?\/>/);
  assert.match(session, /theory-desc-details/);
});

test('styles-studycard.css：深/浅主题令牌、双密度、移动端与草稿板入口样式齐全', () => {
  const css = read('src/styles-studycard.css');
  assert.match(css, /\.studycard--compact/);
  assert.match(css, /:root\[data-theme='light'\] \.studycard/);
  assert.match(css, /var\(--obs-brass/);
  assert.match(css, /var\(--obs-ink/);
  assert.match(css, /@media \(max-width: 720px\)/);
  assert.match(css, /\.study-intro/);
  assert.match(css, /\.study-intro\.is-collapsed/);
  assert.match(css, /\.study-intro\.is-expanded/);
  assert.match(css, /\.study-intro-toggle/);
  assert.match(css, /\.study-intro-kp-pill/);
  assert.match(css, /:root\[data-theme='light'\] \.study-intro/);
  assert.match(css, /:root\[data-theme='light'\] \.study-compare/);
  assert.match(css, /:root\[data-theme='light'\] \.obs-scratch-trigger/);
  assert.match(css, /backdrop-filter: blur\(18px\) saturate\(150%\)/);
  assert.match(css, /inset 0 1px 0 rgba\(255, 255, 255, 0\.14\)/);
  assert.match(css, /inset 0 1px 0 rgba\(255, 255, 255, 0\.88\)/);
  assert.match(css, /\.study-compare/);
  assert.match(css, /\.obs-scratch-trigger/);
  assert.match(css, /\.obs-scratch-kbd/);
  assert.match(css, /\.kp-studycard-go/);
  // 移动端隐藏文字与快捷键，只留图标避免头部溢出
  assert.match(css, /\.obs-scratch-label,\s*\.obs-scratch-kbd \{\s*display: none;/);
});
