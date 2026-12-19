# 知星（ZHISTAR）主界面 V2 旗舰定稿蓝图

> **文档状态**：已按用户 Q1–Q8 全部拍板定稿，可直接指导前端（GPT-6.3）照图施工  
> **适用范围**：首页观测大厅 `/` 及相关壳层（`Home.tsx`、`styles-lobby.css`、`styles-observatory.css`、`App.tsx`、`types.ts`、`store.ts`、`Settings.tsx`）  
> **设计基线**：`docs/design-home-interview.md` 诊断结论 + 用户 Q1=D / Q2=C / Q3=C / Q4=A / Q5=B / Q6=推荐 / Q7=A / Q8=1+2+3  
> **视觉总旨**：**「宏伟文明怀揣无上理想，面向无垠宇宙的极尽谦逊」**——70%《明日方舟 / 崩坏：星穹铁道》现代轻科幻清透空间站结构 × 30%《重返未来：1999》暖黄铜人文克制与排版美感。

---

## 1. 拍板决策总控矩阵（刚性约束）

| 维度 | 用户拍板 | 施工级硬约束（Acceptance Guardrail） |
| :--- | :--- | :--- |
| **Q1 气质锚点** | **D · 知星融合态** | 去厚重黑灰玻璃砖墙、去廉价霓虹发光；统一 `1px` 锐利天文刻线 + `2px–3px` 微切角/小圆角 + 暖黄铜（暗 `#D8B884` / 亮 `#8F6020`）点缀；中文主标题清晰舒展，数据全部使用 `.mono` + `tabular-nums`。 |
| **Q2 主角构图** | **C · 电影级双主角三分法** | 画面按黄金三分展开：左中区域呈现大比例立绘（补真实脚下接触投影 Contact Shadow + 随当前天体染色的边缘光 Rim Light）；中景为 5 大 WebGL2 天体保留 ≥ 40% 无遮挡视野窗；右侧错落收束。**`2560×1308` 下立绘与自身铭牌/字幕必须严格同框锚定，禁止分离。** |
| **Q3 信息密度** | **C · 可停留的高密度观测驾驶舱** | 首页不是“点一下就走”的空封面，而是**值得停留看星空、听陪伴、一眼掌握全科态势的光学驾驶舱**：通过「分层通透驾驶舱」在左下/右侧/可切换观测面板呈现高信噪比真实学情（选科/全科掌握度条、今日完成环 + 7 日节奏点、Top1 提分弱项直达、一诊倒计时、快捷换景/换班），同时保持中景星空与立绘彻底通透不压抑。 |
| **Q4 入口排布** | **A · 右侧非等宽错落战术列 + 极薄码头** | 彻底打破 408px 等宽砖墙：右侧列内部采用**宽窄/缩进有节奏的错落层级**——顶层全宽高亮主战卡（「今日常务测算」，未完成航次一键续刷）→ 中层微缩进不对称双翼（「远星勘探」54% / 「一诊参谋」46%）→ 底层极薄无边界功能码头（含「真题套卷」直达）+ 轻量学情微仪表卡。 |
| **Q5 角色活人感** | **B · 细腻有温度的活人感** | ① **合并头顶气泡 + 脚底星语为单一电影字幕区**，彻底消灭“两张嘴打架”；② 极克制呼吸起伏 + 鼠标微视差（遵循 `prefers-reduced-motion`）；③ 盘活 5 套真实立绘差分（`base / pose_praise / pose_guide / pose_focus / pose_rest`）配交叉淡入；④ 接入真实学情触发台词与 `src/engine/audio.ts` 轻柔声效（尊重静音）。 |
| **Q6 高频学习动线** | **推荐组合 + 倒计时** | 主 CTA =「今日常务测算」；双翼 =「远星勘探」「一诊参谋」；快速码头 =「真题套卷」「全科星图」「偏差档案」「观测记录」（外加侧边快捷入口可达「学科星域 / 古诗文」）；顶栏右侧偏左放置克制的**一诊 / 高考倒计时**（支持自定义日期与开关）。 |
| **Q7 双主题水准** | **A · 空夜 + 晨曦同等旗舰级** | 空夜（Dark）沉静深空光学玻璃；**晨曦（Light）彻底推倒泛白发糊旧层**（当前均值亮度 179.3），重建「高空晴昼暖宣纸 × 浅石板灰分层 × 深墨 1px 刻线 × 古铜主色 × 立绘暗晕衬底」，文本对比度 ≥ 7:1。 |
| **Q8 必删雷区** | **必删 1 + 2 + 3** | ① **首页 `/` 彻底隐藏右下角悬浮「草稿板 Alt+D」**（仅在非首页路由挂载）；② **砍掉 80% 装饰性极小英文与假遥测**（删除 `OBS-VIEWPORT 01 // 100D`、`AZ 072° · EL +18°`、`SIGNAL · LIVE`、`TACTICAL 01`、`ROGUELIKE`、`SPECTRUM · SECTORS · TELEMETRY`）；③ **移除顶栏等级/XP 进度条**（移入「观测记录 `/stats`」及可展开「光谱观测」面板），顶栏桌面 `≤ 48px`、移动端单行不折行。 |

---

## 2. 整体构图与三档响应式网格蓝图

### 2.1 核心破题：如何同时满足「Q2 电影级双主角通透」与「Q3 可停留高密度驾驶舱」？

