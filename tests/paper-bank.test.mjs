import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createZhixingServer } from '../server.mjs';
import { normalizePaperBankKey, PaperBankError } from '../api/paper-bank.js';
import {
  bankManifest,
  bankManifestPath,
  migrateBank,
  parseBankAssetPath,
  resolveBankFile,
  scanBank,
  verifyBank,
  writeBankManifest,
} from '../scripts/paper-bank.mjs';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const quietLogger = { log() {}, warn() {}, error() {} };
const IMMUTABLE = 'public, max-age=31536000, immutable';
let tmpRoot;
let distDir;

before(() => {
  tmpRoot = mkdtempSync(path.join(os.tmpdir(), 'zhixing-paper-bank-'));
  distDir = path.join(tmpRoot, 'dist');
  mkdirSync(path.join(distDir, 'assets'), { recursive: true });
  writeFileSync(path.join(distDir, 'index.html'), '<!doctype html><html><body>zhixing shell</body></html>');
  writeFileSync(path.join(distDir, 'assets', 'app.js'), 'console.log("ok");');
});

after(() => {
  rmSync(tmpRoot, { recursive: true, force: true });
});

let bankSequence = 0;
function newBankRoot(name) {
  bankSequence += 1;
  return path.join(tmpRoot, 'banks', `${name}-${bankSequence}`);
}

function putPrivateAsset(bankRoot, key, bytes) {
  const filePath = path.join(bankRoot, 'papers', ...key.split('/'));
  mkdirSync(path.dirname(filePath), { recursive: true });
  writeFileSync(filePath, bytes);
  return filePath;
}

function sha256(buffer) {
  return createHash('sha256').update(buffer).digest('hex');
}

function listen(server) {
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      server.off('error', reject);
      resolve(`http://127.0.0.1:${server.address().port}`);
    });
  });
}

function closeServer(server) {
  return new Promise((resolve) => {
    server.close(resolve);
    server.closeAllConnections?.();
  });
}

async function withZhixing(options, fn) {
  const server = createZhixingServer({
    distDir,
    paperBankRemote: '',
    paperBankLogger: quietLogger,
    ...options,
  });
  const baseUrl = await listen(server);
  try {
    return await fn(baseUrl);
  } finally {
    await closeServer(server);
  }
}

async function startMockRemote(routes, { prefix = '' } = {}) {
  const hits = [];
  const requests = [];
  const server = http.createServer(async (req, res) => {
    const pathname = new URL(req.url, 'http://localhost').pathname;
    hits.push(pathname);
    requests.push({ pathname, headers: req.headers, method: req.method });
    const relative = prefix && pathname.startsWith(prefix) ? pathname.slice(prefix.length) : pathname;
    const entry = routes[relative];
    if (entry === undefined) {
      res.statusCode = 404;
      res.end('missing');
      return;
    }
    const spec = Buffer.isBuffer(entry) ? { body: entry } : entry;
    if (spec.delayMs) await new Promise((resolve) => setTimeout(resolve, spec.delayMs));
    if (res.destroyed || req.destroyed) return;
    res.statusCode = spec.status ?? 200;
    const body = spec.body ?? '';
    const buffer = Buffer.isBuffer(body) ? body : Buffer.from(body);
    res.setHeader('Content-Type', spec.contentType ?? 'image/png');
    res.setHeader('Content-Length', spec.declaredLength ?? buffer.length);
    res.end(buffer);
  });
  const url = await listen(server);
  return { url, hits, requests, close: () => closeServer(server) };
}

test('scanBank / bankManifest group canonical papers/<id>/<file> assets with bytes and sha256', () => {
  const root = newBankRoot('scan');
  const png = Buffer.from('png-bytes-for-scan');
  const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>');
  putPrivateAsset(root, 'zeta/q02-stem.png', png);
  putPrivateAsset(root, 'alpha/pages/answer.svg', svg);
  // Not part of the manifest: wrong extension, hidden file and a stray root file.
  putPrivateAsset(root, 'alpha/notes.txt', 'ignore');
  putPrivateAsset(root, 'alpha/.hidden.png', 'ignore');
  writeFileSync(path.join(root, 'manifest.json'), '{"stale":true}');

  const scan = scanBank(root);
  assert.equal(scan.ok, true);
  assert.equal(scan.root, path.join(root, 'papers'));
  assert.equal(scan.paperCount, 2);
  assert.equal(scan.totalPapers, 2);
  assert.equal(scan.totalFiles, 2);
  assert.equal(scan.totalBytes, png.length + svg.length);
  assert.deepEqual(scan.papers.map((paper) => paper.id), ['alpha', 'zeta']);
  assert.deepEqual(scan.papers[0].files.map((file) => file.path), ['papers/alpha/pages/answer.svg']);
  assert.equal(scan.papers[0].files[0].sha256, sha256(svg));

  const manifest = bankManifest(root);
  assert.deepEqual(manifest, {
    ok: true,
    papers: [
      {
        id: 'alpha',
        files: [{ path: 'papers/alpha/pages/answer.svg', bytes: svg.length, sha256: sha256(svg) }],
        totalBytes: svg.length,
      },
      {
        id: 'zeta',
        files: [{ path: 'papers/zeta/q02-stem.png', bytes: png.length, sha256: sha256(png) }],
        totalBytes: png.length,
      },
    ],
    totalBytes: png.length + svg.length,
  });
  assert.equal(Object.hasOwn(manifest, 'root'), false);
});

