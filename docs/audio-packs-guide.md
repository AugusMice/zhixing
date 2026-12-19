# 知星 · 2025–2026 新世代中外抽象热梗 & FPS 手感组音效搜集指南

> **零版权合规原则**：知星仓库仅内置由 Web Audio API 实时物理合成的**零版权原创音色**。所有真实商业游戏音效、B站鬼畜切片、抖音抽象干声、洋抖 TikTok Brainrot 音频与二次创作片段，请**仅存放在你自己的电脑本地**，通过「声学工坊」挂载进浏览器 IndexedDB 或打包为本机 `.zxpack.json`，**严禁提交 Git 仓库或公网分发**。

---

## 一、知星 9 + 6 声学槽位总表

知星采用「**9 大基础槽位 + 6 个连杀/爆头扩展槽位**」架构。每个槽位最多挂载 **12 条**音频（单条编码为 Base64 后 ≤ 2 MB，原始文件建议 ≤ 1.5 MB），引擎会自动执行**防连续复读随机轮播**与 `DynamicsCompressor` 响度平衡。

| 槽位 ID | 中文名 | 触发时机 | 建议时长 | 设计原则 |
| :--- | :--- | :--- | :--- | :--- |
| `next_question` | 切题 | 新题弹出、翻页切换 | 0.1–0.6 s | 轻脆上头不拖沓，连刷 50 题不烦人 |
| `correct` | 答对 | 常规题命中（未设连杀槽时回落音） | 0.3–1.2 s | 瞬态干脆、多巴胺与抽象反差双拉满 |
| `combo_3` | 三连 | 本场连续答对 3 题 | 0.8–2.2 s | 情绪起飞点，允许洗脑卡点与轻微癫感 |
| `emergent_revenge` | 回炉 | 错题本旧题复仇答对 | 0.8–2.0 s | 「一雪前耻」强行降临、残局翻盘感 |
| `error_lag` | 答错 | 答错或交白卷 | 0.5–1.8 s | 喜剧反差碾压挫败感，笑了继续看解析 |
| `ult_3cost` | 终推 | 难度 ≥ 3 的中高难题命中 | 0.8–2.5 s | 压迫感爆发 / 爆音排面 / 重击定乾坤 |
| `cause_tagged` | 归因 | 答错后点选「战损错因」标签 | 0.2–0.9 s | 灵魂拷问式盖章，把复盘点出节奏感 |
| `session_complete` | 收尾 | 整组刷题结束 / 限时交卷 | 1.5–3.5 s | 仪式感凯旋或全村开席式抽象退场 |
| `entropy_alert` | 熵增 | 限时模考剩余不足 60 秒 | 0.6–2.0 s | 一秒拉回注意力、心跳瞬间提速 |
| `streak_1` | 1 杀 | 连对第 1 题（手感组优先） | 0.2–0.8 s | 基准音高、利落起手 |
| `streak_2` | 2 杀 | 连对第 2 题 | 0.2–0.8 s | 音高略升、节奏推进 |
| `streak_3` | 3 杀 | 连对第 3 题 | 0.3–1.0 s | 明显亮起、进入心流 |
| `streak_4` | 4 杀 | 连对第 4 题 | 0.4–1.2 s | 紧张期待、即将封神 |
| `streak_5` | 5 杀 ACE | 连对第 5 题及以上 | 0.8–2.8 s | 辉煌收束、排面拉满 |
| `headshot` | 难题爆头 | 难度 ≥ 4 压轴/难题答对 | 0.25–1.2 s | 最清脆、最解气的击穿反馈 |

---

## 二、🇨🇳 中文网梗区（`meme_cn`）2025–2026 新世代顶流候选单（34 条）

> 覆盖全部 9 大基础槽位，聚焦 **2025–2026 B站鬼畜区 + 抖音抽象区一线顶流**。以下建议文件名均已接入 `pack_local_audio.mjs` 智能识别规则，直接丢目录就能自动归槽（精确放入对应槽位子目录优先级更高）。

