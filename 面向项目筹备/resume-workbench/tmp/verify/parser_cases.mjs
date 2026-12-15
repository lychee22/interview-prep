import { parseProjectText } from '../../src/lib/projectImport.ts';
const cases = {
  oneLine: '项目背景：面向证券投顾的行情分析平台，服务 3000 名投顾。实现亮点：行情推送性能优化；权限隔离设计；大屏可视化搭建。',
  naturalWithBullets: '我负责一个面向银行的移动展业应用，覆盖 12 家分行客户经理。项目背景是开户和资料补录分散在多个系统。实现亮点：设计可配置表单引擎，把新增字段交付周期从 2 天降到 2 小时；通过路由懒加载把首屏体积从 1.8MB 降到 1.1MB；建立错误监控，把定位时间从 30 分钟降到 10 分钟。',
  numberedInline: '【项目背景】跨境电商 SaaS 订单中台，覆盖 8 个国家和 3 种语言。【实现亮点】① 多语言方案：设计 i18n 词条治理流程；② 订单看板：用虚拟滚动承载万级订单；③ 权限体系：按租户隔离数据。',
  noName: '项目时间：2022.03 — 2023.06。负责一个内部审批平台，支持 20 个部门。实现亮点：把审批流配置从代码改成可视化配置；接入消息中心统一提醒。',
};
for (const [k,v] of Object.entries(cases)) { console.log('\n###', k); console.log(JSON.stringify(parseProjectText(v), null, 2)); }

