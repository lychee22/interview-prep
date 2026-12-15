const FIELD_ALIASES = {'项目名称':1,'项目名':1,'项目':1,'名称':1,'所属公司':1,'公司名称':1,'公司':1,'组织':1,'项目时间':1,'时间周期':1,'周期':1,'时间':1,'担任角色':1,'项目角色':1,'角色':1,'项目背景':1,'业务背景':1,'项目简介':1,'背景':1,'实现亮点':1,'项目亮点':1,'核心亮点':1,'技术亮点':1,'主要工作':1,'工作内容':1,'职责与亮点':1,'实现内容':1,'亮点':1};
const FIELD_LABEL_SOURCE = Object.keys(FIELD_ALIASES).sort((a,b)=>b.length-a.length).join('|');
function normalizeProjectText(raw) {
  let text = raw.replace(/\r\n?/g,'\n').replace(/\u00a0/g,' ').replace(/[ \t]+/g,' ').trim();
  const labelBefore = new RegExp(`(^|[\\n。；;！？!?]|[ \\t]+)(?=(?:[【\\[]\\s*)?(?:${FIELD_LABEL_SOURCE})\\s*(?:[】\\]])?\\s*[：:])`,'gm');
  text = text.replace(labelBefore,'$1\n');
  const bracketBefore = new RegExp(`([^\\n])\\s*(?=[【\\[]\\s*(?:${FIELD_LABEL_SOURCE})\\s*[】\\]])`,'g');
  text = text.replace(bracketBefore,'$1\n');
  text = text.replace(/(?<=[；;。])\s*(?=[①-⑳])/g,'\n');
  return text.replace(/\n{3,}/g,'\n\n').replace(/[ \t]+\n/g,'\n').trim();
}
const s='【项目背景】跨境电商 SaaS 订单中台，覆盖 8 个国家和 3 种语言。【实现亮点】① 多语言方案：设计 i18n 词条治理流程；② 订单看板：用虚拟滚动承载万级订单；③ 权限体系：按租户隔离数据。';
console.log(JSON.stringify(normalizeProjectText(s)));