test('scanBank reports an empty bank and resolveBankFile is whitelist/traversal safe', () => {
  const root = newBankRoot('resolve');
  assert.deepEqual(scanBank(root), {
    ok: true,
    root: path.join(root, 'papers'),
    papers: [],
    paperCount: 0,
    totalPapers: 0,
    totalFiles: 0,
    totalBytes: 0,
  });
  const file = putPrivateAsset(root, 'cq-test/Q01-STEM.PNG', Buffer.from('safe'));
  writeFileSync(path.join(root, 'outside.png'), 'outside');
  assert.equal(resolveBankFile(root, 'papers/cq-test/Q01-STEM.PNG'), file);
  assert.equal(resolveBankFile(root, 'cq-test/Q01-STEM.PNG'), file);
  assert.equal(resolveBankFile(root, 'papers/cq-test/missing.png'), null);
  for (const bad of ['../outside.png', 'papers/cq-test/../../outside.png', 'papers\\cq-test\\Q01-STEM.PNG', 'papers/cq-test/.x.png', 'papers/cq-test/notes.txt', '']) {
    assert.equal(resolveBankFile(root, bad), null, bad);
  }
  const stat = parseBankAssetPath('papers/cq-test/Q01-STEM.PNG');
  assert.deepEqual(stat, { ok: true, key: 'cq-test/Q01-STEM.PNG' });
  assert.deepEqual(parseBankAssetPath('cq-test/a.svg'), { ok: true, key: 'cq-test/a.svg' });
  assert.equal(parseBankAssetPath('papers/cq-test/../../outside.png').status, 403);
  assert.equal(parseBankAssetPath('papers/cq-test/notes.txt').code, 'unsupported_asset_type');
});

test('normalizePaperBankKey accepts supported images and rejects traversal, dotfiles and unsupported types', () => {
  assert.equal(normalizePaperBankKey('papers/cq-test/q01-stem.png'), 'cq-test/q01-stem.png');
  assert.equal(normalizePaperBankKey('/papers/cq-test/q01-stem.png'), 'cq-test/q01-stem.png');
  assert.equal(normalizePaperBankKey('cq-test/analysis.JPG'), 'cq-test/analysis.JPG');
  assert.equal(normalizePaperBankKey('cq-test/diagram.svg'), 'cq-test/diagram.svg');
  const cases = [
    ['../secret.png', 403],
    ['papers/cq-test/../../secret.png', 403],
    ['papers\\cq-test\\q01-stem.png', 403],
    ['papers/cq-test/.hidden.png', 400],
    ['papers/q01-stem.png', 400],
    ['papers/cq-test/notes.txt', 400],
    ['papers/cq-test/q01-stem.png\0', 400],
    ['', 400],
  ];
  for (const [input, status] of cases) {
    assert.throws(
      () => normalizePaperBankKey(input),
      (err) => err instanceof PaperBankError && err.status === status,
      `expected ${status} for ${JSON.stringify(input)}`,
    );
  }
});

test('manifest persistence + verifyBank detect missing, size-only and same-size sha256 tampering', () => {
  const root = newBankRoot('verify');
  const a = putPrivateAsset(root, 'demo/q01-stem.png', Buffer.from('aaaa'));
  const b = putPrivateAsset(root, 'demo/q01-analysis.png', Buffer.from('bbbb'));
  const written = writeBankManifest(root);
  assert.equal(written.file, path.join(root, 'manifest.json'));
  assert.equal(bankManifestPath(root), written.file);
  assert.equal(existsSync(written.file), true);
  assert.deepEqual(written.manifest, bankManifest(root));
  const clean = verifyBank(root);
  assert.equal(clean.ok, true);
  assert.equal(clean.checked, 2);
  assert.equal(clean.expectedFiles, 2);
  assert.deepEqual(clean.issues, []);

  writeFileSync(b, 'BBBB');
  const sameSize = verifyBank(root);
  assert.equal(sameSize.ok, false);
  assert.equal(sameSize.checked, 2);
  assert.deepEqual(sameSize.issues.map((issue) => [issue.type, issue.path]), [
    ['sha256_mismatch', 'papers/demo/q01-analysis.png'],
  ]);

  writeFileSync(a, 'aaaa-much-longer');
  unlinkSync(b);
  const missingAndSize = verifyBank(root);
  assert.equal(missingAndSize.ok, false);
  assert.equal(missingAndSize.checked, 1);
  assert.deepEqual(missingAndSize.issues.map((issue) => [issue.type, issue.path]), [
    ['missing', 'papers/demo/q01-analysis.png'],
    ['size_mismatch', 'papers/demo/q01-stem.png'],
    ['sha256_mismatch', 'papers/demo/q01-stem.png'],
  ]);

  unlinkSync(written.file);
  const noManifest = verifyBank(root);
  assert.equal(noManifest.ok, false);
  assert.equal(noManifest.issues[0].type, 'manifest_missing');
});

