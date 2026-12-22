import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => readFileSync(path.join(root, rel), 'utf8');

/** 用 node:http 起一个临时服务器，把 handler 挂到 /api/grade 上，返回 { url, close } */
async function startGradeServer(handler) {
  const server = createServer(async (req, res) => {
    try {
      await handler(req, res);
    } catch (err) {
      res.statusCode = 500;
      res.end(JSON.stringify({ error: 'test_handler_error', message: String(err?.message ?? err) }));
    }
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  return {
    url: `http://127.0.0.1:${port}`,
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}

/** 拦截 globalThis.fetch，模拟 OpenAI 兼容上游（仅拦截非本地地址，测试自身的 HTTP 请求走真实 fetch） */
function withMockFetch(responder, fn) {
  const original = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    const target = String(url);
    if (target.startsWith('http://127.0.0.1')) {
      return original(url, init);
    }
    return responder(target, init);
  };
  return Promise.resolve()
    .then(fn)
    .finally(() => {
      globalThis.fetch = original;
    });
}

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

test('api/grade.js：模块存在且导出 handler / 签名工具', async () => {
  assert.ok(existsSync(path.join(root, 'api/grade.js')), 'api/grade.js 应存在');
  const mod = await import('../api/grade.js');
  assert.equal(typeof mod.default, 'function');
  assert.equal(typeof mod.signGradeRequest, 'function');
  assert.equal(typeof mod.verifyGradeToken, 'function');
});

test('server.mjs：/api/grade 已注册进 API_ROUTES', () => {
  const server = read('server.mjs');
  assert.match(server, /import gradeHandler from '\.\/api\/grade\.js';/);
  assert.match(server, /'\/api\/grade': gradeHandler/);
});

test('签名 token：签发 → 验证通过；篡改/过期/缺密钥 → 失败', async () => {
  const { signGradeRequest, verifyGradeToken } = await import('../api/grade.js');
  const secret = 'x'.repeat(48);
  const now = 1_700_000_000_000;
  const token = signGradeRequest({ sessionId: 'sess-1', questionId: 'q-1', expiresAt: now + 60_000 }, secret, now);
  const claims = verifyGradeToken(token, secret, now + 1000);
  assert.deepEqual(claims, { sessionId: 'sess-1', questionId: 'q-1', expiresAt: now + 60_000 });

  // 过期
  assert.equal(verifyGradeToken(token, secret, now + 61_000), null);
  // 篡改 payload
  const [raw, sig] = token.split('.');
  const forged = Buffer.from(JSON.stringify({ s: 'sess-1', q: 'q-2', e: now + 60_000 })).toString('base64url');
  assert.equal(verifyGradeToken(`${forged}.${sig}`, secret, now + 1000), null);
  // 缺密钥 / 乱码
  assert.equal(verifyGradeToken(token, null, now + 1000), null);
  assert.equal(verifyGradeToken('not-a-token', secret, now + 1000), null);
  assert.equal(verifyGradeToken(raw, secret, now + 1000), null);
});

test('POST /api/grade：无 OPENAI_API_KEY → 200 + ai_not_configured（前端可降级）', async () => {
  const handler = (await import('../api/grade.js')).default;
  const saved = { ...process.env };
  delete process.env.OPENAI_API_KEY;
  delete process.env.ZHIXING_GRADE_SECRET;
  delete process.env.ZHIXING_SESSION_SECRET;
  delete process.env.ZHIXING_SYNC_SECRET;
  const srv = await startGradeServer(handler);
  try {
    const res = await fetch(`${srv.url}/api/grade`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ sessionId: 'sess-1', questionId: 'q-1', maxScore: 10 }),
    });
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.ok, false);
    assert.equal(body.code, 'ai_not_configured');
  } finally {
    await srv.close();
    Object.assign(process.env, saved);
  }
});

test('POST /api/grade：方法不对 → 405；缺 id → 400；坏 JSON → 400', async () => {
  const handler = (await import('../api/grade.js')).default;
  const srv = await startGradeServer(handler);
  try {
    const get = await fetch(`${srv.url}/api/grade`);
    assert.equal(get.status, 405);

    const missing = await fetch(`${srv.url}/api/grade`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ questionId: 'q-1' }),
    });
    assert.equal(missing.status, 400);
    assert.equal((await missing.json()).error, 'missing_ids');

    const bad = await fetch(`${srv.url}/api/grade`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{not json',
    });
    assert.equal(bad.status, 400);
    assert.equal((await bad.json()).error, 'invalid_json');
  } finally {
    await srv.close();
  }
});

