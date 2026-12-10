/* 내 취향 맞히기 — Cloudflare Worker API (KV 저장)
 *
 *   POST /api/result   { quiz, nick, answers[] }  → { ok, s, t }
 *   GET  /api/results?q=<quiz>                    → { ok, items:[{n,s,t}], count }
 *   GET  /api/health                              → { ok, entries }
 *
 * 배포: Cloudflare Workers + KV 바인딩 QUIZ_KV (앱팩 공용 계정)
 */

const TOTAL = 20;
const MAX_ENTRIES = 300;
const MAX_BODY = 4096;
const TTL = 60 * 60 * 24 * 365; // 1년

function allowedOrigin(origin) {
  if (!origin) return '';
  let host = '';
  try { host = new URL(origin).hostname; } catch (e) { return ''; }
  if (host === 'taste-quiz.pages.dev' || host.endsWith('.taste-quiz.pages.dev')) return origin;
  if (host === 'localhost' || host === '127.0.0.1') return origin;
  return '';
}

function headers(origin) {
  const h = {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff'
  };
  if (origin) {
    h['access-control-allow-origin'] = origin;
    h['access-control-allow-methods'] = 'GET, POST, OPTIONS';
    h['access-control-allow-headers'] = 'content-type';
    h['access-control-max-age'] = '86400';
    h['vary'] = 'Origin';
  }
  return h;
}

function json(body, status, origin) {
  return new Response(JSON.stringify(body), { status: status || 200, headers: headers(origin) });
}

function b64urlToBytes(str) {
  const s = String(str).replace(/-/g, '+').replace(/_/g, '/');
  const pad = s.length % 4 ? '='.repeat(4 - (s.length % 4)) : '';
  const bin = atob(s + pad);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function readQuiz(quiz) {
  if (typeof quiz !== 'string' || quiz.length < 16 || quiz.length > 600) return null;
  if (!/^[A-Za-z0-9_-]+$/.test(quiz)) return null;
  try {
    const obj = JSON.parse(new TextDecoder().decode(b64urlToBytes(quiz)));
    if (!obj || obj.v !== 1) return null;
    if (typeof obj.n !== 'string' || !obj.n.trim() || obj.n.length > 12) return null;
    if (!Array.isArray(obj.a) || obj.a.length !== TOTAL) return null;
    for (const v of obj.a) if (!(v >= 0 && v <= 3)) return null;
    return { n: obj.n.trim(), a: obj.a };
  } catch (e) {
    return null;
  }
}

function cleanNick(nick) {
  if (typeof nick !== 'string') return '';
  const s = nick.replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, 10);
  return s.length >= 2 ? s : '';
}

async function quizId(quiz) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(quiz));
  return [...new Uint8Array(buf)].slice(0, 8).map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function createResult(request, env, origin) {
  let body;
  const text = await request.text();
  if (text.length > MAX_BODY) return json({ error: 'too_large' }, 413, origin);
  try { body = JSON.parse(text); } catch (e) { return json({ error: 'bad_json' }, 400, origin); }
  if (!body || typeof body !== 'object') return json({ error: 'bad_body' }, 400, origin);

  const quiz = readQuiz(body.quiz);
  if (!quiz) return json({ error: 'bad_quiz' }, 400, origin);

  const nick = cleanNick(body.nick);
  if (!nick) return json({ error: 'bad_nick' }, 400, origin);

  const answers = body.answers;
  if (!Array.isArray(answers) || answers.length !== TOTAL) return json({ error: 'bad_answers' }, 400, origin);
  let score = 0;
  for (let i = 0; i < TOTAL; i++) {
    const v = answers[i];
    if (!(Number.isInteger(v) && v >= 0 && v <= 3)) return json({ error: 'bad_answers' }, 400, origin);
    if (v === quiz.a[i]) score++;
  }

  const qid = await quizId(body.quiz);
  const prefix = `r:${qid}:`;

  if (env.QUIZ_KV) {
    const listed = await env.QUIZ_KV.list({ prefix, limit: 1000 });
    if (listed.keys.length >= MAX_ENTRIES) return json({ error: 'quiz_full' }, 429, origin);
  }

  const t = Date.now();
  const key = `${prefix}${t.toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const record = JSON.stringify({ n: nick, s: score, t });

  if (env.QUIZ_KV) {
    await env.QUIZ_KV.put(key, record, { expirationTtl: TTL });
  }

  return json({ ok: true, s: score, t, total: TOTAL }, 200, origin);
}

async function listResults(url, env, origin) {
  const q = url.searchParams.get('q') || '';
  if (!readQuiz(q)) return json({ error: 'bad_quiz' }, 400, origin);
  const qid = await quizId(q);
  const prefix = `r:${qid}:`;
  if (!env.QUIZ_KV) return json({ ok: true, items: [], count: 0 }, 200, origin);

  const listed = await env.QUIZ_KV.list({ prefix, limit: 1000 });
  const keys = listed.keys.slice(0, MAX_ENTRIES).map((k) => k.name);
  const items = [];
  for (let i = 0; i < keys.length; i += 40) {
    const chunk = keys.slice(i, i + 40);
    const vals = await Promise.all(chunk.map((k) => env.QUIZ_KV.get(k)));
    for (const raw of vals) {
      if (!raw) continue;
      try {
        const o = JSON.parse(raw);
        if (o && typeof o.n === 'string' && Number.isFinite(o.s) && Number.isFinite(o.t)) {
          items.push({ n: o.n, s: o.s, t: o.t });
        }
      } catch (e) {}
    }
  }
  items.sort((a, b) => (b.s - a.s) || (a.t - b.t));
  return json({ ok: true, items, count: items.length }, 200, origin);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const origin = allowedOrigin(request.headers.get('Origin') || '');

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: headers(origin) });
    }
    if (url.pathname === '/api/health') {
      return json({ ok: true, kv: !!env.QUIZ_KV }, 200, origin);
    }
    if (url.pathname === '/api/result' && request.method === 'POST') {
      return createResult(request, env, origin);
    }
    if (url.pathname === '/api/results' && request.method === 'GET') {
      return listResults(url, env, origin);
    }
    return json({ error: 'not_found' }, 404, origin);
  }
};