| 槽位 | 顶流梗与建议文件名 | 建议时长 | 精准搜集搜索词 | 刷题反差场景 |
| :--- | :--- | :--- | :--- | :--- |
| `next_question` | **电子木鱼 · 功德 +1**（`muyu_gongde.mp3`） | 0.3 s | `电子木鱼 功德加一 干声 音效` | 连刷选择题宛如考前电子早课积攒人品 |
| `next_question` | **黑猫切题短「哼/哈」**（`next_question_haqi_short.mp3`） | 0.35 s | `小猫哈气 短剪 0.3秒 音效` | 翻到压轴题瞬间先给你来一下轻度惊吓 |
| `next_question` | **老牧师极短「冰！」切拍**（`next_question_bing.mp3`） | 0.3 s | `冰冰冰 老牧师 单字切片` | 卡点切换下一题，强行把做题带进电音 BPM |
| `correct` | **奶龙大笑 / 我是奶龙**（`奶龙大笑.mp3`） | 1.1 s | `奶龙 笑声 音效 干声` / `我是奶龙` | 做对一题立刻响起魔性怪笑，爽感与抽象齐飞 |
| `correct` | **曼波（Mambo）/ 哦耶曼波**（`哦耶曼波.mp3`） | 0.9 s | `曼波 哦耶曼波 干声` | 松弛摇摆拿捏简单题，完全没有做题班味 |
| `correct` | **「哇袄！」惊艳短喊**（`哇袄.mp3`） | 0.7 s | `哇袄 音效 干声` | 蒙对或秒杀陷阱题时的灵魂感叹 |
| `correct` | **曼波短版「曼波——」**（`manbo_short.mp3`） | 0.6 s | `曼波 单句 音效` | 同槽轮播，连刷时丝滑防腻 |
| `correct` | **奶龙「哈哈哈哈」极短切**（`nailong_laugh.mp3`） | 0.8 s | `奶龙 大笑 剪辑 mp3` | 选择题连中时的贱萌正反馈 |
| `combo_3` | **「冰冰冰——」老牧师卡点**（`bingbingbing.mp3`） | 1.3 s | `冰冰冰 音效` / `老牧师 冰冰冰 鬼畜` | 三连答对直接触发魔性电音卡点洗脑 |
| `combo_3` | **哈基米南北绿豆（电音切）**（`哈基米南北绿豆.mp3`） | 1.6 s | `曼波 哈基米 干声` / `哈基米南北绿豆` | 连对起飞点，大脑自动开启哈基米摇摆 |
| `combo_3` | **「我去，初音未来！」**（`我去_初音未来.mp3`） | 1.2 s | `我去 初音未来 音效 干声` | 思路突然开挂三连击时的离谱惊喜感 |
| `combo_3` | **叮咚鸡三连变奏卡点**（`combo_3_叮咚鸡.mp3`） | 1.5 s | `叮咚鸡 大狗叫 干声 卡点` | 配合精确前缀，把三连直接变成鬼畜高潮 |
| `combo_3` | **冰冰冰加速 Remix**（`冰冰冰_fast.mp3`） | 1.1 s | `冰冰冰 加速版 音效` | 和标准版放同槽随机轮播，越做越上头 |
| `emergent_revenge` | **牢大「孩子们我回来了！」**（`孩子们我回来了.mp3`） | 1.4 s | `孩子们我回来了 音效` / `牢大 干声` | 错题本旧题复仇成功的史诗级回归 |
| `emergent_revenge` | **奶龙复仇狂笑版**（`emergent_revenge_奶龙.mp3`） | 1.2 s | `奶龙 大笑 混响 音效` | 以前死活算不对的题今天一把拿下 |
| `emergent_revenge` | **「曼波，复仇成功」混剪**（`emergent_revenge_manbo.mp3`） | 1.3 s | `曼波 激昂 剪辑` | 错题逆袭时的荒诞松弛排面 |
| `error_lag` | **小猫哈气 / 圆头耄耋哈气**（`小猫哈气.mp3`） | 0.45 s | `小猫哈气` / `圆头耄耋 哈气 干声` | 选错瞬间被电子猫狠狠哈一口，瞬间清醒 |
| `error_lag` | **牢大「Man! What can I say」**（`what_can_i_say.mp3`） | 1.3 s | `Man what can I say 音效` | 算错正负号后的极致无奈与喜剧消解 |
| `error_lag` | **「阿米诺斯」抽象怪音**（`阿米诺斯.mp3`） | 0.9 s | `阿米诺斯 音效 干声` | 遇到出题人阴间陷阱时的本能吐槽 |
| `error_lag` | **奶龙嘲讽笑（答错专供）**（`error_lag_奶龙大笑.mp3`） | 1.1 s | `奶龙 笑声 嘲讽版` | 用 `error_lag_` 前缀强锁答错槽，嘲讽力拉满 |
| `error_lag` | **叮咚鸡破防切片**（`error_lag_dingdong.mp3`） | 1.0 s | `叮咚鸡 破防 干声` | 连续踩坑时强行把情绪从沮丧拉成爆笑 |
| `error_lag` | **红温宕机「嗡——」**（`error_lag_hongwen.mp3`） | 0.8 s | `红温 破防 蒸汽 音效` | 审题少看一个「不」字瞬间脑干红温 |
| `ult_3cost` | **大威天龙 · 震撼重低音**（`大威天龙.mp3`） | 1.5 s | `大威天龙 音效 干声` | 攻克高难大题宛如祭出终极法术镇压题库 |
| `ult_3cost` | **黑神话「识破叮 / 重棍蓄力」**（`黑神话_重棍识破.mp3`） | 1.2 s | `黑神话 识破 音效` / `黑神话 重棍 蓄力` | 逻辑击穿压轴题的顶级冷兵器厚重回响 |
| `ult_3cost` | **震撼铜锣「哐——」**（`ult_gong.mp3`） | 1.5 s | `震撼 铜锣 哐 音效` | 难题落地一锤定音，全场安静 |
| `cause_tagged` | **「回答我！Look in my eyes!」**（`回答我_lookinmyeyes.mp3`） | 1.4 s | `回答我 音效` / `回答我 Look in my eyes` | 点选错因时灵魂拷问：到底为什么粗心！ |
| `cause_tagged` | **「我要验牌！」**（`我要验牌.mp3`） | 0.9 s | `我要验牌 音效` | 怀疑题干出老千、点选「审题陷阱」绝配 |
| `cause_tagged` | **「谁问你了 / 这合理吗」**（`谁问你了.mp3`） | 0.8 s | `谁问你了 音效` / `这合理吗 干声` | 归因复盘的自嘲神吐槽 |
| `cause_tagged` | **木鱼盖章轻敲**（`cause_tagged_muyu.mp3`） | 0.3 s | `木鱼 单击 清脆` | 干脆确认已把错因记进大脑错题本 |
| `session_complete` | **抽象唢呐开席**（`抽象唢呐.mp3`） | 2.4 s | `抽象 唢呐 开席 音效` | 一组题刷完直接全村吃席式凯旋 |
| `session_complete` | **哈基米胜利合唱切段**（`session_complete_hajimi.mp3`） | 2.2 s | `哈基米 合唱 高潮 剪辑` | 欢脱魔性收尾，让人忍不住再开一组 |
| `session_complete` | **「下课！散会！」凯旋锣鼓**（`下课_散会.mp3`） | 1.6 s | `下课 散会 锣鼓 音效` | 爽快合上草稿纸、即刻休整 |
| `entropy_alert` | **「叮咚鸡！大狗叫！」**（`叮咚鸡大狗叫.mp3`） | 1.4 s | `叮咚鸡 大狗叫 干声` | 模考最后 60 秒炸场提醒，想走神都不可能 |
| `entropy_alert` | **红温破防蒸汽鸣笛**（`红温_蒸汽鸣笛.mp3`） | 1.1 s | `红温 破防 蒸汽鸣笛 音效` | 时间见底头顶冒白烟，肾上腺素飙升 |

