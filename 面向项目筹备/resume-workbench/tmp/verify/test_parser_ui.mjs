const tabs = await (await fetch('http://127.0.0.1:9222/json/list')).json();
const tab = tabs.find((item) => item.type === 'page' && item.url.includes('127.0.0.1:4173'));
const ws = new WebSocket(tab.webSocketDebuggerUrl);
await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
let id = 0;
const pending = new Map();
const logs = [];
ws.onmessage = (event) => {
  const message = JSON.parse(event.data);
  if (message.method === 'Log.entryAdded') logs.push({ level: message.params.entry.level, text: message.params.entry.text, url: message.params.entry.url });
  if (message.method === 'Runtime.exceptionThrown') logs.push({ level: 'exception', text: message.params.exceptionDetails.exception?.description ?? message.params.exceptionDetails.text });
  if (message.id && pending.has(message.id)) {
    const { resolve, reject } = pending.get(message.id);
    pending.delete(message.id);
    if (message.error) reject(new Error(JSON.stringify(message.error))); else resolve(message.result);
  }
};
function send(method, params = {}) { return new Promise((resolve, reject) => { const next = ++id; pending.set(next, { resolve, reject }); ws.send(JSON.stringify({ id: next, method, params })); }); }
async function evaluate(expression) { const out = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true, userGesture: true }); if (out.exceptionDetails) throw new Error(out.exceptionDetails.exception?.description ?? out.exceptionDetails.text); return out.result.value; }
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const clickText = (text) => evaluate(`(() => { const target = [...document.querySelectorAll('button')].find((el) => el.innerText.trim() === ${JSON.stringify(text)}); if (!target) return false; target.click(); return true; })()`);
const setValue = (selector, value) => evaluate(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return false; Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(el, ${JSON.stringify(value)}); el.dispatchEvent(new Event('input', { bubbles: true })); return true; })()`);
const read = () => evaluate(`({
  context: document.querySelector('.import-context-field textarea')?.value,
  inputs: [...document.querySelectorAll('.import-preview-stage .field-grid input')].map((el) => el.value),
  bullets: [...document.querySelectorAll('.import-bullet')].map((card) => ({ title: card.querySelector('.import-bullet-title')?.value, text: card.querySelector('textarea')?.value }))
})`);
await send('Page.enable'); await send('Runtime.enable'); await send('Log.enable');
await send('Page.navigate', { url: 'http://127.0.0.1:4173/#/resume' });
await sleep(1600);
await clickText('粘贴成项目');
await sleep(250);
const sample = `项目名称：企业资金结算工作台
公司：示例科技有限公司
时间：2024.03 — 2025.06
角色：前端开发工程师
项目背景：面向企业财务人员的一站式资金结算系统，覆盖账户余额、批量付款、审批流与对账报表。旧系统页面分散、操作链路长，单笔复杂结算平均需要 8 分钟。
实现亮点：
- 结算流程重构：将分散在 4 个页面的录入、校验和确认合并为分步工作台，并支持草稿自动保存，复杂结算平均耗时从 8 分钟降至 5 分钟。
- 权限与审计：设计按钮级权限组件和操作审计时间线，关键操作都会记录操作人、变更前后值与来源单据。
- 性能优化：对账表格改用虚拟滚动并缓存筛选结果，万行数据首次可交互时间从 2.1 秒降至 0.7 秒。`;
await setValue('.import-raw-field textarea', sample);
await clickText('拆分并预览'); await sleep(350);
const sampleResult = await read();
console.log('SAMPLE', JSON.stringify(sampleResult, null, 2));
await clickText('返回修改'); await sleep(260);
const bracket = `【项目名称】智能客服质检平台
【公司】云帆科技
【时间】2023.01 — 2023.12
【角色】前端负责人
【项目背景】
面向客服团队的质检平台，需要处理每天 2 万条会话并支持主管抽检。
【实现亮点】
1、质检工作台：把抽样、标注、复核合并到一个页面，减少页面跳转。
2、权限体系：按团队和角色控制数据可见范围。
3、性能优化：长列表接入虚拟滚动，提升滚动流畅度。`;
await setValue('.import-raw-field textarea', bracket);
await clickText('拆分并预览'); await sleep(350);
const bracketResult = await read();
console.log('BRACKET', JSON.stringify(bracketResult, null, 2));
const paragraph = `我参与了一个面向银行客户经理的移动展业应用，目标是把开户、资料补录和审批进度查询放到同一个 H5 工作台，覆盖 12 家分行。负责核心表单与审批进度模块，设计可配置字段渲染器，把新增字段的交付周期从 2 天缩短到 2 小时。通过路由级懒加载和图片压缩，首屏资源体积从 1.8MB 降到 1.1MB。还建立了前端错误监控，线上问题平均定位时间从 30 分钟降到 10 分钟。`;
await clickText('返回修改'); await sleep(260);
await setValue('.import-raw-field textarea', paragraph);
await clickText('拆分并预览'); await sleep(350);
const paragraphResult = await read();
console.log('PARAGRAPH', JSON.stringify(paragraphResult, null, 2));
console.log('LOGS', JSON.stringify(logs, null, 2));
ws.close();
