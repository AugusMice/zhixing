import { createHmac, randomBytes } from 'node:crypto';
import { json } from './auth/shared.js';

/**
 * POST /api/grade —— 综合题「AI 参考打分」后端（真题系统 Phase 2）
 *
 * 环境变量（OpenAI 兼容配置）：
 *   OPENAI_API_KEY        必填，缺失时返回 200 + { ok:false, code:'ai_not_configured' } 由前端降级
 *   OPENAI_BASE_URL       默认 https://api.openai.com/v1
 *   OPENAI_MODEL          默认 gpt-4o-mini
 *   ZHIXING_GRADE_MODEL   可选，覆盖 OPENAI_MODEL
 *   ZHIXING_GRADE_MAX_PER_HOUR  可选，每会话每小时调用上限（默认 30）
 *   ZHIXING_GRADE_SECRET  可选，HMAC 签发签名；未配置时退回 ZHIXING_SESSION_SECRET / ZHIXING_SYNC_SECRET
 *
 * 签名：请求头 x-zx-grade-token = base64url(HMAC-SHA256(secret, JSON.stringify({ s: sessionId, q: questionId, e: expiresAt })))
 *   —— 只签名 sessionId/questionId/时间窗，不签名得分（分数由服务端重算），避免客户端篡改。
 * 未配置任何签名密钥时：仅接受同源请求（origin 缺失或以 / 同源主机为基），开发环境可放宽。
 */

const DEFAULT_BASE_URL = 'https://api.openai.com/v1';
const DEFAULT_MODEL = 'gpt-4o-mini';
const MAX_BODY_BYTES = 256 * 1024;
const TOKEN_TTL_MS = 12 * 60 * 60 * 1000;
const MAX_ANSWER_CHARS = 6000;
const MAX_STEM_CHARS = 4000;
const MAX_RUBRIC_POINTS = 16;
const DEFAULT_RATE_LIMIT = 30;

/** 简单内存限流：sessionId -> 时间戳数组 */
const callLog = new Map();

function baseUrl() {
  return String(process.env.OPENAI_BASE_URL || DEFAULT_BASE_URL).trim().replace(/\/+$/, '');
}

function modelName() {
  return String(process.env.ZHIXING_GRADE_MODEL || process.env.OPENAI_MODEL || DEFAULT_MODEL).trim();
}

function gradeSecret() {
  for (const name of ['ZHIXING_GRADE_SECRET', 'ZHIXING_SESSION_SECRET', 'ZHIXING_SYNC_SECRET']) {
    const value = process.env[name];
    if (value && value.length >= 16) return value;
  }
  return null;
}

export function signGradeRequest({ sessionId, questionId, expiresAt }, secret, now = Date.now()) {
  const exp = typeof expiresAt === 'number' && expiresAt > now ? expiresAt : now + TOKEN_TTL_MS;
  const payload = JSON.stringify({ s: String(sessionId || ''), q: String(questionId || ''), e: exp });
  const sig = createHmac('sha256', secret).update(payload).digest('base64url');
  return `${Buffer.from(payload, 'utf8').toString('base64url')}.${sig}`;
}

export function verifyGradeToken(token, secret, now = Date.now()) {
  if (typeof token !== 'string' || !secret) return null;
  const dot = token.lastIndexOf('.');
  if (dot <= 0) return null;
  const raw = token.slice(0, dot);
  const sig = token.slice(dot + 1);
  let payload;
  try {
    payload = Buffer.from(raw, 'base64url').toString('utf8');
  } catch {
    return null;
  }
  const expected = createHmac('sha256', secret).update(payload).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || a.length === 0) return null;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) diff |= a[i] ^ b[i];
  if (diff !== 0) return null;
  try {
    const data = JSON.parse(payload);
    if (typeof data?.s !== 'string' || typeof data?.q !== 'string') return null;
    if (typeof data?.e !== 'number' || data.e <= now) return null;
    return { sessionId: data.s, questionId: data.q, expiresAt: data.e };
  } catch {
    return null;
  }
}