test('migrateBank is idempotent, deduplicates identical bytes, never overwrites conflicts and only prunes with prune', () => {
  const base = path.join(tmpRoot, 'migration-ok');
  const from = path.join(base, 'public', 'papers');
  const to = path.join(base, 'paper-bank', 'papers');
  mkdirSync(path.join(from, 'demo'), { recursive: true });
  mkdirSync(path.join(to, 'demo'), { recursive: true });
  const same = Buffer.from('already-private');
  const incoming = Buffer.from('only-in-public');
  writeFileSync(path.join(from, 'demo', 'q01-analysis.png'), same);
  writeFileSync(path.join(from, 'demo', 'q01-stem.png'), incoming);
  writeFileSync(path.join(to, 'demo', 'q01-analysis.png'), same);

  const first = migrateBank({ from, to });
  assert.equal(first.ok, true);
  assert.equal(first.copied, 1);
  assert.equal(first.skipped, 1);
  assert.equal(first.pruned, 0);
  assert.equal(first.conflicted, 0);
  assert.deepEqual(first.conflicts, []);
  assert.equal(first.totalFiles, 2);
  assert.equal(first.totalBytes, same.length + incoming.length);
  assert.equal(existsSync(path.join(from, 'demo', 'q01-analysis.png')), true);
  assert.deepEqual(readFileSync(path.join(to, 'demo', 'q01-analysis.png')), same);
  assert.deepEqual(readFileSync(path.join(to, 'demo', 'q01-stem.png')), incoming);
  assert.equal(first.manifest, path.join(base, 'paper-bank', 'manifest.json'));
  assert.deepEqual(JSON.parse(readFileSync(first.manifest, 'utf8')), bankManifest(path.join(base, 'paper-bank')));
  assert.equal(verifyBank(path.join(base, 'paper-bank')).ok, true);

  const second = migrateBank({ from, to });
  assert.equal(second.copied, 0);
  assert.equal(second.skipped, 2);
  assert.equal(second.ok, true);
  assert.equal(second.totalFiles, 2);

  // A different byte sequence at the target path is a conflict: never overwritten.
  const conflictBase = path.join(tmpRoot, 'migration-conflict');
  const conflictFrom = path.join(conflictBase, 'public', 'papers');
  const conflictTo = path.join(conflictBase, 'paper-bank', 'papers');
  mkdirSync(path.join(conflictFrom, 'demo'), { recursive: true });
  mkdirSync(path.join(conflictTo, 'demo'), { recursive: true });
  writeFileSync(path.join(conflictFrom, 'demo', 'q01-stem.png'), 'public-version');
  writeFileSync(path.join(conflictFrom, 'demo', 'q02-stem.png'), 'prunable-new');
  writeFileSync(path.join(conflictTo, 'demo', 'q01-stem.png'), 'bank-version');
  const conflict = migrateBank({ from: conflictFrom, to: conflictTo, prune: true });
  assert.equal(conflict.ok, false);
  assert.equal(conflict.copied, 1);
  assert.equal(conflict.conflicted, 1);
  assert.deepEqual(conflict.conflicts, [{ path: 'demo/q01-stem.png', reason: 'different_content' }]);
  assert.equal(readFileSync(path.join(conflictTo, 'demo', 'q01-stem.png'), 'utf8'), 'bank-version');
  assert.equal(readFileSync(path.join(conflictFrom, 'demo', 'q01-stem.png'), 'utf8'), 'public-version');
  // prune removes migrated sources and empty dirs, but keeps conflicting sources intact.
  assert.equal(existsSync(path.join(conflictFrom, 'demo', 'q02-stem.png')), false);
  assert.equal(existsSync(path.join(conflictFrom, 'demo', 'q01-stem.png')), true);

  // --prune on the deduplicating migration removes only after identical verification.
  const prune = migrateBank({ from, to, prune: true });
  assert.equal(prune.ok, true);
  assert.equal(prune.pruned, 2);
  assert.equal(existsSync(path.join(from, 'demo', 'q01-stem.png')), false);
  assert.equal(existsSync(path.join(to, 'demo', 'q01-stem.png')), true);
});

