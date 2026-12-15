// Render each page of a PDF to PNG via Edge headless + PDF viewer is unreliable; instead use the
// CDP print-pipeline: emulate print media at 794px wide and scroll in 1092px steps, capturing the viewport.
// Usage: node _qa-pages.mjs <html> <png-prefix> [pages=3]
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { writeFileSync, rmSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const htmlPath = resolve(process.argv[2]);
const pngPrefix = resolve(process.argv[3]);
const PAGES = Number(process.argv[4] || 3);
if (!existsSync(htmlPath)) throw new Error('HTML 不存在：' + htmlPath);

class CDP {
  constructor(ws) { this.ws = ws; this.seq = 0; this.pending = new Map();
    ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve: res, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        msg.error ? reject(new Error(`${msg.error.code}: ${msg.error.message}`)) : res(msg.result);
      }
    });
  }
  static connect(url) {
    const ws = new WebSocket(url);
    const cdp = new CDP(ws);
    return new Promise((res, rej) => {
      ws.addEventListener('open', () => res(cdp), { once: true });
      ws.addEventListener('error', () => rej(new Error('CDP 连接失败')), { once: true });
    });
  }
  send(method, params = {}) {
    const id = ++this.seq;
    return new Promise((res, rej) => { this.pending.set(id, { resolve: res, reject: rej }); this.ws.send(JSON.stringify({ id, method, params })); });
  }
  close() { try { this.ws.close(); } catch { /* noop */ } }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const freePort = () => new Promise((res) => {
  const s = createServer(); s.listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => res(port)); });
});

async function main() {
  const browserPath = ['C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe', 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'].find(existsSync);
  const port = await freePort();
  const userDataDir = join(resolve('resume-onepage'), `_qa-profile-${Date.now()}`);
  const browser = spawn(browserPath, [
    '--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-first-run',
    '--no-default-browser-check', `--remote-debugging-port=${port}`, `--user-data-dir=${userDataDir}`, 'about:blank',
  ], { stdio: 'ignore' });

  let cdp;
  try {
    let version = null;
    for (let i = 0; i < 100 && !version; i++) { try { version = await (await fetch(`http://127.0.0.1:${port}/json/version`)).json(); } catch { await sleep(200); } }
    if (!version) throw new Error('调试端口未就绪');
    let pageWs = null;
    for (let i = 0; i < 50 && !pageWs; i++) {
      try { const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json(); pageWs = (list.find((t) => t.type === 'page') || {}).webSocketDebuggerUrl; }
      catch { await sleep(200); }
    }
    cdp = await CDP.connect(pageWs);
    await cdp.send('Page.enable');
    // A4 content area at 96dpi: 794 x 1092 CSS px (210mm - 26mm margins = 184mm = 695pt; 1092 = 297mm - 8mm)
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 795, height: 1122, deviceScaleFactor: 2, mobile: false });
    await cdp.send('Page.navigate', { url: pathToFileURL(htmlPath).href });
    await new Promise((res) => {
      const l = (ev) => { try { if (JSON.parse(ev.data).method === 'Page.loadEventFired') { cdp.ws.removeEventListener('message', l); res(); } } catch { /* noop */ } }
      cdp.ws.addEventListener('message', l);
      setTimeout(res, 30000);
    });
    await cdp.send('Runtime.evaluate', { expression: 'document.fonts ? document.fonts.ready.then(() => true) : true', awaitPromise: true, returnByValue: true }).catch(() => {});
    const ev = async (expr) => (await cdp.send('Runtime.evaluate', { expression: expr, returnByValue: true })).result.value;
    await cdp.send('Emulation.setEmulatedMedia', { media: 'print' });
    await ev('new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))');
    const total = await ev('document.documentElement.scrollHeight');
    const maxScroll = await ev('Math.max(0, document.documentElement.scrollHeight - innerHeight)');
    console.log('print scrollHeight:', total, 'maxScroll:', maxScroll);
    for (let p = 0; p < PAGES; p++) {
      const y = Math.min(p * 1122, maxScroll);
      await ev(`window.scrollTo(0, ${y})`);
      await ev('new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))');
      const shot = await cdp.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
      const out = `${pngPrefix}-p${p + 1}.png`;
      writeFileSync(out, Buffer.from(shot.data, 'base64'));
      console.log('page', p + 1, 'scrollY=' + y, '->', out);
    }
  } catch (e) {
    console.error('QA 失败：', e.message);
    process.exitCode = 1;
  } finally {
    if (cdp) cdp.close();
    try { browser.kill(); } catch { /* noop */ }
    await sleep(800);
    try { rmSync(userDataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }); } catch (e) { console.warn('清理失败（可忽略）：', e.message); }
  }
}

main().catch((e) => { console.error('QA 失败：', e.message); process.exitCode = 1; });

