# 知星（ZHISTAR）· V2 角色图像生成指南与 Prompt 模板库

> **当前版本**：`v1.4`（2026-12-20，补齐周衡其余 5 套动作母版；固化胸牌凸包四点自动拟合、alpha 连通域安全清理、统一留白归一化与呆毛顶边止损规范）
> **定位**：活文档（Living Playbook）。全 7 科 V2 角色共用同一套可复现、可迭代的 Prompt 编译器与清晰度管线；每次生图实测的成败经验均须回写至本文档并递增版本号，禁止只在一次性脚本里口头调参。
> **关联规范**：[art-redesign-v2-spec.md](./art-redesign-v2-spec.md)

---

## 一、模块 A：画风宪法块（Style DNA `v1.0`）

全 7 科立绘统一锁定 **「纯血《蔚蓝档案》高明度 2D 平涂赛璐璐 + 印刷级单一闭合清线 + 局部机能精密度」**，确保 7 位角色并排立于观测大厅时如同出自同一位主美之手。

### 1. 标准正向画风块（直接复用）
```text
Official Blue Archive game Live2D master character standing sprite & modern Japanese TV anime key visual, 100% PURE FLAT 2D CEL SHADING, 1girl, solo.
ULTRA-CRISP VECTOR-GRADE INK LINEART: razor-sharp, clean, uniform, closed single-stroke dark-brown anime ink outlines everywhere (crystal-clear hair tips, sharp eyelashes, crisp collar seams, anatomically flawless five-finger hands, zero sketchy double lines, zero fuzzy edges, zero blur).
PURE FLAT CEL COLORING: completely flat solid color fills with razor-sharp hard-edge 2-tone cel shadows (cool pale lavender-blue shadow on white fabrics, clean 1-tone peach shadow + soft pink cheek blush on bright porcelain skin), high-key bright cheerful transparent daylight lighting.
BLUE ARCHIVE HAIR & EYE RENDERING: hair drawn in large clean graphic anime chunks with flat base color, 1 razor-sharp hard-edge shadow shape, and crisp geometric anime highlight band (no painterly brushwork, no soft airbrush gradients, no fine oil-painted strands); crisp flat graphic anime eyes with bold clean upper eyelash, hard-edged layered iris colors, and sharp pure-white catchlights.
```

### 2. 硬性负向与封杀清单（Negative Guardrails）
- **画风毒词禁用**：严禁在 Prompt 中出现 `soft lighting / painterly / oil painting / semi-realistic / subtle gradient shading / volumetric glow / translucent holographic mist / photorealistic`——这些词会立刻诱发油画厚涂与脏边。
- **世界观禁区**：`NO halo above head, NO SCHALE text, NO crosshair reticle, NO ground shadow, NO wooden/parchment/vintage fantasy ornament`。
- **轮廓禁区**：`zero painterly brushwork, zero soft airbrushing, zero sketchy double outlines, zero blurred fingers, zero white fringe`。

---

## 二、模块 B：五维角色设计槽位模板（5-Dim Slot Template）

从 04 周衡的复盘确立铁律：**绝不直接“抽一张穿制服的妹子”，每个角色必须填满以下 5 个视觉落点，保证截出任何局部都能一眼认人。**

| 维度 | 必须写透的要素 | 常见翻车点与防坑写法 |
|---|---|---|
| **① 瞳孔签名** | 虹膜上下分层色 + **学科专属几何中心符号** + 高光形状 | 仅写“棕色眼睛”会退化成路人；必须写明符号形状、位置、颜色与锐利边界（如 `crisp upright warm-gold FIVE-POINTED STAR right at the center of each pupil`）。 |
| **② 发型奇点与双面色面** | 轮廓层次 + 破对称发饰/编发 + 呆毛 + 可选双面内里发色 | **双面壳体发铁律（阿罗娜/联邦学生会长式）**：见下文模块 B2，严禁写成 `red tips / ombre / rim glow`。 |
| **③ 上身主剪影与胸牌** | 标志外搭结构 + 领口/腰线比例 + ZHISTAR 胸牌规范 | 明确是否 `TUCKED INTO high waistband`（扎进高腰线更显 BA 少女轻盈比例）；明确袖长（如 `full long sleeves to wrists`）。 |
| **④ 中段记忆点与实体器具** | 裙/裤破对称结构 + 腰带/小包机能件 + 实心边框专属器具 | 道具必须写明 `solid dark-titanium & warm-brass frame`，禁用模糊透明玻璃片。 |
| **⑤ 下肢视觉闭环** | 腿饰/袜纹（呼应中段）+ 拼色鞋履（呼应全身四色） | 绝不留“普通黑靴+纯色袜”的断电收尾；把云雾白、学科色、暖黄铜闭环到脚踝与鞋跟。 |

