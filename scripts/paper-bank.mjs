/**
 * 知星私有真题图库（paper-bank）工具与纯函数。
 *
 * 目录约定：<bankRoot>/papers/<paperId>/<file>
 * bankRoot 默认 ./paper-bank，可用 ZHIXING_PAPER_BANK_DIR 覆盖。
 * 本脚本零依赖；status / verify / migrate 均可加 --json。
 */
import { createHash } from 'node:crypto';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  realpathSync,
  rmdirSync,
  statSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const PAPER_BANK_SUBDIR = 'papers';
export const DEFAULT_PAPER_BANK_ROOT = path.join(ROOT_DIR, 'paper-bank');
export const BANK_MEDIA_TYPES = Object.freeze({
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
});
const SAFE_SEGMENT = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;

export function mediaTypeForBankFile(name) {
  return BANK_MEDIA_TYPES[path.extname(String(name)).toLowerCase()] || null;
}

function isDirectory(candidate) {
  try {
    return statSync(candidate).isDirectory();
  } catch {
    return false;
  }
}

function hasDirectPaperDirs(root) {
  try {
    return readdirSync(root, { withFileTypes: true }).some((entry) => {
      if (!entry.isDirectory() || !SAFE_SEGMENT.test(entry.name)) return false;
      try {
        return readdirSync(path.join(root, entry.name), { withFileTypes: true })
          .some((child) => child.isFile() && mediaTypeForBankFile(child.name));
      } catch {
        return false;
      }
    });
  } catch {
    return false;
  }
}

/**
 * Resolve the directory that actually holds `<paperId>/<file>`.
 * Accepts either the bank root (`.../paper-bank`) or the assets root
 * (`.../paper-bank/papers`). An empty bank root defaults to the canonical
 * nested `papers` layout so newly downloaded assets land in the right place.
 */
export function resolveBankAssetsRoot(bankRoot, { create = false } = {}) {
  if (typeof bankRoot !== 'string' || !bankRoot.trim()) {
    throw new TypeError('paper-bank root must be a non-empty path');
  }
  const absolute = path.resolve(bankRoot);
  if (path.basename(absolute).toLowerCase() === PAPER_BANK_SUBDIR) return absolute;
  const nested = path.join(absolute, PAPER_BANK_SUBDIR);
  if (isDirectory(nested)) return nested;
  // Tolerate a fixture that points directly at a papers directory under
  // another name. The real repo uses the nested `papers/` convention.
  if (!create && hasDirectPaperDirs(absolute)) return absolute;
  return nested;
}

/** Path of the persisted manifest JSON for a bank root. */
export function bankManifestPath(bankRoot) {
  const assetsRoot = resolveBankAssetsRoot(bankRoot);
  return path.basename(assetsRoot).toLowerCase() === PAPER_BANK_SUBDIR
    ? path.join(path.dirname(assetsRoot), 'manifest.json')
    : path.join(assetsRoot, 'manifest.json');
}

/**
 * Parse a bank-relative asset path. Returns `{ ok:true, key }` where key is
 * `<paperId>/<relative file>`, or `{ ok:false, status, code }`.
 */
export function parseBankAssetPath(raw) {
  if (typeof raw !== 'string') return { ok: false, status: 400, code: 'invalid_asset_path' };
  let value = raw.trim();
  if (!value || value.length > 512) return { ok: false, status: 400, code: 'invalid_asset_path' };
  if (value.includes('\0')) return { ok: false, status: 400, code: 'invalid_asset_path' };
  if (value.includes('\\')) return { ok: false, status: 403, code: 'forbidden_asset_path' };
  value = value.replace(/^\/+/, '');
  if (value.startsWith(`${PAPER_BANK_SUBDIR}/`)) value = value.slice(PAPER_BANK_SUBDIR.length + 1);
  const segments = value.split('/');
  if (segments.includes('..') || segments.includes('.')) {
    return { ok: false, status: 403, code: 'forbidden_asset_path' };
  }
  if (segments.length < 2 || segments.some((segment) => !SAFE_SEGMENT.test(segment))) {
    return { ok: false, status: 400, code: 'invalid_asset_path' };
  }
  const key = segments.join('/');
  if (!mediaTypeForBankFile(key)) {
    return { ok: false, status: 400, code: 'unsupported_asset_type' };
  }
  return { ok: true, key };
}

