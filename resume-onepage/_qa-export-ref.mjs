// QA + 导出：CDP 测量打印布局溢出、整页截图、导出 PDF 并统计页数
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { writeFileSync, rmSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const htmlPath = resolve(process.argv[2]);
const outPdf = resolve(process.argv[3]);
const outPng = resolve(process.argv[4] || join(resolve('resume-onepage'), '_qa-shot.png'));
const DUMP = process.argv[5] || '';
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
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 795, height: 1122, deviceScaleFactor: 2, mobile: false });
    await cdp.send('Page.navigate', { url: pathToFileURL(htmlPath).href });
    await new Promise((res) => {
      const l = (ev) => { try { if (JSON.parse(ev.data).method === 'Page.loadEventFired') { cdp.ws.removeEventListener('message', l); res(); } } catch { /* noop */ } };
      cdp.ws.addEventListener('message', l);
      setTimeout(res, 30000);
    });
    await cdp.send('Runtime.evaluate', { expression: 'document.fonts ? document.fonts.ready.then(() => true) : true', awaitPromise: true, returnByValue: true }).catch(() => {});

    const ev = async (expr) => (await cdp.send('Runtime.evaluate', { expression: expr, returnByValue: true })).result.value;

    // 字体加载情况
    const fonts = await ev(`JSON.stringify({
      serifSC: document.fonts.check('12px "Noto Serif SC"'),
      yahei: document.fonts.check('12px "Microsoft YaHei"'),
      mono: document.fonts.check('12px "JetBrains Mono"')
    })`);
    console.log('fonts:', fonts);

    // 照片加载诊断
    const photo = await ev(`(() => { const img = document.querySelector('img.profile-photo'); if (!img) return 'NO IMG'; return JSON.stringify({ complete: img.complete, nw: img.naturalWidth, nh: img.naturalHeight, srcLen: (img.src || '').length, display: getComputedStyle(img).display }); })()`);
    console.log('photo:', photo);

    // 打印媒体仿真下的高度测量（A4 内容区：首页 297mm - 8mm 下边距 ≈ 1092px）
    await cdp.send('Emulation.setEmulatedMedia', { media: 'print' });
    await ev('new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))');
    const m = await ev(`(() => {
      const sheet = document.querySelector('.print-sheet');
      const H = 1122;
      const secs = [...document.querySelectorAll('.sheet-hero, .sheet-main > .sheet-intro, .sheet-section, .sheet-foot')].map(el => {
        const r = el.getBoundingClientRect();
        return (el.className || el.tagName) + ':' + Math.round(r.top) + '-' + Math.round(r.bottom);
      });
      return JSON.stringify({ sheetH: Math.round(sheet.getBoundingClientRect().height), overflow: Math.round(sheet.getBoundingClientRect().height) - H, parts: secs });
    })()`);
    console.log('print-layout:', m);
    if (DUMP) { const d = await ev(DUMP); console.log('dump:', d); }

    // 导出 PDF（保持 print 媒体仿真，工具栏隐藏、打印字号生效）
    const { data } = await cdp.send('Page.printToPDF', {
      preferCSSPageSize: true, printBackground: true,
      paperWidth: 8.27, paperHeight: 11.69,
      marginTop: 0, marginBottom: 0, marginLeft: 0, marginRight: 0,
    });
    const buf = Buffer.from(data, 'base64');
    writeFileSync(outPdf, buf);
    const pages = buf.toString('latin1').match(/\/Type\s*\/Page[\s/>]/g)?.length || 0;
    console.log('PDF:', outPdf, Math.round(buf.length / 1024) + 'KB, pages=' + pages);

    // 整页截图（切回屏幕媒体）
    await cdp.send('Emulation.setEmulatedMedia', { media: 'screen' });
    await ev('new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))');
    const shot = await cdp.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true });
    writeFileSync(outPng, Buffer.from(shot.data, 'base64'));
    console.log('screenshot:', outPng);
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