---

## 三、🌍 外国网梗区（`meme_global`）2025–2026 美式鬼畜 & 洋抖 Brainrot 候选单（34 条）

> 覆盖全部 9 大基础槽位，收录 **TikTok Brainrot / Gen Alpha / 美式 YTP（YouTube Poop）** 高频神级音效。所有建议文件名均支持自动归槽。

| 槽位 | 顶流梗与建议文件名 | 建议时长 | 精准搜集搜索词（MyInstants / 101Soundboards） | 刷题反差场景 |
| :--- | :--- | :--- | :--- | :--- |
| `next_question` | **复古街机 Menu Blip**（`next_blip.mp3`） | 0.25 s | `menu blip retro` | 零疲劳极客切题节奏 |
| `next_question` | **Discord Ping 提示音**（`discord_ping.mp3`） | 0.3 s | `discord ping notification` | 条件反射级注意力拉回 |
| `next_question` | **轻脆扑克翻牌**（`next_flip.mp3`） | 0.25 s | `card flip ui click` | 高频连刷丝滑不抢戏 |
| `correct` | **Aura +1000（气场飙升）**（`aura_1000.mp3`） | 0.9 s | `aura plus 1000` / `aura sound` | 做对一题当场气场暴涨，自信心封神 |
| `correct` | **Rizz Sound（魅惑短音）**（`rizz_sound.mp3`） | 0.7 s | `rizz sound effect` | 轻松秒杀刁钻选择题的邪魅挑眉感 |
| `correct` | **Yippee!（TBH Creature）**（`yippee.mp3`） | 0.7 s | `yippee tbh creature` | 极度纯真的纸屑爆炸式快乐反馈 |
| `correct` | **经典复古金币 Coin Ding**（`correct_coin.mp3`） | 0.4 s | `mario coin ding` | 全球通用的清爽正反馈基准 |
| `correct` | **Anime Sparkle / Nice!**（`correct_sparkle.mp3`） | 0.6 s | `anime sparkle` / `nice click` | 灵感灵光乍现瞬间命中 |
| `combo_3` | **「67 / Six-Seven!」**（`67_sixseven.mp3`） | 1.2 s | `67` / `six seven skrilla` | 2025–2026 Gen Alpha 最洗脑咆哮，三连必嗨 |
| `combo_3` | **Tung Tung Tung Sahur**（`tung_tung_sahur.mp3`） | 1.5 s | `Tung Tung Tung` / `tung tung sahur` | Italian Brainrot 顶流木棍敲击，精神污染级连对 |
| `combo_3` | **Tralalero Tralala**（`tralalero_tralala.mp3`） | 1.6 s | `Tralalero Tralala` | 三腿球鞋鲨鱼高燃出场，脑内单曲循环 |
| `combo_3` | **Bombardiro Crocodilo**（`bombardiro_crocodilo.mp3`） | 1.7 s | `Bombardiro Crocodilo` | 轰炸机鳄鱼横扫连续三题 |
| `combo_3` | **MLG Airhorn 三连喇叭**（`airhorn.mp3`） | 1.4 s | `mlg airhorn` | 美式鬼畜永不褪色的祖师爷级狂欢 |
| `combo_3` | **Sheesh! / Let Him Cook!**（`let_him_cook.mp3`） | 1.1 s | `let him cook` / `sheesh` | 状态爆棚时的顶级弹幕式捧场 |
| `emergent_revenge` | **Super Idol 逆袭短切**（`emergent_revenge_105.mp3`） | 1.6 s | `Super Idol 105 short` | 错题复仇成功直接开启鬼畜高能bgm |
| `emergent_revenge` | **Clutch / I'm Back!**（`revenge_clutch.mp3`） | 1.0 s | `clutch im back` | 绝境翻盘拿下历史顽固错题 |
| `emergent_revenge` | **JoJo 燃向铜管 Riff**（`revenge_redemption.mp3`） | 1.4 s | `jojo piano short riff` | 公开处刑旧错题的王道燃感 |
| `error_lag` | **Vine Boom 低音重击**（`vine_boom.mp3`） | 0.9 s | `Vine Boom` | 一切低级计算失误的灵魂惊堂木 |
| `error_lag` | **Metal Pipe Falling**（`metal_pipe.mp3`） | 1.1 s | `Metal Pipe` | 铁管砸地清脆震耳（记得做 loudnorm！） |
| `error_lag` | **Taco Bell Bong**（`taco_bell_bong.mp3`） | 1.1 s | `Taco Bell Bong` | 庄严洪亮的「咚——」，宛如题干敲醒丧钟 |
| `error_lag` | **Huh? Cat（懵逼猫）**（`huh_cat.mp3`） | 0.6 s | `Huh Cat` | 看完解析发现自己选了最离谱的项时的表情配音 |
| `error_lag` | **Get Out!（咆哮退场）**（`get_out.mp3`） | 0.8 s | `Get Out` | 被出题人无情轰出考场的喜剧张力 |
| `error_lag` | **Prowler Theme（蜘蛛侠三音）**（`prowler_theme.mp3`） | 1.3 s | `Prowler` | 压迫感极强的惊悚悬疑三音，算错瞬间汗毛竖起 |
| `error_lag` | **Bruh + Wet Reverb Fart**（`wet_reverb_fart.mp3`） | 0.9 s | `bruh` / `wet reverb fart` | 极度荒诞的美式低俗幽默，彻底瓦解焦虑 |
| `error_lag` | **Sad Trombone 下坠长号**（`sad_trombone.mp3`） | 1.6 s | `sad trombone` | 经典「呜哇呜哇呜——」翻车配乐 |
| `error_lag` | **Windows XP Error**（`windows_xp_error.mp3`） | 0.5 s | `windows xp error` | 大脑蓝屏死机的数字原生具象化 |
| `error_lag` | **Emotional Damage / What the hell**（`emotional_damage.mp3`） | 1.2 s | `Emotional Damage` / `what the hell` | 心灵暴击级吐槽，笑完秒记错因 |
| `ult_3cost` | **105°C 蒸馏水 / Super Idol（爆音）**（`105_superidol.mp3`） | 2.0 s | `Super Idol 105` / `105 degrees bass boosted` | 洋抖神级 bass-boosted 鬼畜，压轴大题专属排面 |
| `ult_3cost` | **Sigma / Phonk Bass Drop**（`sigma_bass_drop.mp3`） | 1.3 s | `phonk bass drop` / `sigma` | 逻辑碾压高难压轴的绝对气场 |
| `cause_tagged` | **Goofy Ahh Run / Slip Whistle**（`goofy_ahh_run.mp3`） | 0.6 s | `goofy ahh run` / `slip whistle` | 给粗心错因贴上憨憨卡通标签 |
| `cause_tagged` | **Cartoon Boing / Bonk / Quack**（`cartoon_boing.mp3`） | 0.4 s | `cartoon boing` / `bonk` / `quack` | 敲木头/弹簧/鸭叫轮播，点归因比刷视频还解压 |
| `session_complete` | **8-bit Stage Clear**（`stage_clear.mp3`） | 2.0 s | `8-bit stage clear` | 复古通关号角，收工仪式感满分 |
| `session_complete` | **Mission Passed +Respect**（`mission_passed.mp3`） | 2.2 s | `mission passed respect` | 一组题做完仿佛通关 GTA 主线 |
| `entropy_alert` | **MGS Alert (!) / FBI Open Up / XP Shutdown**（`mgs_alert.mp3`） | 0.7 s | `MGS alert` / `FBI Open Up` / `windows xp shutdown` | 模考最后 60 秒瞬间坐直、警铃大作 |

