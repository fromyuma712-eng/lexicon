// Minimal Chrome DevTools Protocol helper (node built-ins only: fetch, WebSocket, child_process).
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export const CHROME = process.env.CHROME ||
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function launch({ port = 9333, extraArgs = [], width = 1920, height = 1080 } = {}) {
  const profile = mkdtempSync(join(tmpdir(), 'lexicon-chrome-'));
  const args = [
    '--headless=new',
    `--remote-debugging-port=${port}`,
    `--user-data-dir=${profile}`,
    `--window-size=${width},${height}`,
    '--hide-scrollbars',
    '--mute-audio',
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-background-timer-throttling',
    '--disable-renderer-backgrounding',
    '--disable-backgrounding-occluded-windows',
    '--force-color-profile=srgb',
    ...extraArgs,
    ...(process.env.CHROME_FLAGS || '').split(' ').filter(Boolean),
    'about:blank',
  ];
  const proc = spawn(CHROME, args, { stdio: ['ignore', 'ignore', 'pipe'] });
  let stderr = '';
  proc.stderr.on('data', (d) => { stderr += d.toString(); });
  let ver = null;
  for (let i = 0; i < 400; i++) {
    try {
      const r = await fetch(`http://127.0.0.1:${port}/json/version`);
      ver = await r.json();
      break;
    } catch { await sleep(150); }
  }
  if (!ver) { proc.kill(); throw new Error('Chrome did not start\n' + stderr.slice(-2000)); }
  const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
  const page = list.find((t) => t.type === 'page');
  const client = await connect(page.webSocketDebuggerUrl);
  client.close = async () => {
    try { client.ws.close(); } catch {}
    proc.kill('SIGTERM');
    await sleep(300);
    try { rmSync(profile, { recursive: true, force: true }); } catch {}
  };
  client.stderr = () => stderr;
  return client;
}

export function connect(url) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url);
    let id = 0;
    const pending = new Map();
    const listeners = new Map();
    const client = {
      ws,
      send(method, params = {}) {
        const msgId = ++id;
        ws.send(JSON.stringify({ id: msgId, method, params }));
        return new Promise((res, rej) => pending.set(msgId, { res, rej, method }));
      },
      on(method, fn) {
        if (!listeners.has(method)) listeners.set(method, []);
        listeners.get(method).push(fn);
      },
      once(method) {
        return new Promise((res) => {
          const fn = (p) => { const arr = listeners.get(method); arr.splice(arr.indexOf(fn), 1); res(p); };
          client.on(method, fn);
        });
      },
      async eval(expr) {
        const r = await client.send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
        if (r.exceptionDetails) throw new Error('eval failed: ' + JSON.stringify(r.exceptionDetails).slice(0, 800));
        return r.result.value;
      },
    };
    ws.addEventListener('open', () => resolve(client));
    ws.addEventListener('error', (e) => reject(e));
    ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(typeof ev.data === 'string' ? ev.data : ev.data.toString());
      if (msg.id && pending.has(msg.id)) {
        const p = pending.get(msg.id); pending.delete(msg.id);
        if (msg.error) p.rej(new Error(p.method + ': ' + msg.error.message)); else p.res(msg.result);
      } else if (msg.method && listeners.has(msg.method)) {
        for (const fn of [...listeners.get(msg.method)]) fn(msg.params);
      }
    });
  });
}

export { sleep };
