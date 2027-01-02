// LEXICON 学習記録 API（Cloudflare Pages Functions + D1）。追記のみの集合を端末間で受け渡す。
// ・同期先（/api/sync で作った同期コード）が存在する者だけが読み書きできる。コードは保存せず、sha256 を owner にする
// ・行は端末が付けた id で一意。同じ行を何度送っても 1 行（冪等）。順序が入れ替わっても結果は同じ（和集合）
// ・op: 'log'（行を送り、cursor 以降の行を受け取る）／ 'stats'（日別の量・つまずいた語。集計は SQL）
const MAX_BODY = 200000;      // 本文の上限（バイト）
const MAX_ROWS = 300;         // 1 回に送れる行数。D1 の問い合わせ回数（無料枠 50）を超えないため（12 行 ×25 本）
const PER_STMT = 12;          // D1 の束縛値は 1 文 100 個まで。8 列 × 12 行 = 96
const MAX_OWNER_ROWS = 500000;
const PULL = 1000;
const CODE_LEN = 24;
const enc = new TextEncoder();
const ID_RE = /^[A-Za-z0-9_.-]{1,40}$/;
const W_RE = /^[a-z]:[^\u0000-\u001f]{1,80}$/;
const T_MIN = Date.UTC(2020, 0, 1);

function json(obj, status = 200) {
  return new Response(JSON.stringify(obj), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
}
function normCode(s) { return String(s || '').toUpperCase().replace(/0/g, 'O').replace(/1/g, 'I').replace(/8/g, 'B').replace(/[^A-Z2-7]/g, ''); }
async function pathOf(code) {
  const h = await crypto.subtle.digest('SHA-256', enc.encode('lexicon-sync:' + code));
  return 'sync/' + [...new Uint8Array(h)].map(b => b.toString(16).padStart(2, '0')).join('') + '.json';
}
const int = (x, lo, hi) => (Number.isInteger(x) && x >= lo && x <= hi) ? x : null;

// 1 行を検査して整える。不正なら null
export function cleanRow(r, now) {
  if (!r || typeof r !== 'object' || Array.isArray(r)) return null;
  if (typeof r.id !== 'string' || !ID_RE.test(r.id)) return null;
  if (typeof r.w !== 'string' || !W_RE.test(r.w)) return null;
  const t = int(r.t, T_MIN, now + 86400000), k = int(r.k, 0, 3);
  if (t === null || k === null) return null;
  const ok = r.ok === null || r.ok === undefined ? null : int(r.ok, 0, 1);
  const ms = r.ms === null || r.ms === undefined ? null : int(r.ms, 0, 600000);
  const j = r.j === null || r.j === undefined ? null : int(r.j, 0, 2);
  if ((r.ok != null && ok === null) || (r.ms != null && ms === null) || (r.j != null && j === null)) return null;
  return { id: r.id, t, w: r.w, k, ok, ms, j };
}

export async function onRequestPost({ request, env }) {
  try { return await handle(request, env); }
  catch (e) { console.error(e); return json({ error: 'server' }, 500); }
}
export async function onRequest() { return new Response(null, { status: 405, headers: { Allow: 'POST' } }); }

async function handle(request, env) {
  if ((+request.headers.get('content-length') || 0) > MAX_BODY) return json({ error: 'too large' }, 413);
  if (!request.body) return json({ error: 'bad request' }, 400);
  const reader = request.body.getReader(), chunks = [];
  let size = 0, body;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_BODY) { await reader.cancel(); return json({ error: 'too large' }, 413); }
      chunks.push(value);
    }
    const all = new Uint8Array(size); let o = 0; for (const c of chunks) { all.set(c, o); o += c.byteLength; }
    body = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(all));
  } catch { return json({ error: 'bad request' }, 400); }
  if (!body || typeof body !== 'object' || Array.isArray(body)) return json({ error: 'bad request' }, 400);
  const code = normCode(body.code);
  if (code.length !== CODE_LEN) return json({ error: 'bad code' }, 400);
  const DB = env.DB;
  if (!DB) return json({ error: 'server' }, 500);
  const owner = await pathOf(code);
  const has = await DB.prepare('SELECT 1 AS x FROM sync WHERE path=?1').bind(owner).first();
  if (!has) return json({ error: 'not found' }, 404);

  if (body.op === 'stats') return stats(DB, owner);
  if (body.op !== 'log') return json({ error: 'bad request' }, 400);

  const since = Number.isInteger(body.since) && body.since >= 0 ? body.since : 0;
  const rowsIn = body.rows === undefined ? [] : body.rows;
  if (!Array.isArray(rowsIn) || rowsIn.length > MAX_ROWS) return json({ error: 'bad request' }, 400);
  const now = Date.now(), rows = [], seen = new Set();
  let dropped = 0;
  for (const r of rowsIn) {
    const c = cleanRow(r, now);
    if (!c || seen.has(c.id)) { dropped++; continue; }
    seen.add(c.id); rows.push(c);
  }
  let accepted = 0;
  if (rows.length) {
    const n = (await DB.prepare('SELECT COUNT(*) AS n FROM rev WHERE owner=?1').bind(owner).first()).n;
    if (n + rows.length > MAX_OWNER_ROWS) return json({ error: 'full' }, 413);
    const stmts = [];
    for (let i = 0; i < rows.length; i += PER_STMT) {
      const part = rows.slice(i, i + PER_STMT), args = [];
      const ph = part.map(r => { args.push(owner, r.id, r.t, r.w, r.k, r.ok, r.ms, r.j); return '(?,?,?,?,?,?,?,?)'; }).join(',');
      stmts.push(DB.prepare('INSERT OR IGNORE INTO rev(owner,id,t,w,k,ok,ms,j) VALUES ' + ph).bind(...args));
    }
    for (const res of await DB.batch(stmts)) accepted += res.meta.changes;
  }
  if (body.pull === false) return json({ accepted, dropped, duplicate: rows.length - accepted, rows: [], next: since, more: false });   // 送るだけ（端末は集計をサーバーに任せる）
  const got = await DB.prepare('SELECT seq,id,t,w,k,ok,ms,j FROM rev WHERE owner=?1 AND seq>?2 ORDER BY seq LIMIT ?3')
    .bind(owner, since, PULL + 1).all();
  const list = got.results, more = list.length > PULL;
  if (more) list.pop();
  const next = list.length ? list[list.length - 1].seq : since;
  return json({ accepted, dropped, duplicate: rows.length - accepted, rows: list, next, more });
}

