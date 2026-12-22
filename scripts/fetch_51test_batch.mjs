#!/usr/bin/env node
/**
 * P9-A: batch import 51test.net 2025/2026 physics/chemistry/politics/math whole-page image papers.
 *
 * Usage:
 *   node scripts/fetch_51test_batch.mjs --dry-run --limit 10 --only 2026 --subjects physics,chemistry,politics,math --out work/p9-batch-summary.json
 *   node scripts/fetch_51test_batch.mjs --ids 11300407,11300226 --out work/p9-batch-summary.json
 *
 * Every HTTP request is spaced by a random 400-800 ms. Failed requests get two retries.
 * The total downloaded payload is capped at 150 MB. Existing paper ids (t51-* or other) are never overwritten.
 */
import fs from 'node:fs/promises';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { decodeHtml, extractImages, extractArticleLinks } from './fetch_51test_papers.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const INDEX_URL = 'https://www.51test.net/gaokao/gkst/';
const UA = 'Mozilla/5.0 (compatible; ZhixingPaperFetcher/1.0)';
export const MAX_DOWNLOAD_BYTES = 150 * 1024 * 1024;
export const SUBJECT_IDS = ['physics', 'chemistry', 'politics', 'math'];
export const SUBJECT_NAMES = { physics: '物理', chemistry: '化学', politics: '政治', math: '数学' };
export const SUBJECT_BY_NAME = { 物理: 'physics', 化学: 'chemistry', 政治: 'politics', 思想政治: 'politics', 数学: 'math' };
export const DEFAULT_KP = { math: 'math-set', physics: 'phy-kinematics', chemistry: 'chem-basic', politics: 'pol-m1' };
export const PROVINCE_CODES = {
  北京: 'bj', 上海: 'sh', 天津: 'tj', 江苏: 'js', 河北: 'he', 广东: 'gd', 湖南: 'hn', 安徽: 'ah',
  河南: 'ha', 辽宁: 'ln', 吉林: 'jl', 黑龙江: 'hlj', 甘肃: 'gs', 云南: 'yn', 四川: 'sc', 内蒙古: 'nmg',
  山西: 'sx', 陕西: 'shx', 青海: 'qh', 宁夏: 'nx',
};
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const stripTags = (value) => String(value ?? '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();

/** Parse the gkst index page into [{prov, subj, ids}]. Handles quoted and unquoted hrefs. */
export function parseIndexHtml(html) {
  const blocks = String(html).split(/<div\s+class=["']?layout["']?/i).slice(1);
  const out = [];
  for (const block of blocks) {
    const prov = stripTags(/<span\s+class=["']?gsbt["']?[^>]*>([\s\S]*?)<\/span>/i.exec(block)?.[1] ?? '');
    const boxes = block.split(/<table[^>]*class=["'][^"']*tab-box[^"']*["'][^>]*>/i).slice(1);
    for (const box of boxes) {
      const subj = stripTags(/<span\s+class=["']?fl["']?[^>]*>([\s\S]*?)<\/span>/i.exec(box)?.[1] ?? '');
      const ids = [...new Set([...box.matchAll(/\/show\/(\d+)\.html/g)].map((m) => m[1]))];
      if (ids.length) out.push({ prov, subj, ids });
    }
  }
  // The "最新真题跟踪报道" strip is outside the per-province layout blocks.
  // Its anchors carry the full title, so derive province/subject from the text.
  const provinces = Object.keys(PROVINCE_CODES).sort((a, b) => b.length - a.length);
  for (const m of String(html).matchAll(/<a[^>]*href=["']?\/show\/(\d+)\.html[^>]*>([\s\S]*?)<\/a>/gi)) {
    const text = stripTags(m[2]);
    if (!/20\d{2}年/.test(text)) continue;
    const prov = provinces.find((p) => text.includes(`${p}普通`) || text.includes(`${p}高考`));
    const subj = text.includes('思想政治') || text.includes('政治') ? '政治'
      : text.includes('物理') ? '物理'
      : text.includes('化学') ? '化学'
      : text.includes('数学') ? '数学' : '';
    if (prov && subj) out.push({ prov, subj, ids: [m[1]] });
  }
  return out;
}

export function normalizeProvince(prov) {
  return String(prov ?? '').replace(/卷$/, '').trim();
}

export function paperIdFor(region, year, subjectId) {
  const code = PROVINCE_CODES[region];
  if (!code) throw new Error(`No province code for: ${region}`);
  return `t51-${code}-${year}-${subjectId}`;
}

export function parseArticleTitle(title) {
  const text = stripTags(title);
  const year = Number(/(20\d{2})\s*年/.exec(text)?.[1] ?? 0) || null;
  return { title: text, year };
}

export function detectImageKind(buf) {
  if (buf.length >= 8 && buf.subarray(0, 8).toString('hex') === '89504e470d0a1a0a') return 'png';
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'jpg';
  if (buf.length >= 12 && buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') return 'webp';
  return null;
}

export function articlePageUrls(html, articleUrl) {
  const id = /\/show\/(\d+)\.html/i.exec(new URL(articleUrl).pathname)?.[1];
  if (!id) return [articleUrl];
  const extra = extractArticleLinks(html, articleUrl)
    .filter((u) => new RegExp(`/show/${id}_\\d+\\.html?$`, 'i').test(new URL(u).pathname));
  const sorted = [...new Set(extra)].sort((a, b) => {
    const na = Number(/_(\d+)\.html?$/i.exec(a)?.[1] ?? 0);
    const nb = Number(/_(\d+)\.html?$/i.exec(b)?.[1] ?? 0);
    return na - nb;
  });
  return [articleUrl, ...sorted.filter((u) => u !== articleUrl)];
}

export function parseArgs(argv) {
  const args = { dryRun: false, limit: null, only: null, subjects: null, out: null, ids: null, candidates: null, index: INDEX_URL };
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (token === '--dry-run') { args.dryRun = true; continue; }
    if (token === '--help' || token === '-h') { args.help = true; continue; }
    if (!token.startsWith('--')) throw new Error(`Unexpected argument: ${token}`);
    const key = token.slice(2).replace(/-([a-z])/g, (_, c) => c.toUpperCase());
    const value = argv[++i];
    if (value === undefined || value.startsWith('--')) throw new Error(`Missing value for ${token}`);
    if (key === 'limit') args.limit = Number(value);
    else args[key] = value;
  }
  if (args.limit !== null && (!Number.isInteger(args.limit) || args.limit < 1)) throw new Error('--limit must be a positive integer');
  if (args.subjects) {
    const list = String(args.subjects).split(',').map((s) => s.trim()).filter(Boolean);
    args.subjects = list.map((s) => SUBJECT_BY_NAME[s] ?? s);
    for (const s of args.subjects) if (!SUBJECT_IDS.includes(s)) throw new Error(`Unknown subject: ${s}`);
  }
  if (args.only) args.only = String(args.only).split(',').map((s) => Number(s.trim()));
  if (args.ids) args.ids = String(args.ids).split(',').map((s) => s.trim()).filter(Boolean);
  return args;
}

let lastRequestAt = 0;
let requestsMade = 0;
let bytesDownloaded = 0;

async function politeFetchBuffer(url, { referer } = {}) {
  for (let attempt = 0; attempt <= 2; attempt++) {
    if (lastRequestAt) {
      const gap = 400 + Math.floor(Math.random() * 401);
      const wait = lastRequestAt + gap - Date.now();
      if (wait > 0) await sleep(wait);
    }
    lastRequestAt = Date.now();
    requestsMade += 1;
    try {
      const res = await fetch(url, {
        headers: { 'user-agent': UA, ...(referer ? { referer } : {}) },
        redirect: 'follow',
        signal: AbortSignal.timeout(30000),
      });
      if (!res.ok) {
        const err = new Error(`HTTP ${res.status} ${url}`);
        err.status = res.status;
        if (res.status < 500 && res.status !== 429) err.noRetry = true;
        throw err;
      }
      const buf = Buffer.from(await res.arrayBuffer());
      bytesDownloaded += buf.length;
      if (bytesDownloaded > MAX_DOWNLOAD_BYTES) throw new Error(`Download budget exceeded (${bytesDownloaded} > ${MAX_DOWNLOAD_BYTES})`);
      return { buf, contentType: res.headers.get('content-type') || '' };
    } catch (err) {
      if (attempt === 2 || err.noRetry) throw err;
      await sleep(600 + attempt * 400);
    }
  }
  throw new Error(`Unreachable ${url}`);
}

function existingPaperInfo() {
  const dir = path.join(ROOT, 'content', 'papers');
  const sourceIds = new Set();
  const keys = new Set();
  const ids = new Set();
  if (!existsSync(dir)) return { sourceIds, keys, ids };
  for (const name of readdirSync(dir, { withFileTypes: true })) {
    if (!name.isDirectory()) continue;
    ids.add(name.name);
    const file = path.join(dir, name.name, 'paper.json');
    if (!existsSync(file)) continue;
    try {
      const paper = JSON.parse(readFileSync(file, 'utf8'));
      const hay = JSON.stringify(paper.source ?? '');
      for (const m of hay.matchAll(/show\/(\d+)\.html/g)) sourceIds.add(m[1]);
      keys.add(`${paper.subjectId}|${paper.year}|${paper.region}|${paper.examTier}`);
    } catch {}
  }
  return { sourceIds, keys, ids };
}

function loadCandidateMeta(file) {
  const map = new Map();
  if (!file || !existsSync(file)) return map;
  try {
    const data = JSON.parse(readFileSync(file, 'utf8'));
    for (const row of data) map.set(String(row.id), row);
  } catch {}
  return map;
}

function chooseRoundRobin(candidates, limit) {
  if (!limit || candidates.length <= limit) return candidates;
  const groups = SUBJECT_IDS.map((subject) => candidates.filter((c) => c.subjectId === subject));
  for (const group of groups) group.sort((a, b) => (b.year ?? 0) - (a.year ?? 0) || a.region.localeCompare(b.region) || a.sourceId.localeCompare(b.sourceId));
  const out = [];
  let added = true;
  while (out.length < limit && added) {
    added = false;
    for (const group of groups) {
      if (group.length && out.length < limit) { out.push(group.shift()); added = true; }
    }
  }
  return out;
}

function buildPaperJson({ id, title, subjectId, region, year, pageCount, url, images }) {
  const subjectName = SUBJECT_NAMES[subjectId];
  const questionIds = images.map((_, i) => `${id}-q${String(i + 1).padStart(2, '0')}`);
  const questions = images.map((img, i) => ({
    id: questionIds[i], paperId: id, number: i + 1, section: 'paper', type: 'unknown',
    score: i === images.length - 1 ? 150 - Math.floor(150 / images.length) * (images.length - 1) : Math.floor(150 / images.length),
    difficulty: 3, stemImage: `papers/${id}/${img.name}`, analysisImage: '', answerImage: '', answer: null,
    answerKind: 'missing', sourcePage: String(i + 1), analysisPage: '', reviewStatus: 'needs-review',
    tags: ['待人工核验', '图片题干'], kpIds: [DEFAULT_KP[subjectId]], tier: 'standard',
  }));
  const paper = {
    id, title: `${region}${year}年普通高等学校招生考试${subjectName}`, shortTitle: `${year} ${region}${subjectName}`,
    subjectId, subjectName, region, year: Number(year), score: 150, durationMinutes: 120,
    assetBase: `papers/${id}`,
    source: { publisher: '51test.net', type: '公开真题图片', note: `来源：${url}；抓取时间：${new Date().toISOString()}；共抓取${pageCount}张图片，请人工核验分页与题目切分。` },
    sections: [{ id: 'paper', title: '试卷图片', hint: `共抓取 ${pageCount} 张图片，题目骨架需人工核对。`, score: 150, questionIds }],
    questionIds, reviewStatus: 'needs-review', notes: ['自动抓取的页面/题目图片骨架，题目边界与答案需人工复核。'],
    examTier: 'gaokao-provincial',
    paperTags: ['高考', '真题', subjectName, region, String(year), `${region}卷`],
  };
  return { paper, questions };
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    console.log('Usage: node scripts/fetch_51test_batch.mjs [--dry-run] [--limit N] [--only 2026] [--subjects physics,chemistry,politics,math] [--ids id1,id2] [--candidates file.json] [--out file.json]');
    return;
  }
  const { buf: indexBuf, contentType: indexType } = await politeFetchBuffer(args.index);
  const indexHtml = decodeHtml(indexBuf, indexType);
  const records = parseIndexHtml(indexHtml);
  if (!records.length) throw new Error('51test index: no layout records parsed');
  const requestedSubjects = new Set(args.subjects ?? SUBJECT_IDS);
  const bySource = new Map();
  for (const rec of records) {
    const subjectId = SUBJECT_BY_NAME[rec.subj];
    if (!subjectId || !requestedSubjects.has(subjectId)) continue;
    for (const sourceId of rec.ids) {
      if (!bySource.has(sourceId)) bySource.set(sourceId, { sourceId, province: normalizeProvince(rec.prov), subjectId, subjectName: SUBJECT_NAMES[subjectId], url: `https://www.51test.net/show/${sourceId}.html` });
    }
  }
  const existing = existingPaperInfo();
  const probeMeta = loadCandidateMeta(args.candidates);
  const candidates = [];
  const skipped = [];
  for (const c of bySource.values()) {
    const probe = probeMeta.get(c.sourceId);
    c.title = probe?.title ? String(probe.title) : '';
    c.year = probe?.title ? parseArticleTitle(probe.title).year : null;
    c.probeImgCount = typeof probe?.imgCount === 'number' ? probe.imgCount : null;
    if (existing.sourceIds.has(c.sourceId) || (PROVINCE_CODES[c.province] && c.year && existing.ids.has(paperIdFor(c.province, c.year, c.subjectId)))) {
      skipped.push({ sourceId: c.sourceId, province: c.province, subject: c.subjectName, reason: 'already-exists' });
      continue;
    }
    if (!PROVINCE_CODES[c.province]) {
      skipped.push({ sourceId: c.sourceId, province: c.province, subject: c.subjectName, reason: 'unsupported-region' });
      continue;
    }
    if (args.ids && !args.ids.includes(c.sourceId)) { skipped.push({ sourceId: c.sourceId, province: c.province, subject: c.subjectName, reason: 'not-selected' }); continue; }
    if (c.probeImgCount === 0) { skipped.push({ sourceId: c.sourceId, province: c.province, subject: c.subjectName, reason: 'no-images' }); continue; }
    candidates.push(c);
  }
  if (args.ids) {
    for (const id of args.ids) if (!bySource.has(id)) skipped.push({ sourceId: id, province: '', subject: '', reason: 'id-not-in-index' });
  }
  // Resolve missing metadata (year/title) from each article page.
  for (const c of candidates) {
    if (!c.year) {
      try {
        const { buf, contentType } = await politeFetchBuffer(c.url);
        const html = decodeHtml(buf, contentType);
        const title = stripTags(/<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1] ?? '');
        c.title = title; c.year = parseArticleTitle(title).year; c.html = html;
        if (!c.year) throw new Error('title has no year');
      } catch (e) { c.metaError = e.message; }
    }
  }
  let pool = candidates.filter((c) => c.year && !c.metaError);
  for (const c of candidates.filter((c) => c.metaError)) skipped.push({ sourceId: c.sourceId, province: c.province, subject: c.subjectName, reason: `metadata-failed: ${c.metaError}` });
  if (args.only) pool = pool.filter((c) => args.only.includes(c.year));
  const beforeLimit = new Set(pool.map((c) => c.sourceId));
  pool = chooseRoundRobin(pool, args.limit);
  const chosen = new Set(pool.map((c) => c.sourceId));
  for (const c of candidates.filter((c) => !c.metaError && c.year && !chosen.has(c.sourceId) && (!args.only || args.only.includes(c.year)))) {
    if (beforeLimit.has(c.sourceId)) skipped.push({ sourceId: c.sourceId, province: c.province, subject: c.subjectName, reason: 'over-limit' });
    else skipped.push({ sourceId: c.sourceId, province: c.province, subject: c.subjectName, reason: 'year-filtered' });
  }

  const summary = {
    generatedAt: new Date().toISOString(), indexUrl: args.index, dryRun: args.dryRun,
    args: { limit: args.limit, only: args.only, subjects: args.subjects ?? SUBJECT_IDS, ids: args.ids ?? null },
    totals: { indexRecords: records.length, indexedCandidates: bySource.size, chosen: pool.length, fetched: 0, failed: 0, skipped: skipped.length, imageFiles: 0, imageBytes: 0, requestsMade: 0, bytesDownloaded: 0 },
    papers: [], skipped, errors: [],
  };
  if (!args.dryRun) {
    for (const c of pool) {
      const id = paperIdFor(c.province, c.year, c.subjectId);
      try {
        if (existing.ids.has(id) || existing.keys.has(`${c.subjectId}|${c.year}|${c.province}|gaokao-provincial`)) { skipped.push({ sourceId: c.sourceId, province: c.province, subject: c.subjectName, reason: 'already-exists' }); continue; }
        let html = c.html;
        if (!html) { const got = await politeFetchBuffer(c.url); html = decodeHtml(got.buf, got.contentType); }
        const pageUrls = articlePageUrls(html, c.url);
        const pageHtmls = [html];
        for (const pageUrl of pageUrls.slice(1)) { const got = await politeFetchBuffer(pageUrl); pageHtmls.push(decodeHtml(got.buf, got.contentType)); }
        const imgUrls = [];
        for (let i = 0; i < pageUrls.length; i++) {
          for (const u of extractImages(pageHtmls[i], pageUrls[i])) if (/uploadfile\/tiku/i.test(u)) imgUrls.push(u);
        }
        const images = [...new Set(imgUrls)];
        if (!images.length) throw new Error('no article images found');
        const buffers = [];
        for (const imgUrl of images) {
          const got = await politeFetchBuffer(imgUrl, { referer: c.url });
          const kind = detectImageKind(got.buf);
          if (!kind) throw new Error(`invalid image magic: ${imgUrl}`);
          buffers.push({ buf: got.buf, kind });
        }
        const names = buffers.map((b, i) => `page-${String(i + 1).padStart(2, '0')}.${b.kind}`);
        const imageBytes = buffers.reduce((n, b) => n + b.buf.length, 0);
        const { paper, questions } = buildPaperJson({ id, title: c.title, subjectId: c.subjectId, region: c.province, year: c.year, pageCount: names.length, url: c.url, images: names.map((name) => ({ name })) });
        const contentDir = path.join(ROOT, 'content', 'papers', id);
        const bankDir = path.join(ROOT, 'paper-bank', 'papers', id);
        await fs.mkdir(contentDir, { recursive: true });
        await fs.mkdir(bankDir, { recursive: true });
        for (let i = 0; i < buffers.length; i++) await fs.writeFile(path.join(bankDir, names[i]), buffers[i].buf);
        for (const q of questions) await fs.writeFile(path.join(contentDir, `q${String(q.number).padStart(2, '0')}.json`), JSON.stringify(q, null, 2) + '\n');
        await fs.writeFile(path.join(contentDir, 'paper.json'), JSON.stringify(paper, null, 2) + '\n');
        summary.papers.push({ id, sourceId: c.sourceId, title: c.title, subjectId: c.subjectId, subjectName: c.subjectName, region: c.province, year: c.year, pageCount: names.length, imageCount: names.length, imageBytes, bytes: imageBytes, images: names.map((name, i) => ({ name, bytes: buffers[i].buf.length })) });
        summary.totals.fetched += 1; summary.totals.imageFiles += names.length; summary.totals.imageBytes += imageBytes;
      } catch (e) {
        summary.totals.failed += 1;
        summary.errors.push({ sourceId: c.sourceId, id, error: e.message });
        console.error(`[FAIL] ${id}: ${e.message}`);
      }
    }
  } else {
    for (const c of pool) summary.papers.push({ id: paperIdFor(c.province, c.year, c.subjectId), sourceId: c.sourceId, title: c.title, subjectId: c.subjectId, subjectName: c.subjectName, region: c.province, year: c.year, pageCount: c.probeImgCount ?? null, status: 'dry-run' });
  }
  summary.totals.requestsMade = requestsMade;
  summary.totals.bytesDownloaded = bytesDownloaded;
  summary.totals.skipped = skipped.length;
  if (args.out) {
    const outPath = path.resolve(process.cwd(), args.out);
    await fs.mkdir(path.dirname(outPath), { recursive: true });
    await fs.writeFile(outPath, JSON.stringify(summary, null, 2) + '\n');
  }
  console.log(JSON.stringify(summary, null, 2));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((e) => { console.error(e.stack || e.message); process.exitCode = 1; });
}