采用 **三层光学景深架构（3-Layer Optical Cockpit）**：
1. **底层 · 全景宇宙视窗（z-index: 0）**：WebGL2 双 Pass 渲染的 5 大天体 + `floorY = 0.780` 磨砂石板地板。布局在画面中央偏左上方（`x: 34%–66%, y: 12%–68%`）留出**零 UI 阻挡的纯享天文取景窗**，让行星弧面、日冕或黑洞吸积盘完整呼吸。
2. **中层 · 黄金三分角色舞台（z-index: 2）**：立绘立于左中黄金分割线（视觉重心约 `x ≈ 30%–34%`），脚踝自然贴合 WebGL `floorY = 0.780` 地板线；脚下补真实接触椭圆影 + 随天体染色的轮廓边缘光；角色正下方（紧贴脚部舞台）锚定**一体化角色铭牌 + 电影字幕互动席**，无论 1440px 还是 2560px 都作为不可拆分的视觉整体。
3. **前景外圈 · 分层通透观测驾驶舱（z-index: 4–10）**：
   - **极简顶栏（≤ 48px）**：只保留品牌 + 日期 + 倒计时 + 连续/今日精简数字 + 天体切换胶囊 + 隐藏界面/主题/设置，彻底去除页游等级条。
   - **左下轻悬态势翼（左边缘可停留微仪表，仅桌面 ≥ 1200px 显示）**：宽度 `236px–264px` 的半透明无框光学读数轨，垂直轻量排布「选科/全科掌握度态势条（点击直达学科星域或星图）」+「Top1 急需补强弱项直达卡」+「7 日节奏点阵与今日完成环」，**背景极通透（暗色 42% / 亮色 72% 磨砂），不遮立绘、不遮天体中心**，让停留在首页的每一秒都有真实的学情可看、可点、可把玩。
   - **右侧错落指挥列（桌面 `376px–436px`）**：主战出击巨卡 → 错落双翼（远星勘探 / 一诊参谋）→ 极薄四格功能码头（真题套卷 / 全科星图 / 偏差档案 / 观测记录）+ 一键展开「全科光谱观测板」开关。
   - **可切换「全科光谱观测板」（Overlay / Docked Panel）**：替代旧版沉重底抽屉，保留完整 9 科光谱仪 SVG、全学科详细掌握矩阵、5 项薄弱节点清单、观测者等级/XP（从顶栏迁入此处）与完整 7 日柱状图；打开时左侧微暗保留星空余韵，ESC 或点击外部丝滑收起。

---

### 2.2 桌面基准：`1440 × 900`（`100dvh` 严格零主滚动）

```text
┌──────────────────────────────────────────────────────────────────────────────┐ 48px
│ ✦ 知星 · 观测大厅  12月17日 周四    [ 距一诊 42 天 ]    连观 12d · 今日 18/50 │
│                                        [ ◎ 行星轨道 ▾ ] [ 纯享 ] [ ☼ ] [ ⚙ ] │
├──────────────────┬───────────────────────────────────┬───────────────────────┤
│                  │        (纯享天体景窗留白区)          │                       │
│ ┌──────────────┐ │            ◐ 行星弧面               │                       │
│ │ 今日进度环    │ │                                   │  ┌─────────────────┐  │
│ │ 18/50 · 84%  │ │                                   │  │ ▌今日常务测算     │  │
│ │ ●●●○●●● 7日  │ │           ╭───╮                   │  │ 待复习12 新题6 18m│  │
│ └──────────────┘ │           │立绘│  ← 呼吸+微视差     │  │ [▶ 启动今日测算]  │  │
│                  │          ╱│角色│╲ ← 天体RimLight   │  └─────────────────┘  │
│ ┌──────────────┐ │         ╱ │主体│ ╲                 │    ┌────────┬──────┐ │ ← 向左/右错落缩进12px
│ │ 选科掌握态势  │ │           │   │                   │    │远星勘探│一诊参谋│ │   (54% : 46%)
│ │ 物理 ████ 78%│ │        ═══╧═══╧═══ ← ContactShadow │    └────────┴──────┘ │
│ │ 化学 ███░ 62%│ │      ┌─────────────────────────┐   │  ┌─────────────────┐  │
│ │ 政治 ███░ 68%│ │      │▌ZS-04 秦弦 · 物理 [换班⇄]│   │  │真题│星图│错题│记录│  │ ← 极薄无框码头
│ │ 数学 ███░ 71%│ │      │「电磁感应有两处熵增…」    │   │  └─────────────────┘  │
│ │ [展开全科 ↗] │ │      └─────────────────────────┘   │  [ ◫ 展开光谱观测板 ] │
│ └──────────────┘ │        (与立绘严格居中同框锚定)      │                       │
│ ┌──────────────┐ │                                   │                       │
│ │ 优先突破弱项  │ │                                   │                       │
│ │ 电磁感应综合→│ │                                   │                       │
│ └──────────────┘ │                                   │                       │
└──────────────────┴───────────────────────────────────┴───────────────────────┘
  244px (左态势翼)          minmax(540px, 1fr) (双主角舞台)      412px (右错落指挥列)
```

- **容器约束**：`.obs-view.obs-lobby { height: 100dvh; overflow: hidden; display: grid; grid-template-rows: 48px minmax(0, 1fr); }`
- **主舞台三列 Grid（`≥ 1280px`）**：
  ```css
  .lobby-stage {
    display: grid;
    grid-template-columns: clamp(228px, 17vw, 268px) minmax(0, 1fr) clamp(384px, 27.5vw, 436px);
    gap: clamp(16px, 2vw, 32px);
    padding: 8px clamp(20px, 2.5vw, 44px) 20px;
    min-height: 0;
  }
  ```
- **垂直留白保障**：
  - 左侧态势翼 `.lobby-telemetry-wing`：`align-self: end`（贴左下排布，总高不超过 `520px`，顶部留出 `≥ 260px` 完整左上星空）。
  - 右侧指挥列 `.lobby-command`：`align-self: end`（总高 `≤ 470px`，右上留出 `≥ 320px` 完整天体画幅，视觉轻盈不压顶）。
  - **零草稿板碰撞**：首页不渲染 `<Scratchpad />`，右下角完全干净。

---

### 2.3 超宽屏：`2560 × 1308`（防分离锚定策略）

旧版在 `2560×1308` 下的致命问题：立绘居中在 `x: 699–1341`，铭牌却靠左贴死在 `x: 64–704`，人名分离 `> 600px`。

