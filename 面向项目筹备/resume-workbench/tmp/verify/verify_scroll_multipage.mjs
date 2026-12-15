import fs from 'node:fs';
const tabs = await (await fetch('http://127.0.0.1:9222/json/list')).json();
const tab = tabs.find((item) => item.type === 'page' && item.url.includes('127.0.0.1:4173'));
if (!tab) throw new Error('No workbench tab found');
const ws = new WebSocket(tab.webSocketDebuggerUrl);
await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
let id = 0; const pending = new Map();
ws.onmessage = (event) => { const m = JSON.parse(event.data); if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.reject(new Error(JSON.stringify(m.error))) : p.resolve(m.result); } };
function send(method, params={}) { return new Promise((resolve,reject)=>{ const n=++id; pending.set(n,{resolve,reject}); ws.send(JSON.stringify({id:n,method,params})); }); }
async function ev(expression){ const o=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true,userGesture:true}); if(o.exceptionDetails) throw new Error(o.exceptionDetails.exception?.description??o.exceptionDetails.text); return o.result.value; }
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

await send('Page.enable');
await send('Runtime.enable');
await send('Page.navigate', { url: 'http://127.0.0.1:4173/?verify=' + Date.now() + '#/export' });
await sleep(1800);

await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 800, deviceScaleFactor: 1, mobile: false });
await sleep(300);
const scrollState = await ev(`(() => {
  const preview = document.querySelector('.export-preview');
  if (!preview) return { error: 'preview missing' };
  const style = getComputedStyle(preview);
  const before = preview.scrollTop;
  preview.scrollTop = 320;
  return {
    overflowY: style.overflowY,
    position: style.position,
    maxHeight: style.maxHeight,
    clientHeight: preview.clientHeight,
    scrollHeight: preview.scrollHeight,
    canScroll: preview.scrollHeight > preview.clientHeight,
    before,
    afterSet: preview.scrollTop
  };
})()`);
const scrollShot = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false, fromSurface: true });
fs.writeFileSync('tmp/verify/preview-scroll.png', Buffer.from(scrollShot.data, 'base64'));

await send('Emulation.setEmulatedMedia', { media: 'print' });
await sleep(300);
const stressMeasure = await ev(`(() => {
  const section = document.querySelector('.sheet-section');
  const projects = [...document.querySelectorAll('.sheet-project')];
  for (let round = 0; round < 2; round += 1) {
    for (const project of projects) {
      const clone = project.cloneNode(true);
      clone.dataset.stress = '1';
      const title = clone.querySelector('.sheet-project-head strong');
      if (title) title.textContent = title.textContent + ' / STRESS TEST ' + (round + 1);
      section.appendChild(clone);
    }
  }
  const sheet = document.querySelector('.print-sheet');
  const photo = document.querySelector('.sheet-photo');
  const photoInner = photo ? {
    width: (photo.clientWidth - 2 * parseFloat(getComputedStyle(photo).paddingLeft)).toFixed(2),
    height: (photo.clientHeight - 2 * parseFloat(getComputedStyle(photo).paddingTop)).toFixed(2),
    ratio: ((photo.clientWidth - 2 * parseFloat(getComputedStyle(photo).paddingLeft)) / (photo.clientHeight - 2 * parseFloat(getComputedStyle(photo).paddingTop))).toFixed(4)
  } : null;
  return {
    projects: document.querySelectorAll('.sheet-project').length,
    bullets: document.querySelectorAll('.sheet-project li').length,
    sheetHeightMm: (sheet.getBoundingClientRect().height / (96 / 25.4)).toFixed(1),
    sheetScrollHeight: sheet.scrollHeight,
    photoOuter: photo ? { width: photo.getBoundingClientRect().width, height: photo.getBoundingClientRect().height } : null,
    photoInnerMm: photoInner,
    overflow: getComputedStyle(sheet).overflow,
    bodyScrollWidth: document.body.scrollWidth,
    viewportWidth: window.innerWidth
  };
})()`);
const pdf = await send('Page.printToPDF', {
  printBackground: true,
  preferCSSPageSize: true,
  paperWidth: 8.27,
  paperHeight: 11.69,
  marginTop: 0,
  marginBottom: 0,
  marginLeft: 0,
  marginRight: 0
});
fs.writeFileSync('tmp/verify/multipage.pdf', Buffer.from(pdf.data, 'base64'));
console.log(JSON.stringify({ scrollState, stressMeasure }, null, 2));
ws.close();
