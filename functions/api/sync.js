// LEXICON 同期 API（Cloudflare Pages Functions + D1）。旧 Vercel 版 api/sync.js の移植。
// ・同期コードごとに一つの文書を D1 の一行に置き、端末から届いた差分と併合して返す
// ・コードそのものは保存しない（sha256 を取った値を置き場所の名にする。旧版と同じ式なので、行を移しても場所が一致する）
// ・新しい同期先を作れるのは管理鍵（Pages の秘密値 SYNC_ADMIN_KEY）を持つ者だけ
// ・書き込みは版番号（ver）が一致したときだけ行い、同時に二台が送っても一方の記録を上書きで失わない
import { syncMerge } from '../_lib/merge.js';

const MAX_BYTES = 1800000;   // D1 の一行は 2MB まで。余裕を残す
const CODE_LEN = 24;
const enc = new TextEncoder();

function json(obj, status = 200) {
  return new Response(JSON.stringify(obj), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
}
function normCode(s) { return String(s || '').toUpperCase().replace(/0/g, 'O').replace(/1/g, 'I').replace(/8/g, 'B').replace(/[^A-Z2-7]/g, ''); }
async function pathOf(code) {
  const h = await crypto.subtle.digest('SHA-256', enc.encode('lexicon-sync:' + code));
  return 'sync/' + [...new Uint8Array(h)].map(b => b.toString(16).padStart(2, '0')).join('') + '.json';
}
// 長さと内容を、早期に抜けずに比べる（時間差から鍵を探られないため）
function safeEq(a, b) {
  const x = enc.encode(String(a || '')), y = enc.encode(String(b || ''));
  if (!y.length || x.length !== y.length) return false;
  let d = 0; for (let i = 0; i < x.length; i++) d |= x[i] ^ y[i];
  return d === 0;
}
function obj(x) { return x && typeof x === 'object' && !Array.isArray(x) ? x : {}; }
// 届いた文書の形だけを整える（値の中身は併合が扱う）
function clean(d) {
  d = obj(d);
  const reads = {};
  for (const [k, v] of Object.entries(obj(d.reads))) if (Array.isArray(v)) reads[k] = v.filter(x => x && typeof x === 'object');
  const set = d.set && typeof d.set === 'object' && !Array.isArray(d.set) ? d.set : null;
  return { v: 1, cards: obj(d.cards), del: obj(d.del), gcards: obj(d.gcards), gdel: obj(d.gdel), set, reads };
}
const sleep = ms => new Promise(r => setTimeout(r, ms));

export async function onRequestPost({ request, env }) {
  try { return await handle(request, env); }
  catch (e) { console.error(e); return json({ error: 'server' }, 500); }
}
// POST 以外は 405
export async function onRequest({ request }) {
  return new Response(null, { status: 405, headers: { Allow: 'POST' } });
}

async function handle(request, env) {
  if ((+request.headers.get('content-length') || 0) > MAX_BYTES) return json({ error: 'too large' }, 413);
  if (!request.body) return json({ error: 'bad request' }, 400);
  const reader = request.body.getReader(), chunks = [];
  let size = 0, body;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_BYTES) { await reader.cancel(); return json({ error: 'too large' }, 413); }
      chunks.push(value);
    }
    const all = new Uint8Array(size); let o = 0; for (const c of chunks) { all.set(c, o); o += c.byteLength; }
    body = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(all));
  } catch { return json({ error: 'bad request' }, 400); }
  if (!body || typeof body !== 'object' || Array.isArray(body)) return json({ error: 'bad request' }, 400);
  const code = normCode(body.code);
  if (code.length !== CODE_LEN) return json({ error: 'bad code' }, 400);
  const path = await pathOf(code);
  const DB = env.DB;
  if (!DB) return json({ error: 'server' }, 500);

  if (body.op === 'create' || body.op === 'delete') {
    if (!safeEq(body.admin, env.SYNC_ADMIN_KEY)) return json({ error: 'forbidden' }, 403);
    if (body.op === 'delete') {   // 同期先と、その学習記録（rev）を一緒に消す
      await DB.batch([DB.prepare('DELETE FROM rev WHERE owner=?1').bind(path), DB.prepare('DELETE FROM sync WHERE path=?1').bind(path)]);
      return json({ ok: true });
    }
    const r = await DB.prepare('INSERT INTO sync(path,doc,ver) VALUES(?1,?2,0) ON CONFLICT(path) DO NOTHING')
      .bind(path, JSON.stringify(syncMerge({}, {}))).run();
    return r.meta.changes === 1 ? json({ ok: true }) : json({ error: 'exists' }, 409);
  }

  if (body.op !== 'sync' || !body.doc || typeof body.doc !== 'object' || Array.isArray(body.doc))
    return json({ error: 'bad request' }, 400);
  const incoming = clean(body.doc);
  for (let i = 0; i < 8; i++) {
    if (i) await sleep(Math.min(600, 60 * 2 ** (i - 1)) * (0.5 + Math.random()));
    const cur = await DB.prepare('SELECT doc, ver FROM sync WHERE path=?1').bind(path).first();
    if (!cur) return json({ error: 'not found' }, 404);
    const curDoc = JSON.parse(cur.doc);
    const merged = syncMerge(curDoc, incoming);
    const text = JSON.stringify(merged);
    if (enc.encode(text).length > MAX_BYTES) return json({ error: 'too large' }, 413);
    if (text === cur.doc || text === JSON.stringify(curDoc)) return json({ doc: merged });
    const r = await DB.prepare('UPDATE sync SET doc=?1, ver=ver+1 WHERE path=?2 AND ver=?3').bind(text, path, cur.ver).run();
    if (r.meta.changes === 1) return json({ doc: merged });
    console.warn('sync-conflict', i, cur.ver);
  }
  return json({ error: 'busy' }, 409);
}