function sha256Buffer(buffer) {
  return createHash('sha256').update(buffer).digest('hex');
}

/**
 * Scan the private bank and hash every allowed image.
 * Returns a deterministic, grouped description including per-file sha256.
 */
export function scanBank(bankRoot = DEFAULT_PAPER_BANK_ROOT) {
  const assetsRoot = resolveBankAssetsRoot(bankRoot, { create: true });
  const papers = [];
  let totalFiles = 0;
  let totalBytes = 0;
  let realRoot = null;
  try {
    realRoot = realpathSync(assetsRoot);
  } catch {
    // Missing bank: report an empty scan.
  }
  if (!realRoot) {
    return {
      ok: true,
      root: assetsRoot,
      papers,
      paperCount: 0,
      totalPapers: 0,
      totalFiles: 0,
      totalBytes: 0,
    };
  }

  const collect = (paperId, dir, prefix) => {
    let entries;
    try {
      entries = readdirSync(dir, { withFileTypes: true });
    } catch {
      return [];
    }
    entries.sort((a, b) => a.name.localeCompare(b.name));
    const out = [];
    for (const entry of entries) {
      if (!SAFE_SEGMENT.test(entry.name)) continue;
      if (entry.isDirectory()) {
        out.push(...collect(paperId, path.join(dir, entry.name), prefix ? `${prefix}/${entry.name}` : entry.name));
        continue;
      }
      if (!entry.isFile()) continue;
      const mime = mediaTypeForBankFile(entry.name);
      if (!mime) continue;
      const fullPath = path.join(dir, entry.name);
      try {
        const realFile = realpathSync(fullPath);
        if (realFile !== realRoot && !realFile.startsWith(realRoot + path.sep)) continue;
        if (!statSync(realFile).isFile()) continue;
        const buffer = readFileSync(realFile);
        const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
        const key = `${paperId}/${rel}`;
        out.push({
          path: `${PAPER_BANK_SUBDIR}/${key}`,
          key,
          name: rel,
          bytes: buffer.length,
          sha256: sha256Buffer(buffer),
          mime,
        });
      } catch {
        // A file that vanished during the scan is simply absent.
      }
    }
    return out;
  };

  const paperDirs = readdirSync(realRoot, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && SAFE_SEGMENT.test(entry.name))
    .sort((a, b) => a.name.localeCompare(b.name));
  for (const paperDir of paperDirs) {
    const files = collect(paperDir.name, path.join(realRoot, paperDir.name), '')
      .sort((a, b) => a.path.localeCompare(b.path));
    if (files.length === 0) continue;
    const paperBytes = files.reduce((sum, file) => sum + file.bytes, 0);
    papers.push({ id: paperDir.name, files, totalBytes: paperBytes });
    totalFiles += files.length;
    totalBytes += paperBytes;
  }

  return {
    ok: true,
    root: assetsRoot,
    papers,
    paperCount: papers.length,
    totalPapers: papers.length,
    totalFiles,
    totalBytes,
  };
}

/**
 * Public API/CLI manifest:
 * { ok:true, papers:[{ id, files:[{ path, bytes, sha256 }], totalBytes }], totalBytes }
 */
export function bankManifest(bankRoot = DEFAULT_PAPER_BANK_ROOT) {
  const scan = scanBank(bankRoot);
  return {
    ok: true,
    papers: scan.papers.map((paper) => ({
      id: paper.id,
      files: paper.files.map((file) => ({
        path: file.path,
        bytes: file.bytes,
        sha256: file.sha256,
      })),
      totalBytes: paper.totalBytes,
    })),
    totalBytes: scan.totalBytes,
  };
}

/**
 * Safely resolve one manifest/asset path to an absolute file path inside the
 * bank. Returns null for traversal, unsupported extensions, or missing files.
 */
