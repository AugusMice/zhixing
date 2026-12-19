# 知星（ZHISTAR）工程进展与多 Agent 协作交接单

> **更新日期**：2026-12-20  
> **工作区**：`C:\Users\lenovo\Documents\deepseek-harness\zhixing-v08-workspace`  
> **用途**：同步给其他 Agent / 对话的单一事实源（不含另一条角色美术立绘线的内部进展）。

---

## 1. 基线与验证状态

- **Git 分支与基线**：`main`（在 `a8ffe80` 之上叠加本轮 v0.9.5 工程、内容与 UI 里程碑）；本线严格不触碰美术线资产（`docs/art-*`、`public/assets/characters/final_v2/`、`v2_candidates/`、`scripts/gen_v2_*` 及相关 Python 抠图/QA 脚本），且所有本地商业/热梗音频均留在已 gitignore 的 `local-audio-packs/` 与浏览器 IndexedDB 内，绝不入库。
- **目标考区与选科（已锁定）**：**重庆卷（一诊自主命题 + 新高考物化政组合 + 语数外全国新课标 II 卷）**。
- **全量验证结果（已实跑确认四项全绿）**：
  - `npx tsc --noEmit`：**0 报错**
  - `npm test`：**217 / 217 通过**（25 个测试文件）
  - `node scripts/check-content.mjs`：**校验通过**（391 知识节点 / 2,148 题库题 / **16 套真题卷 · 215 题**）
  - `npx vite build`：**6.84s 构建成功**（Windows 下须将 `TMP`/`TEMP` 指向工作区内 `.tmp-esbuild`，避免系统 Temp ACL 拒绝）
  - 实机浏览器 `1440×900` 视觉验收：空夜/晨曦双主题、全科抽屉、磨砂半漫反射石板地板、星舰曲率折跃（Warp Slip）、专项快刷、前置微讲义默认折叠、远星勘探全屏战斗与声学工坊均为 **0 控制台/WebGL 报错**。

---

## 2. 已完成模块清单（稳定底座）

### 2.1 主界面 V3：电影感极简观测大厅 + 磨砂反光地板 + 星舰曲率折跃
- **核心文件**：`src/views/Home.tsx`、`src/styles-lobby-v3.css`、`src/components/ObservatoryViewport.tsx`、`src/engine/audio.ts`。
- **视觉与构图（终末地 × 鸣潮 × Apple/Linear 微立体磨砂）**：
  - 彻底砍掉旧版左下三黑盒与右下四层堆叠，留出 65%+ 完整视野给光影与角色；顶部无框极轻状态条 + 左下无边框电影字幕席 + 右侧单一悬浮指挥列。
  - **「专项快刷 · 理论进度」升格为唯一主角大卡**（直达 `/drill` 与 `/drill?tab=progress`，内置开放式双列指标、3px 今日节律条、哑光高对比主按钮与优先突破直达）；下方配 3 枚精简核心入口（常务测算 / 远星勘探 / 真题中心）与 1 条极轻 `态势总览与更多` 抽屉条（展开即直达全部 7 个次级页面 + 光谱合束 / 学科矩阵 / 薄弱节点 / 7 日节律）。
  - **WebGL2 全幅景深 + 磨砂半漫反射石板地板**：移除旧版顶部硬金属横梁与厚重通风窗台，保留顶部全幅星空与右侧 5 采样旋转圆盘景深散景，底部以 1px 极简玻璃嵌缝衔接真实透视巨幅磨砂石板地板（实时双瓣天体倒影 + 全局漫反射照度 + 昼夜双材质）；角色取消底边渐隐，精准落地于地板透视面并配双主题真实脚底接触影。
  - **1.55s 星舰曲率折跃（Warp Slip）传送**：彻底替换旧版纯黑幕遮罩，升级为零黑屏实时 GPU 曲率滑移（`uWarp`/`uWarpFlash`/`uWarpDir`：8 采样径向速度模糊 + 棱镜微色散 + 双层极细星光光丝 + 地板倒影同步拉伸与拼缝能量波 + 0.55s 银白变形镜头光带平滑切景），入轨瞬间轻浮极简 `COORD LOCKED` 架构读数并辅以可静音的轻空间跃迁音效 `playWarpSlipCue`。