test('POST /api/grade：成功路径 —— 调用 OpenAI 兼容上游，按采分点钳制得分并清洗 JSON', async () => {
  const handler = (await import('../api/grade.js')).default;
  const saved = { ...process.env };
  process.env.OPENAI_API_KEY = 'sk-test-123';
  process.env.OPENAI_BASE_URL = 'https://mock.example/v1/';
  process.env.OPENAI_MODEL = 'mock-model';
  delete process.env.ZHIXING_GRADE_SECRET;
  delete process.env.ZHIXING_SESSION_SECRET;
  delete process.env.ZHIXING_SYNC_SECRET;
  delete process.env.ZHIXING_ORIGIN;
  delete process.env.APP_ORIGIN;

  const calls = [];
  const srv = await startGradeServer(handler);
  try {
    await withMockFetch(
      async (url, init) => {
        calls.push({ url, init });
        const payload = JSON.parse(init.body);
        assert.equal(payload.model, 'mock-model');
        assert.equal(payload.response_format.type, 'json_object');
        assert.equal(payload.messages[0].role, 'system');
        assert.ok(payload.messages[1].content.includes('采分点'));
        const content = JSON.stringify({
          score: 7.4,
          matchedPoints: ['要点A', '要点A', ' 要点B '],
          missedPoints: ['要点C', ''],
          feedback: '  思路清晰，但缺少要点C。  ',
          confidence: 82,
        });
        return jsonResponse({
          model: 'mock-model-2026',
          choices: [{ message: { content: '```json\n' + content + '\n```' } }],
        });
      },
      async () => {
        const res = await fetch(`${srv.url}/api/grade`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            sessionId: 'sess-1',
            questionId: 'q-1',
            questionNumber: 17,
            subjectName: '物理',
            maxScore: 10,
            stem: '题干文本',
            answer: '参考答案',
            rubric: [
              { id: 'p1', text: '要点A', score: 3 },
              { id: 'p2', text: '要点B', score: 3 },
              { id: 'p3', text: '要点C', score: 4 },
            ],
          }),
        });
        assert.equal(res.status, 200);
        const body = await res.json();
        assert.equal(body.ok, true);
        // rubric 模式折中：模型分 7.4，命中要点 A+B = 6 → (7.4+6)/2 = 6.7 → round = 7
        assert.equal(body.grading.score, 7);
        assert.equal(body.grading.maxScore, 10);
        assert.deepEqual(body.grading.matchedPoints, ['要点A', '要点B']);
        assert.deepEqual(body.grading.missedPoints, ['要点C']);
        assert.equal(body.grading.feedback, '思路清晰，但缺少要点C。');
        assert.equal(body.grading.confidence, 0.82);
        assert.equal(body.grading.model, 'mock-model-2026');
        assert.ok(typeof body.latencyMs === 'number');
      },
    );
    assert.equal(calls.length, 1);
    assert.equal(calls[0].url, 'https://mock.example/v1/chat/completions');
    assert.equal(calls[0].init.headers.authorization, 'Bearer sk-test-123');
  } finally {
    await srv.close();
    Object.assign(process.env, saved);
  }
});

test('POST /api/grade：模型越界得分被钳制到 [0, maxScore]；无 rubric 时保留原分', async () => {
  const handler = (await import('../api/grade.js')).default;
  const saved = { ...process.env };
  process.env.OPENAI_API_KEY = 'sk-test-123';
  delete process.env.ZHIXING_GRADE_SECRET;
  delete process.env.ZHIXING_SESSION_SECRET;
  delete process.env.ZHIXING_SYNC_SECRET;
  const srv = await startGradeServer(handler);
  try {
    let score = 99;
    await withMockFetch(
      async () =>
        jsonResponse({
          choices: [{ message: { content: JSON.stringify({ score, matchedPoints: [], missedPoints: [], feedback: 'ok' }) } }],
        }),
      async () => {
        const res = await fetch(`${srv.url}/api/grade`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ sessionId: 's', questionId: 'q', maxScore: 8, rubric: [] }),
        });
        const body = await res.json();
        assert.equal(body.ok, true);
        assert.equal(body.grading.score, 8);
        score = -5;
        const res2 = await fetch(`${srv.url}/api/grade`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ sessionId: 's', questionId: 'q', maxScore: 8, rubric: [] }),
        });
        const body2 = await res2.json();
        assert.equal(body2.grading.score, 0);
      },
    );
  } finally {
    await srv.close();
    Object.assign(process.env, saved);
  }
});

