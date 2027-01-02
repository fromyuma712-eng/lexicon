// 学習記録 API の結合試験。使い方: node test/log_test.mjs <基底URL> <管理鍵>   試験用の符号で行い、本人の同期先には触れない
const [,, BASE='http://localhost:8799', ADMIN='testadminkey123'] = process.argv;
const code = 'LOGTESTLOGTESTLOGTESTLO'.slice(0, 24).replace(/[018]/g, 'A').padEnd(24, 'C');
const codeB = 'ZZZZLOGTESTZZZZLOGTESTZZ'.slice(0, 24).replace(/[018]/g, 'A');
const sync = (b) => fetch(BASE + '/api/sync', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) }).then(r => r.status);
const log = async (b, raw) => { const r = await fetch(BASE + '/api/log', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: raw ?? JSON.stringify(b) }); let j = null; try { j = await r.json(); } catch {} return { s: r.status, j }; };
let ok = 0, ng = 0; const t = (n, c, x) => { if (c) ok++; else { ng++; console.log('NG', n, JSON.stringify(x)); } };
const now = Date.now();
const row = (id, w = 't:alpha', extra = {}) => ({ id, t: now - 1000, w, k: 0, ok: 1, ms: 1500, j: 2, ...extra });
let r;
r = await fetch(BASE + '/api/log'); t('GET は 405', r.status === 405, r.status);
await sync({ op: 'delete', code, admin: ADMIN }); await sync({ op: 'delete', code: codeB, admin: ADMIN });
r = await log({ op: 'log', code, rows: [row('a1')] }); t('同期先が無ければ 404', r.s === 404, r);
t('同期先の作成', (await sync({ op: 'create', code, admin: ADMIN })) === 200 && (await sync({ op: 'create', code: codeB, admin: ADMIN })) === 200);
r = await log({ op: 'log', code: 'short' }); t('短い符号は 400', r.s === 400, r);
r = await log({ op: 'zzz', code }); t('未知の op は 400', r.s === 400, r);
r = await log({ op: 'log', code, since: 0, rows: [row('A-1'), row('A-2', 't:beta', { ok: 0, j: 0 })] });
t('2 行を保存し、同じ 2 行が返る', r.s === 200 && r.j.accepted === 2 && r.j.rows.length === 2 && r.j.next > 0, r);
const cur = r.j.next;
r = await log({ op: 'log', code, since: cur, rows: [row('A-1'), row('A-2', 't:beta')] });
t('同じ行の再送は冪等（重複 2・新規 0・返却 0）', r.j.accepted === 0 && r.j.duplicate === 2 && r.j.rows.length === 0, r);
r = await log({ op: 'log', code, since: cur, rows: [row('B-1', 'e:gamma')] });
t('別端末の行は cursor 以降で受け取れる', r.j.accepted === 1 && r.j.rows.length === 1 && r.j.rows[0].id === 'B-1', r);
r = await log({ op: 'log', code, since: 0 });
t('cursor 0 で全 3 行（読むだけ）', r.s === 200 && r.j.rows.length === 3 && r.j.accepted === 0, r);
r = await log({ op: 'log', code, since: 0, pull: false, rows: [row('P-1', 'e:push')] });
t('pull:false は保存だけして行を返さない', r.s === 200 && r.j.accepted === 1 && r.j.rows.length === 0, r);
r = await log({ op: 'log', code: codeB, since: 0 });
t('他の同期先の行は見えない', r.s === 200 && r.j.rows.length === 0, r);
// 不正な行は落とす
const bads = [{ ...row('X1'), id: 'bad id!' }, { ...row('X2'), w: 'nodeckword' }, { ...row('X3'), k: 9 }, { ...row('X4'), ok: 2 }, { ...row('X5'), t: 5 }, { ...row('X6'), ms: -1 }, { ...row('X7'), j: 3 }, 'str', null];
r = await log({ op: 'log', code, since: 0, rows: bads.concat([row('G-1')]) });
t('不正な行は全て破棄・正しい行だけ保存', r.s === 200 && r.j.dropped === bads.length && r.j.accepted === 1, r);
r = await log({ op: 'log', code, since: 0, rows: Array.from({ length: 301 }, (_, i) => row('N' + i)) }); t('301 行は 400', r.s === 400, r);
// 同時 10 本×30 行（別の id）が欠けない
const rs = await Promise.all(Array.from({ length: 10 }, (_, d) => log({ op: 'log', code, since: 0, rows: Array.from({ length: 30 }, (_, i) => row('D' + d + '-' + i, 't:w' + i)) })));
t('同時送信がすべて 200', rs.every(x => x.s === 200), rs.map(x => x.s));
// 全件を cursor で引き切る
let c = 0, got = 0, loops = 0, more = true; const ids = new Set();
while (more && loops++ < 20) { const x = await log({ op: 'log', code, since: c }); x.j.rows.forEach(q => ids.add(q.id)); got += x.j.rows.length; c = x.j.next; more = x.j.more; }
t('同時 300 行＋既存 5 行がすべて取れ、重複なし', got === ids.size && ids.size === 305, [got, ids.size]);
r = await log({ op: 'stats', code });
t('統計: 合計・日別・つまずいた語', r.s === 200 && r.j.total === 305 && r.j.days.length >= 1 && r.j.miss.some(m => m.w === 't:beta' && m.wrong === 1), r);
r = await fetch(BASE + '/api/log', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: 'x'.repeat(250000) }); t('巨大は 413', r.status === 413, r.status);
r = await log(null, '{broken'); t('壊れた JSON は 400', r.s === 400, r);
await sync({ op: 'delete', code, admin: ADMIN }); await sync({ op: 'delete', code: codeB, admin: ADMIN });
console.log(ng ? 'FAIL ' + ng : 'ALL OK', ok + ' checks');
process.exit(ng ? 1 : 0);
