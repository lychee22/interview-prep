const BULLET_PATTERN = /^\s*(?:[-*•·–—]\s*|\d{1,2}\s*[.、)）]\s*|[（(]\s*\d{1,2}\s*[)）]\s*|[一二三四五六七八九十]{1,2}\s*[、.．)]\s*|[①-⑳]\s*)/;
const ACTION_PATTERN = /负责|主导|设计|实现|开发|搭建|建设|优化|重构|推动|落地|交付|引入|封装|解决|治理|维护|沉淀|制定|完成|上线/;
function stripBulletMarker(line) { return line.replace(BULLET_PATTERN, '').replace(/^[；;、，,\s]+/, '').trim(); }
function sentenceParts(text) { return text.replace(/\s+/g,' ').split(/(?<=[。！？!?])\s*/).map(i=>i.trim()).filter(Boolean); }
function splitBulletBlock(text) {
 const marked = text.replace(/(?=[①-⑳])/g, '\n').replace(/(?<=[；;])/g, '\n').replace(/(?<=[。！？!?])\s*(?=(?:\d{1,2}|[（(]\s*\d{1,2}|[一二三四五六七八九十]{1,2})\s*[.、)）．]\s*)/g, '\n');
 console.log('MARKED', JSON.stringify(marked));
 const parts = marked.split(/\n+/).map(item=>stripBulletMarker(item).replace(/[；;]\s*$/,'').trim()).filter(item=>item.length>=2);
 console.log('PARTS', parts);
 if(parts.length>1) return parts;
 const sentences=sentenceParts(text); const actionCount=sentences.filter(s=>ACTION_PATTERN.test(s)).length;
 if(sentences.length>1&&actionCount>=2) return sentences;
 return [text.trim()].filter(Boolean);
}
const value='① 多语言方案：设计 i18n 词条治理流程；② 订单看板：用虚拟滚动承载万级订单；③ 权限体系：按租户隔离数据。';
console.log(splitBulletBlock(value));
