# 录入一套新真题

知星的题库 JSON 以文件形式**打包进构建产物**；原卷图片则放在**私有卷库** `paper-bank/papers/`，由 `server.mjs`（生产）或 Vite 开发中间件（开发）按需读取，不进入前端公开目录，也不打进 `dist/`。所以「加一套卷子」的本质是：
把图片放进私有卷库、JSON 放进 `content/papers/` → 校验 → 重新构建 → 部署。应用内不能凭空变出新内容，这一点向导也会明确提示。

## 两条路

| | 适合 | 需要什么 |
|---|---|---|
| **向导**（科目 → 录入真题） | 手上只有 PDF / 图片，想边填边看 | 浏览器；导出 JSON 后仍需放回仓库 |
| **手动**（本文件后半） | 已经熟悉结构，想批量处理 | 编辑器 + 脚本 |

---

## 一、准备素材

1. 把原卷转成图片（PDF 可以直接截长图，或按页导出）。
2. **按题裁图**：每道题一张 `qNN-stem.png`，解析一张 `qNN-analysis.png`，综合题再加 `qNN-answer.png`。
3. 文件名固定为两位题号：`q01-stem.png`、`q01-analysis.png`…顺序错了会错位。
4. 图片放在 `paper-bank/papers/<paperId>/`（**私有卷库，不要放 `public/papers/`**）。JSON 里仍写逻辑路径 `papers/<paperId>/qNN-stem.png`；运行时由服务端通过 `/api/paper-bank/asset/<paperId>/qNN-stem.png` 读取，旧地址 `/papers/<paperId>/qNN-stem.png` 也兼容。

> 裁图时宁可多留一点边距，也不要切掉题号或选项；小题之间的分隔线可以保留。

### 私有卷库（paper-bank）

- 目录约定：`paper-bank/papers/<paperId>/<file>`（`<bankRoot>/papers/...`）。它是私有运行资产，已在 `.gitignore` 中忽略；公开仓库只保留导入工具、JSON 与文档。
- `paper-bank/manifest.json` 记录每张图的 `path`、`bytes`、`sha256` 以及每卷/总字节数。`GET /api/paper-bank/manifest` 返回同一结构：`{ ok: true, papers: [{ id, files: [{ path, bytes, sha256 }], totalBytes }], totalBytes }`，并按目录 mtime/文件数在内存中缓存。
- 图片接口只接受 `GET`/`HEAD`，仅白名单内的 `png/jpg/jpeg/webp/svg`；响应带 `Cache-Control: public, max-age=31536000, immutable` 与 `ETag`（支持 `If-None-Match` 304）。
- 若部署环境设置了 `ZHIXING_PAPER_BANK_REMOTE`（另一部署的根 URL），本地缺失的合法图片会由服务端回源 `GET <remote>/api/paper-bank/asset/<paperId>/<file>`：超时 30 秒、最大 20 MB、要求非空且 `Content-Type: image/*`，原子写入私有卷库后再返回；远端 404 则返回 404。回源由服务端完成，不会把远端地址暴露给浏览器。
- 若设置了 `ZHIXING_BANK_TOKEN`，`/api/paper-bank/*` 需要请求头 `x-zx-bank-token: <token>` 或 `?token=<token>`，否则 401；未设置 token 时按同源策略校验 `Origin`。
- 其他环境变量：`ZHIXING_PAPER_BANK_DIR`（覆盖卷库根目录，默认 `./paper-bank`）、`ZHIXING_PAPER_BANK_TIMEOUT_MS`（回源超时毫秒，默认 `30000`）。
- 开发服务器 `npm run dev` 的 `/papers/...` 由 Vite 中间件只读地从同一私有卷库提供（不依赖 `public/papers`，不存在时直接 404，不回退到 `index.html`）；生产由 `node server.mjs` 提供。纯静态托管（只有 `dist/`）不能读取私有卷库。

```bash
# 查看卷数 / 文件数 / 字节数 / 各卷明细（--json 供脚本消费）
node scripts/paper-bank.mjs status
node scripts/paper-bank.mjs status --json

# 按 manifest 核对磁盘文件大小与 sha256（缺失/篡改时退出码 1）
node scripts/paper-bank.mjs verify

# 从公开目录幂等迁移到私有卷库（相同字节跳过，不同字节记为冲突且不覆盖；默认保留源文件）
node scripts/paper-bank.mjs migrate --from public/papers --to paper-bank/papers
# 确认迁移无误后才清理源文件（冲突源文件始终保留）
node scripts/paper-bank.mjs migrate --from public/papers --to paper-bank/papers --prune
```

## 二、确定答案

- 选择题：以**官方答案表**为准，不要从解析正文里推断（解析里的「B 正确」可能是在讲某个选项的错误原因）。
- 把 14 个选择题答案按题号顺序写成一个数组，放进 `paper.json` 的 `choiceAnswerKey`。判分优先用它，`qNN.json` 里的 `answer` 只作为冗余备份。
- 综合题：`answer` 留空，答案与解析都靠图片。

## 三、写 JSON

### `paper.json`

```json
{
  "id": "cq-2026-chem",
  "title": "重庆市2026年普通高等学校招生统一考试 化学",
  "shortTitle": "2026 重庆化学",
  "subjectId": "chemistry",
  "subjectName": "化学",
  "region": "重庆",
  "year": 2026,
  "score": 100,
  "durationMinutes": 75,
  "source": { "publisher": "…", "type": "公众号整理版", "note": "仅本地使用" },
  "assetBase": "papers/cq-2026-chem",
  "choiceAnswerKey": ["A", "C", "B", "…"],
  "sections": [
    { "id": "choice", "title": "一、选择题", "hint": "共 14 小题，每小题 3 分", "score": 42, "questionIds": ["cq2026-chem-q01"] },
    { "id": "integrated", "title": "二、综合题", "hint": "共 4 小题，共 58 分", "score": 58, "questionIds": ["cq2026-chem-q15"] }
  ]
}
```

