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
await send('Page.navigate', { url: 'http://127.0.0.1:4173/?pdfcheck=' + Date.now() + '#/export' });
await sleep(1800);
await send('Emulation.setEmulatedMedia', { media: 'print' });
await sleep(250);
const measure = await ev(`(() => {
  const sheet = document.querySelector('.print-sheet');
  const photo = document.querySelector('.sheet-photo');
  const hero = document.querySelector('.sheet-hero');
  const main = document.querySelector('.sheet-main');
  const footer = document.querySelector('.sheet-foot');
  const rect = (el) => el ? el.getBoundingClientRect().toJSON() : null;
  return {
    title: document.querySelector('.preview-meta')?.innerText ?? '',
    sheet: rect(sheet), photo: rect(photo), hero: rect(hero), main: rect(main), footer: rect(footer),
    scrollHeight: document.documentElement.scrollHeight,
    bodyScrollHeight: document.body.scrollHeight,
    projects: document.querySelectorAll('.sheet-project').length,
    bullets: document.querySelectorAll('.sheet-project li').length,
    photoMode: document.querySelector('.sheet-photo img') ? 'uploaded' : document.querySelector('.sheet-photo-empty') ? 'placeholder' : 'hidden'
  };
})()`);
const shot = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, fromSurface: true });
fs.writeFileSync('tmp/verify/final-export.png', Buffer.from(shot.data, 'base64'));
const pdf = await send('Page.printToPDF', { printBackground: true, preferCSSPageSize: true, paperWidth: 8.27, paperHeight: 11.69, marginTop: 0, marginBottom: 0, marginLeft: 0, marginRight: 0 });
fs.writeFileSync('tmp/verify/final.pdf', Buffer.from(pdf.data, 'base64'));
console.log(JSON.stringify(measure, null, 2));
ws.close();