**V2 刚性防分离方案**：
1. **最大舞台内聚宽 + 视口级全景背景**：
   - `.obs-porthole-bg`（WebGL2 舷窗）永远 `position: fixed; inset: 0; width: 100vw; height: 100dvh` 铺满 2560px 全屏。
   - `.lobby-hud` 与 `.lobby-stage` 引入最大舒适内聚宽度 `max-width: 1920px; margin-inline: auto; width: 100%;`，避免 2560px 下左右 UI 被撕裂到屏幕极边（留出左右两侧各 `320px` 纯粹太空舷窗延伸，极具宽银幕沉浸感）。
2. **角色与铭牌/字幕严格同轴绑定（`.lobby-actor-unit`）**：
   - 废除旧版 `.lobby-seat .lobby-anchor { align-self: flex-start; }`！
   - 中列 `.lobby-hero-stage` 内部使用 `display: flex; flex-direction: column; align-items: center; justify-content: flex-end;`；
   - 立绘容器 `.lobby-portrait-wrap` 与下方单一电影字幕卡 `.lobby-subtitle-console` 共同包裹在 `.lobby-actor-unit` 内，两者**共享同一个水平中心轴（`margin-inline: auto`）**，字幕卡宽度 `width: min(520px, 92%)`，中心偏差恒为 **`0px`**。
   - 角色立绘高度限制为 `max-height: min(74dvh, 860px)`，保证 2560×1308 下脚踝稳定落在 WebGL `floorY = 0.780` 附近（约 `y = 1020px`），既不过大压顶、也不漂浮悬空。

---

### 2.4 中窄桌面：`1024px – 1279px`（两列自适应）

- 隐藏左侧固定态势翼，将其核心内容（选科掌握条 + 弱项直达 + 7 日点阵）自动折叠为右侧主战卡下方的一条 `36px` 紧凑态势胶囊（点击一键展开完整光谱观测板），主舞台退化为 2 列：`grid-template-columns: minmax(0, 1fr) 380px`，保证角色与主操作不挤压。

---

### 2.5 移动端：`390 × 844`（清爽单行顶栏 + 首屏直达核心 CTA）

旧版移动端痛点：顶栏折行高达 `131px`、立绘压成 `140×210` 缩略图、草稿板遮挡功能区。

**V2 移动端布局规范（`max-width: 719px`）**：
- **单行极简顶栏（固定 `44px`，绝不折行）**：
  - 左：`✦ 知星` + 紧凑倒计时徽章 `一诊 42d`（`font-size: 0.68rem`）；
  - 右：场景切换图标/短名按钮 + 主题切换 + 设置（共 3 枚 `28×28` 图标按钮）。
- **主内容垂直节奏（自然滚动，首屏 `844px` 内立绘 + 字幕 + 主出击 CTA 100% 完整可见，底留 `--nav-h + safe-area`）**：
  1. **角色视窗区（高 `270px`）**：立绘完整半身/大半身（`height: 245px`）居中 + Contact Shadow + 脚底紧凑单行电影字幕条（含名牌 + 换班按钮 + 1 行学情台词）。
  2. **主出击卡（高 `~156px`）**：三联精简数字（待复习 / 新题 / 预计分钟）+ 全宽黄铜主 CTA「启动今日常务测算」。
  3. **双战术翼卡（并排 2 列，高 `56px`）**：「远星勘探」+「一诊参谋」。
  4. **可停留驾驶舱紧凑条（位于首屏下沿 / 轻滑即见）**：
     - 4 格快速码头（真题套卷 / 全科星图 / 偏差档案 / 观测记录）；
     - 选科掌握度横向微进度条 + 7 日小圆点 + Top1 薄弱点一键刷题卡；
     - 「展开全科光谱观测板」按钮。
- **底部导航（`BottomNav`）**：保持 `var(--nav-h)` 贴底，**无草稿板悬浮按钮**，零遮挡。

---

## 3. 高密度“可停留驾驶舱”模块清单与真实数据源映射

> **铁律**：严禁硬编码任何假遥测数字（如 `100D`、`AZ 072°`、`SIGNAL LIVE`）。以下 8 个模块全部绑定真实引擎与存储字段，空数据时有优雅的「待机/初始化」真实文案。

### 3.1 顶栏轻 HUD（`.lobby-hud`，高度 `≤ 48px`）

| 区域 | 展示内容 | 真实数据源 | 交互与空态 |
| :--- | :--- | :--- | :--- |
| 左 · 品牌与日历 | 观测站星标 + `观测大厅` + `{greeting(now)} · {formatDate(now)} 周{weekdayCN(now)}` | `src/lib/format.ts` | 移动端隐藏日期仅留 `知星` |
| 中左 · 备考倒计时（**新增**） | 如 `距一诊 42 天`（带微弱黄铜竖标） | `data.settings.examTargetLabel`（默认 `'一诊'`）、`data.settings.examTargetDate`（ISO 日期 `YYYY-MM-DD`，未设时点击可快速设定）、`data.settings.showCountdown`（默认 `true`），使用 `daysUntil()` 计算 | 点击弹出极简内联 Popover 修改目标名称（如「一诊 / 二诊 / 高考」）、日期或隐藏；同步写入 `updateSettings` |
| 中右 · 核心双读数 | `连续 {streak} 天` · `今日 {today?.count ?? 0}/{dailyGoal}` ·（若有熵增预警则追加警示点 `熵增 {entropyWarningCount}`） | `computeStreak(data.dailyLog, now)`、`data.dailyLog[dateKey(now)]`、`dailyGoal = data.settings.dailyNew + data.settings.dailyReview`、`computeKpMemoryStats(...)` 中 `retention < threshold` 计数 | 无预警时不显示 `0`，消除视觉噪音；点击熵增点直接筛选薄弱/跳转 `/star` |
| 右 · 场景与环境工具 | ① 天体场景快捷胶囊（带微光色点 + 场景名）② `纯享`（隐藏 UI 赏景）③ 主题切换（空夜/晨曦）④ 系统校准 `/settings` | `data.settings.observatoryScene`、`OBSERVATORY_SCENES`、`resolvedTheme` | 保留既有双 Pass 过场动画与锁定态；**已彻底移除等级/XP 进度条** |