### 2.2 全站哑光磨砂微立体视觉体系 & 前置微讲义折叠
- **核心文件**：`src/styles-observatory.css`、`src/styles.css`、`src/styles-lobby.css` 及各业务样式表（`styles-drill/progress/exam/studycard/companion/scratchpad/advisor/texts/import/memory/audio.css`）。
- 彻底去除廉价金属高光渐变与遮挡阴影的 `clip-path`，全站统一为 Apple / Linear 4 层物理微立体磨砂（2–3.5% 顶光微落差、1px 顶部镜面高光、1px 外环隔离、紧致接触影 + 柔和环境投影），主按钮统一为哑光高对比（空夜象牙白 / 晨曦深炭黑）。
- `src/views/Session.tsx` 新知识点「前置微讲义」默认原位折叠，不抢占题面，按需一键展开查看。

### 2.3 远星勘探：极简天文战术全屏重构
- **核心文件**：`src/game/Battle.tsx`、`src/game/expedition/ExpeditionView.tsx`、`src/game/expedition/ExpeditionFX.tsx`、`src/game/expedition/CardArtwork.tsx`、`src/game/expedition/ExpeditionMap.tsx`、`src/game/expedition/expedition.css`、`src/game/expedition/audio.ts`、`src/game/expedition/engine.ts`。
- `/battle` 加入 `FULL_ROUTES` 全屏沉浸隐藏顶栏（自带 `← 返回` 退出链路）；抛弃廉价杀戮尖塔中世纪铜框模仿，改用极简磨砂亚克力战术卡牌（瑞士精密细线牌画 `CardArtwork.tsx`、精炼数值、桌面端悬停零裁切）、同心天文星环敌方构造体、精确圆环算力表与纯净光学航路星图。

### 2.4 统一真题题池、4 级教材目录树、专项快刷与实时掌握度引擎
- **4 级教材目录树（重庆核心四科 237 KP 全量补齐）**：`content/knowledge/{physics,chemistry,politics,math}.json` 全部补齐 `book` / `unit` / `topic` / `order`（保留全部 125 张 `studyCard` 零损），严格满足 `order(parent) < order(child)`。
- **真题契约修复与统一题池**：修复 `src/papers/exam.ts` / `adapt.ts` 简洁数学填空退化简答、跨科题归属与 `PaperExam.tsx` 忽略 `durationMinutes` 的问题；新增 `src/engine/questionPool.ts`（自动过滤 4 套整页图骨架卷，统一检索 2,148 题库题 + 可作答真题）与 `src/engine/taxonomy.ts`（4 级目录索引与树聚合，统一阈值 `WEAK_THRESHOLD = 0.55`、`MASTERED_THRESHOLD = 0.75`）。
- **专项快刷 & 理论知识进度（`/drill`）**：`src/views/QuickDrill.tsx`、`src/styles-drill.css`、`src/components/KnowledgeProgressTree.tsx`、`src/styles-progress.css`、`src/components/KpDeltaBadges.tsx`。支持按科目、来源（真题/题库/混合）、5 大题型与实时分面计数、4 级教材多选树、题量与策略自由组题，一键进入即时快刷或计时组卷考试。
- **事件溯源掌握度加减分引擎**：升级 `src/engine/mastery.ts`（支持大题部分分、`recalledByMemory` 0.18× 防虚涨、`signal/compute` 温和扣分、21 天衰减、单题与整场 `before → after` 变化追踪 `KpDeltaBadges`，并在 `Session.tsx` / `PaperResult.tsx` / `SubjectDetail.tsx` 全链路展示）；同时修复 `src/engine/sync.ts` 同步快照丢弃 `missedRubrics` / `expeditionRun` / `expeditionHistory` 的隐患，以及 `App.tsx` 懒加载 `<Home />` 缺 `<Suspense>` 的深链跳转崩溃。