test('POST /api/grade：上游非 2xx → 502 ai_upstream_error；超时/网络错 → 504/502', async () => {
  const handler = (await import('../api/grade.js')).default;
  const saved = { ...process.env };
  process.env.OPENAI_API_KEY = 'sk-test-123';
  process.env.ZHIXING_GRADE_MAX_PER_HOUR = '50';
  delete process.env.ZHIXING_GRADE_SECRET;
  delete process.env.ZHIXING_SESSION_SECRET;
  delete process.env.ZHIXING_SYNC_SECRET;
  const srv = await startGradeServer(handler);
  try {
    await withMockFetch(
      async () => new Response('rate limit exceeded', { status: 429 }),
      async () => {
        const res = await fetch(`${srv.url}/api/grade`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ sessionId: 's-upstream-error', questionId: 'q', maxScore: 5 }),
        });
        assert.equal(res.status, 502);
        const body = await res.json();
        assert.equal(body.ok, false);
        assert.equal(body.code, 'ai_upstream_error');
        assert.equal(body.status, 429);
      },
    );
    await withMockFetch(
      async () => {
        const err = new Error('timed out');
        err.name = 'TimeoutError';
        throw err;
      },
      async () => {
        const res = await fetch(`${srv.url}/api/grade`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ sessionId: 's-upstream-error', questionId: 'q', maxScore: 5 }),
        });
        assert.equal(res.status, 504);
        assert.equal((await res.json()).code, 'ai_timeout');
      },
    );
  } finally {
    await srv.close();
    Object.assign(process.env, saved);
  }
});

test('POST /api/grade：配置签名密钥时，无 token/错 token → 401；正确 token → 放行', async () => {
  const handler = (await import('../api/grade.js')).default;
  const { signGradeRequest } = await import('../api/grade.js');
  const saved = { ...process.env };
  process.env.OPENAI_API_KEY = 'sk-test-123';
  process.env.ZHIXING_GRADE_MAX_PER_HOUR = '50';
  process.env.ZHIXING_GRADE_SECRET = 'z'.repeat(40);
  const srv = await startGradeServer(handler);
  try {
    const body = { sessionId: 'sess-9', questionId: 'q-9', maxScore: 5 };
    const noToken = await fetch(`${srv.url}/api/grade`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
    assert.equal(noToken.status, 401);
    assert.equal((await noToken.json()).error, 'invalid_grade_token');

    const wrong = await fetch(`${srv.url}/api/grade`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-zx-grade-token': 'bad.token' },
      body: JSON.stringify(body),
    });
    assert.equal(wrong.status, 401);

    const token = signGradeRequest({ sessionId: 'sess-9', questionId: 'q-9' }, process.env.ZHIXING_GRADE_SECRET);
    await withMockFetch(
      async () =>
        jsonResponse({
          choices: [{ message: { content: JSON.stringify({ score: 3, matchedPoints: [], missedPoints: [], feedback: '' }) } }],
        }),
      async () => {
        const ok = await fetch(`${srv.url}/api/grade`, {
          method: 'POST',
          headers: { 'content-type': 'application/json', 'x-zx-grade-token': token },
          body: JSON.stringify(body),
        });
        assert.equal(ok.status, 200);
        const payload = await ok.json();
        assert.equal(payload.ok, true);
        assert.equal(payload.grading.score, 3);
      },
    );
  } finally {
    await srv.close();
    Object.assign(process.env, saved);
  }
});

test('POST /api/grade：每会话每小时限流（ZHIXING_GRADE_MAX_PER_HOUR）', async () => {
  const handler = (await import('../api/grade.js')).default;
  const saved = { ...process.env };
  process.env.OPENAI_API_KEY = 'sk-test-123';
  process.env.ZHIXING_GRADE_MAX_PER_HOUR = '2';
  delete process.env.ZHIXING_GRADE_SECRET;
  delete process.env.ZHIXING_SESSION_SECRET;
  delete process.env.ZHIXING_SYNC_SECRET;
  const srv = await startGradeServer(handler);
  try {
    await withMockFetch(
      async () =>
        jsonResponse({
          choices: [{ message: { content: JSON.stringify({ score: 1, matchedPoints: [], missedPoints: [], feedback: '' }) } }],
        }),
      async () => {
        for (let i = 0; i < 2; i += 1) {
          const res = await fetch(`${srv.url}/api/grade`, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ sessionId: 'sess-rate', questionId: `q-${i}`, maxScore: 5 }),
          });
          assert.equal(res.status, 200);
        }
        const third = await fetch(`${srv.url}/api/grade`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ sessionId: 'sess-rate', questionId: 'q-2', maxScore: 5 }),
        });
        assert.equal(third.status, 429);
        assert.equal((await third.json()).code, 'rate_limited');
      },
    );
  } finally {
    await srv.close();
    Object.assign(process.env, saved);
  }
});