### 3.2 左下可停留态势翼（`.lobby-telemetry-wing`，桌面 `≥ 1280px` 专属三联光学微卡片）

#### 模块 A：今日节律与 7 日星轨点阵（`.lobby-wing-cadence`）
- **展示**：左侧 `44×44` 极细圆环 SVG 显示今日完成率（`todayCount / dailyGoal`，居中显示 `todayCount`），右侧显示今日正确率（`todayAcc != null ? percent(todayAcc) : '待校准'`）与 `7 日活跃点阵`（7 颗按当日题量分 4 档亮度/大小的暖黄铜圆点，悬停 tooltip 显示 `MM-DD · N 题`）。
- **数据源**：
  - `today = data.dailyLog[dateKey(now)]`
  - `dailyGoal = Math.max(1, (data.settings.dailyNew || 10) + (data.settings.dailyReview || 40))`
  - `week = history(data, 7, now)`（来自 `src/engine/stats.ts`）
- **交互**：点击卡片展开「全科光谱观测板」并滚动至 7 日柱状图，或跳转 `/stats`。

#### 模块 B：选考 / 全科学科掌握态势条（`.lobby-wing-sectors`）
- **展示**：紧凑列表展示用户当前关注的学科（优先 `data.settings.examSubjects` 或 `selectedSubjects`，默认展示 `物 / 化 / 政 / 数 / 语 / 英` 6 科有题学科，每行 `24px` 高）：
  - `[学科色点 4px]` + `[学科短名 2字]` + `[细 3px 掌握度轨]` + `[百分比 mono]` + `[到期题小红/黄铜角标，0 不显示]`。
  - 右上角提供极小切换态：`选考` / `全科`（或底部一行 `展开全科光谱 ↗`）。
- **数据源**：
  - `computeSubjectMastery(subject.id, content.kps, kpStats)`（来自 `src/engine/mastery.ts`）
  - `dueBySubject`（遍历 `Object.values(data.cards)` 中 `card.due <= now` 统计）
  - 学科颜色 `subject.color`（来自 `content.subjects`）
- **交互**：
  - 点击任意学科行：直接切换对应学科席位官值守（若该科在 `CREW_BY_SUBJECT` 中），双击或点击右侧箭头进入 `/subject/:id`；悬停时高亮该科星轨条。**让用户停留在首页时可以“点选科目 → 切换对应席位官对话 → 一眼看清该科掌握度与到期数”！**

#### 模块 C：Top 1 优先突破弱项直达（`.lobby-wing-priority`）
- **展示**：高信噪比单条卡片——标题 `优先突破` + 学科色标签 + 板块/知识点名 + 掌握度/遗忘度读数 + 右侧 `开刷 →`。
- **数据源**：
  - 优先调用 `topUpgrades(content.kps, kpStats, kpMemories, questionCountByKp, { limit: 1 })`（来自 `src/engine/advisor.ts:401`），取得综合提分性价比最高的板块；
  - 若需精确到单知识点，取该板块中 `mastery` 最低或 `retention` 最低的 `kpId`（兜底 `weakKps(content.kps, kpStats, 1)[0]`）；
  - 全新零记录用户：展示「首轮诊断建议 · 点击完成 5 题摸底」或引导启动今日测算。
- **交互**：点击即刻调用 `startSession('kp', { label: kp.name, kpId: kp.id, count: 8, reveal: 'immediate' })`，零跳转阻力。

### 3.3 右侧非等宽错落指挥列（`.lobby-command`，Q4 = A 核心实现）

为彻底打破旧版「等宽 408px 砖墙」的僵硬后台感，采用**三段错落韵律（Staggered Tactical Stack）**：

1. **第一段 · 主战巨卡（`.lobby-mega`，宽度 `100%`，带 `2px` 暖黄铜左脊与右上切角）**
   - 若存在未完成航次 `activeSession = data.session && !data.session.finishedAt ? data.session : null`，在卡片最上方展示醒目流光条「继续未完成航次 · `{label}`（`{answered}/{total}`）」，一键 `/session`。
   - 精简三联读数：`待复习`（`plan.dueTotal`）、`今日新题`（`plan.fresh.length`）、`预计`（`estimatedMin` min）。
   - 主 CTA 按钮（拉丝暖黄铜质感）：`启动今日常务测算`（或有未完成航次时主按钮文案可保持开启今日、顶部续刷条高亮；若 `hasPlan === false` 变为「今日已清空 · 自由探索星域」并引导 `/subjects`）。
   - **清理英文噪点**：去掉 `SORTIE BRIEF`、`STANDBY`、`18 MIN · ENTER` 等冗余洋文，保留克制的 `今日测算` + 真实正确率 `今日正确率 84%`（未作答显示 `待启航`）。

2. **第二段 · 错落不对称双翼（`.lobby-wings`，左侧缩进 `10px`，比例 `1.14fr : 1fr`）**
   - 左翼 **「远星勘探」**（`/battle`）：带微缩徽章显示当前是否有进行中航次（读 `data.expeditionRun != null`，显示 `航次进行中` 呼吸点，否则显示 `爬塔测算`）。
   - 右翼 **「一诊参谋」**（`/advisor`）：显示真实状态副标（如存在 `topUpgrade`，显示 `ROI · ${topUpgrade.block}` 或 `估分与提分`）。
   - **清理英文噪点**：彻底删除 `TACTICAL 01`、`TACTICAL 02`、`ROGUELIKE · 肉鸽出击`。