export function resolveBankFile(bankRoot, rel) {
  const parsed = parseBankAssetPath(rel);
  if (!parsed.ok) return null;
  const assetsRoot = resolveBankAssetsRoot(bankRoot, { create: true });
  let realRoot;
  try {
    realRoot = realpathSync(assetsRoot);
  } catch {
    return null;
  }
  const candidate = path.resolve(assetsRoot, ...parsed.key.split('/'));
  if (!candidate.startsWith(assetsRoot + path.sep)) return null;
  try {
    const realCandidate = realpathSync(candidate);
    if (!realCandidate.startsWith(realRoot + path.sep)) return null;
    if (!statSync(realCandidate).isFile()) return null;
    return realCandidate;
  } catch {
    return null;
  }
}

/** Write <bankRoot>/manifest.json from a fresh scan. */
export function writeBankManifest(bankRoot = DEFAULT_PAPER_BANK_ROOT) {
  const manifest = bankManifest(bankRoot);
  const file = bankManifestPath(bankRoot);
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
  return { file, manifest };
}

function walkRegularFiles(root, prefix = '') {
  const out = [];
  let entries;
  try {
    entries = readdirSync(path.join(root, prefix), { withFileTypes: true });
  } catch {
    return out;
  }
  entries.sort((a, b) => a.name.localeCompare(b.name));
  for (const entry of entries) {
    const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) {
      out.push(...walkRegularFiles(root, rel));
    } else if (entry.isFile()) {
      out.push(rel);
    }
  }
  return out;
}

function removeEmptyDirs(root, { includeRoot = true } = {}) {
  let entries;
  try {
    entries = readdirSync(root, { withFileTypes: true });
  } catch {
    return;
  }
  for (const entry of entries) {
    if (entry.isDirectory()) removeEmptyDirs(path.join(root, entry.name), { includeRoot: true });
  }
  try {
    if (readdirSync(root).length === 0) {
      if (includeRoot || path.resolve(root) !== path.resolve(path.dirname(root))) rmdirSync(root);
    }
  } catch {
    // Not empty (for example contains a conflict) or already gone.
  }
}

/**
 * Idempotent copy migration into the private bank. Never deletes source files
 * unless `prune` is true, and never overwrites a target with different bytes.
 */
export function migrateBank({
  from = path.join(ROOT_DIR, 'public', 'papers'),
  to = path.join(ROOT_DIR, 'paper-bank', 'papers'),
  prune = false,
} = {}) {
  const source = path.resolve(from);
  const target = path.resolve(to);
  if (source === target) throw new Error('source and destination must differ');
  const copied = [];
  const skipped = [];
  const conflicts = [];
  const pruned = [];
  const sourceExists = isDirectory(source);
  if (sourceExists) {
    const files = walkRegularFiles(source);
    for (const rel of files) {
      const segments = rel.split('/');
      if (segments.some((segment) => !SAFE_SEGMENT.test(segment))) {
        conflicts.push({ path: rel, reason: 'unsafe_name' });
        continue;
      }
      const src = path.join(source, ...segments);
      const dst = path.join(target, ...segments);
      if (!dst.startsWith(target + path.sep)) {
        conflicts.push({ path: rel, reason: 'unsafe_name' });
        continue;
      }
      if (existsSync(dst)) {
        try {
          if (statSync(dst).isFile() && readFileSync(src).equals(readFileSync(dst))) {
            skipped.push(rel);
            if (prune) {
              unlinkSync(src);
              pruned.push(rel);
            }
          } else {
            conflicts.push({ path: rel, reason: 'different_content' });
          }
        } catch {
          conflicts.push({ path: rel, reason: 'unreadable' });
        }
        continue;
      }
      mkdirSync(path.dirname(dst), { recursive: true });
      copyFileSync(src, dst);
      copied.push(rel);
      if (prune) {
        unlinkSync(src);
        pruned.push(rel);
      }
    }
    if (prune) {
      // Keep conflict source files in place; only remove empty directories.
      removeEmptyDirs(source, { includeRoot: false });
    }
  }
  const written = writeBankManifest(target);
  const manifest = written.manifest;
  return {
    ok: conflicts.length === 0,
    sourceMissing: !sourceExists,
    from: source,
    to: target,
    copied: copied.length,
    skipped: skipped.length,
    conflicted: conflicts.length,
    pruned: pruned.length,
    copiedFiles: copied,
    skippedFiles: skipped,
    prunedFiles: pruned,
    conflicts,
    manifest: written.file,
    totalFiles: manifest.papers.reduce((sum, paper) => sum + paper.files.length, 0),
    totalBytes: manifest.totalBytes,
  };
}

