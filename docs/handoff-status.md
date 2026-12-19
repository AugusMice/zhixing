# 知星（ZHISTAR）工程进展与多 Agent 协作交接单

> **更新日期**：2026-12-19  
> **工作区**：`C:\Users\lenovo\Documents\deepseek-harness\zhixing-v08-workspace`  
> **用途**：同步给其他 Agent / 对话的单一事实源（不含另一条角色美术立绘线的内部进展）。

---

## 1. 基线与验证状态

- **Git 分支与基线**：`main`（HEAD `b27197c`，已合入 PR #1 `632bda7` 与协作者 `c8820e1`）；本地工作区包含本线未提交变更与另一条美术线资产（本线不触碰 `public/assets/characters/final_v2/`、`v2_candidates/` 及 `scripts/gen_v2_*`）。
- **目标考区与选科（已锁定）**：**重庆卷（一诊自主命题 + 新高考物化政组合 + 语数外全国新课标 II 卷）**。
- **全量验证结果（已实跑确认四项全绿）**：
  - `npx tsc --noEmit`：**0 报错**
  - `npm test`：**180 / 180 通过**（22 个测试文件）
  - `node scripts/check-content.mjs`：**校验通过**（391 知识节点 / 2,148 题库题 / **16 套真题卷 · 215 题**）
  - `npx vite build`：**3.93s 构建成功**（Windows 下须将 `TMP`/`TEMP` 指向工作区内 `.tmp-esbuild`，避免系统 Temp ACL 拒绝）

---

## 2. 已完成模块清单（稳定底座）

### 2.1 全局壳层、草稿板与做题陪伴（Wave 2）
- **导航重构**：已删除 `src/components/SideRail.tsx`；非首页由 52px 顶栏 `src/components/TopBar.tsx` 承载；`src/components/BottomNav.tsx` 固定 5 槽（`/`、`/subjects`、`/advisor`、`/battle`、`/wrong`）。
- **全站悬浮草稿板**：`src/lib/scratchpad.ts`、`src/components/Scratchpad.tsx`、`src/styles-scratchpad.css`（`tests/scratchpad.test.mjs` 26 项）。支持鼠绘/触控、7 色、1–24px、橡皮、撤销重做、悬浮/停靠/透明叠层、`Alt+D`。
- **声学与测算闭环**：`src/engine/audio.ts`（9 声学槽位 + 4 声学包）与 `src/components/CompanionBar.tsx` 已接入 `src/views/Session.tsx`；落地机械复现防虚涨（`recalledByMemory`）、5 维错因归因与大题 `missedRubricTexts` 沉淀；`src/views/Settings.tsx` 已接入常态/联考模式与声学包配置。

### 2.2 知星主界面 V2：可停留旗舰观测驾驶舱（设计 → 施工 → 实屏验收闭环）
- **设计定稿**：`docs/design-home-v2.md`（来源诊断与用户 Q1–Q8 拍板见 `docs/design-home-interview.md`）。
- **核心文件**：`src/views/Home.tsx`、`src/styles-lobby.css`、`src/App.tsx`、`src/styles-observatory.css`。
- **核心特性**：
  - 100dvh 零主滚动三列驾驶舱：左下通透三联态势翼（今日节律 / 7 日点阵 / 学科掌握态势 / Top1 优先突破直达）+ 中景双主角舞台 + 右侧非等宽错落指挥列（主战卡 + 远星勘探/一诊参谋双翼 + 含真题套卷的快速码头）。
  - 角色融合与活人感：双层脚底接触影（贴合 WebGL `floorY = 0.780`）+ 按 5 大天体染色的 Rim Light + 5 套差分轮换 + 单一电影字幕区（已消灭双台词冲突）+ 2K 超宽屏舞台居中内聚。
  - 顶栏极简 + 可自定义一诊/高考倒计时 Popover；清理 80% 装饰性极小英文与顶栏重复 XP 条；空夜/晨曦双主题同等高对比。
  - 实屏验收留档：`.tmp-home-v2-shots/`（1440×900 深/浅/互动、2560×1308 深/浅、390×844）。