3. **第三段 · 极薄通透功能码头（`.lobby-dock`，宽度 `calc(100% - 6px)` 右对齐微错落）**
   - 四格一字排开（无厚重卡片边框，仅上下 `1px` 发丝线 + 轻量磨砂底）：
     1. **真题套卷**（**Q6 必补**）：读 `PAPERS`（`src/papers/index.ts`），点击打开轻量「真题套卷速选浮层」（向上弹出，列出 `PAPERS` 按年份/科目分组，点击直接进入 `/paper/:id/take` 限时模考或 `/paper/:id` 预览，底部附 `录入新卷 → /paper-import` 与 `古诗文背诵 → /texts`）。
     2. **全科星图** → `/star`
     3. **偏差档案** → `/wrong`（有错题时右上显示精简数字角标 `Object.keys(data.wrong).length`）
     4. **观测记录** → `/stats`
   - 紧接一条 `34px` 极薄控制带（两枚并列胶囊）：
     - 左：`学科星域`（→ `/subjects`）
     - 右：`光谱观测板`（带 7 道学科微色谱条，点击展开/收起可停靠光谱观测面板——**不再印 `SPECTRUM · SECTORS · TELEMETRY`**）。

### 3.4 升级版「全科光谱观测板」（`.lobby-spectrum-panel`，原抽屉升级）
- **定位**：右侧滑入或底部浮起的宽幅通透观测面板（`max-height: 76dvh`），收录所有“大篇幅深度数据”，同时**承接从顶栏移出的「观测者等级 LV.XX + XP 进度条 + 已点亮星域 + 累计测算」**（由 `computeCivilization(data, questions, kpStats)` 计算），彻底消除顶栏与面板重复展示。
- **内部四大模块**：① 观测者文明档案（原顶栏等级迁入）+ 9 科光谱仪 SVG；② 全学科完整矩阵（点击直达 `/subject/:id`）；③ Top 5 薄弱节点清单（一键开练）；④ 7 日作答柱状图。

---

## 4. 立绘融合与活人感交互规范（Q2=C + Q5=B）

### 4.1 彻底消除“壁纸贴 PNG”：物理级三层落地融合

当前 WebGL2 舷窗地板位于 `floorY = 0.780`（视口距顶 78%，距底 22%）。立绘必须“站在地板上、沐浴在天体光里”：

1. **精确地板锚位**：
   - `.lobby-portrait-wrap` 底部边缘对齐视口约 `bottom: 11%`（紧贴字幕控制台上沿），立绘脚底使用极轻底部羽化遮罩（仅最后 `4%` 柔化：`linear-gradient(to bottom, #000 0%, #000 96%, transparent 100%)`），不再切掉整只脚踝。
2. **真实脚下接触阴影（Contact Shadow + Ambient Occlusion）**：
   - 在 `.lobby-portrait-wrap` 内部、立绘下方新增双层地板接触影 `.lobby-portrait-shadow`（位于 `bottom: 0; left: 50%; transform: translateX(-50%);`）：
     - **核心接触影（Contact AO）**：`width: 44%; height: 22px; background: radial-gradient(ellipse 50% 50% at 50% 50%, rgba(4, 7, 14, 0.72) 0%, rgba(4, 7, 14, 0.28) 52%, transparent 78%); filter: blur(6px);`
     - **外散环境影（Soft Floor Cast）**：`width: 72%; height: 48px; background: radial-gradient(ellipse 50% 50% at 50% 50%, rgba(4, 7, 14, 0.36) 0%, transparent 74%); filter: blur(16px);`
     - **晨曦浅色模式同步适配**：核心影改用冷暖石板影 `rgba(22, 31, 48, 0.34)` 与 `rgba(22, 31, 48, 0.14)`，使白衣立绘稳稳“踩在浅石板地板上”。
3. **随天体场景动态染色的边缘光（Scene-Adaptive Rim Light）**：
   - 在 `.obs-lobby` 根节点挂载 `data-scene={scene}`，通过 CSS 变量 `--scene-rim-color` 与 `--scene-rim-alpha` 动态驱动立绘的 `drop-shadow` 与背后逆光晕（`.lobby-portrait-rim`）：
     - `planet_orbit`（行星轨道）：`--scene-rim-color: rgba(132, 186, 255, 0.42)`（冷青星海逆光）
     - `stellar_corona`（恒星日冕）：`--scene-rim-color: rgba(255, 192, 112, 0.48)`（暖金日珥逆光）
     - `asteroid_belt`（小行星带）：`--scene-rim-color: rgba(216, 184, 132, 0.38)`（古铜星尘逆光）
     - `nebula_core`（星云深处）：`--scene-rim-color: rgba(176, 144, 245, 0.42)`（紫蓝星云逆光）
     - `event_horizon`（黑洞视界）：`--scene-rim-color: rgba(255, 156, 84, 0.50)`（吸积盘炽金逆光）
   - 立绘叠合滤镜（暗色）：
     ```css
     filter:
       drop-shadow(0 0 1px var(--scene-rim-color))
       drop-shadow(-4px -2px 14px color-mix(in srgb, var(--scene-rim-color) 55%, transparent))
       drop-shadow(0 22px 36px rgba(0, 0, 0, 0.58));
     ```
   - **晨曦浅色专属衬托晕（Backplate Vignette）**：解决浅色下白衣立绘融进天空的问题——在立绘背后 `z-index: 1` 加一层极柔低对比的暖石板景深晕 `radial-gradient(ellipse 46% 62% at 50% 56%, rgba(34, 46, 68, 0.16) 0%, rgba(34, 46, 68, 0.06) 52%, transparent 78%)`，肉眼看像“高空玻璃幕墙的自然阴影”，但能把立绘轮廓与发丝清晰托出来。

### 4.2 极克制呼吸动效与鼠标微视差

- **呼吸起伏（Idle Breathing）**：
  - 作用在 `.lobby-portrait-stage` 上，避免干扰 hover：
    ```css
    @keyframes lobby-breathe {
      0%, 100% { transform: translate3d(0, 0, 0) scaleY(1); }
      50% { transform: translate3d(0, -2.5px, 0) scaleY(1.005); }
    }
    animation: lobby-breathe 5.8s cubic-bezier(0.45, 0.05, 0.55, 0.95) infinite;
    transform-origin: bottom center;
    ```