/** Verify every manifest entry against the bytes currently on disk. */
export function verifyBank(bankRoot = DEFAULT_PAPER_BANK_ROOT) {
  const manifestFile = bankManifestPath(bankRoot);
  const issues = [];
  let manifest;
  try {
    manifest = JSON.parse(readFileSync(manifestFile, 'utf8'));
  } catch (err) {
    const code = err && err.code === 'ENOENT' ? 'manifest_missing' : 'manifest_invalid';
    return {
      ok: false,
      manifest: manifestFile,
      checked: 0,
      expectedFiles: 0,
      issues: [{ path: manifestFile, type: code }],
    };
  }
  if (!manifest || !Array.isArray(manifest.papers)) {
    return {
      ok: false,
      manifest: manifestFile,
      checked: 0,
      expectedFiles: 0,
      issues: [{ path: manifestFile, type: 'manifest_invalid' }],
    };
  }
  let checked = 0;
  let expectedFiles = 0;
  for (const paper of manifest.papers) {
    if (!paper || !Array.isArray(paper.files)) continue;
    for (const file of paper.files) {
      expectedFiles += 1;
      const entryPath = String(file?.path ?? '');
      const fullPath = resolveBankFile(bankRoot, entryPath);
      if (!fullPath) {
        issues.push({ path: entryPath, type: 'missing' });
        continue;
      }
      checked += 1;
      const actual = readFileSync(fullPath);
      const actualBytes = statSync(fullPath).size;
      if (actualBytes !== file.bytes) {
        issues.push({
          path: entryPath,
          type: 'size_mismatch',
          expected: file.bytes,
          actual: actualBytes,
        });
      }
      const actualSha = sha256Buffer(actual);
      if (actualSha !== file.sha256) {
        issues.push({
          path: entryPath,
          type: 'sha256_mismatch',
          expected: file.sha256,
          actual: actualSha,
        });
      }
    }
  }
  return { ok: issues.length === 0, manifest: manifestFile, checked, expectedFiles, issues };
}

function defaultBankRoot() {
  return process.env.ZHIXING_PAPER_BANK_DIR?.trim() || DEFAULT_PAPER_BANK_ROOT;
}

function usage() {
  return [
    '用法: node scripts/paper-bank.mjs <command> [options]',
    '',
    '命令:',
    '  status [--json]                         统计卷数/文件数/总字节/按卷明细',
    '  verify [--json]                         按 manifest 核对大小与 sha256',
    '  migrate [--from <dir>] [--to <dir>] [--prune] [--json]',
    '                                          幂等复制迁移；--prune 才删除源文件',
    '',
    '公共选项:',
    '  --root <dir>   指定私有卷库根目录（默认 $ZHIXING_PAPER_BANK_DIR 或 ./paper-bank）',
    '  -h, --help     显示帮助',
    '',
    '目录约定: <root>/papers/<paperId>/<file>',
  ].join('\n');
}

function parseCliArgs(argv) {
  const opts = {
    command: '',
    json: false,
    prune: false,
    help: false,
    from: undefined,
    to: undefined,
    root: undefined,
  };
  const args = [...argv];
  if (args[0] && !args[0].startsWith('-')) opts.command = args.shift();
  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i];
    if (arg === '--json') opts.json = true;
    else if (arg === '--prune') opts.prune = true;
    else if (arg === '-h' || arg === '--help') opts.help = true;
    else if (arg === '--from' && args[i + 1]) opts.from = args[++i];
    else if (arg.startsWith('--from=')) opts.from = arg.slice(7);
    else if (arg === '--to' && args[i + 1]) opts.to = args[++i];
    else if (arg.startsWith('--to=')) opts.to = arg.slice(5);
    else if (arg === '--root' && args[i + 1]) opts.root = args[++i];
    else if (arg.startsWith('--root=')) opts.root = arg.slice(7);
    else throw new Error(`unknown option: ${arg}`);
  }
  return opts;
}