---

## 四、🎯 FPS 手感组（`tactile`）真实音频映射表

如果你本机装有 `CS2KillConfirmOverlay` 或收集了 **Valorant / CS2 / Battlefield / COD** 本机音频，按以下命名（或放入对应槽位子目录），脚本即可全自动识别：

| 知星槽位 | `CS2KillConfirmOverlay` 常见文件名 | Valorant / Battlefield / COD 常见命名 | 说明 |
| :--- | :--- | :--- | :--- |
| `streak_1` | `kill1.wav`, `kill_1.wav`, `kill_confirm_1.wav` | `val_1.wav`, `first_blood.wav` | 连对第 1 题触发 |
| `streak_2` | `kill2.wav`, `kill_2.wav`, `kill_confirm_2.wav` | `val_2.wav`, `double.wav` | 连对第 2 题升调 |
| `streak_3` | `kill3.wav`, `kill_3.wav`, `kill_confirm_3.wav` | `val_3.wav`, `triple.wav` | 连对第 3 题升调 |
| `streak_4` | `kill4.wav`, `kill_4.wav`, `kill_confirm_4.wav` | `val_4.wav`, `quadra.wav` | 连对第 4 题升调 |
| `streak_5` | `kill5.wav`, `ace.wav`, `kill_5.wav` | `val_5.wav`, `ace.wav`, `pentakill.wav` | 连对 5 题+ 辉煌 ACE |
| `headshot` | `headshot.wav`, `dink.wav`, `hs.wav`, `helmet.wav` | `hs_dink.wav`, `bf1_headshot.wav` | 难度 ≥ 4 压轴/难题自动触发 |
| `correct` | `kill.wav`, `killconfirm.wav`, `confirm.wav` | `hitmarker.wav`, `bf1_kill.wav`, `ding.wav` | 兜底命中音（连杀槽空时回落） |
| `combo_3` | `combo.wav`, `multi.wav` | `streak.wav` | 首次 3 连叠加氛围 |
| `error_lag` | `miss.wav`, `death.wav`, `wrong.wav` | `error.wav`, `fail.wav` | 答错反馈 |
| `session_complete` | `victory.wav`, `round_win.wav`, `gg.wav` | `win.wav`, `complete.wav` | 整组刷完通关 |

