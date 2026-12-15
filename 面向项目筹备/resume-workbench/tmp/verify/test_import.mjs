import fs from 'node:fs';

const tabs = await (await fetch('http://127.0.0.1:9222/json/list')).json();
const tab = tabs.find((item) => item.type === 'page' && item.url.includes('127.0.0.1:4173'));
if (!tab) throw new Error('No workbench tab found');
const ws = new WebSocket(tab.webSocketDebuggerUrl);
await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
let id = 0;
const pending = new Map();
const errors = [];
ws.onmessage = (event) => {
  const message = JSON.parse(event.data);
  if (message.method === 'Runtime.exceptionThrown') errors.push(message.params.exceptionDetails.text + ' ' + (message.params.exceptionDetails.exception?.description ?? ''));
  if (message.method === 'Log.entryAdded' && message.params.entry.level === 'error') errors.push(message.params.entry.text);
  if (message.id && pending.has(message.id)) {
    const { resolve, reject } = pending.get(message.id);
    pending.delete(message.id);
    if (message.error) reject(new Error(JSON.stringify(message.error))); else resolve(message.result);
  }
};
function send(method, params = {}) {
  return new Promise((resolve, reject) => {
    const next = ++id;
    pending.set(next, { resolve, reject });
    ws.send(JSON.stringify({ id: next, method, params }));
  });
}
async function evaluate(expression) {
  const output = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true, userGesture: true });
  if (output.exceptionDetails) throw new Error(output.exceptionDetails.text + ' ' + (output.exceptionDetails.exception?.description ?? ''));
  return output.result.value;
}
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const clickText = (text) => evaluate(`(() => { const target = [...document.querySelectorAll('button')].find((el) => el.innerText.trim() === ${JSON.stringify(text)}); if (!target) return false; target.click(); return true; })()`);
const setValue = (selector, value) => evaluate(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return false; const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype; Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, ${JSON.stringify(value)}); el.dispatchEvent(new Event('input', { bubbles: true })); return true; })()`);
const screenshot = async (path) => {
  const shot = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
  fs.writeFileSync(path, Buffer.from(shot.data, 'base64'));
};

await send('Page.enable');
await send('Runtime.enable');
await send('Log.enable');
await send('Page.navigate', { url: 'http://127.0.0.1:4173/#/resume' });
await sleep(1800);
await evaluate(`window.scrollTo(0, 0)`);
const opened = await clickText('粘贴成项目');
if (!opened) throw new Error('Import button not found');
await sleep(350);
const modalText = await evaluate(`document.querySelector('.modal')?.innerText ?? ''`);
if (!modalText.includes('粘贴整段项目')) throw new Error('Import modal did not open');
const sample = `项目名称：企业资金结算工作台
公司：示例科技有限公司
时间：2024.03 — 2025.06
角色：前端开发工程师
项目背景：面向企业财务人员的一站式资金结算系统，覆盖账户余额、批量付款、审批流与对账报表。旧系统页面分散、操作链路长，单笔复杂结算平均需要 8 分钟。
实现亮点：
- 结算流程重构：将分散在 4 个页面的录入、校验和确认合并为分步工作台，并支持草稿自动保存，复杂结算平均耗时从 8 分钟降至 5 分钟。
- 权限与审计：设计按钮级权限组件和操作审计时间线，关键操作都会记录操作人、变更前后值与来源单据。
- 性能优化：对账表格改用虚拟滚动并缓存筛选结果，万行数据首次可交互时间从 2.1 秒降至 0.7 秒。`;
if (!(await setValue('.import-raw-field textarea', sample))) throw new Error('Raw textarea not found');
await clickText('拆分并预览');
await sleep(450);
const preview = await evaluate(`({
  heading: document.querySelector('.modal-head h2')?.innerText,
  hint: document.querySelector('.import-preview-head strong')?.innerText,
  inputs: [...document.querySelectorAll('.import-preview-stage .field-grid input')].map((el) => el.value),
  context: document.querySelector('.import-context-field textarea')?.value,
  bullets: [...document.querySelectorAll('.import-bullet')].map((card) => ({ title: card.querySelector('.import-bullet-title')?.value, text: card.querySelector('textarea')?.value })),
  industries: [...document.querySelectorAll('.import-industry.active')].map((el) => el.innerText)
})`);
console.log('PREVIEW', JSON.stringify(preview, null, 2));
await screenshot('tmp/verify/import-preview.png');
await clickText('创建并填入项目');
await sleep(650);
const created = await evaluate(`(() => { const card = [...document.querySelectorAll('.project-card')].find((el) => el.innerText.includes('企业资金结算工作台')); if (!card) return null; return { open: card.classList.contains('open'), text: card.innerText.slice(0, 800), bullets: card.querySelectorAll('.bullet-row').length, projectId: card.getAttribute('data-project-id') }; })()`);
console.log('CREATED', JSON.stringify(created, null, 2));
if (!created?.open) throw new Error('Imported project did not auto-open');
const addClicked = await evaluate(`(() => { const card = [...document.querySelectorAll('.project-card')].find((el) => el.innerText.includes('企业资金结算工作台')); const button = [...card.querySelectorAll('button')].find((el) => el.innerText.trim() === '添加实现点'); if (!button) return false; button.click(); return true; })()`);
if (!addClicked) throw new Error('Add bullet button not found');
await sleep(650);
const editing = await evaluate(`(() => { const card = [...document.querySelectorAll('.project-card')].find((el) => el.innerText.includes('企业资金结算工作台')); const rows = [...card.querySelectorAll('.bullet-row')]; const row = rows.at(-1); return { rows: rows.length, editing: Boolean(row.querySelector('.bullet-form')), activeTag: document.activeElement?.tagName, activePlaceholder: document.activeElement?.getAttribute('placeholder'), titleInputs: [...row.querySelectorAll('.bullet-form input')].map((el) => el.placeholder), valueText: row.innerText.slice(-200) }; })()`);
console.log('NEW_BULLET_EDITING', JSON.stringify(editing, null, 2));
await screenshot('tmp/verify/new-bullet-edit.png');
const fill = await evaluate(`(() => { const card = [...document.querySelectorAll('.project-card')].find((el) => el.innerText.includes('企业资金结算工作台')); const row = [...card.querySelectorAll('.bullet-row')].at(-1); const inputs = [...row.querySelectorAll('.bullet-form input')]; const title = inputs.find((el) => el.placeholder.includes('概括这一条')); const area = row.querySelector('.bullet-form textarea'); const set = (el, value, proto) => { Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, value); el.dispatchEvent(new Event('input', { bubbles: true })); }; set(title, '新增实现点验证', HTMLInputElement.prototype); set(area, '验证新增后可以直接输入正文并保存。', HTMLTextAreaElement.prototype); return true; })()`);
if (!fill) throw new Error('Could not fill new bullet form');
await clickText('保存修改');
await sleep(500);
const saved = await evaluate(`(() => { const card = [...document.querySelectorAll('.project-card')].find((el) => el.innerText.includes('企业资金结算工作台')); return card.innerText.includes('新增实现点验证') && card.innerText.includes('验证新增后可以直接输入正文并保存。'); })()`);
console.log('SAVED', saved);
console.log('ERRORS', errors);
ws.close();
