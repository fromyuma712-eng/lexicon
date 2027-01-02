// 同期 API の結合試験。使い方: node test/sync_test.mjs <基底URL> <管理鍵>
const [,, BASE='http://localhost:8799', ADMIN='testadminkey123'] = process.argv;
const code = 'TESTTESTTESTTESTTESTTEST'.replace(/T/g,'A').slice(0,12) + 'BCDEFGHJKLMN'.slice(0,12);
const post = async (b) => { const r = await fetch(BASE + '/api/sync', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) }); let j = null; try { j = await r.json(); } catch {} return { s: r.status, j }; };
let ok = 0, ng = 0; const t = (n, c, x) => { if (c) ok++; else { ng++; console.log('NG', n, JSON.stringify(x)); } };
let r;
r = await fetch(BASE + '/api/sync'); t('GET は 405', r.status === 405, r.status);
r = await post({ op: 'sync', code, doc: {} }); t('作成前は 404', r.s === 404, r);
r = await post({ op: 'create', code, admin: 'wrong' }); t('鍵違いは 403', r.s === 403, r);
r = await post({ op: 'create', code, admin: ADMIN }); t('作成', r.s === 200 && r.j.ok, r);
r = await post({ op: 'create', code, admin: ADMIN }); t('二重作成は 409', r.s === 409, r);
r = await post({ op: 'sync', code: 'short', doc: {} }); t('短い符号は 400', r.s === 400, r);
r = await post({ op: 'zzz', code, doc: {} }); t('未知の op は 400', r.s === 400, r);
const card = (t0, rep = 1) => ({ t: t0, rep, due: t0 + 1000, iv: 1, s: 2, lap: 0 });
r = await post({ op: 'sync', code, doc: { cards: { 't:alpha': card(100) } } }); t('端末A', r.s === 200 && r.j.doc.cards['t:alpha'], r);
r = await post({ op: 'sync', code, doc: { cards: { 't:beta': card(200) } } }); t('端末Bで併合', r.s === 200 && r.j.doc.cards['t:alpha'] && r.j.doc.cards['t:beta'], r);
r = await post({ op: 'sync', code, doc: { cards: { 't:alpha': card(50) } } }); t('古い記録は新しい方が残る', r.j.doc.cards['t:alpha'].t === 100, r);
r = await post({ op: 'sync', code, doc: { del: { 't:beta': 300 } } }); t('墓標で消える', !r.j.doc.cards['t:beta'] && r.j.doc.del['t:beta'] === 300, r);
// 同時 20 本
const N = 20; const rs = await Promise.all(Array.from({ length: N }, (_, i) => post({ op: 'sync', code, doc: { cards: { ['t:w' + i]: card(1000 + i) } } })));
t('同時書込みがすべて 200（busy なし）', rs.every(x => x.s === 200), rs.filter(x => x.s !== 200).map(x => x.j));
r = await post({ op: 'sync', code, doc: {} }); const have = Object.keys(r.j.doc.cards).filter(k => k.startsWith('t:w')).length;
t('同時 20 本の記録が欠けない', have === N, have);
r = await fetch(BASE + '/api/sync', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: 'x'.repeat(2000000) }); t('巨大は 413', r.status === 413, r.status);
r = await fetch(BASE + '/api/sync', { method: 'POST', body: '{broken' }); t('壊れた JSON は 400', r.status === 400, r.status);
r = await post({ op: 'delete', code, admin: ADMIN }); t('削除', r.s === 200, r);
r = await post({ op: 'sync', code, doc: {} }); t('削除後は 404', r.s === 404, r);
console.log(ng ? 'FAIL ' + ng : 'ALL OK', ok + ' checks');
process.exit(ng ? 1 : 0);