test('scripts/paper-bank.mjs CLI status, verify and migrate emit JSON and meaningful exit codes', () => {
  const cli = (...args) => spawnSync(process.execPath, [path.join(REPO_ROOT, 'scripts', 'paper-bank.mjs'), ...args], {
    cwd: REPO_ROOT,
    encoding: 'utf8',
  });
  const root = newBankRoot('cli');
  const source = path.join(tmpRoot, 'cli-source');
  mkdirSync(path.join(source, 'cq-test'), { recursive: true });
  writeFileSync(path.join(source, 'cq-test', 'q01-stem.png'), Buffer.from('cli-image'));
  const migrated = cli('migrate', '--from', source, '--to', path.join(root, 'papers'), '--prune', '--json');
  assert.equal(migrated.status, 0, migrated.stderr);
  const migration = JSON.parse(migrated.stdout);
  assert.equal(migration.copied, 1);
  assert.equal(migration.pruned, 1);
  assert.equal(migration.totalFiles, 1);
  assert.equal(existsSync(path.join(root, 'papers', 'cq-test', 'q01-stem.png')), true);

  const status = cli('status', '--root', root, '--json');
  assert.equal(status.status, 0, status.stderr);
  const scan = JSON.parse(status.stdout);
  assert.equal(scan.paperCount, 1);
  assert.equal(scan.totalFiles, 1);
  assert.equal(scan.totalBytes, 9);
  assert.match(cli('status', '--root', root).stdout, /卷数: 1/);

  const verified = cli('verify', '--root', root, '--json');
  assert.equal(verified.status, 0, verified.stderr);
  assert.equal(JSON.parse(verified.stdout).ok, true);

  writeFileSync(path.join(root, 'papers', 'cq-test', 'q01-stem.png'), 'tampered!');
  const broken = cli('verify', '--root', root, '--json');
  assert.equal(broken.status, 1);
  assert.equal(JSON.parse(broken.stdout).ok, false);
  assert.equal(cli('status', '--unknown').status, 2);
});

test('local API serves the grouped manifest, immutable assets, ETag 304, HEAD and alias paths', async () => {
  const root = newBankRoot('local-api');
  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 1, 2, 3, 4, 5]);
  putPrivateAsset(root, 'cq-test/q01-stem.png', png);
  // Stored outside the asset area and never exposed.
  writeFileSync(path.join(root, 'secret.png'), 'do-not-serve');
  writeFileSync(path.join(root, 'papers', 'cq-test', 'notes.txt'), 'private notes');

  await withZhixing({ paperBankDir: root }, async (baseUrl) => {
    const manifestRes = await fetch(`${baseUrl}/api/paper-bank/manifest`);
    assert.equal(manifestRes.status, 200);
    assert.equal(manifestRes.headers.get('cache-control'), 'no-store');
    assert.match(manifestRes.headers.get('content-type'), /^application\/json/);
    assert.equal(manifestRes.headers.get('x-content-type-options'), 'nosniff');
    const manifest = await manifestRes.json();
    assert.deepEqual(manifest, {
      ok: true,
      papers: [{
        id: 'cq-test',
        files: [{ path: 'papers/cq-test/q01-stem.png', bytes: png.length, sha256: sha256(png) }],
        totalBytes: png.length,
      }],
      totalBytes: png.length,
    });

    // Files added externally are picked up because the cache fingerprint changes.
    const svg = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg">${'x'.repeat(1500)}</svg>`);
    putPrivateAsset(root, 'cq-test/diagram.svg', svg);
    const refreshed = await (await fetch(`${baseUrl}/api/paper-bank/manifest`)).json();
    assert.equal(refreshed.papers[0].files.length, 2);
    assert.equal(refreshed.totalBytes, png.length + svg.length);

    const manifestHead = await fetch(`${baseUrl}/api/paper-bank/manifest`, { method: 'HEAD' });
    assert.equal(manifestHead.status, 200);
    assert.ok(Number(manifestHead.headers.get('content-length')) > 0);
    assert.equal(await manifestHead.text(), '');
    const manifestPost = await fetch(`${baseUrl}/api/paper-bank/manifest`, { method: 'POST' });
    assert.equal(manifestPost.status, 405);
    assert.equal(manifestPost.headers.get('allow'), 'GET, HEAD');
    assert.deepEqual(await manifestPost.json(), { error: 'method_not_allowed' });

    const canonical = `${baseUrl}/api/paper-bank/asset/cq-test/q01-stem.png`;
    for (const url of [
      canonical,
      `${baseUrl}/api/paper-bank/asset/papers/cq-test/q01-stem.png`,
      `${baseUrl}/api/paper-bank/asset?path=papers%2Fcq-test%2Fq01-stem.png`,
      `${baseUrl}/api/paper-bank/asset?key=cq-test%2Fq01-stem.png`,
    ]) {
      const res = await fetch(url);
      assert.equal(res.status, 200, url);
      assert.equal(res.headers.get('content-type'), 'image/png');
      assert.equal(res.headers.get('cache-control'), IMMUTABLE);
      assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
      const etag = res.headers.get('etag');
      assert.equal(etag, `"sha256-${sha256(png)}"`);
      assert.deepEqual(Buffer.from(await res.arrayBuffer()), png);
    }

    const first = await fetch(canonical);
    const etag = first.headers.get('etag');
    assert.equal(first.headers.get('content-length'), String(png.length));
    await first.arrayBuffer();
    const cached = await fetch(canonical, { headers: { 'If-None-Match': etag } });
    assert.equal(cached.status, 304);
    assert.equal(cached.headers.get('cache-control'), IMMUTABLE);
    assert.equal(cached.headers.get('etag'), etag);
    assert.equal(await cached.text(), '');

    const assetHead = await fetch(canonical, { method: 'HEAD' });
    assert.equal(assetHead.status, 200);
    assert.equal(assetHead.headers.get('content-length'), String(png.length));
    assert.equal(assetHead.headers.get('etag'), etag);
    assert.equal(await assetHead.text(), '');
    const assetPost = await fetch(canonical, { method: 'POST' });
    assert.equal(assetPost.status, 405);

    const svgRes = await fetch(`${baseUrl}/api/paper-bank/asset/cq-test/diagram.svg`, { headers: { 'Accept-Encoding': 'identity' } });
    assert.equal(svgRes.status, 200);
    assert.equal(svgRes.headers.get('content-type'), 'image/svg+xml');
    assert.equal(svgRes.headers.get('cache-control'), IMMUTABLE);
    assert.deepEqual(Buffer.from(await svgRes.arrayBuffer()), svg);

    const missing = await fetch(`${baseUrl}/api/paper-bank/asset/cq-test/missing.png`);
    assert.equal(missing.status, 404);
    assert.equal(missing.headers.get('cache-control'), 'no-store');
    assert.deepEqual(await missing.json(), { error: 'asset_not_found' });
    const notImage = await fetch(`${baseUrl}/api/paper-bank/asset/cq-test/notes.txt`);
    assert.equal(notImage.status, 400);
    assert.deepEqual(await notImage.json(), { error: 'unsupported_asset_type' });
  });
});