### 模块 B2：阿罗娜 / 联邦学生会长式「双面壳体发光内发（Two-Sided Luminous Shell Hair）」标准写法（`v1.1` 已验收）
- **核心美术原理**：头发由**外表面（Outer Shell）**和**内腔背面（Inner Underside Cavity）**两层硬边墨线切分的色面构成；若需要“内发真正发光”而不只是平涂亮色，必须在内腔中声明**自发光核心高亮 + 极克制的颈侧/领口边缘反光（bounce light）**，同时死锁外表面与外层发尖 100% 纯净零染色。
- **标准英文模板（`v1.1` 实测定稿）**：
```text
TWO-SIDED SHELL HAIR WITH TRUE LUMINOUS INNER GLOW (Blue Archive Arona / GSC President hard-edge separation — NOT ombre, NOT dip-dye):
- OUTER SHELL (100% PURE): Crown, bangs, side locks, and ALL front-facing outer hair locks INCLUDING every outer hair tip are strictly 100% pure lively sunlit warm honey-chestnut brown with crisp flat anime cel highlight bands and razor-sharp hair tips; strictly ZERO red dye or tint on any outer hair surface.
- INNER UNDERSIDE CAVITY (ACTIVELY GLOWING LUMINOUS RED LIGHT): ONLY the recessed inner back-hair surface tucked behind her ears and flanking her neck glows brightly with pure luminous crimson-scarlet light (vivid emissive red #FF3B3B with bright luminous glowing peach-red light core #FFA094 inside the inner hair cavity, gently illuminating the inner edge of her neck and white collar top with subtle crisp red bounce light, while the boundary between the glowing red inner hair and the pure chestnut outer shell stays razor-sharp with clean anime ink lines).
```
- **必避毒词**：不要写 `red tips`、`peeking along the curved tips`、`red rim glow on outer hair edges`（模型会把外层发尖一起染红）。

---

## 三、模块 C：姿态与灵气词库（Pose & Vitality Kit）

- **BA 鲜活感的 4 个核心词根**：
  1. `poised, composed yet lively Blue Archive Live2D standing posture`（收敛得当但不僵硬）
  2. `gentle S-curve weight shift, left heel lightly lifted in a buoyant modest stance`（重心微倾 + 轻巧呼吸感）
  3. `slight friendly head tilt, bright cheerful open-mouth smile looking straight at the viewer`（眼神与微歪头产生交互感）
  4. `anatomically flawless crisp five-finger anime hands, cleanly holding [prop] separated clearly from collar/neck details`（手部与衣领拉开空间，避免叠在一起糊成一团）

---

## 四、模块 D：4K 印刷级画质与局部精绘管线（HD Clarity Pipeline `v1.1` 已验证通关）

实测已确认 `gpt-image-2.6-sunburst` 原生支持 **竖版 4K `2730x4096`**、**局部精绘 `2048x2048`**、**横版 4K 三视图 `4096x2730`**，均支持 `quality: 'high'` 与原生 `background: 'transparent'`（透明通道零白边）。经 04 周衡实测验证，确立 5 条不可跳过铁律：

1. **零多代复印衰减（Max 1 Generation Hop）**：
   - 禁止连续多代 1024 图生图叠加；全身母版直接使用 `2730x4096`（0 跳原生或 1 跳构图参考重绘）。
2. **必做步骤：上半身 2048×2048 局部超清精绘无痕回贴（HD Regional Patch）**：
   - 即使在 `2730x4096` 全身图中，单只眼睛、五指边缘和胸牌文字仍容易出现像素吃紧或随机色块。
   - 必须将上半身核心区（含头顶呆毛、双瞳、发光内发、手部、胸牌）裁为正方形（如 `1200x1200`）送入 `2048x2048` 局部精绘，实现几何级锐利瞳孔符号、印刷级 `ZHISTAR ZS-0X` 胸牌与刀切般手指清线；精绘后以预乘 Alpha 羽化边界无痕回贴至 4K 全身母版，并保留 `upper_master_2048.png` 作为后续所有表情差分的锁身母源。
