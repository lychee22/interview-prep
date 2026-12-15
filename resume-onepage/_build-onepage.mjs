import { readFileSync, writeFileSync, existsSync } from 'node:fs';

const SRC = 'resume-output/刘丽芝-前端开发工程师-AIAgent方向-2026.11.05.html';
const TPL = 'resume-onepage/_body-template.html';
const OUT = 'resume-onepage/刘丽芝-前端开发工程师-AIAgent方向-单页版.html';

const html = readFileSync(SRC, 'utf8');
const tpl = readFileSync(TPL, 'utf8');

// 1. 抽取原简历内嵌证件照：优先用 Pillow 压缩版（_photo.b64），否则用原图
let photoImg;
const b64Path = 'resume-onepage/_photo.b64';
if (existsSync(b64Path)) {
  const b64 = readFileSync(b64Path, 'utf8').trim();
  if (!/^[A-Za-z0-9+/=]+$/.test(b64.slice(0, 100))) throw new Error('_photo.b64 内容异常');
  photoImg = `<img class="profile-photo" alt="证件照" src="data:image/jpeg;base64,${b64}">`;
  console.log('photo: compressed version,', Math.round(b64.length * 3 / 4 / 1024), 'KB');
} else {
  const imgMatch = /<img class="profile-photo"[^>]*>/.exec(html);
  if (!imgMatch) throw new Error('未找到内嵌证件照 <img class="profile-photo">');
  if (imgMatch[0].length < 1000) throw new Error('证件照数据异常（过短）');
  photoImg = imgMatch[0];
  console.log('photo: original version,', Math.round(imgMatch[0].length * 3 / 4 / 1024), 'KB');
}

// 2. 定位原文件骨架：main 开标签之前 = head+样式+工具栏；<script> 之后 = 行为脚本
const iMain = html.indexOf('<main class="sheet print-sheet"');
const iScript = html.indexOf('<script>', iMain);
if (iMain < 0 || iScript < 0) throw new Error('定位 main/script 失败');
const prefix = html.slice(0, iMain);
const tail = html.slice(iScript);

// 3. 组装单页正文
const body = tpl.replaceAll('@@PHOTO@@', photoImg);

// 4. 单页压缩样式（屏幕 + 打印双份）
const overrideCss = `
<style id="onepage-tight">
/* ===== 单页版压缩覆盖（屏幕预览） ===== */
.print-sheet .sheet-hero { min-height: 36mm; padding: 4mm 10mm 3.6mm 13mm; gap: 7mm; }
.print-sheet .sheet-hero h1 { font-size: 26px; margin-top: 3px; }
.print-sheet .sheet-contact { margin-top: 7px; }
.print-sheet .sheet-main { padding: 3.2mm 12mm 0; }
.print-sheet .sheet-summary { font-size: 10.2px; line-height: 1.55; }
.print-sheet .sheet-intro { padding-bottom: 1.6mm; }
.print-sheet .sheet-tags { margin-top: 1.2mm; gap: 4px; }
.print-sheet .sheet-section { margin-top: 2.3mm; }
.print-sheet .sheet-section > h2 { margin-bottom: 1.4mm; padding-bottom: 0.8mm; }
.print-sheet .sheet-project { margin-bottom: 1.2mm; }
.print-sheet .sheet-project ul { margin-top: 0.8mm; }
.print-sheet .sheet-project li { margin-bottom: 0.4mm; line-height: 1.56; }
.print-sheet .sheet-work .sheet-project-head { margin-top: 0.6mm; }
.print-sheet .sheet-work .sheet-project-head:first-child { margin-top: 0; }
.print-sheet .sheet-skills p { padding: 0.8mm 0; line-height: 1.52; }
.print-sheet .sheet-edu { padding: 1.4mm 3mm; }
@media print {
  .print-sheet { min-height: auto !important; }
  .print-sheet .sheet-photo { width: 25mm; height: 34mm; padding: 1.2mm; }
  .print-sheet .sheet-hero { min-height: 26mm; padding: 2.5mm 10mm 2mm 13mm; gap: 7mm; }
  .print-sheet .sheet-main { padding: 3mm 12mm 0; }
  .print-sheet .sheet-summary { font-size: 8.5pt; line-height: 1.5; }
  .print-sheet .sheet-intro { padding-bottom: 1.4mm; }
  .print-sheet .sheet-tags { margin-top: 1mm; }
  .print-sheet .sheet-section { margin-top: 1.3mm; }
  .print-sheet .sheet-section > h2 { margin-bottom: 1mm; padding-bottom: 0.6mm; }
  .print-sheet .sheet-project { margin-bottom: 0.8mm; }
  .print-sheet .sheet-project ul { margin-top: 0.7mm; }
  .print-sheet .sheet-project li { margin-bottom: 0.25mm; line-height: 1.5; }
  .print-sheet .sheet-work .sheet-project-head { margin-top: 0.5mm; }
  .print-sheet .sheet-work .sheet-project-head:first-child { margin-top: 0; }
  .print-sheet .sheet-skills p { padding: 0.5mm 0; line-height: 1.42; }
  .print-sheet .sheet-edu { padding: 1mm 2.5mm; }
}
</style>
`;

const titleNew = '<title>刘丽芝｜前端开发工程师 · AI Agent 方向（单页版）</title>';
const outHtml = prefix.replace('</head>', `${overrideCss}</head>`).replace(/<title>[\s\S]*?<\/title>/, titleNew)
  + '<main class="sheet print-sheet" contenteditable="true" data-fit-overflow="true">\n'
  + body + '\n</main>\n' + tail;

writeFileSync(OUT, outHtml);
console.log('written:', OUT, outHtml.length, 'chars');
