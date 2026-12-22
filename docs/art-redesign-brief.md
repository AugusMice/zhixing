# 知星（ZHISTAR）· 学科席位官美术再设计专案交接包

> **用途**：本文件是专为「角色美术再设计协调」新对话准备的完整上下文。你（接手本对话的助手）将直接担任**知星项目美术总监 & 角色设计协作者**，配合用户逐一评审、重构并产出高一致性的各科角色新美术方案与生成管线。

---

## 一、项目世界观与视觉宪法（不可突破的基线）

1. **项目定位**：知星（ZHISTAR）是一套面向中国高三学生的「极简精密天文观测站 + 优质二游大厅」学习系统，气质锚点为 **「宏伟文明怀揣无上理想，面向无垠宇宙的极尽谦逊」**。
2. **画风基线（Visual Bible）**：
   - 清透日系现代轻科幻，介于《蔚蓝档案》的清透干净 2D 赛璐璐线稿与《明日方舟》的精密工业剪裁之间，整体更静谧、耐看、护眼。
   - **硬性禁区**：无头顶光环（no halo）、无木头/麻布/旧纸张/古典繁复雕花、无 3D 写实厚涂与廉价高饱和霓虹发光、无 SCHALE 或准星等外作品元素。
3. **空间站材质宪法**：
   - 统一采用：**哑光高分子合成织物、半透磨砂亚克力/光学膜、低反光钛灰涂层、极细柔性导光条、磁吸扣件、ZHISTAR 三段式胸牌/臂章**。
   - 文化剪影（如语文的新中式立领/斜襟）须用现代科技面料极简解构，不做古风堆砌。
   - **色比铁律**：服饰底色为观测所制式色（云雾冷白 / 石墨深灰 / 浅钛银），**学科光谱色严格控制在 15%–25% 点缀比例**，配极少量「星盘暖黄铜 `#D8B884`」金属细节呼应观测站双主题（空夜 `#0A0D14` / 晨曦 `#F6F4EE`）。
4. **大厅舞台适配要求（重要新增）**：
   - 主界面已确定**取消左侧固定侧边栏**，升级为**全屏 100dvh 优质二游观测大厅**：角色立绘将以更大比例站在全屏 WebGL2 落地舷窗（行星轨道 / 恒星日冕 / 小行星带 / 星云深处 / 黑洞视界）之前，受左上冷白星光 + 右侧微弱暖黄铜环境光映照。
   - 因此角色半身/全身立绘在**轮廓识别度、站姿气场、剪影层次、手部道具可读性、抠图透明边缘干净度（无白边杂色）**上要求更高。

---

## 二、九大观测席位现况总表（7 精 + 2 预留 + 1 原点）

> 注意：`src/data/crew.ts` 与早期 `策划案/知星v1.0策划总纲.md` 在 **化学 / 英语 的光谱色** 上存在历史漂移（总纲写化学琥珀 `#E5A956`、英语鸢尾紫 `#A888E8`；而实际 `crew.ts` 与已生成立绘 `base_v1_zhistar` 用的是 **化学紫水晶 `#A87CE8`、英语日光金 `#E8B949`**）。再设计时请优先与用户确认是否沿用现网颜色或回正！

| 编号 | 席位号 | 学科 | 姓名与头衔 | 现网光谱色 (`crew.ts`) | 年龄 / 身高 / 体态定位 | 性格与互动核 | 现代合成器具 | 现有资产目录 |
|---|---|---|---|---|---|---|---|---|
| 01 | `ZS-01` | **语文** | **沈砚** · 典籍与语境首席 | `#DF8293` 绯霞朱印 | 172cm 高挑温柔大姐姐 | 沉静渊厚、温柔灵动；现代极简立领斜襟常服 + 透明灰长外搭 | 透明光学批注板 + 光笔 | `public/assets/characters/final/01_shenyan/` |
| 02 | `ZS-02` | **数学** | **陆微** · 几何与结构分析师 | `#6C9FF2` 群青星轨 | 166cm 精干清瘦年轻学姐 | 冷清少笑实干派；多看课题少直视，偶有克制微笑 | 全息几何折尺 / 悬浮正多面体光栅 | `public/assets/characters/final/02_luwei/` |
| 03 | `ZS-07` | **地理** | **江岚** · 行星地貌与气象测绘师 | `#5CB88A` 经纬苍翠 | 165cm 丰满修长女高（曲线体态） | 阳光治愈、坦率松弛（偏一之濑明日奈核心感）；高弹贴身内搭 + 测绘短夹克 | 全息行星等高线球仪 | `public/assets/characters/final/03_jianglan/` |
| 04 | `ZS-06` | **政治** | **周衡** · 文明战略与辩证顾问 | `#D86A5B` 赤陶矩红 | 161cm 清丽白月光女高 | 朴实平稳、清澈可靠带几丝可爱；对称学院风太空常服 + 菱形光学领结扣 | 折叠双屏透明演算板 | `public/assets/characters/final/04_zhouheng/` |
| 05 | `ZS-04` | **物理** | **秦弦**（双子姐）· 场域与动力学首席 | `#4EC9C2` 切伦青蓝 | 151cm 女初中生（镜像双子左） | “不笑派”活泼；爱嘟嘴、带笑意死鱼眼；左长袖/右卷袖、左长袜/右短袜 | 磁悬浮微型陀螺仪 | `public/assets/characters/final/05_qinxian/` |
| 06 | `ZS-05` | **化学** | **苏璃**（双子妹）· 物质与平衡实验师 | `#A87CE8` 紫水晶（总纲原案 `#E5A956`） | 151cm 女初中生（镜像双子右） | 小恶魔型轻微坏笑、嘴逗心软；护目镜架额头、右长袖/左卷袖、右深长袜 | 几何棱柱全息分子键模拟器 | `public/assets/characters/final/06_suli/` |
| 07 | `ZS-03` | **英语** | **林语 / Claire** · 跨星域译码官 | `#E8B949` 日光金（总纲原案 `#A888E8`） | 142cm 跳级小萝莉（全员最娇小） | 活泼专业、洋洋自得的跳级妹妹；微宽松连帽宇航短斗篷 + 骨传导译码耳麦 | 悬浮声波频谱面板 | `public/assets/characters/final/07_linyu/` |
| 08 | `ZS-08` | *生物* | *席位占位* | `#99C25B` 孢子芽绿 | 待定（空间站生态温室席） | 待定 | 待定 | `public/assets/characters/extra/08_biology_base.png` |
| 09 | `ZS-09` | *历史* | *席位占位* | `#BFA37C` 铭文古铜 | 待定（全息文明纪年库席） | 待定 | 待定 | `public/assets/characters/extra/09_history_base.png` |
| 00 | `ZS-00` | *原点* | **星** | `#FFFFFF` 纯白微光 | 非人格化/静默汇聚原点 | 九束光谱归于同一原点 | — | 仅 UI 徽标与低语 |