test('legacy /papers fallback serves private bytes, never serves public files, and never falls back to the SPA shell', async () => {
  const root = newBankRoot('legacy');
  const bytes = Buffer.from('legacy-paper-image-bytes');
  putPrivateAsset(root, 'cq-test/q05-stem.png', bytes);
  await withZhixing({ paperBankDir: root }, async (baseUrl) => {
    const res = await fetch(`${baseUrl}/papers/cq-test/q05-stem.png`);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('content-type'), 'image/png');
    assert.equal(res.headers.get('cache-control'), IMMUTABLE);
    assert.equal(res.headers.get('etag'), `"sha256-${sha256(bytes)}"`);
    assert.deepEqual(Buffer.from(await res.arrayBuffer()), bytes);

    const conditional = await fetch(`${baseUrl}/papers/cq-test/q05-stem.png`, { headers: { 'If-None-Match': `"sha256-${sha256(bytes)}"` } });
    assert.equal(conditional.status, 304);
    assert.equal(await conditional.text(), '');

    const head = await fetch(`${baseUrl}/papers/cq-test/q05-stem.png`, { method: 'HEAD' });
    assert.equal(head.status, 200);
    assert.equal(head.headers.get('content-length'), String(bytes.length));
    assert.equal(await head.text(), '');

    for (const url of ['/papers/cq-test/missing.png', '/papers', '/papers/']) {
      const failure = await fetch(`${baseUrl}${url}`);
      assert.ok([400, 404].includes(failure.status), `${url} -> ${failure.status}`);
      const text = await failure.text();
      assert.doesNotMatch(text, /zhixing shell/, `${url} must not serve index.html`);
      assert.equal(failure.headers.get('cache-control'), 'no-store');
    }
    const missing = await fetch(`${baseUrl}/papers/cq-test/missing.png`);
    assert.equal(missing.status, 404);
    assert.match(await missing.text(), /asset_not_found/);
    assert.equal((await fetch(`${baseUrl}/papers/cq-test/q05-stem.png`, { method: 'POST' })).status, 405);
  });
});