function readBody(req) {
  if (req.body !== undefined) {
    if (typeof req.body === 'string') {
      try {
        return Promise.resolve(JSON.parse(req.body));
      } catch {
        const err = new Error('invalid_json');
        err.status = 400;
        return Promise.reject(err);
      }
    }
    if (req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) {
      return Promise.resolve(req.body);
    }
  }
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    let aborted = false;
    req.on('data', (chunk) => {
      if (aborted) return;
      const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      total += buf.length;
      if (total > MAX_BODY_BYTES) {
        aborted = true;
        const err = new Error('payload_too_large');
        err.status = 413;
        reject(err);
        return;
      }
      chunks.push(buf);
    });
    req.on('end', () => {
      if (aborted) return;
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch {
        const err = new Error('invalid_json');
        err.status = 400;
        reject(err);
      }
    });
    req.on('error', reject);
  });
}

function clampRubric(points) {
  if (!Array.isArray(points)) return [];
  const out = [];
  for (const point of points.slice(0, MAX_RUBRIC_POINTS)) {
    if (!point || typeof point !== 'object') continue;
    const text = String(point.text ?? '').trim().slice(0, 300);
    if (!text) continue;
    const score = Number(point.score);
    out.push({
      id: String(point.id ?? `p${out.length + 1}`).slice(0, 40),
      text,
      score: Number.isFinite(score) && score > 0 ? Math.min(60, score) : 1,
    });
  }
  return out;
}

function rateLimitOk(sessionId, now = Date.now()) {
  const limit = Number(process.env.ZHIXING_GRADE_MAX_PER_HOUR) || DEFAULT_RATE_LIMIT;
  const cutoff = now - 60 * 60 * 1000;
  const list = (callLog.get(sessionId) || []).filter((ts) => ts > cutoff);
  if (list.length >= limit) {
    callLog.set(sessionId, list);
    return false;
  }
  list.push(now);
  callLog.set(sessionId, list);
  return true;
}

function sameOriginRequest(req) {
  const origin = req.headers?.origin;
  if (!origin) return true;
  try {
    const host = String(req.headers?.host || '');
    const o = new URL(origin);
    const appOrigin = process.env.ZHIXING_ORIGIN || process.env.APP_ORIGIN;
    if (appOrigin && origin === appOrigin) return true;
    return o.host === host || (appOrigin && new URL(appOrigin).host === o.host);
  } catch {
    return false;
  }
}

function sanitizeGrading(raw, { maxScore, rubric }) {
  const matched = uniqueStrings(raw?.matchedPoints);
  const missed = uniqueStrings(raw?.missedPoints);
  let score = Number(raw?.score);
  if (!Number.isFinite(score)) score = 0;
  if (rubric.length > 0) {
    // rubric 模式下：按命中点分数求和，再与模型给分折中并钳制
    const byText = new Map(rubric.map((p) => [p.text, p.score]));
    const rubricSum = matched.reduce((sum, text) => sum + (byText.get(text) ?? 0), 0);
    if (Number.isFinite(raw?.score)) score = (score + rubricSum) / 2;
    else score = rubricSum;
  }
  score = Math.max(0, Math.min(maxScore, Math.round(score)));
  return {
    score,
    maxScore,
    matchedPoints: matched,
    missedPoints: missed,
    feedback: String(raw?.feedback ?? '').trim().slice(0, 1200),
    confidence: clampConfidence(raw?.confidence),
  };
}

function uniqueStrings(list) {
  if (!Array.isArray(list)) return [];
  const seen = new Set();
  const out = [];
  for (const item of list) {
    const text = String(item ?? '').trim().slice(0, 300);
    if (!text || seen.has(text)) continue;
    seen.add(text);
    out.push(text);
  }
  return out;
}

function clampConfidence(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return undefined;
  if (n > 1 && n <= 100) return Math.min(1, n / 100);
  return Math.max(0, Math.min(1, n));
}

function buildMessages({ stem, answer, rubric, maxScore, subjectName, questionNumber }) {
  const rubricLines = rubric.length
    ? rubric.map((p, i) => `${i + 1}. [${p.id}] ${p.text}（${p.score} 分）`).join('\n')
    : '（本题未提供采分点，请按得分要点自行拆分给分并列出命中/遗漏要点）';
  const system = [
    '你是中国高考主观题的严格阅卷老师。请对照采分点给学生答案打分。',
    '只输出一个 JSON 对象，不要任何解释或代码块，字段如下：',
    '{"score": 数字, "matchedPoints": ["命中的采分点文本"], "missedPoints": ["遗漏的采分点文本"], "feedback": "中文讲评，指出失分原因与改进方向", "confidence": 0~1 的小数}',
    `满分 ${maxScore} 分。score 必须在 0 到 ${maxScore} 之间。`,
    'matchedPoints 与 missedPoints 必须使用下方给出的采分点原文（若采分点为空，则用简短要点文本）。',
  ].join('\n');
  const user = [
    `题目${questionNumber ? `（第 ${questionNumber} 题` : '（'}${subjectName ? `，${subjectName}` : ''}）：`,
    stem || '（无题干文本，仅凭采分点评分）',
    '',
    `官方答案/解析：\n${answer || '（未提供）'}`,
    '',
    `采分点：\n${rubricLines}`,
  ].join('\n');
  return [
    { role: 'system', content: system },
    { role: 'user', content: user },
  ];
}