---

## 三、现有资产目录结构与前端接入规范

### 1. 前端只读单一数据源
- 配置文件：`src/data/crew.ts`
- 资产路径规则：`/assets/characters/{skin.dir}/{pose}.png`（对应磁盘 `public/assets/characters/{skin.dir}/{pose}.png`）
- **支持无痛多皮肤/版本切换**：只需在 `CrewMember.skins` 中新增皮肤项（如 `{ id: 'v2', label: 'V2 精修', dir: 'final_v2/01_shenyan' }`）并修改 `defaultSkin`，即可无缝替换或保留旧版对比，**无需改动任何页面组件**。

### 2. 每个角色的完整 11 槽位文件清单（`public/assets/characters/final/<charId>/`）
- `base.png` — 主大厅默认立绘（透明底 PNG，约 1024x1536 或等比高清，**最核心**）
- `pose_praise.png` — 答对/连击赞许态（透明底）
- `pose_guide.png` — 纠偏/错题引导态（透明底）
- `pose_focus.png` — 专注做题态（透明底）
- `pose_rest.png` — 休息/待机态（透明底）
- `pose_ult.png` — 远星勘探 3 费大招 Cut-in 横图（1536x1024）
- `chibi_idle.png` — Q 版待机（用于刷题页 `CompanionBar` 与移动端 44px 防遮挡条，透明底）
- `chibi_cheer.png` — Q 版欢呼（用于连击/通关反馈，透明底）
- `cg_room.png` — 角色舱室/个人 CG
- `expr_grid.png` — 2x2 四表情差分参考图
- `sheet.png` — 三视图/角色设定表

### 3. 历史参考图与脚本（可直接查看与复用）
- 现役七人拼图总览：
  - `public/assets/characters/base_v1_zhistar/all7_zhistar_base_grid.png`
  - `public/assets/characters/base_v1_zhistar/all7_badge_closeup_grid.png`
  - `public/assets/characters/final/_previews/`（所有 Stage 4 成品预览拼图）
- 历史生图/抠图脚本（位于 `scripts/`）：
  - `scripts/gen_stage2_fullbody.mjs`（全身立绘候选生成，含 7 人详细英文 Prompt）
  - `scripts/gen_stage3_sheets.mjs`（三视图/设定表生成）
  - `scripts/gen_stage4_assets.mjs`（基于 Base + Sheet 锁一致性生成 praise/guide/ult/chibi/expr）
  - `scripts/gen_wave2_poses_and_icons.mjs`（focus/rest/chibi 等扩展姿势）
  - `scripts/cutout_portraits.py`（白底抠图去白边脚本）
  - `scripts/diagnose_portraits.py`（透明通道与比例体检脚本）
  - `scripts/apply_badge_D_all.mjs`（ZHISTAR 胸牌统一修正脚本）
  - 环境配置：`scripts/_env.mjs` / `.env.example`（注意切勿把真实 API Key 提交到公开仓库）

---

## 四、给新对话 AI 的协作开场指引

当你开启新对话后，建议按以下 4 步与用户高效推进角色美术再设计：
1. **看图诊断**：先用 `read_image` 查看 `public/assets/characters/base_v1_zhistar/all7_zhistar_base_grid.png` 及用户点名要重做的角色 `final/<id>/base.png` 与 `sheet.png`，逐项列出当前立绘的痛点（如脸型统一性、服装设计感、体态辨识度、与观测站二游大厅背景的融合度、色彩漂移等）。
2. **锁定再设计名单与人设微调**：确认本轮优先重做哪几科（尤其用户高三选科为 **物化政**，加上语数英大主科，以及地理/预留生史），锁定每人的**剪影记忆点、核心配色、服装结构、器具细节、表情神态**。
3. **升级 Prompt 锁词与生成管线**：基于 `scripts/gen_stage2_fullbody.mjs` 与 `scripts/gen_stage4_assets.mjs` 升级公共风格锁词 + 角色变量槽，先抽新 `base` 候选对比图供用户拍板，再批量派生多态立绘、Q 版与 Cut-in，并用 `cutout_portraits.py` 保证深/浅双背景边缘零白边。
4. **安全接入测试**：将新图写入 `public/assets/characters/final_v2/<charId>/`，在 `src/data/crew.ts` 中以新 `skin` 接入或切换 `defaultSkin`，方便用户在大厅直接切换 A/B 对比。