3. **三视图严守「端正站立 · 零多余动作 · 100% 信息保真」铁律**：
   - 三视图统一使用 `4096x2730` 横版 4K 规格，正/侧/背三面人物必须**端正自然垂直站立（双手自然垂于身侧或微张标准设定 A-pose，绝不加举手/歪头/单脚翘起/抱物遮挡衣服等表演动作）**，正面与背面 100% 无遮挡展示领口、披肩、胸牌、腰包、裂裙、腿环、袜侧刻度、鞋跟红边，右侧单独附「瞳孔放大 + 胸牌 + 道具细节框」。
4. **锁身换头表情差分管线**：
   - 基于定稿的 `upper_master_2048.png` 仅重绘五官、眉眼、嘴型、脸红与呆毛情绪状态（锁死衣领、手部、胸牌与身体），再按头部精确蒙版回贴至 `base.png`，保证游戏内切换表情时身体 100% 像素级零抖动。
5. **强制 1:1 放大与接缝验收（HD QA Sheet）**：
   - 每次母版交付必须输出 `1:1 瞳孔/发尖/手部/胸牌详图` + `暗底/浅底/接缝检验图`，全部细节无糊化、无错字才准入库 `final_v2/`。

---

## 五、模块 E：一表情一专属大动作生成规范（Action Master `v1.4`，周衡 7/7 动作实测通过）

### 1. 管线定位
- A 层 `lobby_idle/base.png` 继续负责 8 表情锁身换脸；B 层每个表情反向各配一张**单次原生 4K 大动作母版**，不做换脸拼接。
- 输入：仅上传 `base.png` 一张参考图（实测接口上限 `1 reference image`，多于一张返回 HTTP 400 `supports at most 1 reference image(s)`）。
- 参数：`size: '2730x4096'`, `quality: 'high'`, `background: 'transparent'`；实测单张耗时 40–124s。

### 2. 四段式 Prompt 结构（直接复用 `scripts/gen_v2_zhouheng_actions_pilot.mjs`）
1. **ACTION_PREFIX（身份锁 + 姿态解锁）**：明确声明参考图只用于 identity / face design / hair construction / outfit design / exact colors / prop design / proportions / lineart style，并逐项点名“禁止复制参考图的站姿、重心、左右手位置、道具位置与构图”，要求按下方动作重画，大幅剪影 + 动态线 + 自然透视。
2. **STYLE_DNA_V1 + 角色 5 维设计块**：沿用母版同一套画风宪法、双面壳体发、星瞳、服装与道具规范，确保动作图与 A 层站姿同人同画风。
3. **ACTION 描述（必须写透 5 件事）**：
   - 情绪与动作名（如 `"STAR-LEAP CHEER"`）；
   - 全身剪影/重心/四肢（happy：双脚离地、右膝高抬、左腿后踢、躯干斜向舒展；shy：45° 扭转 S 曲线、耸肩、内八、后仰）；
   - 面部表情细化（wink + 星瞳、眉毛、张嘴大笑/抿嘴、腮红、呆毛状态）；
   - 左右手逐只手说明（手指数量/张开方式/抓握点，且不能遮住关键识别物如胸牌）；
   - 衣料/头发物理动态（披风红里外翻、裙摆旋开、发梢与内发红里走势）+ 道具位置（展开/闭合状态、图案仅用扁平几何、零文字）。
4. **ACTION_TAIL（构图与抠图安全）**：全身与高举道具/双靴完整入画、四周留白、同一 161cm 比例、纯透明背景、零地面投影、闭合深棕墨线轮廓防白边。