function extractJson(content) {
  const text = String(content ?? '').trim();
  if (!text) return null;
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const body = fenced ? fenced[1] : text;
  try {
    return JSON.parse(body);
  } catch {
    const start = body.indexOf('{');
    const end = body.lastIndexOf('}');
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(body.slice(start, end + 1));
      } catch {
        return null;
      }
    }
    return null;
  }
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return json(res, 405, { error: 'method_not_allowed' });

  let body;
  try {
    body = await readBody(req);
  } catch (err) {
    return json(res, err?.status || 400, { error: err?.message || 'invalid_request' });
  }

  const sessionId = String(body?.sessionId ?? '').trim();
  const questionId = String(body?.questionId ?? '').trim();
  if (!sessionId || !questionId) return json(res, 400, { error: 'missing_ids' });

  const secret = gradeSecret();
  const token = req.headers?.['x-zx-grade-token'] || body?.token;
  if (secret) {
    const claims = verifyGradeToken(token, secret);
    if (!claims || claims.sessionId !== sessionId || claims.questionId !== questionId) {
      return json(res, 401, { error: 'invalid_grade_token' });
    }
  } else if (!sameOriginRequest(req)) {
    return json(res, 403, { error: 'invalid_origin' });
  }

  const apiKey = String(process.env.OPENAI_API_KEY || '').trim();
  if (!apiKey) {
    // 无 Key 降级：HTTP 200，前端按 code 展示「未配置」并允许改用自评
    return json(res, 200, { ok: false, code: 'ai_not_configured', error: 'ai_not_configured' });
  }

  if (!rateLimitOk(sessionId)) {
    return json(res, 429, { ok: false, code: 'rate_limited', error: 'rate_limited' });
  }

  const maxScore = Math.max(1, Math.min(60, Math.round(Number(body?.maxScore) || 0) || 10));
  const rubric = clampRubric(body?.rubric);
  const payload = {
    stem: String(body?.stem ?? '').slice(0, MAX_STEM_CHARS),
    answer: String(body?.answer ?? '').slice(0, MAX_STEM_CHARS),
    rubric,
    maxScore,
    subjectName: String(body?.subjectName ?? '').slice(0, 40),
    questionNumber: Number(body?.questionNumber) || 0,
  };

  const model = modelName();
  const startedAt = Date.now();
  try {
    const upstream = await fetch(`${baseUrl()}/chat/completions`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        temperature: 0.1,
        response_format: { type: 'json_object' },
        messages: buildMessages(payload),
      }),
      signal: AbortSignal.timeout(25_000),
    });
    if (!upstream.ok) {
      const detail = await upstream.text().catch(() => '');
      return json(res, 502, {
        ok: false,
        code: 'ai_upstream_error',
        error: 'ai_upstream_error',
        status: upstream.status,
        detail: detail.slice(0, 300),
      });
    }
    const data = await upstream.json().catch(() => null);
    const content = data?.choices?.[0]?.message?.content ?? '';
    const parsed = extractJson(content);
    const grading = sanitizeGrading(parsed, { maxScore, rubric });
    return json(res, 200, {
      ok: true,
      grading: {
        ...grading,
        model: String(data?.model || model),
      },
      latencyMs: Date.now() - startedAt,
    });
  } catch (err) {
    const timeout = err?.name === 'TimeoutError' || err?.name === 'AbortError';
    return json(res, timeout ? 504 : 502, {
      ok: false,
      code: timeout ? 'ai_timeout' : 'ai_upstream_unreachable',
      error: timeout ? 'ai_timeout' : 'ai_upstream_unreachable',
    });
  }
}

/** 生成签名用随机串（供测试/调试） */
export function randomNonce() {
  return randomBytes(8).toString('hex');
}
