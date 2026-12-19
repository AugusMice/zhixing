import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const read = (rel) => readFileSync(join(here, '..', rel), 'utf8');

const app = read('src/App.tsx');
const appState = read('src/state/AppState.tsx');
const topBar = read('src/components/TopBar.tsx');
const quickDrill = read('src/views/QuickDrill.tsx');
const drillCss = read('src/styles-drill.css');
const sessionView = read('src/views/Session.tsx');
const paperResult = read('src/views/PaperResult.tsx');
const paperHub = read('src/views/PaperHub.tsx');
const subjects = read('src/views/Subjects.tsx');
const subjectDetail = read('src/views/SubjectDetail.tsx');
const home = read('src/views/Home.tsx');
const lobbyCss = read('src/styles-lobby.css');

test('App.tsx：注册 /drill 路由并将 /battle 加入 FULL_ROUTES（保留 Scratchpad）', () => {
  assert.match(app, /import\('\.\/views\/QuickDrill'\)/);
  assert.match(app, /const FULL_ROUTES = new Set\(\['\/session',\s*'\/battle'\]\)/);
  assert.match(app, /else if \(path === '\/drill'\) page = <QuickDrill query=\{query\} \/>;/);
  assert.match(app, /<Scratchpad hasTopBar=\{showTopBar\} \/>/);
});

test('AppState.tsx：派生并暴露 questionPool、taxonomyIndex、taxonomyTrees、memoryStats 与 startDrillQueue', () => {
  assert.match(appState, /buildQuestionPool\(content\.questions\.concat\(extraUserQuestions\)\)/);
  assert.match(appState, /buildTaxonomyIndex\(content\.kps\)/);
  assert.match(appState, /buildAllTaxonomyTrees\(/);
  assert.match(appState, /computeKpMemoryStats\(/);
  assert.match(appState, /memoryStats,/);
  assert.match(appState, /startDrillQueue:\s*\(label:\s*string,\s*qids:\s*string\[\],\s*drillMeta\?:\s*DrillFilterMeta\)\s*=>\s*boolean;/);
  assert.match(appState, /'drill'/);
  assert.match(appState, /reveal:\s*'immediate'/);
});

test('QuickDrill.tsx & styles-drill.css：双工作台、统一题池、四级目录树、双模式启动与双主题', () => {
  assert.match(quickDrill, /questionPool/);
  assert.match(quickDrill, /computePoolFacets\(/);
  assert.match(quickDrill, /sampleDrillQueue\(/);
  assert.match(quickDrill, /<KnowledgeProgressTree/);
  assert.match(quickDrill, /selectable/);
  assert.match(quickDrill, /onToggleNode=\{handleToggleTreeNode\}/);
  assert.match(quickDrill, /onDrillNode=\{handleDrillNode\}/);
  assert.match(quickDrill, /collectDescendantKpIds\(/);
  assert.match(quickDrill, /startDrillQueue\(/);
  assert.match(quickDrill, /composePaperByTags\(/);
  assert.match(quickDrill, /registerCustomPaper\(/);
  assert.match(quickDrill, /query\?\.get\('tab'\)\s*===\s*'progress'/);
  assert.match(quickDrill, /query\?\.get\('subject'\)/);
  assert.match(quickDrill, /query\?\.get\('kp'\)/);
  assert.match(quickDrill, /query\?\.get\('book'\)/);
  assert.match(quickDrill, /query\?\.get\('unit'\)/);
  assert.match(quickDrill, /query\?\.get\('topic'\)/);
  assert.match(quickDrill, /专项快刷/);
  assert.match(quickDrill, /理论知识进度/);
  assert.match(quickDrill, /生成限时套卷模考/);
  assert.match(drillCss, /:root\[data-theme='light'\]/);
  assert.match(drillCss, /prefers-reduced-motion:\s*reduce/);
});

test('Session.tsx & PaperResult.tsx：接入实时加减分 KpDeltaBadges 与下降点一键再刷', () => {
  assert.match(sessionView, /computeAttemptKpDeltas\(/);
  assert.match(sessionView, /computeSessionKpDeltas\(/);
  assert.match(sessionView, /<KpDeltaBadges[\s\S]*variant="inline"/);
  assert.match(sessionView, /<KpDeltaBadges[\s\S]*variant="summary"/);
  assert.match(sessionView, /onDrillWeakKps=\{handleDrillWeak\}/);
  assert.match(sessionView, /session\.mode === 'drill'/);
  assert.match(sessionView, /navigate\('\/drill'\)/);

  assert.match(paperResult, /computeSessionKpDeltas\(/);
  assert.match(paperResult, /<KpDeltaBadges[\s\S]*variant="summary"/);
  assert.match(paperResult, /本卷理论知识进度变化/);
  assert.match(paperResult, /onDrillWeakKps=\{handleDrillWeak\}/);
});

test('SubjectDetail.tsx：默认展示四级折叠进度树并保留扁平列表切换', () => {
  assert.match(subjectDetail, /useState<'tree' \| 'flat'>\('tree'\)/);
  assert.match(subjectDetail, /<KnowledgeProgressTree/);
  assert.match(subjectDetail, /defaultExpandedDepth=\{2\}/);
  assert.match(subjectDetail, /onDrillNode=\{handleDrillNode\}/);
  assert.match(subjectDetail, /教材四级进度树/);
  assert.match(subjectDetail, /扁平列表/);
  assert.match(subjectDetail, /\/drill\?subject=/);
});

test('TopBar / PaperHub / Subjects / Home / styles-lobby.css：全站 /drill 入口闭环', () => {
  assert.match(topBar, /to:\s*'\/drill'/);
  assert.match(topBar, /label:\s*'快刷'/);
  assert.match(topBar, /SCRATCHPAD_TOGGLE_EVENT/);

  assert.match(paperHub, /navigate\('\/drill'\)/);
  assert.match(paperHub, /专项快刷/);
  assert.match(paperHub, /整卷真题库/);
  assert.match(paperHub, /按标签随机组卷/);

  assert.match(subjects, /navigate\('\/drill'\)/);
  assert.match(subjects, /navigate\('\/drill\?tab=progress'\)/);
  assert.match(subjects, /专项快刷/);
  assert.match(subjects, /理论知识进度/);

  assert.match(home, /navigate\('\/drill'\)/);
  assert.match(home, /专项快刷/);
  assert.match(lobbyCss, /grid-template-columns:\s*repeat\(6,\s*minmax\(0,\s*1fr\)\)/);
  assert.match(lobbyCss, /grid-template-columns:\s*repeat\(3,\s*minmax\(0,\s*1fr\)\)/);
});
