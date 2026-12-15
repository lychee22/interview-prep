const wsUrl = process.argv[2];
const ws = new WebSocket(wsUrl);
let id = 0;
const pending = new Map();
ws.onmessage = (event) => {
  const msg = JSON.parse(event.data);
  if (msg.id && pending.has(msg.id)) {
    const { resolve, reject } = pending.get(msg.id);
    pending.delete(msg.id);
    if (msg.error) reject(new Error(JSON.stringify(msg.error))); else resolve(msg.result);
  }
};
function send(method, params = {}) {
  return new Promise((resolve, reject) => {
    const next = ++id;
    pending.set(next, { resolve, reject });
    ws.send(JSON.stringify({ id: next, method, params }));
  });
}
ws.onopen = async () => {
  try {
    await send('Page.enable');
    await new Promise(r => setTimeout(r, 1800));
    await send('Emulation.setEmulatedMedia', { media: 'print' });
    const result = await send('Runtime.evaluate', { expression: `(() => {
      const names = ['.print-sheet','.sheet-hero','.sheet-main','.sheet-section:nth-of-type(3)','.sheet-foot'];
      const out = { dpr: devicePixelRatio, inner: [innerWidth, innerHeight], body: document.body.getBoundingClientRect().toJSON() };
      for (const sel of names) {
        const el = document.querySelector(sel);
        if (!el) { out[sel] = null; continue; }
        const r = el.getBoundingClientRect();
        const cs = getComputedStyle(el);
        out[sel] = { rect: r.toJSON(), height: cs.height, minHeight: cs.minHeight, marginTop: cs.marginTop, flex: cs.flex, overflow: cs.overflow };
      }
      out.scrollHeight = document.documentElement.scrollHeight;
      out.bodyScrollHeight = document.body.scrollHeight;
      return out;
    })()`, returnByValue: true });
    console.log(JSON.stringify(result.result.value, null, 2));
  } catch (err) { console.error(err); }
  finally { ws.close(); }
};