test('src/papers/grading.ts：纯函数解析与归一（buildGradePayload / parseGradeResponse / normalizeAiGrading / mergeAiGradingResult / aiGradingSummary）', () => {
  const src = read('src/papers/grading.ts');
  assert.match(src, /export function buildGradePayload/);
  assert.match(src, /export function parseGradeResponse/);
  assert.match(src, /export function normalizeAiGrading/);
  assert.match(src, /export function mergeAiGradingResult/);
  assert.match(src, /export function aiGradingSummary/);
  assert.match(src, /export function applyAdoptedMissedRubrics/);
  assert.match(src, /export async function requestAiGrading/);
  assert.match(src, /'\/api\/grade'/);
  assert.match(src, /ai_not_configured/);
  assert.match(src, /ai_upstream_error/);
  assert.match(src, /rate_limited/);
  assert.match(src, /invalid_grade_token/);
  // 请求体字段与后端契约一致
  for (const key of ['sessionId', 'questionId', 'questionNumber', 'subjectName', 'maxScore', 'stem', 'answer', 'rubric']) {
    assert.match(src, new RegExp(`${key}:`), `payload 应包含 ${key}`);
  }
});

test('src/views/PaperResult.tsx：AI 参考打分卡可操作 + 采纳沉淀（Phase 2）', () => {
  const src = read('src/views/PaperResult.tsx');
  assert.match(src, /import \{[\s\S]*?applyAdoptedMissedRubrics[\s\S]*?\} from '\.\.\/papers\/grading';/);
  assert.match(src, /requestAiGrading\(/);
  assert.match(src, /buildGradePayload\(/);
  assert.match(src, /mergeAiGradingResult\(/);
  assert.match(src, /aiGradingSummary\(/);
  assert.match(src, /applyAdoptedMissedRubrics\(/);
  assert.match(src, /aiAdoptedMissed/);
  // 卡片按钮文案与状态
  assert.match(src, /AI 参考打分/);
  assert.match(src, /AI 评卷中…/);
  assert.match(src, /重新评卷/);
  assert.match(src, /重试 AI 评卷/);
  assert.match(src, /采纳 .* 个遗漏点/);
  assert.match(src, /遗漏点已采纳/);
  assert.match(src, /已采纳/);
  assert.match(src, /onGrade=\{\(\) => void requestGrade\(question\)\}/);
  assert.match(src, /onAdoptMissed=\{\(points\) => adoptMissedPoints\(question, points\)\}/);
  // 仍保留 Phase 1 的静态断言锚点
  for (const token of [
    'session.aiGradings',
    'ai-grading-card',
    'ai-grading-badge',
    'self-grade-rubric',
    'Phase 2',
  ]) {
    assert.ok(src.includes(token), `应保留 ${token}`);
  }
});

test('src/papers/exam.ts + styles-exam.css：aiAdoptedMissed 字段与操作区样式', () => {
  const exam = read('src/papers/exam.ts');
  assert.match(exam, /aiGradings\?: Record<string, AiGradingResult>;/);
  assert.match(exam, /aiAdoptedMissed\?: Record<string, string\[\]>;/);
  const css = read('src/styles-exam.css');
  for (const cls of [
    '.ai-grading-actions',
    '.ai-grading-btn',
    '.ai-grading-btn--primary',
    '.ai-grading-missed',
    '.ai-grading-missed-list',
    '.ai-grading-adopted',
  ]) {
    assert.ok(css.includes(cls), `样式应包含 ${cls}`);
  }
  assert.match(css, /\.ai-grading-btn:focus-visible/);
  assert.match(css, /@media \(max-width: 719px\)[\s\S]*\.ai-grading-btn \{[^}]*min-height: 40px;/);
});

test('api/grade.js：不写死密钥，只读 process.env（安全契约）', () => {
  const src = read('api/grade.js');
  assert.match(src, /process\.env\.OPENAI_API_KEY/);
  assert.match(src, /process\.env\.OPENAI_BASE_URL/);
  assert.match(src, /AbortSignal\.timeout\(/);
  assert.doesNotMatch(src, /sk-[A-Za-z0-9]{10,}/, '不应包含真实密钥');
  // 响应不带 no-store 以外的东西，且错误码齐全
  for (const code of ['ai_not_configured', 'ai_upstream_error', 'ai_timeout', 'rate_limited', 'invalid_grade_token']) {
    assert.ok(src.includes(code), `应包含错误码 ${code}`);
  }
});