> **小技巧**：无需凑齐全部槽位！未提供真音频的槽位会自动无缝回落到内置零版权物理合成音。

---

## 五、实操素材获取、一键建槽与极速裁音打包

### 1. 合规个人本地检索入口与推荐搜索词

- **外网音效板（个人本地采集试听）**：
  - `MyInstants` / `101Soundboards` 搜索：`"67"`、`"Super Idol 105"`、`"Tung Tung Tung"`、`"Tralalero Tralala"`、`"Vine Boom"`、`"Metal Pipe"`、`"Taco Bell Bong"`、`"Huh Cat"`、`"Get Out"`、`"Prowler"`、`"Yippee"`、`"Emotional Damage"`、`"FBI Open Up"`、`"MGS alert"`。
- **中文区检索入口（B站鬼畜 / 抽象语音包合集、爱给网、耳聆网、剪映音效库）**：
  - 搜索关键词：`"叮咚鸡 大狗叫 干声"`、`"奶龙 笑声 音效"`、`"冰冰冰 音效"`、`"曼波 哈基米 干声"`、`"回答我 音效"`、`"小猫哈气"`、`"我要验牌 音效"`、`"孩子们我回来了 音效"`、`"阿米诺斯 音效"`、`"黑神话 识破 音效"`。

### 2. FFmpeg 极速裁音 + 响度归一化（防爆音震耳！）

