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
  if (message.method === 'Runtime.exceptionThrown') errors.push(message.params.exceptionDetails.exception?.description ?? message.params.exceptionDetails.text);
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
  const out = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true, userGesture: true });
  if (out.exceptionDetails) throw new Error(out.exceptionDetails.exception?.description ?? out.exceptionDetails.text);
  return out.result.value;
}
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const clickText = (text, root = 'document') => evaluate(`(() => { const root = ${root}; const target = [...root.querySelectorAll('button')].find((el) => el.innerText.trim() === ${JSON.stringify(text)}); if (!target) return false; target.click(); return true; })()`);
const setControl = (selector, value, type = 'input') => evaluate(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return false; const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype; Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, ${JSON.stringify(value)}); el.dispatchEvent(new Event(${JSON.stringify(type)}, { bubbles: true })); return true; })()`);

await send('Page.enable');
await send('Runtime.enable');

const backup = await evaluate(`({ local: Object.fromEntries(Object.entries(localStorage)), session: Object.fromEntries(Object.entries(sessionStorage)) })`);
let mutated = false;

try {
  await send('Page.navigate', { url: 'http://127.0.0.1:4173/?regression=' + Date.now() + '#/resume' });
  await sleep(1400);
  await evaluate('window.scrollTo(0, 0)');

  if (!(await clickText('粘贴成项目'))) throw new Error('Import button not found');
  await sleep(250);

  const projectName = `回归验证项目-${Date.now()}`;
  const sample = `项目名称：${projectName}\n项目背景：面向金融行业客户经理的移动展业平台，覆盖 12 家分行。\n实现亮点：\n- 结算流程重构：把分散录入合并为分步工作台。\n- 权限与审计：设计按钮级权限和审计时间线。`;
  if (!(await setControl('.import-raw-field textarea', sample))) throw new Error('Raw textarea not found');
  if (!(await clickText('拆分并预览'))) throw new Error('Parse button not found');
  await sleep(350);

  const initial = await evaluate(`({ bullets: document.querySelectorAll('.import-bullet').length, name: document.querySelector('.import-preview-stage .field-grid input')?.value })`);
  if (initial.bullets !== 2) throw new Error(`Expected 2 imported bullets, got ${initial.bullets}`);

  const focusResult = await evaluate(`(async () => {
    const input = document.querySelector('.import-bullet-title');
    input.focus();
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    setter.call(input, '结算流程重构（已编辑）');
    input.dispatchEvent(new Event('input', { bubbles: true }));
    await new Promise((resolve) => setTimeout(resolve, 120));
    const firstFocus = document.activeElement === input;
    const firstValue = input.value;
    setter.call(input, firstValue + '！');
    input.dispatchEvent(new Event('input', { bubbles: true }));
    await new Promise((resolve) => setTimeout(resolve, 120));
    return { firstFocus, secondFocus: document.activeElement === input, value: input.value, rows: document.querySelectorAll('.import-bullet').length };
  })()`);
  if (!focusResult.firstFocus || !focusResult.secondFocus || !focusResult.value.endsWith('！')) {
    throw new Error(`Preview input lost focus: ${JSON.stringify(focusResult)}`);
  }

  mutated = true;
  if (!(await clickText('创建并填入项目'))) throw new Error('Create button not found');
  await sleep(650);

  const created = await evaluate(`(() => { const card = [...document.querySelectorAll('.project-card')].find((el) => el.innerText.includes(${JSON.stringify(projectName)})); if (!card) return null; return { open: card.classList.contains('open'), bullets: card.querySelectorAll('.bullet-row').length, title: card.querySelector('.project-copy strong')?.innerText }; })()`);
  if (!created?.open || created.bullets !== 2) throw new Error(`Imported project not ready: ${JSON.stringify(created)}`);

  const addResult = await evaluate(`(async () => {
    const card = [...document.querySelectorAll('.project-card')].find((el) => el.innerText.includes(${JSON.stringify(projectName)}));
    const button = [...card.querySelectorAll('button')].find((el) => el.innerText.trim() === '添加实现点');
    button.click();
    await new Promise((resolve) => setTimeout(resolve, 350));
    const rows = [...card.querySelectorAll('.bullet-row')];
    const row = rows.at(-1);
    const title = row.querySelector('.bullet-form input');
    title.focus();
    const titleSetter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    titleSetter.call(title, '新增实现点回归');
    title.dispatchEvent(new Event('input', { bubbles: true }));
    await new Promise((resolve) => setTimeout(resolve, 100));
    const focusAfterType = document.activeElement === title;
    const text = row.querySelector('.bullet-form textarea');
    const textSetter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set;
    textSetter.call(text, '验证新增实现点后可以直接输入正文。');
    text.dispatchEvent(new Event('input', { bubbles: true }));
    await new Promise((resolve) => setTimeout(resolve, 100));
    return { rows: rows.length, formOpen: Boolean(row.querySelector('.bullet-form')), focusAfterType, title: title.value, text: text.value };
  })()`);
  if (!addResult.formOpen || !addResult.focusAfterType || addResult.rows !== 3) throw new Error(`Add bullet failed: ${JSON.stringify(addResult)}`);

  const saveClicked = await evaluate(`(() => { const card = [...document.querySelectorAll('.project-card')].find((el) => el.innerText.includes(${JSON.stringify(projectName)})); const button = [...card.querySelectorAll('.bullet-form button')].find((el) => el.innerText.trim() === '保存修改'); if (!button) return false; button.click(); return true; })()`);
  if (!saveClicked) throw new Error('Save button not found');
  await sleep(450);

  const saved = await evaluate(`(() => { const card = [...document.querySelectorAll('.project-card')].find((el) => el.innerText.includes(${JSON.stringify(projectName)})); return { visible: card.innerText.includes('新增实现点回归') && card.innerText.includes('验证新增实现点后可以直接输入正文。'), bullets: card.querySelectorAll('.bullet-row').length, formClosed: ![...card.querySelectorAll('.bullet-row')].at(-1).querySelector('.bullet-form') }; })()`);
  if (!saved.visible || saved.bullets !== 3 || !saved.formClosed) throw new Error(`Saved bullet not verified: ${JSON.stringify(saved)}`);

  const shot = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
  fs.writeFileSync('tmp/verify/import-bullet-regression.png', Buffer.from(shot.data, 'base64'));

  console.log(JSON.stringify({ initial, focusResult, created, addResult, saved, errors }, null, 2));
} finally {
  if (mutated) {
    await evaluate(`(() => { localStorage.clear(); sessionStorage.clear(); for (const [k, v] of Object.entries(${JSON.stringify(backup.local)})) localStorage.setItem(k, v); for (const [k, v] of Object.entries(${JSON.stringify(backup.session)})) sessionStorage.setItem(k, v); return true; })()`);
    await send('Page.navigate', { url: 'http://127.0.0.1:4173/?regression=' + Date.now() + '#/resume' });
    await sleep(700);
  }
  ws.close();
}