- **鼠标微视差（Pointer Parallax）**：
  - 在 `.obs-lobby` 监听 `pointermove`（仅 `pointerType === 'mouse'` 且非 `prefers-reduced-motion`），使用 `requestAnimationFrame` 阻尼插值写入两个 CSS 变量 `--px` / `--py`（范围 `-1` 至 `1`）：
    - 立绘层位移：`translate3d(calc(var(--px, 0) * -8px), calc(var(--py, 0) * -4px), 0)`
    - 接触阴影反微移：`translate3d(calc(-50% + var(--px, 0) * -3px), 0, 0)`
    - 字幕锚台极轻视差：`translate3d(calc(var(--px, 0) * -2px), 0, 0)`
  - 鼠标离开视口平滑归零；`@media (prefers-reduced-motion: reduce)` 下彻底关闭呼吸与视差。

### 4.3 单一电影字幕式互动区（消灭“两张嘴打架”）

- **结构合一**：彻底删除旧版悬浮在角色右肩的 `.lobby-bubble`！只保留锚定在立绘正下方的**电影字幕控制台 `.lobby-subtitle-console`**（单层精简高 `~76px`，与立绘同中心轴）：
  - **上排（名牌与快捷切换，单行 `28px`）**：
    `[ 2px 角色色标 ]` + `[ ZS-04 ]` + `秦弦` + `物理星域` + （右侧紧贴）`[ 换班 ⇄ ]` + `[ ✦ 倾听 ]`（点击即触发一句新互动台词与差分切换，同时也支持直接点击立绘触发）。
  - **下排（电影字幕正文，1–2 行，固定最小高度防跳动）**：
    平滑交叉淡入显示当前台词（`transition: opacity 220ms ease`），左侧带极小呼吸圆点（互动态亮角色色，静默态为暖黄铜）。

### 4.4 盘活 5 套真实差分 + 学情感知台词矩阵 + 声效联动

已确认 `public/assets/characters/final/{01..07}_*/` 全部 7 位席位官均具备真实 PNG：`base.png`、`pose_praise.png`、`pose_guide.png`、`pose_focus.png`、`pose_rest.png`（另有 `pose_ult.png`）。

**差分交叉淡入实现**：立绘渲染采用双 `<img>` 缓冲层（当前图 + 上一帧渐隐图，`opacity 260ms ease`），彻底消除切姿势时的闪烁硬切；同时在挂载时静默预加载当前角色这 5 张差分图。

**真实学情台词与差分触发矩阵**：

| 优先级 / 触发条件 | 真实数据源判定 | 切换差分 Pose | 台词池 / 模板 | 声效（`playAudioCue`） |
| :--- | :--- | :--- | :--- | :--- |
| **1. 远星勘探刚凯旋** | `data.expeditionHistory` 最新一条距今 `< 30 min` 且 `cleared === true` | `pose_praise` | 角色 `praiseLines` + 「刚才那趟远星航次收束得漂亮。」 | `correct`（低音量 `0.35`） |
| **2. 深夜陪伴（23:00–04:59）** | `hour >= 23 \|\| hour < 5` | `pose_rest` | 若 `todayCount === 0`：「夜已深，只需落下一题，确认坐标仍在。」；否则：「已经完成了 {todayCount} 题，收尾后早点休息。」 | `next_question`（低音量 `0.25`） |
| **3. 熵增预警提醒** | `entropyWarningCount > 0`（首次进入或轮换触发） | `pose_guide` | 角色 `warningLines`（点出当前有 `{entropyWarningCount}` 处知识坐标在衰减） | `entropy_alert`（低音量 `0.25`） |
| **4. 今日达标 / 连胜鼓舞** | `todayCount >= dailyGoal` 或 `streak >= 7` 且 `todayCount > 0` | `pose_praise` | 角色 `praiseLines` + 「连续观测第 {streak} 天，今日 {todayCount} 题已入轨。」 | `combo_3`（低音量 `0.3`） |
| **5. 专注刷题进行中** | `activeSession != null` 或 `todayCount > 0` | `pose_focus` | 角色 `idleLines` + 「今日已完成 {todayCount} 题，节奏保持得很好。」 | `next_question`（低音量 `0.25`） |
| **6. 用户主动点击立绘 / 倾听** | 点击交互（按点击计数轮换，不重复上一句） | 在 `pose_guide` / `pose_focus` / `pose_praise` / `pose_rest` 间按语境轮换，7s 后柔和平滑回 `base` | 轮换 `clickLines` → `guideLines` → `idleLines` → 真实学情句 | 调用 `playAudioCue('next_question', { pack: data.settings.audioPack ?? 'quiet', muted: data.settings.muted, volume: 0.28 })`（切换席位官时用 `'cause_tagged'`，volume `0.32`） |

> **静音铁律**：所有音效调用**必须**透传 `muted: data.settings.muted` 与 `pack: data.settings.audioPack ?? 'quiet'`；绝不在页面初次加载自动发声（严格仅在用户点击立绘/换班/切景等手势回调内触发）。

---

## 5. 空夜 + 晨曦双主题完整 CSS Token 色板与对比度规范（Q7 = A）