像 `Metal Pipe` 和 `105°C 蒸馏水` 原片往往严重爆音，强烈建议用一行 FFmpeg 裁成 **0.3–2.5 秒** 并统一归一化至 `-14 LUFS`（或在剪映里手动切段、拉平音量波形导出 `.mp3`）：

```powershell
# 裁取 0.2s 开始的 1.4s 片段，响度归一化并转 128k 单声道/立体声 mp3（体积通常 < 30 KB）
ffmpeg -i raw.mp3 -ss 0.2 -t 1.4 -af "loudnorm=I=-14:TP=-1:LRA=7" -b:a 128k clip.mp3
```

### 3. 第一步：一键生成全部空槽位文件夹（`--init-dirs`）

```powershell
node scripts/pack_local_audio.mjs --init-dirs ./my-audio-packs
```

执行后会立刻生成干净的 `tactile/`（15 个槽位目录）、`meme_cn/`（9 个槽位目录）、`meme_global/`（9 个槽位目录）与一份 `README.txt` 投放速查表。把音频按槽位拖进去即可！

> **匹配优先级说明**：**精确槽位目录名**（如 `error_lag/奶龙大笑.mp3`）＞ **精确中文槽位目录名**（如 `答错/`）＞ **精确槽位文件名前缀**（如 `error_lag_奶龙大笑.mp3`）＞ **2025–2026 热梗关键词智能归槽**。把同梗放进任意指定目录都 100% 不跑偏！

### 4. 第二步：一键打包成 `.zxpack.json`（`--dir`）

```powershell
# 打包中文网梗区
node scripts/pack_local_audio.mjs --dir ./my-audio-packs/meme_cn --pack meme_cn --out meme-cn.zxpack.json

# 打包外国网梗区
node scripts/pack_local_audio.mjs --dir ./my-audio-packs/meme_global --pack meme_global --out meme-global.zxpack.json

# 打包 FPS 手感组（支持直接扫 CS2KillConfirmOverlay 原目录）
node scripts/pack_local_audio.mjs --dir "D:\Audio\CS2KillConfirmOverlay" --pack tactile --style cs2 --out cs2-dink.zxpack.json
```

### 5. 第三步：导入知星

1. 打开知星 → **「我的 / 设置」** → **「星伴与声学」**；
2. 点击 **「导入 .zxpack.json」**，选中生成的 `.zxpack.json`；
3. 系统自动校验格式、写入本机浏览器 **IndexedDB**（刷新不丢），并切换至对应分区；
4. 展开 **「本地真音频工坊」** 即可逐条试听、拖拽补槽、删除或导出备份！

---

## 六、常见问题

- **为什么某条音频被脚本跳过了？**  
  单条音频编码为 Base64 后须 **≤ 2 MB**（原始文件建议 ≤ 1.5 MB），单槽上限 **12 条**。超过时长的素材请按上面 FFmpeg 命令裁成 0.3–2.5 秒即可。
- **为什么我刚传了 3 条奶龙/67，每次触发都不会连续复读？**  
  声学引擎内置 `pickRandomClipNoRepeat` 防连播随机池，同槽 ≥ 2 条时保证连续两次绝不抽到同一条。
- **会不会被 Git 提交或上传云端？**  
  **绝对不会。** 所有本地真音频仅持久化在你的本机浏览器 IndexedDB 中，不会上传服务器，也不会混入学习记录备份或代码仓库。
