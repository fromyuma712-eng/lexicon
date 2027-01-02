// 画面の通し検査（file://・依存なし）：例外が出ないこと、1枚を学習して記録が残ること、各面が開くこと
import { launch, sleep } from './cdp.mjs';
const url = new URL('../public/index.html', import.meta.url).href;
const c = await launch({ port: 9362 });
const errs = [], out = [];
const ck = (n, ok) => out.push((ok ? 'PASS ' : 'FAIL ') + n);
try {
  await c.send('Page.enable'); await c.send('Runtime.enable');
  c.on('Runtime.exceptionThrown', (e) => errs.push((e.exceptionDetails.exception?.description || '').slice(0, 200)));
  await c.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
  const loaded = c.once('Page.loadEventFired'); await c.send('Page.navigate', { url }); await loaded; await sleep(800);
  const tap = async (sel) => { const ok = await c.eval(`(()=>{const e=document.querySelector(${JSON.stringify(sel)});if(e)e.click();return !!e})()`); await sleep(600); return ok; };
  const reload = async () => { const l = c.once('Page.loadEventFired'); await c.send('Page.reload'); await l; await sleep(800); };
  ck('学習面が開く', (await tap('#tabs [data-tab=learn]')) && await c.eval(`!!document.querySelector('#vBook .rw')`));
  await tap('#vBook .rw .rw-b'); await tap('#vBook .rw-x');
  ck('印を付けると記録が残る', await c.eval(`Object.keys(JSON.parse(localStorage.getItem('vocabSrsV2')||'{"cards":{}}').cards).length >= 1`));
  await reload();
  ck('設定が開く', (await tap('#tabs [data-tab=set]')) && await c.eval(`!!document.querySelector('#cPpd')?.checkVisibility()`));
  ck('出典の表示', await c.eval(`document.body.textContent.includes('CC BY-SA 4.0')`));
  ck('外部への通信なし', await c.eval(`performance.getEntriesByType('resource').every((e) => !/^https?:/.test(e.name))`));
} finally { await c.close(); }
console.log(out.join('\n')); console.log(errs.length ? errs.join('\n') : 'errs []');
process.exit(errs.length || out.some((l) => l.startsWith('FAIL')) ? 1 : 0);