### 2.5 多分区声学工坊、响度统一、独立进度条与渐入渐出
- **核心文件**：`src/engine/audio.ts`、`src/engine/audioStore.ts`、`src/engine/audioPreview.ts`、`src/components/AudioWorkshop.tsx`、`src/styles-audio.css`、`scripts/pack_local_audio.mjs`、`docs/audio-packs-guide.md`。
- 支持 6 大分区（`quiet` / `tactical` / `tactile` 四大 FPS 手感风格 1–5 连杀升调与爆头 / `meme_cn` 中文网梗 / `meme_global` 外网梗 / `custom`），单槽最多挂载 12 条本地音频，IndexedDB 持久化 + 防连播随机池 + v1/v2 `.zxpack.json` 导入导出与一键打包 CLI（内置 2025–2026 中外热梗与 `CS2KillConfirmOverlay` 自动分槽规则）。
- **全局主动 RMS 响度统一**：50ms 相对门限测算（类似 EBU R128，自动忽略静音拖尾），逐条均衡至 `-16.5 dBFS` 基准并接 `-3 dB` 快速砖墙限幅；做题连刷自动淡出前一条未完长梗不叠音。
- **全量播放/暂停 + 可拖动进度条 + 独立渐入/渐出开关 + 自动切题延迟可调**：工坊内每条音频、每个槽位、九槽与连杀格均配 `▶/❚❚` 与实时进度条；支持独立开关「音效渐入」「音效渐出」全站生效；`Settings.tsx` 新增 `0.5s–10.0s`「自动切题等待」设置（`autoNextDelaySec`）并直通 `Session.tsx`。

---

## 3. 多 Agent 协作红线与接口契约

1. **路由表与 `src/App.tsx`（高冲突文件）**：
   - 现有路由：`/`、`/drill`、`/subjects`、`/subject/:id`、`/kp/:id`、`/star`、`/wrong`、`/stats`、`/advisor`、`/settings`、`/session`、`/papers`、`/paper-import`、`/paper/:id`、`/paper/:id/take`、`/paper/:id/result`、`/battle`、`/texts`、`/text/:id`、`/porthole-debug`。
   - `FULL_ROUTES = new Set(['/session', '/battle'])`（受 `tests/paper-phase1.test.mjs` 守卫）；`<Home active={isHome} />` 必须保持包裹在 `<Suspense>` 内。
   - 修改 `src/App.tsx` 前必须重读最新内容，仅做局部精确 edit，严禁整文件覆写。
2. **全站草稿板三处避让协议（不可破坏）**：
   - 首页 `/`：不挂载 `<Scratchpad />`；
   - 考试页 `/paper/:id/take`：依赖 `.app--exam` 与 `--exam-bar-h` 抬升浮标至底栏上方（受 `tests/paper-exam-layout.test.mjs` 守卫）；
   - 远星勘探战斗态：依赖 `body[data-expedition-battle="true"]` 隐藏右下浮标，改由顶栏「草稿」键与 `Alt+D` 唤起。
3. **立绘与角色数据对接**：
   - 首页 V3 与远星勘探统一读取 `src/data/crew.ts` 及 5 套差分（`base` / `pose_praise` / `pose_guide` / `pose_focus` / `pose_rest`）；接入新立绘时只需对齐 `crew.ts` 与脚底接触基线（首页 WebGL 地板 `floorY = 0.785`），无需改动两处 UI 骨架。
4. **版权与本地临时文件红线**：
   - 任何外部抓取的商业游戏/热梗音频（`.mp3`/`.wav`/`.m4a`/`.zxpack.json`）严禁入库，仅放于已 gitignore 的 `local-audio-packs/`。
   - `.tmp-*` 临时构建/截图目录均不入库；Windows 构建须指定 `TMP`/`TEMP` 为 `.tmp-esbuild`。
5. **强守卫测试注意事项**：
   - 改动音频、题池/目录树、掌握度、专项快刷、远星勘探或真题库后，必跑 `npx tsc --noEmit`、`node scripts/check-content.mjs`、`npm test`（当前 **217 项**）与 `npx vite build`。

---

## 4. 下一阶段待推进事项（可直接按线分工）

1. **真题 Phase 2（AI 大题参考打分 & 采分点分析）**：复用已预留的 `PaperExamSession.aiGradings` 槽位与 `PaperResult.tsx` 展示位，接入评卷适配器并将漏采分点自动沉淀至 `missedRubricTexts`。
2. **近两年真题语料补缺**：将 `cq-2026-chem` 精裁图卷升级为逐题文本+配图；增补重庆一诊/名校模拟卷及语/英客观题。
3. **物理 & 化学 StudyCard 补齐**：仿照数学（58 KP）/政治（67 KP）模式，为物理（56 KP）与化学（56 KP）补齐导学卡与专项刷题包。
4. **语/英/地 4 级教材目录树补齐（可选）**：按重庆四科模板为 `chinese` / `english` / `geography` 补齐 `book`/`unit`/`topic`/`order`。
5. **角色新美术接入**：待美术线立绘定稿后对接 `src/data/crew.ts` 与首页 V3 / 远星勘探舞台。
