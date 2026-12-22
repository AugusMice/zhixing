import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { readdirSync, statSync } from 'node:fs';
import { mkdir, readFile, rename, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';
import { brotliCompress, gzip } from 'node:zlib';
import {
  BANK_MEDIA_TYPES,
  DEFAULT_PAPER_BANK_ROOT,
  bankManifest,
  parseBankAssetPath,
  resolveBankAssetsRoot,
  resolveBankFile,
  scanBank,
} from '../scripts/paper-bank.mjs';

const gzipAsync = promisify(gzip);
const brotliAsync = promisify(brotliCompress);

export const PAPER_BANK_MEDIA_TYPES = BANK_MEDIA_TYPES;
export { BANK_MEDIA_TYPES, scanBank, bankManifest, resolveBankFile, resolveBankAssetsRoot };
/** Backwards-compatible alias: manifest of the assets currently on disk. */
export const scanPaperBank = scanBank;

export const DEFAULT_PAPER_BANK_TIMEOUT_MS = 30_000;
export const MAX_PAPER_BANK_ASSET_BYTES = 20 * 1024 * 1024;
const ASSET_CACHE_CONTROL = 'public, max-age=31536000, immutable';
const MANIFEST_PATHS = new Set([
  '/api/paper-bank/manifest',
  '/api/paper-bank/manifest.json',
  '/api/paper-bank',
  '/api/paper-bank/',
]);
const API_ASSET_PREFIX = '/api/paper-bank/asset/';
const API_ASSET_ROOT = '/api/paper-bank/asset';

export class PaperBankError extends Error {
  constructor(status, code, message = code) {
    super(message);
    this.name = 'PaperBankError';
    this.status = status;
    this.code = code;
  }
}

export function normalizePaperBankKey(raw) {
  const parsed = parseBankAssetPath(raw);
  if (!parsed.ok) throw new PaperBankError(parsed.status, parsed.code);
  return parsed.key;
}

function sha256Of(buffer) {
  return createHash('sha256').update(buffer).digest('hex');
}

function safeEqual(left, right) {
  const a = Buffer.from(String(left ?? ''), 'utf8');
  const b = Buffer.from(String(right ?? ''), 'utf8');
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

function sameOriginRequest(req) {
  const origin = req.headers?.origin;
  if (!origin) return true;
  try {
    const host = String(req.headers?.host || '');
    const parsed = new URL(String(origin));
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
    const appOrigin = process.env.ZHIXING_ORIGIN || process.env.APP_ORIGIN;
    if (appOrigin && origin === appOrigin) return true;
    if (parsed.host === host) return true;
    return Boolean(appOrigin && new URL(appOrigin).host === parsed.host);
  } catch {
    return false;
  }
}

function headerValue(headers, name) {
  if (!headers) return null;
  if (typeof headers.get === 'function') return headers.get(name);
  const key = Object.keys(headers).find((candidate) => candidate.toLowerCase() === name);
  return key === undefined ? null : headers[key];
}

function parseRemoteRoot(raw) {
  const value = String(raw ?? '').trim();
  if (!value) return { base: null, invalid: false };
  try {
    const parsed = new URL(value);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') throw new Error('unsupported protocol');
    if (parsed.username || parsed.password) throw new Error('credentials not allowed');
    parsed.hash = '';
    parsed.search = '';
    return { base: parsed, invalid: false };
  } catch {
    return { base: null, invalid: true };
  }
}

/**
 * The remote setting is another deployment's root URL. Missing assets are
 * requested through its on-demand API, never by mirroring the private folder.
 */
function remoteAssetUrl(base, key) {
  if (!base) return null;
  const encoded = key.split('/').map(encodeURIComponent).join('/');
  const rootPath = base.pathname.replace(/\/+$/, '');
  let suffix;
  if (/\/api\/paper-bank\/asset$/.test(rootPath)) suffix = `/${encoded}`;
  else if (/\/api\/paper-bank$/.test(rootPath)) suffix = `/asset/${encoded}`;
  else suffix = `/api/paper-bank/asset/${encoded}`;
  const url = new URL(base.href);
  url.pathname = `${rootPath}${suffix}`;
  url.search = '';
  url.hash = '';
  return url;
}

function manifestFingerprint(assetsRoot) {
  const parts = [];
  const walk = (dir, prefix) => {
    let entries;
    try {
      entries = readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    entries.sort((a, b) => a.name.localeCompare(b.name));
    for (const entry of entries) {
      const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
      if (entry.isDirectory()) {
        parts.push(`d:${rel}`);
        walk(path.join(dir, entry.name), rel);
      } else if (entry.isFile()) {
        try {
          const info = statSync(path.join(dir, entry.name));
          parts.push(`f:${rel}:${info.size}:${info.mtimeMs}`);
        } catch {
          // Ignore a file that vanished while taking the snapshot.
        }
      }
    }
  };
  walk(assetsRoot, '');
  return parts.join('|');
}

function setJsonHeaders(req, res, status, body, extraHeaders = {}) {
  const payload = Buffer.from(JSON.stringify(body));
  res.statusCode = status;
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Content-Length', payload.length);
  for (const [name, value] of Object.entries(extraHeaders)) res.setHeader(name, value);
  res.end(req.method === 'HEAD' ? undefined : payload);
}

const STATUS_TEXT = {
  400: 'Bad Request',
  401: 'Unauthorized',
  403: 'Forbidden',
  404: 'Not Found',
  405: 'Method Not Allowed',
  500: 'Internal Server Error',
  502: 'Bad Gateway',
  504: 'Gateway Timeout',
};

function sendFailure(req, res, api, status, code) {
  if (api) {
    setJsonHeaders(req, res, status, { error: code });
    return;
  }
  res.statusCode = status;
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(req.method === 'HEAD' ? undefined : `${STATUS_TEXT[status] || 'Error'} (${code})`);
}

function isReadMethod(req) {
  return req.method === 'GET' || req.method === 'HEAD';
}

async function readBodyLimited(response, maxBytes) {
  const body = response.body;
  if (body && typeof body.getReader === 'function') {
    const reader = body.getReader();
    const chunks = [];
    let total = 0;
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        if (!value) continue;
        const chunk = Buffer.from(value);
        total += chunk.length;
        if (total > maxBytes) {
          await reader.cancel().catch(() => {});
          throw new PaperBankError(502, 'paper_bank_upstream_too_large');
        }
        chunks.push(chunk);
      }
    } catch (err) {
      if (err instanceof PaperBankError) throw err;
      throw new PaperBankError(502, 'paper_bank_upstream_read_failed');
    }
    return Buffer.concat(chunks, total);
  }
  if (typeof response.arrayBuffer === 'function') {
    let bytes;
    try {
      bytes = Buffer.from(await response.arrayBuffer());
    } catch {
      throw new PaperBankError(502, 'paper_bank_upstream_read_failed');
    }
    if (bytes.length > maxBytes) throw new PaperBankError(502, 'paper_bank_upstream_too_large');
    return bytes;
  }
  throw new PaperBankError(502, 'paper_bank_upstream_read_failed');
}

async function sendAsset(req, res, { buffer, mime, sha256 }) {
  const etag = `"sha256-${sha256}"`;
  res.statusCode = 200;
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Type', mime);
  res.setHeader('Cache-Control', ASSET_CACHE_CONTROL);
  res.setHeader('ETag', etag);

  const compressed = mime === 'image/svg+xml' && buffer.length >= 1024;
  if (compressed) res.setHeader('Vary', 'Accept-Encoding');
  const ifNoneMatch = String(req.headers?.['if-none-match'] || '');
  if (ifNoneMatch && ifNoneMatch.split(',').map((tag) => tag.trim()).some((tag) => tag === etag || tag === `W/${etag}` || tag === '*')) {
    res.statusCode = 304;
    res.removeHeader('Content-Type');
    res.removeHeader('Content-Length');
    res.end();
    return;
  }
  if (req.method === 'HEAD') {
    res.setHeader('Content-Length', buffer.length);
    res.end();
    return;
  }

  let body = buffer;
  if (compressed) {
    const acceptEncoding = String(req.headers?.['accept-encoding'] || '');
    if (/\bbr\b/.test(acceptEncoding)) {
      body = await brotliAsync(buffer);
      res.setHeader('Content-Encoding', 'br');
    } else if (/\bgzip\b/.test(acceptEncoding)) {
      body = await gzipAsync(buffer);
      res.setHeader('Content-Encoding', 'gzip');
    }
  }
  res.setHeader('Content-Length', body.length);
  res.end(body);
}

/**
 * Create a private paper-bank handler.
 *
 * Canonical layout: <bankRoot>/papers/<paperId>/<file>.
 * Local assets are served from the manifest-backed whitelist; a missing one
 * can be fetched on demand from the optional remote deployment and is persisted
 * atomically into the private bank before being returned.
 */
export function createPaperBank({
  bankRoot,
  bankDir,
  remote,
  token,
  fetchImpl = globalThis.fetch,
  timeoutMs,
  maxAssetBytes,
  logger = console,
} = {}) {
  const configuredRoot = bankRoot ?? bankDir ?? (process.env.ZHIXING_PAPER_BANK_DIR?.trim() || DEFAULT_PAPER_BANK_ROOT);
  if (typeof configuredRoot !== 'string' || !configuredRoot.trim()) {
    throw new TypeError('createPaperBank requires a bank root');
  }
  const resolvedRoot = path.resolve(configuredRoot);
  const assetsRoot = resolveBankAssetsRoot(resolvedRoot, { create: true });
  const remoteInfo = parseRemoteRoot(remote !== undefined ? remote : process.env.ZHIXING_PAPER_BANK_REMOTE);
  const configuredToken = String(token !== undefined ? token : (process.env.ZHIXING_BANK_TOKEN || '')).trim();
  const timeoutValue = Number(timeoutMs !== undefined ? timeoutMs : (process.env.ZHIXING_PAPER_BANK_TIMEOUT_MS || DEFAULT_PAPER_BANK_TIMEOUT_MS));
  const effectiveTimeout = Number.isFinite(timeoutValue) && timeoutValue > 0 ? timeoutValue : DEFAULT_PAPER_BANK_TIMEOUT_MS;
  const maxValue = Number(maxAssetBytes !== undefined ? maxAssetBytes : MAX_PAPER_BANK_ASSET_BYTES);
  const effectiveMaxBytes = Number.isFinite(maxValue) && maxValue > 0 ? maxValue : MAX_PAPER_BANK_ASSET_BYTES;

  let manifestCache = null;
  const inflight = new Map();

  function currentManifest() {
    const stamp = manifestFingerprint(assetsRoot);
    if (manifestCache && manifestCache.stamp === stamp) return manifestCache.value;
    const value = bankManifest(resolvedRoot);
    manifestCache = { stamp, value };
    return value;
  }

  function invalidateManifest() {
    manifestCache = null;
  }

  function findManifestEntry(key) {
    const wanted = `papers/${key}`;
    for (const paper of currentManifest().papers) {
      for (const file of paper.files) {
        if (file.path === wanted) return file;
      }
    }
    return null;
  }

  function authorizeApi(req, res, parsedUrl) {
    if (configuredToken) {
      let supplied = req.headers?.['x-zx-bank-token'];
      if (Array.isArray(supplied)) supplied = supplied[0];
      if (supplied === undefined || supplied === null || supplied === '') {
        supplied = parsedUrl.searchParams.get('token') || '';
      }
      if (!safeEqual(supplied, configuredToken)) {
        sendFailure(req, res, true, 401, 'unauthorized');
        return false;
      }
    } else if (!sameOriginRequest(req)) {
      sendFailure(req, res, true, 403, 'invalid_origin');
      return false;
    }
    return true;
  }

  async function storeAsset(key, buffer) {
    const segments = key.split('/');
    const filePath = path.join(assetsRoot, ...segments);
    if (!filePath.startsWith(assetsRoot + path.sep)) throw new PaperBankError(400, 'invalid_asset_path');
    const directory = path.dirname(filePath);
    const tempPath = path.join(
      directory,
      `.${path.basename(filePath)}.${process.pid}.${randomBytes(6).toString('hex')}.tmp`,
    );
    try {
      await mkdir(directory, { recursive: true });
      await writeFile(tempPath, buffer, { flag: 'wx' });
      await rename(tempPath, filePath);
      invalidateManifest();
    } catch (err) {
      await unlink(tempPath).catch(() => {});
      logger.error?.(`[zhixing] paper-bank cache write failed for ${key}:`, err?.code || err?.message || err);
      throw new PaperBankError(500, 'paper_bank_cache_write_failed');
    }
  }

  async function fetchAndCache(key) {
    const existing = inflight.get(key);
    if (existing) return existing;
    const task = (async () => {
      // Another request/process may have populated it while this one waited.
      const localPath = resolveBankFile(resolvedRoot, key);
      if (localPath) {
        const buffer = await readFile(localPath);
        return { buffer, mime: PAPER_BANK_MEDIA_TYPES[path.extname(key).toLowerCase()], sha256: sha256Of(buffer), source: 'local' };
      }
      if (remoteInfo.invalid) throw new PaperBankError(502, 'paper_bank_remote_invalid');
      if (!remoteInfo.base) throw new PaperBankError(404, 'asset_not_found');
      if (typeof fetchImpl !== 'function') throw new PaperBankError(502, 'paper_bank_fetch_unavailable');

      const url = remoteAssetUrl(remoteInfo.base, key);
      const controller = new AbortController();
      let timedOut = false;
      const timer = setTimeout(() => {
        timedOut = true;
        controller.abort();
      }, effectiveTimeout);
      timer.unref?.();
      try {
        const headers = { accept: 'image/*' };
        if (configuredToken) headers['x-zx-bank-token'] = configuredToken;
        let response;
        try {
          response = await fetchImpl(url.href, { method: 'GET', redirect: 'error', signal: controller.signal, headers });
        } catch {
          if (timedOut) throw new PaperBankError(504, 'paper_bank_upstream_timeout');
          throw new PaperBankError(502, 'paper_bank_upstream_unreachable');
        }
        const status = Number(response?.status);
        if (status === 404 || status === 410) {
          await Promise.resolve(response.body?.cancel?.()).catch(() => {});
          throw new PaperBankError(404, 'asset_not_found');
        }
        if (status !== 200) {
          await Promise.resolve(response.body?.cancel?.()).catch(() => {});
          throw new PaperBankError(502, 'paper_bank_upstream_error');
        }
        const upstreamType = String(headerValue(response.headers, 'content-type') || '').split(';')[0].trim().toLowerCase();
        if (!upstreamType.startsWith('image/')) {
          await Promise.resolve(response.body?.cancel?.()).catch(() => {});
          throw new PaperBankError(502, 'paper_bank_upstream_content_type');
        }
        const declared = Number(headerValue(response.headers, 'content-length'));
        if (Number.isFinite(declared) && declared > effectiveMaxBytes) {
          await Promise.resolve(response.body?.cancel?.()).catch(() => {});
          throw new PaperBankError(502, 'paper_bank_upstream_too_large');
        }
        let buffer;
        try {
          buffer = await readBodyLimited(response, effectiveMaxBytes);
        } catch (err) {
          if (timedOut) throw new PaperBankError(504, 'paper_bank_upstream_timeout');
          throw err;
        }
        if (timedOut) throw new PaperBankError(504, 'paper_bank_upstream_timeout');
        if (buffer.length === 0) throw new PaperBankError(502, 'paper_bank_upstream_empty');
        if (buffer.length > effectiveMaxBytes) throw new PaperBankError(502, 'paper_bank_upstream_too_large');
        await storeAsset(key, buffer);
        return {
          buffer,
          mime: PAPER_BANK_MEDIA_TYPES[path.extname(key).toLowerCase()],
          sha256: sha256Of(buffer),
          source: 'remote',
        };
      } finally {
        clearTimeout(timer);
      }
    })().finally(() => {
      inflight.delete(key);
    });
    inflight.set(key, task);
    return task;
  }

  async function serveAssetKey(req, res, key, { api, allowRemote }) {
    try {
      const localPath = resolveBankFile(resolvedRoot, key);
      let asset = null;
      if (localPath) {
        const buffer = await readFile(localPath);
        const entry = findManifestEntry(key);
        asset = {
          buffer,
          mime: PAPER_BANK_MEDIA_TYPES[path.extname(key).toLowerCase()],
          sha256: entry?.sha256 || sha256Of(buffer),
          source: 'local',
        };
      } else {
        const entry = findManifestEntry(key);
        // A manifest entry whose bytes vanished is stale: refresh before any
        // remote lookup. A format-valid absent key can be fetched on demand
        // when a remote deployment is configured.
        if (entry) invalidateManifest();
        if (!allowRemote) {
          sendFailure(req, res, api, 404, 'asset_not_found');
          return;
        }
        asset = await fetchAndCache(key);
      }
      await sendAsset(req, res, asset);
    } catch (err) {
      if (err instanceof PaperBankError) {
        if (err.status >= 500) logger.warn?.(`[zhixing] paper-bank asset ${key}: ${err.code}`);
        sendFailure(req, res, api, err.status, err.code);
        return;
      }
      logger.error?.(`[zhixing] paper-bank asset ${key} failed:`, err);
      sendFailure(req, res, api, 500, 'paper_bank_internal_error');
    }
  }

  function decodeRaw(raw) {
    try {
      return { ok: true, value: decodeURIComponent(raw) };
    } catch {
      return { ok: false };
    }
  }

  async function handleManifest(req, res) {
    if (!isReadMethod(req)) {
      res.setHeader('Allow', 'GET, HEAD');
      sendFailure(req, res, true, 405, 'method_not_allowed');
      return;
    }
    const parsedUrl = new URL(req.url || '/', 'http://localhost');
    if (!authorizeApi(req, res, parsedUrl)) return;
    try {
      setJsonHeaders(req, res, 200, currentManifest());
    } catch (err) {
      logger.error?.('[zhixing] paper-bank manifest failed:', err);
      sendFailure(req, res, true, 500, 'paper_bank_manifest_failed');
    }
  }

  async function handleAssetApi(req, res, parsedUrl) {
    if (!isReadMethod(req)) {
      res.setHeader('Allow', 'GET, HEAD');
      sendFailure(req, res, true, 405, 'method_not_allowed');
      return;
    }
    if (!authorizeApi(req, res, parsedUrl)) return;
    let raw;
    if (parsedUrl.pathname === API_ASSET_ROOT || parsedUrl.pathname === `${API_ASSET_ROOT}/`) {
      raw = parsedUrl.searchParams.get('path') || parsedUrl.searchParams.get('key') || '';
    } else {
      raw = parsedUrl.pathname.startsWith(API_ASSET_PREFIX)
        ? parsedUrl.pathname.slice(API_ASSET_PREFIX.length)
        : '';
    }
    const decoded = decodeRaw(raw);
    if (!decoded.ok) {
      sendFailure(req, res, true, 400, 'invalid_asset_path');
      return;
    }
    const parsed = parseBankAssetPath(decoded.value);
    if (!parsed.ok) {
      sendFailure(req, res, true, parsed.status, parsed.code);
      return;
    }
    await serveAssetKey(req, res, parsed.key, { api: true, allowRemote: true });
  }

  async function handleLegacy(req, res, parsedUrl) {
    if (!isReadMethod(req)) {
      res.setHeader('Allow', 'GET, HEAD');
      sendFailure(req, res, false, 405, 'method_not_allowed');
      return;
    }
    const raw = parsedUrl.pathname === '/papers' ? '' : parsedUrl.pathname.slice('/papers/'.length);
    const decoded = decodeRaw(raw);
    if (!decoded.ok) {
      sendFailure(req, res, false, 400, 'invalid_asset_path');
      return;
    }
    const parsed = parseBankAssetPath(decoded.value);
    if (!parsed.ok) {
      sendFailure(req, res, false, parsed.status, parsed.code);
      return;
    }
    await serveAssetKey(req, res, parsed.key, { api: false, allowRemote: true });
  }

  async function handle(req, res, parsedUrl) {
    const url = parsedUrl ?? new URL(req.url || '/', 'http://localhost');
    if (isPaperBankManifestPath(url.pathname)) return handleManifest(req, res);
    if (isPaperBankAssetPath(url.pathname)) return handleAssetApi(req, res, url);
    if (isLegacyPaperPath(url.pathname)) return handleLegacy(req, res, url);
    sendFailure(req, res, true, 404, 'not_found');
    return undefined;
  }

  return {
    bankRoot: resolvedRoot,
    assetsRoot,
    remoteConfigured: Boolean(remoteInfo.base),
    remoteInvalid: remoteInfo.invalid,
    tokenProtected: Boolean(configuredToken),
    invalidateManifest,
    currentManifest,
    handle,
    handleManifest,
    handleAssetApi,
    handleLegacy,
  };
}

export function isPaperBankManifestPath(pathname) {
  return MANIFEST_PATHS.has(pathname);
}

export function isPaperBankAssetPath(pathname) {
  return pathname === API_ASSET_ROOT || pathname.startsWith(API_ASSET_PREFIX);
}

export function isPaperBankApiPath(pathname) {
  return isPaperBankManifestPath(pathname) || isPaperBankAssetPath(pathname);
}

export function isLegacyPaperPath(pathname) {
  return pathname === '/papers' || pathname.startsWith('/papers/');
}

let defaultBank = null;
let defaultConfigKey = '';
function getDefaultBank() {
  const key = JSON.stringify([
    process.env.ZHIXING_PAPER_BANK_DIR || '',
    process.env.ZHIXING_PAPER_BANK_REMOTE || '',
    process.env.ZHIXING_BANK_TOKEN || '',
    process.env.ZHIXING_PAPER_BANK_TIMEOUT_MS || '',
  ]);
  if (!defaultBank || key !== defaultConfigKey) {
    defaultBank = createPaperBank({});
    defaultConfigKey = key;
  }
  return defaultBank;
}

/** Default handler for the server API_ROUTES table (environment-configured). */
export default async function paperBankHandler(req, res, parsedUrl) {
  return getDefaultBank().handle(req, res, parsedUrl);
}