### 3. 实测踩坑与固化经验
- **透明通道**：gpt-image 原生透明输出本次极干净（低 alpha 溢色为 0），但为保险仍执行 `scripts/clean_actions_alpha.py`：保留连通域面积 ≥120px（**不要只留最大连通域**，否则会删掉 happy 四周的 3 枚金色星屑），清掉 <120px 杂点与 alpha≤7 光晕，alpha=0 区域 RGB 清零。
- **胸牌必换字**：即使 `high` 质量，`ZHISTAR / ZS-06` 仍会乱码（实见 `ZISSTAR / ZS.58`、`ZHSFDE`）。动作定稿必须走 `scripts/fix_action_badges.py`：按徽牌透视四点从 `base.png` 色偏校正后重贴，透视框用 4x 放大网格图确认（`scripts/check_action_badge_quads.py`）。
- **高举道具防裁切**：动作包含举过头顶的道具时，必须在 prompt 明确写“raised folio + both feet + ahoge 全部完整留在画布内”，否则头顶/脚底易贴边；若 ahoge 贴边但完整可见可接受，不裁切回缩。
- **手部验收必做**：大动作中张开的手掌容易手指偏细长或粘连，必须 1:1 放大逐指确认五指清晰分离。
- **极端大动作的眼部稳定性（happy v1 教训）**：`happy` 1.0 在腾空斜头角度写「单眼 wink + 另一眼大星瞳」，开眼侧塌成黑块/星形畸变，直接报废。修正优先级：① 与 A 层表情严格对齐——`happy` A 层是闭眼 `^^` 笑弧，则 B 层动作也写「BOTH EYES COMPLETELY CLOSED + 禁止出现眼白/虹膜/瞳孔/星瞳」，由闭眼弧线承担表情，最稳；② 若坚持 wink，必须把闭眼侧写死为 viewer-right 干净上扬睫毛弧，开眼侧逐项写清白巩膜、上深棕下暖金虹膜、居中正立五角星瞳、左上高光、干净上睫毛线，并同时出双候选实测后再选。
- **顶部留白保险**：高举过顶的道具在 4K 原生生成中容易贴顶（alpha y=0 会切掉黄铜角码）。`happy v2` 原始 bbox 顶部 y=0，末尾统一整体下移 32px（底部余量 >140px，无需缩放），使顶部安全留白 ≥32px；此步在 alpha 清理与胸牌透视替换之后执行。
- **必做 QA 产物**：`scripts/qa_zhouheng_actions.py` 输出「base / action A / action B」深空 `#0A0D14` + 晨曦 `#F6F4EE` 双底总板；`scripts/make_zhouheng_actions_zoom.py` 输出 1:1 脸部/胸牌/道具/靴子裁剪；每张入库前肉眼过板。
- **5 套表情逐套对齐 A 层脸部（v1.4）**：`serious` → 暖金五芒星瞳 + 坚定平眉小抿嘴；`thinking` → 星瞳上瞥 + 托腮沉思；`meme_aru` → 纯白空瞳 + 蓝灰额影 + 波浪嘴 + 幽灵魂团；`meme_derp` → 纯黑圆点豆豆眼 + 憨笑；`meme_dizzy` → 同心螺旋圈圈眼 + 波浪嘴 + 重腮红。每套动作生成前先输出 A 层 5 表情脸部参考拼图（`_ref_a_layer_5expr_faces.png`），Prompt 逐项写死眼型/高光/嘴型，可避免极端动作下脸部跑偏。
- **胸牌四点自动拟合（v1.4）**：倾斜/透视胸牌先找 y 850–1150、x 1100–1900 内最大藏青连通域，再找与其 x 重叠 ≥0.55、宽 0.55–1.55×、高 14–130 的赤陶底栏连通域（拒绝邻近红丝带/红条纹）；对二者并集取凸包 + `cv2.approxPolyDP(ε=0.025×周长)` 得四角，失败回退 `minAreaRect`；按 TL→TR→BR→BL 排序后沿用 base.png 四点透视色偏校正重贴（外扩 1.02）。实测 5 张全部一次贴合（`scripts/fit_rest5_badge_quads.py`、`rest5_badge_quads.json`）。
- **alpha 清理必须保留多连通域（v1.4 固化）**：动作图常含漂浮道具/星屑/惊叹线，不能只留最大连通域；保留面积 ≥120px 的所有连通域，清除 alpha≤7 光晕与小杂点，alpha=0 像素 RGB 必须清零（否则聊天预览/深色底会出现彩色噪点）。
- **呆毛顶边防裁切止损（v1.4 反例）**：raw 顶部 y=0 若只是 alpha 9–25 的淡边、实体呆毛环从 y≈7 起已完整圆润，**禁止**做“椭圆补帽”合成（会生成半透明黑块）；直接走统一留白归一化即可；只有实心部分真被切断才重生成。
- **统一留白归一化（v1.4）**：对 alpha>8 的 bbox，按 `scale = min(1.0, 2634/w, 4038/h)` 只缩不放，预乘 alpha（cv2.resize 作用于 [RGB×a, a]）LANCZOS4 缩放，居中贴入 2730×4096 画布 `x0=48,y0=32,w=2634,h=4038` 安全盒；alpha≤4 清零。此步放在胸牌替换与 alpha 清理之后，可保证 7 张动作母版底边与左右留白一致、UI 排版不跳位。
- **全量双底 QA 脚本（v1.4）**：`scripts/qa_rest5_final.py` + `scripts/make_rest5_hands_sheet.py` 一次输出 5 列深/浅双底总板、单张 light/dark 预览、脸部拼条、胸牌 4x 放大拼条与手部 1:1 拼条；5 套大动作手部/道具全部过板。