test('paper asset routes reject traversal, encoded bypasses, dotfiles and unsupported types', async () => {
  const root = newBankRoot('security');
  const bytes = Buffer.from('safe-image');
  putPrivateAsset(root, 'cq-test/q01-stem.png', bytes);
  writeFileSync(path.join(root, 'secret.png'), 'do-not-serve');
  writeFileSync(path.join(root, 'papers', 'cq-test', 'notes.txt'), 'private notes');

  await withZhixing({ paperBankDir: root }, async (baseUrl) => {
    const attempts = [
      ['/papers/cq-test/..%2f..%2fsecret.png', 403],
      ['/papers/%2e%2e%2fsecret.png', 403],
      [`/api/paper-bank/asset?path=${encodeURIComponent('../secret.png')}`, 403],
      [`/api/paper-bank/asset?path=${encodeURIComponent('papers/cq-test/../../secret.png')}`, 403],
      ['/api/paper-bank/asset?path=papers%2Fcq-test%2F..%2F..%2Fsecret.png', 403],
      ['/api/paper-bank/asset/papers%2F..%2Fsecret.png', 403],
      ['/api/paper-bank/asset/cq-test/..%2f..%2fsecret.png', 403],
      [`/api/paper-bank/asset/${encodeURIComponent('papers/../secret.png')}`, 403],
      ['/papers/cq-test/..%5csecret.png', 403],
      ['/papers/cq-test/not-an-image.txt', 400],
      ['/api/paper-bank/asset/cq-test/.hidden.png', 400],
      [`/api/paper-bank/asset?path=${encodeURIComponent('papers/cq-test/a b.png')}`, 400],
      ['/api/paper-bank/asset/%E0%A4%A', 400],
    ];
    for (const [url, status] of attempts) {
      const res = await fetch(`${baseUrl}${url}`);
      assert.equal(res.status, status, url);
      const body = await res.text();
      assert.doesNotMatch(body, /do-not-serve|safe-image/, url);
    }

    // fetch() normalizes dot-segments before sending, so drive raw sockets to
    // prove `/papers/%2e%2e/...` cannot be normalized into a static/SPA route.
    const rawPaths = [
      '/papers/%2e%2e/secret.png',
      '/papers/..%2fsecret.png',
      '/papers/%2e%2e%2fsecret.png',
      '/papers/cq-test/%2e%2e/%2e%2e/secret.png',
    ];
    const port = new URL(baseUrl).port;
    for (const rawPath of rawPaths) {
      const result = await new Promise((resolve, reject) => {
        const req = http.request({ host: '127.0.0.1', port, path: rawPath, method: 'GET' }, (res) => {
          const chunks = [];
          res.on('data', (chunk) => chunks.push(chunk));
          res.on('end', () => resolve({ status: res.statusCode, body: Buffer.concat(chunks).toString('utf8') }));
        });
        req.on('error', reject);
        req.end();
      });
      assert.equal(result.status, 403, rawPath);
      assert.doesNotMatch(result.body, /do-not-serve|safe-image|zhixing shell/, rawPath);
    }
  });
});

test('ZHIXING_BANK_TOKEN protects inbound API with header or query token; otherwise Origin must be same-origin', async () => {
  const root = newBankRoot('token');
  const bytes = Buffer.from('protected-image');
  putPrivateAsset(root, 'cq-test/q01-stem.png', bytes);
  await withZhixing({ paperBankDir: root, paperBankToken: 's3cret-token' }, async (baseUrl) => {
    for (const url of ['/api/paper-bank/manifest', '/api/paper-bank/asset/cq-test/q01-stem.png']) {
      const denied = await fetch(`${baseUrl}${url}`);
      assert.equal(denied.status, 401, url);
      assert.deepEqual(await denied.json(), { error: 'unauthorized' });
      const wrong = await fetch(`${baseUrl}${url}`, { headers: { 'x-zx-bank-token': 'wrong' } });
      assert.equal(wrong.status, 401, url);
      const header = await fetch(`${baseUrl}${url}`, { headers: { 'x-zx-bank-token': 's3cret-token' } });
      assert.equal(header.status, 200, url);
      assert.ok((await header.arrayBuffer()).byteLength > 0);
      const query = await fetch(`${baseUrl}${url}${url.includes('?') ? '&' : '?'}token=s3cret-token`);
      assert.equal(query.status, 200, url);
      assert.ok((await query.arrayBuffer()).byteLength > 0);
    }
    const post = await fetch(`${baseUrl}/api/paper-bank/manifest`, { method: 'POST' });
    assert.equal(post.status, 405);
  });

  await withZhixing({ paperBankDir: root, paperBankToken: '' }, async (baseUrl) => {
    const same = await fetch(`${baseUrl}/api/paper-bank/manifest`, { headers: { Origin: baseUrl } });
    assert.equal(same.status, 200);
    await same.arrayBuffer();
    for (const pathname of ['/api/paper-bank/manifest', '/api/paper-bank/asset/cq-test/q01-stem.png']) {
      const cross = await fetch(`${baseUrl}${pathname}`, { headers: { Origin: 'http://attacker.example' } });
      assert.equal(cross.status, 403, pathname);
      assert.deepEqual(await cross.json(), { error: 'invalid_origin' });
    }
  });
});

