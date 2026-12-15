import { normalizeProjectText, splitBulletBlock, splitLabeledLine } from '../../src/lib/projectImport.ts';
const s='【项目背景】跨境电商 SaaS 订单中台，覆盖 8 个国家和 3 种语言。【实现亮点】① 多语言方案：设计 i18n 词条治理流程；② 订单看板：用虚拟滚动承载万级订单；③ 权限体系：按租户隔离数据。';
const n = normalizeProjectText(s);
console.log('NORM', JSON.stringify(n));
for (const line of n.split('\n')) console.log('LINE', JSON.stringify(line), 'LABEL', splitLabeledLine(line));
console.log('SPLIT', splitBulletBlock('① 多语言方案：设计 i18n 词条治理流程；'));