### `qNN.json`

```json
{
  "id": "cq2026-chem-q01",
  "paperId": "cq-2026-chem",
  "number": 1,
  "section": "选择题",
  "type": "single",
  "score": 3,
  "stemImage": "papers/cq-2026-chem/q01-stem.png",
  "analysisImage": "papers/cq-2026-chem/q01-analysis.png",
  "answerKind": "official",
  "answer": "A",
  "answerImage": "",
  "kpIds": ["chem-polymer", "chem-organic-basic"],
  "difficulty": 2,
  "tags": ["重庆", "2026", "化学"],
  "reviewStatus": "crop-ok"
}
```

- `type`：`single`（选择题）或 `short`（综合题）。
- `kpIds`：**决定这套卷子的成绩能不能反映到知识星图上**。留空也能做题，但掌握度不会更新。知识点 id 见 `content/knowledge/chemistry.json`。
- `difficulty`：1~5，影响 SRS 的评分与每日计划的优先级。

## 四、校验

```bash
npm run check:content
```

会检查：题号连续、分值合计等于总分、选择题答案与 `choiceAnswerKey` 一致、`kpIds` 存在、图片文件真实存在、`difficulty` 在 1~5。

## 五、构建与部署

```bash
npm run check
npm run build
```

把 `dist/` 传到静态托管（或本地 `npm run preview` 先看）。手机端刷新后，科目页会出现新的真题入口。

## 六、让题目进入学习系统

`src/papers/adapt.ts` 会自动把每道题转换成学习系统的 `Question`：

- 题干 → `![第 N 题题干](图片地址)`
- 选择题选项 → 只保留 A/B/C/D（选项内容在题干图里）
- 综合题 → 无采分点，作答时按整题自评

所以**不需要额外注册**，交卷后成绩会自动写入 attempts / cards / wrong。

## 常见问题

**图片太大加载慢？**
裁图时把宽度控制在 1400px 左右，PNG 转 JPEG 或 WebP 可显著减小体积（注意 `assetBase` 与文件名后缀要一致）。

**想加第二套卷子？**
复制 `content/papers/cq-2026-chem` 为 `content/papers/<新 id>`，改 `paper.json` 的 `id`、`subjectId`、题号与 `kpIds`，图片放进 `paper-bank/papers/<新 id>/` 并运行一次 `node scripts/paper-bank.mjs status` 核对；`src/papers/index.ts` 会自动发现新目录。

**题目答案发现错了？**
改 `qNN.json` 的 `answer` 与 `paper.json` 的 `choiceAnswerKey`，然后 `npm run check:content` 确认两者一致。成绩页的「报错」按钮只是本地记录，不会自动改题。

---

## 七、文本 / LaTeX 真题卷（无需裁图）

除了图片卷，也支持纯文本真题卷：题干、选项、答案、解析直接存 Markdown + LaTeX（`$...$` 行内、`$$...$$` 块级），由 `src/components/Markdown.tsx` 统一渲染。目前内置 4 套 GAOKAO-Bench 卷（物理、化学、政治、数学），由 `scripts/fetch_gaokao_papers.mjs` 从公开数据生成。

### `qNN.json` 文本卷字段

- `stemText`：题干（Markdown / LaTeX）
- `options`：`[{ "key": "A", "text": "..." }]`，单选 4 项 A–D
- `answerText`：官方答案全文（填空/解答题用；单选可留空，用 `answer`）
- `analysisText`：官方解析全文
- `stemImage` / `analysisImage` / `answerImage`：文本卷留空或不写
- `answerKind: "official"`、`reviewStatus: "crop-ok"`、`difficulty` 1–5、`kpIds` 非空

`paper.json` 里 `source.type` 写 `"text-latex"`；`choiceAnswerKey` 仍可选（单选判分优先用它）。题号不必连续（数学卷按原卷题号 1–7、9–12、14、16、17、18、21、22、23）。

### 校验与生成

- `npm run check:content`：文本卷校验 `stemText` 必填、单选 4 选项 A–D 且 `answer` ∈ A–D、答案/解析必填、分值与板块题号一致、`kpIds` 存在于知识库；图片卷仍按原规则要求题干图。
- `node scripts/fetch_gaokao_papers.mjs`：重新生成 4 套卷（`content/papers/gk-2017-phy`、`gk-2016-chem`、`gk-2015-pol`、`gk-2020-math`）；数据源为 `work/gaokao-cache/` 或 `work/gaokao-bench/`，缺失时会用 `gh auth token` / `GITHUB_TOKEN` 或 `git clone --depth=1` 拉取 `OpenLMLab/GAOKAO-Bench`。源数据里的 `\begin{tabular}` 会自动转成 `$$\begin{array}...$$`，OCR 错字由 `TEXT_FIXES` 修正。
- `node scripts/check-content.mjs` 只校验内容，不校验 KaTeX；KaTeX 全量渲染由 `work/validate-gk.mjs`（`node work/validate-gk.mjs`）完成。

### 预览 / 考试 / 结果页

- 预览：题干/选项/答案/解析全部按 Markdown 渲染（`.paper-option` 逐项列出选项），图片卷保持原样。
- 考试：单选选项为文本按钮（`exam-options--text`）；填空题按解答题（自评）处理。
- 结果：逐题回顾里的「看答案解析」展开后渲染答案与解析 Markdown。
