#!/usr/bin/env node
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SUBJECTS = { math: '数学', physics: '物理', chemistry: '化学', politics: '政治' };
const DEFAULT_KP = { math: 'math-set', physics: 'phy-kinematics', chemistry: 'chem-basic', politics: 'pol-m1' };
const UA = 'Mozilla/5.0 (compatible; ZhixingPaperFetcher/1.0)';

export function decodeHtml(bytes, contentType = '') {
  const charset = /charset\s*=\s*["']?([^;"'\s]+)/i.exec(contentType)?.[1] || 'gb18030';
  try { return new TextDecoder(charset).decode(bytes); } catch { return new TextDecoder('gb18030').decode(bytes); }
}
export function extractImages(html, baseUrl) {
  const out = [];
  const imgTag = /<img\b[^>]*>/gi;
  for (const match of html.matchAll(imgTag)) {
    const tag = match[0];
    const attrs = [...tag.matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g)];
    const get = (name) => attrs.find(a => a[1].toLowerCase() === name)?.slice(2).find(Boolean);
    const raw = get('data-original') || get('data-src') || get('src');
    if (!raw || /^(data:|javascript:)/i.test(raw)) continue;
    try { const url = new URL(raw.replaceAll('&amp;', '&'), baseUrl); if (/\.(?:png|jpe?g|webp|gif)(?:$|\?)/i.test(url.href) || /uploadfile\/tiku/i.test(url.href)) out.push(url.href); } catch {}
  }
  return [...new Set(out)];
}
export function extractArticleLinks(html, baseUrl) {
  const urls = [];
  for (const m of html.matchAll(/<a\b[^>]*href\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s>]+))[^>]*>/gi)) {
    const raw = (m[1] || m[2] || m[3] || '').replaceAll('&amp;', '&');
    try { const u = new URL(raw, baseUrl); if (/\.html?(?:\?|$)/i.test(u.href) && /51test\.net$/i.test(u.hostname)) urls.push(u.href); } catch {}
  }
  return [...new Set(urls)];
}
async function fetchText(url) {
  const r = await fetch(url, { headers: { 'user-agent': UA }, redirect: 'follow' });
  if (!r.ok) throw new Error(`HTTP ${r.status} ${url}`);
  const buf = Buffer.from(await r.arrayBuffer());
  return decodeHtml(buf, r.headers.get('content-type') || '');
}
const esc = s => s.replaceAll('&amp;', '&').replaceAll('&quot;', '"').replaceAll('&#39;', "'").replaceAll('&lt;', '<').replaceAll('&gt;', '>');
function stripHtml(html) { return esc(html.replace(/<script\b[\s\S]*?<\/script>|<style\b[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')).trim(); }
export async function fetchPaper({ url, id, subject, year, region }) {
  if (!SUBJECTS[subject]) throw new Error(`Unsupported subject: ${subject}`);
  const urls = new Set([url]);
  let html = await fetchText(url);
  for (const p of extractArticleLinks(html, url)) if (new RegExp(`${path.basename(url).replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\.html?$/, '')}_\\d+\\.html?`, 'i').test(new URL(p).pathname)) urls.add(p);
  const pages = [];
  for (const pageUrl of urls) {
    const body = pageUrl === url ? html : await fetchText(pageUrl);
    for (const img of extractImages(body, pageUrl)) pages.push({ pageUrl, img });
  }
  if (!pages.length) throw new Error(`No paper images found at ${url}`);
  const bankDir = path.join(ROOT, 'paper-bank', 'papers', id);
  await fs.mkdir(bankDir, { recursive: true });
  const localPages = [];
  for (const [i, item] of pages.entries()) {
    const ext = /\.(png|jpe?g|webp)(?:[?#]|$)/i.exec(new URL(item.img).pathname)?.[1]?.replace('jpeg', 'jpg') || 'jpg';
    const name = `page-${String(i + 1).padStart(2, '0')}.${ext}`;
    const r = await fetch(item.img, { headers: { 'user-agent': UA, referer: item.pageUrl } });
    if (!r.ok) throw new Error(`Image HTTP ${r.status}: ${item.img}`);
    const bytes = Buffer.from(await r.arrayBuffer());
    if (!bytes.length || !(bytes[0] === 0xff && bytes[1] === 0xd8 || bytes.subarray(0, 8).toString('hex') === '89504e470d0a1a0a' || bytes.toString('ascii',0,4) === 'RIFF')) throw new Error(`Invalid/empty image: ${item.img}`);
    await fs.writeFile(path.join(bankDir, name), bytes);
    localPages.push({ name, url: item.img });
  }
  const defaultKp = DEFAULT_KP[subject];
  if (!defaultKp) throw new Error(`No default knowledge point for subject: ${subject}`);
  const pageScore = Math.floor(150 / localPages.length);
  const questions = localPages.map((p, i) => ({ id: `${id}-q${String(i + 1).padStart(2, '0')}`, paperId: id, number: i + 1, section: 'paper', type: 'unknown', score: i === localPages.length - 1 ? 150 - pageScore * (localPages.length - 1) : pageScore, difficulty: 3, stemImage: `papers/${id}/${p.name}`, analysisImage: '', answerImage: '', answer: null, answerKind: 'missing', sourcePage: String(i + 1), analysisPage: '', reviewStatus: 'needs-review', tags: ['来源抓取待人工核验'], kpIds: [defaultKp] }));
  const dest = path.join(ROOT, 'content', 'papers', id);
  await fs.mkdir(dest, { recursive: true });
  for (const q of questions) await fs.writeFile(path.join(dest, `q${String(q.number).padStart(2, '0')}.json`), JSON.stringify(q, null, 2) + '\n');
  const paper = { id, title: `${region}${year}年普通高等学校招生考试${SUBJECTS[subject]}`, shortTitle: `${year} ${region}${SUBJECTS[subject]}`, subjectId: subject, subjectName: SUBJECTS[subject], region, year: Number(year), score: 150, durationMinutes: 120, assetBase: `papers/${id}`, source: { publisher: '51test.net', type: '公开真题图片', note: `来源：${url}；抓取时间：${new Date().toISOString()}；共抓取${localPages.length}张图片，请人工核验分页与题目切分。` }, sections: [{ id: 'paper', title: '试卷图片', hint: `共抓取 ${localPages.length} 张图片，题目骨架需人工核对。`, score: questions.reduce((sum, q) => sum + q.score, 0), questionIds: questions.map(q => q.id) }], questionIds: questions.map(q => q.id), reviewStatus: 'needs-review', notes: ['自动抓取的页面/题目图片骨架，题目边界与答案需人工复核。'] };
  await fs.writeFile(path.join(dest, 'paper.json'), JSON.stringify(paper, null, 2) + '\n');
  return { paper, pages: localPages };
}
async function main(argv) {
  const args = Object.fromEntries(argv.slice(2).reduce((a, x, i, arr) => x.startsWith('--') ? (a.push([x.slice(2), arr[i+1]]), a) : a, []));
  if (args.list) {
    const html = await fetchText(args.list);
    const links = extractArticleLinks(html, args.list);
    const records = [];
    for (const a of html.matchAll(/<a\b[^>]*href\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s>]+))[^>]*>([\s\S]*?)<\/a>/gi)) {
      const raw = a[1] || a[2] || a[3] || '';
      let u; try { u = new URL(raw.replaceAll('&amp;', '&'), args.list); } catch { continue; }
      if (!links.includes(u.href)) continue;
      const title = stripHtml(a[4]);
      if (/202[456]/.test(u.href + title) && /数学|物理|化学|政治|shiti|gaokao/i.test(u.href + title)) records.push({ url: u.href, title });
    }
    console.log(JSON.stringify(records, null, 2));
    return;
  }
  if (!args.url || !args.id || !args.subject || !args.year || !args.region) throw new Error('Usage: --url URL --id ID --subject math|physics|chemistry|politics --year YYYY --region REGION');
  const result = await fetchPaper({ url: args.url, id: args.id, subject: args.subject, year: args.year, region: args.region });
  console.log(JSON.stringify({ id: result.paper.id, pages: result.pages.length, paperPath: `content/papers/${args.id}/paper.json`, assetPath: `paper-bank/papers/${args.id}` }, null, 2));
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main(process.argv).catch(e => { console.error(e.message); process.exitCode = 1; });