function formatBytes(bytes) {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MiB`;
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(1)} KiB`;
  return `${bytes} B`;
}

function printStatus(scan) {
  const lines = [
    `私有卷库: ${scan.root}`,
    `卷数: ${scan.paperCount}  文件数: ${scan.totalFiles}  总字节: ${scan.totalBytes} (${formatBytes(scan.totalBytes)})`,
  ];
  for (const paper of scan.papers) {
    lines.push(`  ${paper.id.padEnd(28)} ${String(paper.files.length).padStart(3)} 张  ${formatBytes(paper.totalBytes)}`);
  }
  return lines.join('\n');
}

function printVerify(result) {
  if (result.ok) {
    return `校验通过: ${result.checked}/${result.expectedFiles} 个文件与 manifest 一致\nmanifest: ${result.manifest}`;
  }
  const lines = [`校验失败: ${result.issues.length} 个问题（已核对 ${result.checked} 个文件）`, `manifest: ${result.manifest}`];
  for (const issue of result.issues) {
    const detail = issue.type === 'sha256_mismatch'
      ? ` expected=${issue.expected} actual=${issue.actual}`
      : issue.type === 'size_mismatch'
        ? ` expected=${issue.expected} actual=${issue.actual}`
        : '';
    lines.push(`  [${issue.type}] ${issue.path}${detail}`);
  }
  return lines.join('\n');
}

function printMigrate(result) {
  if (result.sourceMissing) {
    return `迁移源不存在（已是私有化状态）: ${result.from}\n私有卷库: ${result.to}  ${result.totalFiles} 个文件, ${result.totalBytes} bytes`;
  }
  const lines = [
    `迁移${result.ok ? '完成' : '存在冲突'}: copied=${result.copied} skipped=${result.skipped} conflicts=${result.conflicted} pruned=${result.pruned}`,
    `from: ${result.from}`,
    `to:   ${result.to}`,
    `manifest: ${result.manifest}`,
    `私有卷库合计: ${result.totalFiles} 个文件, ${result.totalBytes} bytes`,
  ];
  for (const conflict of result.conflicts) {
    lines.push(`  [conflict:${conflict.reason}] ${conflict.path}`);
  }
  return lines.join('\n');
}

function main(argv) {
  let opts;
  try {
    opts = parseCliArgs(argv);
  } catch (err) {
    process.stderr.write(`[paper-bank] ${err.message}\n\n${usage()}\n`);
    return 2;
  }
  if (opts.help || !opts.command) {
    process.stdout.write(`${usage()}\n`);
    return opts.command || opts.help ? 0 : 2;
  }
  const bankRoot = opts.root ? path.resolve(opts.root) : path.resolve(defaultBankRoot());
  try {
    if (opts.command === 'status') {
      const scan = scanBank(bankRoot);
      process.stdout.write(`${opts.json ? JSON.stringify(scan, null, 2) : printStatus(scan)}\n`);
      return 0;
    }
    if (opts.command === 'verify') {
      const result = verifyBank(bankRoot);
      process.stdout.write(`${opts.json ? JSON.stringify(result, null, 2) : printVerify(result)}\n`);
      return result.ok ? 0 : 1;
    }
    if (opts.command === 'migrate') {
      const from = opts.from ? path.resolve(opts.from) : undefined;
      const to = opts.to ? path.resolve(opts.to) : opts.root ? path.join(bankRoot, 'papers') : undefined;
      const result = migrateBank({
        ...(from ? { from } : {}),
        ...(to ? { to } : {}),
        prune: opts.prune,
      });
      process.stdout.write(`${opts.json ? JSON.stringify(result, null, 2) : printMigrate(result)}\n`);
      return result.ok ? 0 : 1;
    }
    process.stderr.write(`[paper-bank] unknown command: ${opts.command}\n\n${usage()}\n`);
    return 2;
  } catch (err) {
    process.stderr.write(`[paper-bank] ${err?.message || err}\n`);
    return 1;
  }
}

function isMainModule() {
  if (!process.argv[1]) return false;
  try {
    return realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url));
  } catch {
    return false;
  }
}

if (isMainModule()) {
  process.exitCode = main(process.argv.slice(2));
}
