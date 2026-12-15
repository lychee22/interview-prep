import fs from 'node:fs';
const tabs = await (await fetch('http://127.0.0.1:9222/json/list')).json();
const tab = tabs.find((item) => item.type === 'page' && item.url.includes('127.0.0.1:4173'));
const ws = new WebSocket(tab.webSocketDebuggerUrl);
await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
let id = 0; const pending = new Map();
ws.onmessage = (event) => { const m = JSON.parse(event.data); if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.reject(new Error(JSON.stringify(m.error))) : p.resolve(m.result); } };
function send(method, params={}) { return new Promise((resolve,reject)=>{ const n=++id; pending.set(n,{resolve,reject}); ws.send(JSON.stringify({id:n,method,params})); }); }
async function ev(expression){ const o=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true,userGesture:true}); if(o.exceptionDetails) throw new Error(o.exceptionDetails.exception?.description??o.exceptionDetails.text); return o.result.value; }
await send('Page.enable');
await ev(`document.querySelector('.modal-close')?.click()`);
await new Promise(r=>setTimeout(r,300));
await ev(`window.scrollTo(0,0)`);
const shot = await send('Page.captureScreenshot',{format:'png'});
fs.writeFileSync('tmp/verify/current-resume.png', Buffer.from(shot.data,'base64'));
console.log(await ev(`document.querySelector('.page-head')?.innerText`));
ws.close();
