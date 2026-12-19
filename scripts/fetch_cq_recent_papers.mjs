// P4 取数脚本：近两年（2025–2026）重庆卷 / 全国 II 卷物化政数真题的公开源抓取。
//
// 数据来源（均为公开页面/仓库，不涉及任何密钥）：
//   - 数学 2025/2026 全国 II 卷（重庆适用）：github.com/deekur/gaokaomath 的 PDF（文本层）
//   - 物理 2025/2026 重庆卷：github.com/deekur/gaokaophysics 的 PDF（文本层）
//   - 政治 2025/2026 重庆卷、化学 2025 重庆卷：zizzs.com（自主选拔在线）公开试题图片页
//
// 用法：
//   node scripts/fetch_cq_recent_papers.mjs            # 抓取 PDF/图片页并解出文本（可重复执行）
//   node scripts/fetch_cq_recent_papers.mjs --list     # 只列出命中的公开源文件，不下载
//   node scripts/fetch_cq_recent_papers.mjs --text     # 只对已下载 PDF 做 pypdf 文本层抽取
//
// 产出：
//   work/gaokao-pdfs/<repo>/普通高考/<year>/*.pdf
//   work/p4-extract/math-2025-gk2.txt / math-2026-gk2.txt / phy-2025-cq.txt / phy-2026-cq.txt
//   work/p4-zizzs-<pageId>.html + work/p4-zizzs-<slug>/pageNN.png
//
// 后续人工环节（本脚本不自动完成，见 docs/paper-import.md）：
//   1) 读 work/p4-extract/*.txt 与 work/p4-zizzs-* 图片，逐题转写为 work/p4-src/<paperId>.paper；
//   2) node work/p4-build.mjs <paperId> 生成 content/papers/<paperId>/paper.json + qNN.json；
//   3) node work/p4-validate.mjs <paperId> 校验 KaTeX，node scripts/check-content.mjs 全库校验。

import { mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';

const ROOT = process.cwd();
const args = new Set(process.argv.slice(2));
const LIST_ONLY = args.has('--list');
const TEXT_ONLY = args.has('--text');

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';

/** 需要的 deekur PDF：仓库 → [{ year, match }] */
const DEEKUR_TARGETS = [
  { repo: 'deekur/gaokaomath', year: 2025, match: /2025.*全国\s*2.*\.pdf$/i },
  { repo: 'deekur/gaokaomath', year: 2026, match: /2026.*全国\s*2.*\.pdf$/i },
  { repo: 'deekur/gaokaophysics', year: 2025, match: /2025.*重庆.*\.pdf$/i },
  { repo: 'deekur/gaokaophysics', year: 2026, match: /2026.*重庆.*\.pdf$/i },
];

/** zizzs 公开试题图片页：pageId → 输出目录 + 图片文件名过滤 */
const ZIZZS_PAGES = [
  { pageId: 201571, slug: 'p4-zizzs-2025pol', match: /政治/ },
  { pageId: 224820, slug: 'p4-zizzs-2026pol', match: /政治/ },
  { pageId: 204966, slug: 'p4-zizzs-2025chem', match: /化学/ },
];

async function get(url, headers = {}) {
  const res = await fetch(url, { headers: { 'user-agent': UA, ...headers } });
  if (!res.ok) throw new Error(`GET ${url} → HTTP ${res.status}`);
  return res;
}

function encodePath(path) {
  return path.split('/').map(encodeURIComponent).join('/');
}

async function fetchDeekur() {
  const byRepo = new Map();
  for (const target of DEEKUR_TARGETS) {
    if (!byRepo.has(target.repo)) byRepo.set(target.repo, []);
    byRepo.get(target.repo).push(target);
  }
  for (const [repo, targets] of byRepo) {
    const treeUrl = `https://api.github.com/repos/${repo}/git/trees/HEAD?recursive=1`;
    const tree = await (await get(treeUrl, { accept: 'application/vnd.github+json' })).json();
    if (!Array.isArray(tree.tree)) throw new Error(`无法读取 ${repo} 的文件树`);
    for (const target of targets) {
      const hit = tree.tree.find((item) => item.type === 'blob' && target.match.test(item.path));
      if (!hit) {
        console.log(`[deekur] 未找到 ${repo} 的 ${target.year} 目标 PDF`);
        continue;
      }
      console.log(`[deekur] ${repo} → ${hit.path}`);
      if (LIST_ONLY) continue;
      const out = join(ROOT, 'work', 'gaokao-pdfs', repo.split('/')[1], '普通高考', String(target.year), hit.path.split('/').pop());
      mkdirSync(join(out, '..'), { recursive: true });
      if (existsSync(out)) {
        console.log(`  已存在，跳过：${out}`);
        continue;
      }
      const rawUrl = `https://raw.githubusercontent.com/${repo}/HEAD/${encodePath(hit.path)}`;
      const buf = Buffer.from(await (await get(rawUrl)).arrayBuffer());
      writeFileSync(out, buf);
      console.log(`  已下载 ${buf.length} 字节 → ${out}`);
    }
  }
}

async function fetchZizzs() {
  for (const page of ZIZZS_PAGES) {
    const pageUrl = `https://www.zizzs.com/gk/shitiku/${page.pageId}.html`;
    console.log(`[zizzs] ${pageUrl}`);
    if (LIST_ONLY) continue;
    const html = await (await get(pageUrl, { referer: 'https://www.zizzs.com/' })).text();
    const htmlPath = join(ROOT, 'work', `p4-zizzs-${page.pageId}.html`);
    writeFileSync(htmlPath, html);
    const urls = [];
    for (const m of html.matchAll(/cdn\.zizzs\.com\/zixunzhan\/[^"'\\\s<>]+?\.(?:png|jpg|jpeg)/g)) {
      let raw = m[0].replace(/&amp;/g, '&');
      if (!page.match.test(raw)) continue;
      if (!raw.startsWith('http')) raw = 'https://' + raw;
      if (!urls.includes(raw)) urls.push(raw);
    }
    const tailNumber = (u) => {
      const m = decodeURIComponent(u.split('/').pop()).match(/_(\d+)(?:\.\w+)?$/);
      return m ? Number(m[1]) : 0;
    };
    urls.sort((a, b) => tailNumber(a) - tailNumber(b));
    console.log(`  命中图片 ${urls.length} 张`);
    const outDir = join(ROOT, 'work', page.slug);
    mkdirSync(outDir, { recursive: true });
    let index = 0;
    for (const url of urls) {
      index += 1;
      const out = join(outDir, `page${String(index).padStart(2, '0')}.png`);
      try {
        const buf = Buffer.from(await (await get(encodeURI(url), { referer: 'https://www.zizzs.com/' })).arrayBuffer());
        writeFileSync(out, buf);
        console.log(`  ${out} (${buf.length} 字节)`);
      } catch (error) {
        console.log(`  下载失败 ${url}：${error.message}`);
      }
    }
  }
}

function extractText() {
  const script = join(ROOT, 'work', 'p4-extract.py');
  if (!existsSync(script)) {
    console.log('[text] 缺少 work/p4-extract.py，跳过 pypdf 抽取');
    return;
  }
  const result = spawnSync('python', [script], { cwd: ROOT, stdio: 'inherit' });
  if (result.error) console.log(`[text] 未找到 python（${result.error.message}），请手动运行 work/p4-extract.py`);
  else if (result.status !== 0) console.log(`[text] work/p4-extract.py 退出码 ${result.status}`);
}

if (TEXT_ONLY) {
  extractText();
} else {
  await fetchDeekur();
  await fetchZizzs();
  if (!LIST_ONLY) extractText();
  console.log('\n完成。下一步：人工逐题转写 → work/p4-src/<paperId>.paper → node work/p4-build.mjs <paperId> → node scripts/check-content.mjs');
}