test('remote mirror on-demand fetch persists into private bank, deduplicates callers and refreshes the manifest', async () => {
  const root = newBankRoot('remote');
  const q02 = Buffer.from('q02');
  const q03 = Buffer.from('q03');
  const concurrent = Buffer.from('ok');
  const headOnly = Buffer.from('h');
  const remote = await startMockRemote({
    '/api/paper-bank/asset/cq-test/q02-stem.png': q02,
    '/api/paper-bank/asset/cq-test/q03-analysis.png': q03,
    '/api/paper-bank/asset/cq-test/concurrent.png': { delayMs: 80, body: concurrent },
    '/api/paper-bank/asset/cq-test/head-only.png': headOnly,
    '/api/paper-bank/asset/cq-test/empty.png': Buffer.alloc(0),
    '/api/paper-bank/asset/cq-test/not-image.png': { body: '<html>', contentType: 'text/html' },
    '/api/paper-bank/asset/cq-test/too-big.png': Buffer.alloc(32),
    '/api/paper-bank/asset/cq-test/broken.png': { status: 500, body: 'upstream exploded' },
  });
  try {
    await withZhixing({
      paperBankDir: root,
      paperBankRemote: remote.url,
      paperBankMaxAssetBytes: 8,
    }, async (baseUrl) => {
      const before = await (await fetch(`${baseUrl}/api/paper-bank/manifest`)).json();
      assert.deepEqual(before, { ok: true, papers: [], totalBytes: 0 });

      const first = await fetch(`${baseUrl}/papers/cq-test/q02-stem.png`);
      assert.equal(first.status, 200);
      assert.equal(first.headers.get('cache-control'), IMMUTABLE);
      assert.deepEqual(Buffer.from(await first.arrayBuffer()), q02);
      assert.deepEqual(readFileSync(path.join(root, 'papers', 'cq-test', 'q02-stem.png')), q02);
      const second = await fetch(`${baseUrl}/papers/cq-test/q02-stem.png`);
      assert.equal(second.status, 200);
      assert.deepEqual(Buffer.from(await second.arrayBuffer()), q02);
      assert.equal(remote.hits.filter((hit) => hit === '/api/paper-bank/asset/cq-test/q02-stem.png').length, 1);
      assert.equal(remote.requests[0].method, 'GET');

      const apiAsset = await fetch(`${baseUrl}/api/paper-bank/asset/cq-test/q03-analysis.png`);
      assert.equal(apiAsset.status, 200);
      assert.equal(apiAsset.headers.get('etag'), `"sha256-${sha256(q03)}"`);
      assert.deepEqual(Buffer.from(await apiAsset.arrayBuffer()), q03);
      assert.deepEqual(readFileSync(path.join(root, 'papers', 'cq-test', 'q03-analysis.png')), q03);

      const parallel = await Promise.all(Array.from({ length: 6 }, () =>
        fetch(`${baseUrl}/papers/cq-test/concurrent.png`).then(async (res) => {
          assert.equal(res.status, 200);
          return Buffer.from(await res.arrayBuffer());
        })));
      for (const buffer of parallel) assert.deepEqual(buffer, concurrent);
      assert.equal(remote.hits.filter((hit) => hit === '/api/paper-bank/asset/cq-test/concurrent.png').length, 1);
      assert.deepEqual(readFileSync(path.join(root, 'papers', 'cq-test', 'concurrent.png')), concurrent);

      const head = await fetch(`${baseUrl}/papers/cq-test/head-only.png`, { method: 'HEAD' });
      assert.equal(head.status, 200);
      assert.equal(head.headers.get('content-length'), String(headOnly.length));
      assert.equal(await head.text(), '');
      assert.deepEqual(readFileSync(path.join(root, 'papers', 'cq-test', 'head-only.png')), headOnly);

      for (const [name, status, code] of [
        ['empty', 502, 'paper_bank_upstream_empty'],
        ['not-image', 502, 'paper_bank_upstream_content_type'],
        ['too-big', 502, 'paper_bank_upstream_too_large'],
        ['broken', 502, 'paper_bank_upstream_error'],
      ]) {
        const failure = await fetch(`${baseUrl}/api/paper-bank/asset/cq-test/${name}.png`);
        assert.equal(failure.status, status, name);
        assert.deepEqual(await failure.json(), { error: code }, name);
        assert.equal(existsSync(path.join(root, 'papers', 'cq-test', `${name}.png`)), false, name);
      }

      const hitsBeforeMissing = remote.hits.length;
      const missing = await fetch(`${baseUrl}/papers/cq-test/not-there.png`);
      assert.equal(missing.status, 404);
      assert.match(await missing.text(), /asset_not_found/);
      assert.equal(remote.hits.length, hitsBeforeMissing + 1);
      assert.equal(existsSync(path.join(root, 'papers', 'cq-test', 'not-there.png')), false);

      const hitsBeforeInvalid = remote.hits.length;
      const invalid = await fetch(`${baseUrl}/api/paper-bank/asset?path=${encodeURIComponent('../secret.png')}`);
      assert.equal(invalid.status, 403);
      assert.equal(remote.hits.length, hitsBeforeInvalid);

      const after = await (await fetch(`${baseUrl}/api/paper-bank/manifest`)).json();
      assert.deepEqual(after.papers[0].files.map((file) => file.path), [
        'papers/cq-test/concurrent.png',
        'papers/cq-test/head-only.png',
        'papers/cq-test/q02-stem.png',
        'papers/cq-test/q03-analysis.png',
      ]);
      assert.equal(after.totalBytes, concurrent.length + headOnly.length + q02.length + q03.length);
      assert.equal(scanBank(root).totalFiles, 4);
      // Atomic cache writes leave no temporary files behind.
      assert.deepEqual(readdirSync(path.join(root, 'papers', 'cq-test')).sort(), [
        'concurrent.png',
        'head-only.png',
        'q02-stem.png',
        'q03-analysis.png',
      ]);
    });
  } finally {
    await remote.close();
  }
});