---

## 六、迭代日志（Iteration Log）

| 版本 | 日期 | 改动要点 | 实测结论与遗留问题 |
|---|---|---|---|
| `v0.1` | 2026-12-16 | 初期 1024 图生图 + 柔光描述 | 出现油画厚涂感、披肩半边缺失、站姿偏 AI 设定图。 |
| `v0.2` | 2026-12-16 | 去油画纯平涂赛璐璐重构（`ba_cel_2`） | 画风、高腰扎衣比例与灵动姿态命中目标；暴露出瞳孔/发型/下肢设计缺失与右手粘连。 |
| `v0.3` | 2026-12-16 | 模块化选型（E4 暖金五芒星瞳 + L1 下肢闭环）+ `F1/R3` 融合 | 服装收敛版型与 L1 下肢融合成功；但 1024 分辨率+多代图生图导致细节发糊、五芒星不够清晰。 |
| `v0.4` | 2026-12-17 | 实测解锁 `2048x3072` + `quality: high`（`R3_HD_1/2`） | 五芒星与五指大幅清晰；发现两个新问题：① 四代叠图残留柔焦感与胸牌乱码；② 亮红内侧发误写 `tips/glow` 导致外层发尾也被染红。 |
| `v1.0` | 2026-12-17 | 正式建库并解锁 4K `2730x4096`（`P1/P2/P3` 实测）。 | 远看与阿罗娜双面色面完全过关，但近看仍有 3 痛点：内发缺自发光感、全身图内五芒星/手指/工牌字仍偏糊。 |
| **`v1.1`** | **2026-12-17** | **HD Regional Patch 闭环定稿**：① 上半身 `1200x1200 -> 2048x2048` 局部精绘+预乘 Alpha 无痕回贴；② 升级内发为真自发光亮红+颈领微弱红反光；③ 固化 `4096x2730` 端正零多余动作三视图与锁身换头表情管线。 | **04 周衡 `PatchB` 全项印刷级通关并正式拍板入库 `final_v2/04_zhouheng/base.png`！** 同步作为后续 6 科 V2 官方量产宪法。 |
| **`v1.2`** | **2026-12-19** | **双层资产体系落地**：新增模块 E「一表情一动作」4K 原生生成规范；04 周衡 `happy`（星跃欢呼）与 `shy`（书挡半脸）试跑完成，双底 QA 过板，胸牌乱码经四点透视重贴修复。 | 动作大幅灵动态势明显优于旧收敛姿势；实测确认 1 跳参考重绘可兼顾身份一致与大动作，旧 `poses_v1` 归档作废。 |
| **`v1.3`** | **2026-12-19** | **happy 动作眼部修正闭环**：与 A 层 `happy` 对齐出 `v2a`（双眼 `^^` 笑弧，推荐）与 `v2b`（wink + 清晰开眼）双候选；alpha 清理、胸牌四点透视重贴、整体下移 32px 留顶、双底 QA 过板。 | `v2a` 与 A 层表情完全一致、眼部零歧义；`v2b` 开眼干净但有轻微星瞳弱化；固化「极端大动作优先闭眼弧线对齐 A 层」与「顶部留白保险」两条规范。 |
| **`v1.4`** | **2026-12-20** | **周衡 B 层 7/7 动作补齐**：一次生成 `serious`/`thinking`/`meme_aru`/`meme_derp`/`meme_dizzy` 五张 2730×4096 RGBA；`scripts/finalize_rest5_actions.py` 统一完成胸牌透视重贴、alpha 连通域清理、预乘缩放留白归一化；初版椭圆补呆毛反例回退。 | 5 套脸部与 A 层逐项一致、胸牌清晰、手部五指干净、深浅底无白边；修复 `scripts/qa_rest5_final.py` 全量过板；固化胸牌凸包自动四点拟合、禁止顶边淡边补帽、统一安全盒归一化。happy 定稿为 v2b，shy 与其余 5 张已全部验收入库 `final_v2/04_zhouheng/actions/`，周衡 7/7 动作闭环完成。 |