// 日別の量（JST 暦日・直近 90 日）とつまずいた語（直近 90 日の誤答が多い順）
async function stats(DB, owner) {
  const from = Date.now() - 90 * 86400000;
  const total = (await DB.prepare('SELECT COUNT(*) AS n FROM rev WHERE owner=?1').bind(owner).first()).n;
  const days = await DB.prepare(
    "SELECT date((t+32400000)/1000,'unixepoch') AS d, COUNT(*) AS n, SUM(CASE WHEN ok=1 THEN 1 ELSE 0 END) AS right, SUM(CASE WHEN ok=0 OR (ok IS NULL AND j=0) THEN 1 ELSE 0 END) AS wrong " +
    'FROM rev WHERE owner=?1 AND t>=?2 GROUP BY d ORDER BY d').bind(owner, from).all();
  const miss = await DB.prepare(
    'SELECT w, SUM(CASE WHEN ok=0 OR (ok IS NULL AND j=0) THEN 1 ELSE 0 END) AS wrong, COUNT(*) AS n FROM rev WHERE owner=?1 AND t>=?2 AND k IN (0,1,2) ' +
    'GROUP BY w HAVING wrong>0 ORDER BY wrong DESC, n DESC LIMIT 30').bind(owner, from).all();
  return json({ total, days: days.results, miss: miss.results });
}