test('remote root URL may include a deployment subpath or already end in /api/paper-bank and token is forwarded', async () => {
  const root = newBankRoot('remote-prefix');
  const bytes = Buffer.from('prefixed');
  const remote = await startMockRemote({ '/api/paper-bank/asset/cq-test/q01-stem.png': bytes }, { prefix: '/mirror' });
  const previousToken = process.env.ZHIXING_BANK_TOKEN;
  process.env.ZHIXING_BANK_TOKEN = 'relay-token';
  try {
    await withZhixing({
      paperBankDir: root,
      paperBankRemote: `${remote.url}/mirror`,
      paperBankToken: undefined,
    }, async (baseUrl) => {
      const res = await fetch(`${baseUrl}/api/paper-bank/asset/cq-test/q01-stem.png`, {
        headers: { 'x-zx-bank-token': 'relay-token' },
      });
      assert.equal(res.status, 200);
      assert.deepEqual(Buffer.from(await res.arrayBuffer()), bytes);
    });
    assert.deepEqual(remote.hits, ['/mirror/api/paper-bank/asset/cq-test/q01-stem.png']);
    assert.equal(remote.requests[0].headers['x-zx-bank-token'], 'relay-token');

    const rootTwo = newBankRoot('remote-api-root');
    const second = await withZhixing({
      paperBankDir: rootTwo,
      paperBankRemote: `${remote.url}/mirror/api/paper-bank`,
      paperBankToken: '',
    }, async (baseUrl) => {
      const res = await fetch(`${baseUrl}/api/paper-bank/asset/cq-test/q01-stem.png`);
      assert.equal(res.status, 200);
      return Buffer.from(await res.arrayBuffer());
    });
    assert.deepEqual(second, bytes);
  } finally {
    if (previousToken === undefined) delete process.env.ZHIXING_BANK_TOKEN;
    else process.env.ZHIXING_BANK_TOKEN = previousToken;
    await remote.close();
  }
});

test('remote timeouts become 504, network/type failures become 502, invalid remote URLs 502 without fetching', async () => {
  const root = newBankRoot('remote-errors');
  const neverFetch = async () => {
    throw new Error('fetch should not be called');
  };
  const abortableFetch = (_url, { signal }) => new Promise((_resolve, reject) => {
    const abort = () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' }));
    if (signal.aborted) abort();
    else signal.addEventListener('abort', abort, { once: true });
  });

  await withZhixing({
    paperBankDir: root,
    paperBankRemote: 'http://paper-mirror.invalid/bank',
    fetchImpl: abortableFetch,
    paperBankTimeoutMs: 25,
  }, async (baseUrl) => {
    const res = await fetch(`${baseUrl}/api/paper-bank/asset/cq-test/slow.png`);
    assert.equal(res.status, 504);
    assert.deepEqual(await res.json(), { error: 'paper_bank_upstream_timeout' });
    assert.equal(existsSync(path.join(root, 'papers', 'cq-test', 'slow.png')), false);
  });

  await withZhixing({
    paperBankDir: root,
    paperBankRemote: 'not a url',
    fetchImpl: neverFetch,
  }, async (baseUrl) => {
    const res = await fetch(`${baseUrl}/api/paper-bank/asset/cq-test/q01-stem.png`);
    assert.equal(res.status, 502);
    assert.deepEqual(await res.json(), { error: 'paper_bank_remote_invalid' });
  });

  await withZhixing({
    paperBankDir: root,
    paperBankRemote: 'http://paper-mirror.invalid',
    fetchImpl: async () => {
      throw Object.assign(new Error('network down'), { code: 'ECONNREFUSED' });
    },
  }, async (baseUrl) => {
    const res = await fetch(`${baseUrl}/api/paper-bank/asset/cq-test/unreachable.png`);
    assert.equal(res.status, 502);
    assert.deepEqual(await res.json(), { error: 'paper_bank_upstream_unreachable' });
  });
});
