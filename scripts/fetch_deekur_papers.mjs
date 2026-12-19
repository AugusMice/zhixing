#!/usr/bin/env node
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const REPOS = ['gaokaomath', 'gaokaophysics'];
const API = 'https://api.github.com/repos/deekur';
const UA = 'ZhixingPaperFetcher/1.0';
const GITHUB_TOKEN = process.env.GITHUB_TOKEN || '';
const headers = { 'user-agent': UA, accept: 'application/vnd.github+json', ...(GITHUB_TOKEN ? { authorization: `Bearer ${GITHUB_TOKEN}` } : {}) };
export async function listRepoFiles(repo) {
  const metaResponse = await fetch(`${API}/${repo}`, { headers });
  let branch = 'main';
  if (metaResponse.ok) {
    const meta = await metaResponse.json();
    branch = meta.default_branch || branch;
    const r = await fetch(`${API}/${repo}/git/trees/${encodeURIComponent(branch)}?recursive=1`, { headers });
    if (r.ok) {
      const data = await r.json();
      return (data.tree || []).filter(x => x.type === 'blob').map(x => ({ repo, path: x.path, size: x.size, sha: x.sha, url: `https://raw.githubusercontent.com/deekur/${repo}/${branch}/${x.path.split('/').map(encodeURIComponent).join('/')}` }));
    }
    if (r.status !== 403 && r.status !== 429) throw new Error(`GitHub API ${r.status} for ${repo}`);
  } else if (metaResponse.status !== 403 && metaResponse.status !== 429) throw new Error(`GitHub API ${metaResponse.status} for ${repo}`);
  // GitHub HTML tree is an unauthenticated fallback when the API rate limit is exhausted.
  const unique = new Set();
  const visited = new Set();
  const walk = async (prefix = '', depth = 0) => {
    if (depth > 4 || visited.has(prefix)) return;
    visited.add(prefix);
    const suffix = prefix ? `/${prefix.split('/').map(encodeURIComponent).join('/')}` : '';
    const page = await fetch(`https://github.com/deekur/${repo}/tree/${branch}${suffix}`, { headers: { 'user-agent': UA } });
    if (!page.ok) return;
    const html = await page.text();
    const items = [...html.matchAll(/"name":"((?:\\\\.|[^"])*)","path":"((?:\\\\.|[^"])*)","contentType":"(file|directory)"/g)]
      .map(m => ({ name: JSON.parse(`"${m[1]}"`), path: JSON.parse(`"${m[2]}"`), type: m[3] }));
    for (const item of items) {
      const full = prefix ? `${prefix}/${item.name}` : item.name;
      if (item.type === 'file' && /\.(?:pdf|tex)$/i.test(item.name)) unique.add(full);
      else if (item.type === 'directory') await walk(full, depth + 1);
    }
  };
  await walk();
  if (!unique.size) throw new Error(`No PDF/TeX paths parsed from repository ${repo}`);
  return [...unique].map(p => ({ repo, path: p, url: `https://raw.githubusercontent.com/deekur/${repo}/${branch}/${p.split('/').map(encodeURIComponent).join('/')}` }));
}
export function filterFiles(files, { years = [2025, 2026], keywords = [] } = {}) {
  const kw = keywords.map(x => x.toLocaleLowerCase());
  return files.filter(f => years.some(y => f.path.includes(String(y))) && /\.(pdf|tex)$/i.test(f.path) && (!kw.length || kw.some(k => f.path.toLocaleLowerCase().includes(k))));
}
export async function fetchPapers({ years = [2025, 2026], keywords = [], download = false } = {}) {
  const repos = await Promise.all(REPOS.map(async repo => ({ repo, files: await listRepoFiles(repo) })));
  const records = repos.flatMap(x => filterFiles(x.files, { years, keywords }));
  if (download) for (const item of records) {
    // Prefer authenticated Git Blob API: raw.githubusercontent.com may be unavailable
    // in restricted networks, while the API tree already provides each blob SHA.
    const downloadUrl = GITHUB_TOKEN && item.sha
      ? `https://api.github.com/repos/deekur/${item.repo}/git/blobs/${item.sha}`
      : item.url;
    const r = await fetch(downloadUrl, { headers: { ...headers, accept: GITHUB_TOKEN && item.sha ? 'application/vnd.github.raw' : headers.accept } });
    if (!r.ok) throw new Error(`Download HTTP ${r.status}: ${item.url}`);
    const bytes = Buffer.from(await r.arrayBuffer());
    if (!bytes.length) throw new Error(`Empty download: ${item.url}`);
    const dst = path.join(ROOT, 'work', 'gaokao-pdfs', item.repo, item.path);
    await fs.mkdir(path.dirname(dst), { recursive: true });
    await fs.writeFile(dst, bytes);
    item.localPath = path.relative(ROOT, dst).replaceAll('\\', '/');
    item.downloadedBytes = bytes.length;
  }
  const out = { generatedAt: new Date().toISOString(), years, keywords, count: records.length, files: records };
  const outPath = path.join(ROOT, 'work', 'gaokao-pdfs', 'manifest.json');
  await fs.mkdir(path.dirname(outPath), { recursive: true });
  await fs.writeFile(outPath, JSON.stringify(out, null, 2) + '\n');
  return out;
}
async function main(argv) {
  const opts = { years: [2025, 2026], keywords: [], download: false };
  for (let i=2;i<argv.length;i++) { if(argv[i]==='--years') opts.years=argv[++i].split(',').map(Number); else if(argv[i]==='--keywords') opts.keywords=argv[++i].split(',').filter(Boolean); else if(argv[i]==='--download') opts.download=true; }
  const result = await fetchPapers(opts);
  console.log(JSON.stringify({ count: result.count, downloaded: opts.download, manifest: 'work/gaokao-pdfs/manifest.json', files: result.files.map(f=>({repo:f.repo,path:f.path,size:f.size,localPath:f.localPath})) }, null, 2));
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main(process.argv).catch(e => { console.error(e.message); process.exitCode = 1; });
