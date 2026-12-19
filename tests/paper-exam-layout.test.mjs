import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const read = (rel) => readFileSync(join(here, '..', rel), 'utf8');

const app = read('src/App.tsx');
const examCss = read('src/styles-exam.css');
const scratchCss = read('src/styles-scratchpad.css');

/* ==========================================================================
   PaperExam 底部操作栏 × 悬浮草稿板：零重叠布局契约
   几何关系：操作栏贴视口底（高 --exam-bar-h: 70px）；草稿板启动按钮 / 悬浮窗底边
   = 视口底 - (操作栏高 + 12px) → 与操作栏顶边恒留 12px 间隙，零重叠。
   ========================================================================== */

test('App.tsx 仅在考试页（/paper/:id/take）挂 app--exam 类', () => {
  assert.match(app, /const examRoute = segments\[0\] === 'paper' && segments\[2\] === 'take';/);
  assert.match(
    app,
    /className=\{`app \$\{full \? 'app--full' : 'app--shell'\} \$\{showNav \? 'app--tabbed' : ''\} \$\{examRoute \? 'app--exam' : ''\}`\}/,
  );
  // 预览页 /paper/:id（segments[2] 为空）与结果页 /paper/:id/result 不命中 examRoute。
  assert.ok(!/segments\[2\] === 'result'/.test(app));
});

test('样式：考试页操作栏高度变量、真 fixed 与末题留白', () => {
  // 操作栏实测高 69.5px（按钮 48 + 上 10 / 下 12）。
  assert.match(examCss, /\.app--exam \{\s*--exam-bar-h: 70px;\s*\}/);
  // .route-shell 的 route-in 入场动画以 transform 收尾（fill-mode: both 保留恒等矩阵），
  // 会让 fixed 子元素改为相对 .route-shell 定位：有 53px 顶栏时操作栏被压到视口外 53px 且随内容滚动。
  // 考试页取消该入场动画，操作栏才真正贴住视口底部。
  assert.match(examCss, /\.app--exam \.route-shell \{\s*animation: none;\s*\}/);
  assert.match(examCss, /\.exam-actions \{[^}]*position: fixed;[^}]*bottom: 0;/s);
  // 末题内容可滚到「操作栏 + 抬高的草稿板按钮」上方。
  assert.match(examCss, /\.app--exam \.exam-view \{\s*padding-bottom: 176px;\s*\}/);
});

test('样式：考试页草稿板启动按钮与悬浮窗抬到操作栏上方（零重叠）', () => {
  const start = scratchCss.indexOf('/* ------------------------------ 考试页：为底部操作栏让位');
  assert.ok(start > 0, '缺少考试页让位样式块');
  const block = scratchCss.slice(start);

  // 收起态：启动按钮底边 = 视口底 - (操作栏高 + 12px)。
  assert.match(
    block,
    /\.app--exam \.scratch__launcher \{\s*bottom: calc\(var\(--exam-bar-h, 70px\) \+ 12px \+ env\(safe-area-inset-bottom\)\);\s*\}/,
  );
  // 展开态：悬浮窗底边同式，并同步压缩最大高度，避免顶到顶栏。
  assert.match(
    block,
    /\.app--exam \.scratch--float \.scratch__panel \{\s*bottom: calc\(var\(--exam-bar-h, 70px\) \+ 12px \+ env\(safe-area-inset-bottom\)\);/,
  );
  assert.match(
    block,
    /\.app--exam \.scratch--float \.scratch__panel \{[^}]*max-height: calc\(100dvh - var\(--exam-bar-h, 70px\) - 28px - env\(safe-area-inset-bottom\)\);/s,
  );
  // 停靠态同样让位。
  assert.match(
    block,
    /\.app--exam \.scratch--dock \.scratch__panel \{\s*bottom: calc\(var\(--exam-bar-h, 70px\) \+ 12px \+ env\(safe-area-inset-bottom\)\);\s*\}/,
  );

  // 让位样式必须排在桌面端默认定位（right 24 / bottom 24）的媒体查询之后才能覆盖。
  const desktopMedia = scratchCss.indexOf('@media (min-width: 720px)');
  assert.ok(desktopMedia > 0, '缺少桌面端媒体查询');
  assert.ok(start > desktopMedia, '考试页让位样式应位于桌面端媒体查询之后');
});