### 5.1 晨曦（Light）重构核心理念
旧版晨曦实测全屏均值亮度高达 `179.3`（顶栏 `197.3`、右面板 `200.3`、地板 `181.7`），白底 + 白卡 + 白衣立绘全部糊成一片。
**V2 晨曦重构原则**：参照**高空晴昼精密天文图纸 × 博物馆羊皮宣纸 × 锐利炭墨刻线**：
1. **压低面板亮度差并拉高边框锐度**：玻璃面板不再用纯白 `rgba(255,254,249,0.9)` 糊在亮天空上，改用**带微暖羊皮灰底色 + 高对比炭墨边框（`rgba(20, 30, 48, 0.22)`）+ 1px 顶部深古铜脊线 + 真实物理投影**，让每张卡片像“浮在晨光玻璃窗前的精密铜边绘图板”。
2. **拉深文字与古铜色阶**：晨曦主墨色 `#121A29`（对比度 **≥ 13.5:1**）、次级墨色 `#2C394F`（**≥ 9.2:1**）、辅助说明色 `#47556C`（**≥ 6.4:1**，关键小字使用次级墨色保证 ≥ 7:1）、深古铜主色 `#8A5A18`（在宣纸底上对比度 **≥ 5.4:1**，按钮白字 `#FFFDF8` 在深古铜底上对比度 **≥ 5.8:1**）。
3. **压稳天幕顶部与立绘背光**：晨曦下 `.obs-porthole-frame` 顶部改用极轻冷蓝灰高空渐变 `rgba(22, 34, 54, 0.14) → transparent`，让顶栏黑字与天体边缘清晰利落；立绘后加暖石板景深晕衬托白衣边缘。

### 5.2 完整双主题 Token 表（定义于 `src/styles-lobby.css` 的 `.obs-lobby` 作用域，向下兼容 `--obs-*`）

| Token | 空夜（Dark）数值 | 晨曦（Light）数值 | 用途与对比度目标 |
| :--- | :--- | :--- | :--- |
| `--lobby-hud-bg` | `linear-gradient(to bottom, rgba(7, 10, 18, 0.72) 0%, rgba(7, 10, 18, 0.24) 76%, transparent 100%)` | `linear-gradient(to bottom, rgba(242, 238, 229, 0.90) 0%, rgba(242, 238, 229, 0.46) 76%, transparent 100%)` | 顶栏通透遮罩，保文字零干扰 |
| `--lobby-glass-wing` | `rgba(10, 15, 26, 0.48)` | `rgba(248, 245, 237, 0.80)` | 左下态势翼极通透光学玻璃 |
| `--lobby-glass-card` | `rgba(12, 17, 29, 0.70)` | `rgba(251, 248, 241, 0.88)` | 右侧主战卡与双翼卡底面 |
| `--lobby-glass-dock` | `rgba(10, 14, 24, 0.66)` | `rgba(246, 242, 233, 0.88)` | 底部功能码头与电影字幕条底面 |
| `--lobby-glass-cell` | `rgba(18, 25, 40, 0.56)` | `rgba(237, 232, 220, 0.76)` | 主战卡内三联读数格底面（晨曦刻意降一档暖灰以拉出层次） |
| `--lobby-glass-popover` | `rgba(11, 16, 28, 0.95)` | `rgba(252, 249, 242, 0.97)` | 场景/换班/真题/倒计时弹出菜单 |
| `--lobby-line` | `rgba(216, 228, 246, 0.14)` | `rgba(20, 30, 48, 0.18)` | 1px 天文精密刻线 |
| `--lobby-line-strong` | `rgba(216, 228, 246, 0.28)` | `rgba(20, 30, 48, 0.30)` | 悬停/强调边框 |
| `--lobby-brass` | `#D8B884` | `#8A5A18` | 主视觉暖黄铜 / 晨曦深古铜 |
| `--lobby-brass-bright` | `#EBD2A4` | `#6F4610` | 高亮读数与图标 |
| `--lobby-brass-soft` | `rgba(216, 184, 132, 0.13)` | `rgba(138, 90, 24, 0.12)` | 悬停底色 / 徽章底 |
| `--lobby-brass-line` | `rgba(216, 184, 132, 0.42)` | `rgba(138, 90, 24, 0.46)` | 主卡左脊 / 顶部黄铜基准线 |
| `--lobby-ink-1` | `#F2F5FB` | `#121A29` | 主标题与大数字（亮色对比度 ≥ 13.5:1） |
| `--lobby-ink-2` | `#C7D2E4` | `#2C394F` | 正文、台词、学科名（亮色对比度 ≥ 9.2:1） |
| `--lobby-ink-3` | `#8F9FB8` | `#47556C` | 次级辅助标注（亮色对比度 ≥ 6.4:1） |
| `--lobby-shadow-card` | `0 20px 48px -28px rgba(0, 0, 0, 0.82), inset 0 1px 0 rgba(255, 255, 255, 0.05)` | `0 16px 34px -22px rgba(20, 30, 48, 0.24), 0 1px 3px rgba(20, 30, 48, 0.08), inset 0 1px 0 rgba(255, 255, 255, 0.85)` | 面板物理浮空感 |
| `--lobby-cta-bg` | `linear-gradient(135deg, #E8CE9E 0%, #D8B884 52%, #BC9356 100%)` | `linear-gradient(135deg, #A47027 0%, #8A5A18 54%, #724811 100%)` | 主出击 CTA 拉丝金属面 |
| `--lobby-cta-ink` | `#12151E` | `#FFFDF8` | 主 CTA 文字（双主题对比度均 ≥ 5.8:1） |
| `--lobby-portrait-backplate` | `radial-gradient(ellipse 46% 58% at 50% 58%, color-mix(in srgb, var(--crew-color) 16%, transparent) 0%, transparent 74%)` | `radial-gradient(ellipse 48% 62% at 50% 56%, rgba(28, 39, 60, 0.16) 0%, rgba(28, 39, 60, 0.05) 54%, transparent 78%)` | 暗色角色微辉 / 亮色白衣衬托暗晕 |

---

## 6. 需改动文件清单与 GPT-6.3 施工验收 Checklist

### 6.1 精确文件改动清单（严守范围，不碰无关模块）