### 2.3 远星勘探：《杀戮尖塔》级重构（设计 → 施工 → 实屏精修闭环）
- **设计定稿**：`docs/design-expedition-sts.md`。
- **核心文件**：`src/game/Battle.tsx`、`src/game/expedition/ExpeditionView.tsx`、`src/game/expedition/ExpeditionFX.tsx`、`src/game/expedition/ExpeditionMap.tsx`、`src/game/expedition/expedition.css`、`src/game/expedition/audio.ts`。
- **核心特性**：
  - 彻底去网页盒框：敌我脚下改为裸血条 + 冰蓝盾徽；敌人头顶升级为大尺寸发光几何意图图标 + 粗体大号伤害数字。
  - 16:9 透视星台与 2K `max-width: 1680px` 舞台内聚锁。
  - 五层实体卡牌解剖：左上悬浮费用珠、完整不截断卡名横幅、分学科纯矢量 SVG 牌画 `CardArtworkSvg`、卡型丝带、精炼数值区；支持 `1.18x` 零底边裁切悬停抬升 + 邻卡推让 + 分段贝塞尔瞄准箭头与旋转靶环 `AimArrowLayer`。
  - 左下 82px 双环旋转算力球与倾斜抽牌堆、右下浮雕暖黄铜「结束回合」与弃牌堆、左上无框悬吊遗物行、星盘航路图与全量 `applyAnswer` 写回。
  - 单测与实屏：28 项专项测试全绿；实屏留档 `.tmp-e3-shots/`（1440×900 深/悬停/浅/航图、2560×1308、390×844）。

### 2.4 基础学习内容层（StudyCard + 数学/政治专项）
- **引擎与组件**：`src/lib/studyCard.ts`、`src/components/StudyCardView.tsx`、`src/styles-studycard.css`（`tests/studycard.test.mjs` 21 项），已接入 `src/views/KpDetail.tsx` 与 `src/views/Session.tsx`（新 KP 30s 导学卡与回看开关）。
- **已补齐内容**：`content/knowledge/math.json`（58 KP 全补 `math_physics` 导学卡）+ `content/questions/math-calc-drill.json`（40 题）；`content/knowledge/politics.json`（67 KP 全补 `concept` 导学卡与 134 条跨模块关联）+ `content/questions/politics-concept-drill.json`（45 题）。

### 2.5 真题系统 Phase 1 + 2025–2026 重庆/全国 II 卷语料（P1–P4 闭环）
- **契约、判分与单题计秒**：`src/papers/index.ts`、`src/papers/exam.ts`、`src/papers/sync.ts`、`src/papers/adapt.ts`。
  - 支持 `type: 'single' | 'multi' | 'fill' | 'short'`、`tier: 'basic' | 'standard' | 'finale'`、`rubricPoints`、卷级 `examTier` / `paperTags`。
  - 落地重庆新高考多选判分（全对满分 / 漏选半对 / 错选 0 分）与填空 NFKC 归一化判分。
  - 落地单题真实计秒 `questionTimingsMs` 写回 `applyPaperSession`（直喂一诊参谋“时间黑洞”）。
  - 预留大题 AI 评卷槽位 `PaperExamSession.aiGradings` 与 `PaperResult.tsx` 只读展示位。
- **按标签随机组卷与 `/papers` 真题中心**：`src/papers/composer.ts`、`src/views/PaperHub.tsx`、`src/views/PaperExam.tsx`、`src/views/PaperPreview.tsx`、`src/views/PaperResult.tsx`、`src/views/Subjects.tsx`。
  - 支持按科目 / 题型 / 档位 / 地区 / 知识点 / 标签组卷；默认**近两年（2025–2026）+ 重庆/全国 II 卷优先，不足时按年份倒序旧题自动补位**；内置 5 套高三预设；自定义卷持久化于 `zhixing:papers:custom:v1`。
- **真题库现状（16 卷 / 215 题，全库标签补齐）**：
  - 近两年逐题文本卷（7 套）：`gk-2025-math` (19q)、`gk-2026-math` (19q)、`cq-2025-phy` (15q)、`cq-2026-phy` (15q)、`cq-2025-chem` (18q)、`cq-2025-pol` (18q)、`cq-2026-pol` (18q)。
  - 近两年精裁图卷（1 套）：`cq-2026-chem` (18q，已补全卷级/题级标签)。
  - 旧课标文本兜底卷（4 套）：`gk-2020-math`、`gk-2017-phy`、`gk-2016-chem`、`gk-2015-pol`（列表默认折叠，组卷不足时自动补位）。
  - 51test 整页图骨架卷（4 套）：`t51-cq-2025-math`、`t51-cq-2026-math`、`t51-shx-2026-physics`、`t51-shx-2026-politics`（标记 `needs-review`）。
  - 工具脚本：`scripts/fetch_cq_recent_papers.mjs`、`scripts/tag_paper_corpus.mjs`、`scripts/check-content.mjs`。

---

## 3. 多 Agent 协作红线与接口契约

1. **路由表与 `src/App.tsx`（高冲突文件）**：
   - 现有路由：`/`、`/subjects`、`/subject/:id`、`/kp/:id`、`/star`、`/wrong`、`/stats`、`/advisor`、`/settings`、`/session`、`/papers`、`/paper-import`、`/paper/:id`、`/paper/:id/take`、`/paper/:id/result`、`/battle`、`/texts`、`/text/:id`、`/porthole-debug`。
   - 修改 `src/App.tsx` 前必须重读最新内容，仅做局部精确 edit，严禁整文件覆写。
2. **全站草稿板三处避让协议（不可破坏）**：
   - 首页 `/`：不挂载 `<Scratchpad />`；
   - 考试页 `/paper/:id/take`：依赖 `.app--exam` 与 `--exam-bar-h` 抬升浮标至底栏上方（受 `tests/paper-exam-layout.test.mjs` 守卫）；
   - 远星勘探战斗态：依赖 `body[data-expedition-battle="true"]` 隐藏右下浮标，改由顶栏「草稿」键与 `Alt+D` 唤起。
3. **立绘与角色数据对接**：
   - 首页 V2 与远星勘探统一读取 `src/data/crew.ts` 及 5 套差分（`base` / `pose_praise` / `pose_guide` / `pose_focus` / `pose_rest`）；接入新立绘时只需对齐 `crew.ts` 与脚底接触基线（首页 WebGL 地板 `floorY = 0.780`），无需改动两处 UI 骨架。
4. **强守卫测试注意事项**：
   - 增删 `content/papers/**` 后必跑 `node scripts/check-content.mjs` 与 `tests/paper-*.test.mjs`（新增整卷时需同步检查 `tests/paper-phase1.test.mjs` 中的整卷数量断言）。
   - 改动 `src/game/expedition/**` 后必跑 `tests/expedition*.test.mjs`（`expedition-fx.test.mjs` 与 `expedition-single-screen.test.mjs` 含源码结构与 CSS 块断言）。
5. **Windows 构建环境**：
   - 运行 `npx vite build` 时若遇 esbuild Temp 权限报错，先将 `TMP`/`TEMP` 指向工作区内目录（如 `.tmp-esbuild`）。
   - `.tmp-home-audit/`、`.tmp-home-v2-shots/`、`.tmp-e22-shots/`、`.tmp-e3-shots/`、`.tmp-esbuild/` 均为本地临时目录，提交 Git 前应清理，勿入库。

---

## 4. 下一阶段待推进事项（可直接按线分工）

1. **Git 分层整理与提交**：将本线工程/真题改动与美术线资产拆分提交（并排除 `.tmp-*` 临时目录）。
2. **真题 Phase 2（AI 大题参考打分 & 采分点分析）**：复用已预留的 `PaperExamSession.aiGradings` 槽位与 `PaperResult.tsx` 展示位，接入评卷适配器并将漏采分点自动沉淀至 `missedRubricTexts`。
3. **近两年真题语料补缺**：将 `cq-2026-chem` 精裁图卷升级为逐题文本+配图；增补重庆一诊/名校模拟卷及语/英客观题。
4. **物理 & 化学 StudyCard 补齐**：仿照已完成的数学（58 KP）/政治（67 KP）模式，为物理（56 KP）与化学（56 KP）补齐导学卡与专项刷题包。