| 文件路径 | 改动目的与具体变更点 |
| :--- | :--- |
| `src/App.tsx` | **Q8-1 硬伤根治**：将 `<Scratchpad hasTopBar={showTopBar} />` 改为 `{!isHome && <Scratchpad hasTopBar={showTopBar} />}`（首页 `/` 彻底不挂载悬浮草稿板与快捷键面板；切入 `/session`、`/paper/:id/take`、`/battle` 等做题路由自动恢复，不破坏任何现有草稿板测试与功能）。 |
| `src/types.ts` | 在 `Settings` 接口追加 3 个向后兼容可选字段：`examTargetLabel?: string;`、`examTargetDate?: string;`（`YYYY-MM-DD`）、`showCountdown?: boolean;`。 |
| `src/engine/store.ts` | 在 `DEFAULT_SETTINGS` 补默认项：`examTargetLabel: '一诊'`、`examTargetDate: ''`（未设时在顶栏显示「设定目标日」轻量入口或默认距下次大考提示，设后精确倒计时）、`showCountdown: true`。 |
| `src/views/Home.tsx` | **核心重构**：<br>1. 顶栏瘦身（删等级/XP、加一诊倒计时 Popover、精简双读数 + 条件熵增点）；<br>2. 删除四角假遥测 `.lobby-viewframe-tag`（保留极淡四角准星或可选极细框线，砍掉 `OBS-VIEWPORT` / `AZ 072°` / `SIGNAL LIVE`）；<br>3. 新增左下「可停留态势翼」（今日进度环 + 7 日点阵、选科/全科掌握态势条、Top1 弱项直达，接入 `topUpgrades` / `computeSubjectMastery` / `history` / `PAPERS`）；<br>4. 中列立绘封装为 `.lobby-actor-unit`（双 `<img>` 5 差分交叉淡入 + Contact Shadow + `data-scene` Rim Light + 鼠标微视差 + 单一电影字幕控制台 + 真实学情台词与 `playAudioCue` 联动，彻底移除 `.lobby-bubble`）；<br>5. 右侧非等宽错落指挥列（主战卡 + 不对称双翼 + 极薄 4 格码头含「真题套卷」速选浮层 + 学科星域/光谱观测板双胶囊）；<br>6. 光谱观测面板承接原顶栏等级/XP 数据，清理全部 `TACTICAL 01` / `ROGUELIKE` / `SPECTRUM · SECTORS · TELEMETRY` 噪点英文。 |
| `src/styles-lobby.css` | 全面升级至 V2 三层光学驾驶舱样式：完整写入第 5 节空夜/晨曦双主题 Token、三档响应式网格（`1440` / `2560` 防分离 / `1024` / `390`）、Contact Shadow + 5 场景 Rim Light + 呼吸动画 + 错落指挥列样式 + 晨曦高对比骨架。 |
| `src/styles-observatory.css` | 仅做必要兜底检查（确保旧 `.obs-home` / `.lobby-*` 基础选择器不与 `styles-lobby.css` 冲突，不破坏其他子页面）。 |
| `src/views/Settings.tsx` | （可选增强）在学习目标设置区同步暴露「倒计时目标名称 / 目标日期 / 首页显示倒计时」开关，与首页顶栏 Popover 共享同一组 `Settings` 字段。 |

> **兼容注意**：`tests/scratchpad.test.mjs` 是纯单测（测试 `src/lib/scratchpad.ts`），在 `App.tsx` 条件隐藏首页 `<Scratchpad />` 不会影响其通过；如已有测试依赖 DOM class 名，施工前先用 `grep` 扫一遍 `tests/` 确认无引用旧 `.lobby-bubble` 或 `.lobby-hud-rank`。

---

### 6.2 GPT-6.3 施工完成后的强制验收 Checklist

#### A. 静态与单测门禁
- [ ] `npx tsc --noEmit` 零错误。
- [ ] `npm test` 全部通过（全绿）。
- [ ] `npm run build` 生产构建零报错。

#### B. DOM 几何与零碰撞硬指标（Edge Headless CDP 实测）
- [ ] **`1440×900` 空夜 & 晨曦**：
  - `document.documentElement.scrollHeight <= window.innerHeight`（100% 零主滚动）；
  - `.lobby-hud` 高度 `<= 48px`；
  - `.scratch__launcher` 在 `/` 上**不存在**（`null`）；
  - `.lobby-actor-unit` 内立绘中心 X 与电影字幕卡中心 X 偏差 `<= 2px`；
  - 左下态势翼与立绘无重叠、右侧指挥列与立绘无重叠。
- [ ] **`2560×1308` 超宽屏空夜**：
  - 100% 零主滚动；
  - 立绘中心 X 与电影字幕卡中心 X 偏差 **`<= 2px`**（彻底消灭旧版 600px 分家）；
  - 中景天体景窗无 UI 遮挡，左右两侧呈现对称优雅的宽银幕太空延伸。
- [ ] **`390×844` 移动端空夜**：
  - `.lobby-hud` 单行高度 `<= 48px`（绝不再出现 131px 折行）；
  - 首屏 `844px` 内完整可见：顶栏 + 大尺寸立绘 + 单一字幕条 + 主出击卡（含主 CTA 按钮）；
  - 无 `.scratch__launcher`，无横向溢出（`scrollWidth <= 390`）。

#### C. 视觉与交互实屏逐帧复查（`read_image` 必查 7 张图）
1. `1440×900` 空夜初始态（检查三分构图、左下态势翼通透度、Contact Shadow + Rim Light、右侧错落节奏、零英文噪点）；
2. `1440×900` 空夜点击立绘互动态（检查差分切换、单一电影字幕更新、无悬浮双气泡打架）；
3. `1440×900` 空夜点击「真题套卷」速选浮层态 &「光谱观测板」展开态（检查等级/XP 迁移到位、真题列表可点）；
4. `1440×900` 晨曦（Light）初始态（**重点核验**：不再泛白发糊，面板与文字对比度清晰锐利，白衣立绘轮廓利落立在浅石板地板上）；
5. `1440×900` 切换「黑洞视界 / 恒星日冕」场景态（核验 Rim Light 随天体色温同步染色）；
6. `2560×1308` 超宽屏空夜态（核验 1920px 内聚与立绘/字幕严格同轴）；
7. `390×844` 移动端空夜态（核验单行顶栏 + 首屏 CTA + 零遮挡）。
