import type {
  IndustryPreset,
  KnowledgeCard,
  ResumeData,
  WorkExperience,
  WorkbenchState,
} from '../types';

const BASE_TIME = '2026-11-02T14:20:00+08:00';

export const industryPresets: IndustryPreset[] = [
  {
    id: 'finance',
    label: '金融科技 / 交易系统',
    short: '金融科技',
    description: '突出实时行情、稳定性、安全合规、复杂业务建模与高可用交付。',
    keywords: ['金融', '交易', '行情', 'WebSocket', '性能', '安全', '稳定性', 'protobuf', '合规'],
    accent: '#bd4b32',
  },
  {
    id: 'saas',
    label: 'SaaS / 企业服务',
    short: '企业服务',
    description: '突出多租户、权限隔离、订阅授权、后台系统与复杂交互效率。',
    keywords: ['SaaS', '订阅', '授权', '多租户', '后台', '权限', '安全', '企业'],
    accent: '#1d665c',
  },
  {
    id: 'ai',
    label: 'AI 应用 / 智能体',
    short: 'AI 应用',
    description: '突出大模型 API、Prompt、工作流编排、可评测性与 AI 编码提效。',
    keywords: ['AI', 'Dify', 'Agent', 'Prompt', 'RAG', 'MCP', '工作流', '评测'],
    accent: '#75512d',
  },
  {
    id: 'global',
    label: '出海 / 全球化产品',
    short: '出海产品',
    description: '突出多端适配、全球化账号体系、WebView、跨时区与多语言场景。',
    keywords: ['全球化', '多端', 'WebView', 'OAuth', '跨境', '响应式', '多语言'],
    accent: '#3e5578',
  },
  {
    id: 'general',
    label: '通用前端工程师',
    short: '通用前端',
    description: '平衡框架能力、工程化、性能、业务复杂度与交付完整度。',
    keywords: ['Vue', 'React', 'TypeScript', 'Vite', 'Webpack', '性能', '工程化'],
    accent: '#5e574c',
  },
];

/** 内置工作经历（公司级时间线）。与项目经历解耦：这里只维护公司、职位与职责概述。 */
const EXPERIENCE_TEMPLATE: Array<Omit<WorkExperience, 'id'>> = [
  {
    company: '长亮科技股份有限公司',
    role: '前端开发工程师',
    department: '香港代表处',
    period: '2025.04 - 至今',
    summary: '主导新加坡 OCBC 银行外汇交易平台前端架构升级，覆盖外汇买卖、实时报价、图表分析等核心交易链路。',
    order: 1,
  },
  {
    company: '万兴科技集团股份有限公司',
    role: '前端开发工程师',
    department: '中台部门',
    period: '2024.07 - 2025.01',
    summary: '支撑 15+ 款 C 端订阅产品与 B 端企业 License 业务，独立交付用户中心、订阅授权中台多个核心模块。',
    order: 2,
  },
  {
    company: '厦门深度智联科技有限公司',
    role: '前端开发实习生',
    department: 'LLMOps 平台',
    period: '2024.03 - 2024.09',
    summary: '参与企业级 AI 研发平台（LLMOps）前端建设，负责数据可视化引擎核心图表模块迭代。',
    order: 3,
  },
];

/** 每次调用返回全新数组，供 seed 与旧数据迁移复用。 */
export function defaultExperiences(): WorkExperience[] {
  return EXPERIENCE_TEMPLATE.map((item) => ({ ...item, id: `exp-${item.order}` }));
}

function bullet(
  id: string,
  projectId: string,
  title: string,
  text: string,
  tags: string[],
  industries: ResumeData['projects'][number]['bullets'][number]['industries'],
  metric: string,
  evidence: ResumeData['projects'][number]['bullets'][number]['evidence'] = 'partial',
  evidenceNote?: string,
) {
  return {
    id,
    projectId,
    title,
    text,
    tags,
    industries,
    metric,
    evidence,
    evidenceNote,
    active: true,
    updatedAt: BASE_TIME,
  };
}

const resume: ResumeData = {
  profile: {
    name: '刘丽芝',
    role: '前端开发工程师',
    phone: '19849189130',
    email: '2922594186@qq.com',
    location: '深圳',
    experience: '约 2.6 年 Web 前端经验（含实习）',
    tags: ['复杂业务系统', 'Vue / React', '性能与稳定性', 'AI 辅助研发'],
    summary:
      '具备银行外汇交易、全球化账号中台与企业订阅授权系统的一线交付经验，擅长把高频实时数据、复杂权限与性能问题拆解成可验证的前端方案。',
  },
  experiences: defaultExperiences(),
  projects: [
    {
      id: 'fxcore',
      name: 'FXCORE MultiPayFX 外汇交易平台',
      org: '长亮科技股份有限公司',
      period: '2025.04 — 至今',
      role: '前端开发工程师',
      context:
        '面向新加坡 OCBC 银行的企业外汇后台结算系统，覆盖 FX 合约录入/修改、资金使用、轧差结算、MTM 市值重估等全生命周期，并与 Murex、SIBS、Multi-Pay 三套金融系统集成。',
      industries: ['finance', 'global'],
      order: 1,
      bullets: [
        bullet(
          'fx-protobuf',
          'fxcore',
          '传输协议升级：protobuf 替代 JSON',
          '推动前后端统一改用 protobuf 二进制协议，单条行情快照由约 8KB 降至约 2KB，解析耗时由约 3ms 降至约 1ms；二进制编码降低日志与链路中的明文字段暴露面，但传输安全仍由 TLS 与字段脱敏共同保障。',
          ['protobuf', '网络协议', '性能', '安全'],
          ['finance', 'general'],
          '8KB → 2KB；3ms → 1ms',
          'verified',
        ),
        bullet(
          'fx-fallback',
          'fxcore',
          '组件级错误边界与自动降级',
          '针对异常行情解析导致图表组件崩溃白屏、需人工回滚的问题，设计组件级错误边界捕获异常并切换到兜底组件，让单点异常不扩散到整页；异常恢复由人工分钟级变为自动秒级。',
          ['Error Boundary', '稳定性', '容灾', 'React'],
          ['finance', 'general'],
          '人工分钟级 → 自动秒级',
          'verified',
        ),
        bullet(
          'fx-lcp',
          'fxcore',
          '首页首屏性能优化',
          '针对首页接口串行等待与脚本全量加载的问题，按接口并行聚合 → 轻量 Shell → 按端懒加载 → 骨架屏 → 图表库按需引入的顺序优化，并用 Lighthouse 固定网络档位、冷启动与多次取中位数验证收益。',
          ['性能', 'LCP', '代码分割', '骨架屏'],
          ['finance', 'general', 'global'],
          '简历口径 620ms → 144ms',
          'conflict',
          '现有材料同时出现「620→144ms」与 LCP 836→656ms 两套口径。投递前必须确认 620→144ms 对应的指标、设备、网络与取值方式；未确认时建议改用可复现的 LCP 数据。',
        ),
        bullet(
          'fx-market',
          'fxcore',
          '高频行情数据适配层与增量渲染',
          '隔离 REST 与 WebSocket 数据源差异，封装统一行情适配层；服务端按 symbol + interval 归桶聚合，前端通过 series.update 只更新最后一根 K 线，并用 requestAnimationFrame 合并同一帧内的绘制失效。',
          ['WebSocket', '实时行情', '数据可视化', 'Lightweight Charts', '性能'],
          ['finance', 'general'],
          'tick 100ms；快照 500ms',
          'verified',
        ),
      ],
    },
    {
      id: 'user-center',
      name: '万兴用户中心 accounts.wondershare.cn',
      org: '万兴科技集团股份有限公司',
      period: '2024.07 — 2025.01',
      role: '前端开发工程师',
      context:
        '集团统一账号中台，PC 网页端与 Windows / Mac 客户端 WebView 双形态运行，下游支撑 15+ 款 C 端付费产品的账号、订阅、设备与订单链路。',
      industries: ['saas', 'global'],
      order: 2,
      bullets: [
        bullet(
          'uc-multi',
          'user-center',
          'PC / H5 / WebView 一套产物多端适配',
          '设计「UA + 屏幕宽度」双维度设备嗅探与路由分流，移动端以 postcss-px-to-viewport 适配，实现同一域名一套构建产物多端部署，减少 PC 与移动端双套代码的维护成本。',
          ['多端适配', 'WebView', '响应式', '工程化'],
          ['saas', 'global', 'general'],
          '一套产物，多端部署',
          'verified',
        ),
        bullet(
          'uc-oauth',
          'user-center',
          '微信学生认证 OAuth',
          '接入学校开放平台 OAuth，封装微信授权组件并处理 token 双写、静默登录与 scope 切换，对接 260+ 所学校、覆盖 3.6 万学生；与原账号体系打通，身份核验转化率提升至 68%，核验后付费转化率 14%。',
          ['OAuth', '登录态', '转化率', '安全'],
          ['saas', 'global'],
          '260+ 学校；3.6 万学生；68%；14%',
          'verified',
        ),
        bullet(
          'uc-device',
          'user-center',
          '设备管理复合交互',
          '封装「剩余解绑次数 + 二次确认 + 置灰 tooltip」复合交互，适配 WebView 页面裁剪与非实时刷新策略，统一设备超限异常码文案，相关客诉从 20+/月降至 10+/季度。',
          ['业务组件', 'WebView', '客诉治理', '状态码'],
          ['saas', 'global'],
          '20+/月 → 10+/季度',
          'partial',
          '需准备客诉统计周期、分母与归因方式，避免把其他治理动作的收益全部归到该组件。',
        ),
        bullet(
          'uc-security',
          'user-center',
          '高危操作前端防护体系',
          '围绕账号注销、手机/邮箱换绑与修改类操作，建立有效订阅与未完结订单前置校验、不可逆文案、双验证码、loading 锁与统一 DangerConfirm，高危操作类 bug 从 3—4 个/月降至 0。',
          ['安全', '登录态', '表单', '风控'],
          ['saas', 'finance', 'general'],
          '3—4 个/月 → 0',
          'verified',
        ),
      ],
    },
    {
      id: 'license',
      name: '订阅授权管理系统',
      org: '万兴科技集团股份有限公司',
      period: '2024.07 — 2025.01',
      role: '前端开发工程师',
      context:
        '集团统一授权底座，支撑 PDFelement、Filmora、Edraw 等 10+ 款 C 端订阅产品与 B 端企业 License，覆盖订阅、续费、试用、兑换与 AI-Token 额度全链路。',
      industries: ['saas'],
      order: 3,
      bullets: [
        bullet(
          'lic-lifecycle',
          'license',
          'License 生命周期与企业控制台',
          '负责 License 实例生命周期、设备绑定管控、企业租户控制台等核心模块，独立交付从配置后台到企业控制台的全链路页面，并改造旧业务逻辑以适配统一授权模型。',
          ['后台系统', 'License', '权限', '业务建模'],
          ['saas', 'general'],
          '独立交付全链路',
          'verified',
        ),
        bullet(
          'lic-hmr',
          'license',
          'qiankun 微前端 HMR 修复',
          '定位 qiankun 子应用 HMR 被沙箱劫持导致热更新失效的问题，通过开发态关闭沙箱并评估迁移 Vite 联邦，单次保存—预览从约 15s 降至约 2s，开发联调效率提升约 40%。',
          ['qiankun', '微前端', 'Vite', 'HMR', '工程化'],
          ['saas', 'general'],
          '15s → 2s；约 40%',
          'verified',
        ),
        bullet(
          'lic-security',
          'license',
          '多租户数据隔离方案',
          '推动前端只做视图控制、权限过滤下沉后端，统一 AuthGuard / 401 / 403 拦截，并落地《前端安全接入规范》，将 B 端企业数据的越权风险纳入接口与前端双重校验。',
          ['多租户', '权限', '安全', 'AuthGuard'],
          ['saas', 'finance', 'general'],
          'B 端数据 0 越权',
          'partial',
          '「0 越权」应补充验证范围：是渗透测试、权限矩阵回归还是线上观测，并说明时间窗口。',
        ),
      ],
    },
    {
      id: 'complaint-ai',
      name: 'AI 客诉归因 Agent',
      org: '万兴科技集团股份有限公司',
      period: '2024.10 — 2025.01',
      role: '前端开发 / AI 工作流设计',
      context:
        '把散落在工单、异常码日志、授权快照与订单系统中的客诉信息，编排成可复盘的单条归因与批量趋势工作流；规则负责计算与校验，模型只负责语言理解与解释。',
      industries: ['ai', 'saas'],
      order: 4,
      bullets: [
        bullet(
          'ai-dify',
          'complaint-ai',
          'Dify Workflow：规则 + 模型分层编排',
          '使用 Dify 设计单条与批量双链路，将脱敏、异常码解析、授权快照比对、路由与统计放在代码节点，模型仅做事实抽取、场景分类、根因推理和趋势解读；14 类场景与 17 个异常码形成可复盘口径。',
          ['Dify', 'Workflow', 'Prompt', 'Agent', 'AI 应用'],
          ['ai', 'saas'],
          '14 类场景；17 个异常码',
          'verified',
        ),
        bullet(
          'ai-eval',
          'complaint-ai',
          '26 条评测集与确定性兜底',
          '构建 26 条带标签评测集，规则基线 84.6%；在输出侧校验事实、合并代码抽取的异常码、要求证据不足时主动降级，避免模型编造日志或订单状态。',
          ['评测', 'Prompt Engineering', '可观测性', 'AI 应用'],
          ['ai'],
          '26 条；规则基线 84.6%',
          'verified',
        ),
        bullet(
          'ai-time',
          'complaint-ai',
          '客诉根因定位提效',
          '按「定位用户/订单/授权实例、查码表、搜相似工单、阅读结论、抽查证据」拆解工时，将单条根因定位从约 15 分钟降至约 3 分钟，月度归因效率提升约 80%；该数字目前为模型测算值，仍需灰度实测。',
          ['AI 应用', '提效', '流程设计'],
          ['ai', 'saas'],
          '15 分钟 → 3 分钟；约 80%（测算）',
          'partial',
          '简历上应标注「测算」或等灰度后补实测；否则面试官追问埋点口径时容易失分。',
        ),
      ],
    },
    {
      id: 'llmops',
      name: 'ACT 全自动 AI 开发平台（LLMOps）',
      org: '厦门深度赋智科技有限公司',
      period: '2023.04 — 2023.09',
      role: '前端实习生',
      context:
        '企业级 LLMOps 全自动 AI 开发及服务平台，提供从数据处理、模型训练到业务落地的端到端流程；前端聚焦可视化引擎与可配置页面能力。',
      industries: ['ai'],
      order: 5,
      bullets: [
        bullet(
          'act-map',
          'llmops',
          '组件映射驱动多页面动态渲染',
          '建立「组件名 → React 组件」映射配置，新增页面模块只需注册映射即可复用既有组件，减少同类页面的重复开发与硬编码分支。',
          ['组件化', 'React', '配置驱动', '工程化'],
          ['ai', 'general'],
          '新增页面仅需注册映射',
          'verified',
        ),
        bullet(
          'act-chart',
          'llmops',
          '多模态图表与点击穿透',
          '基于 Vue + ECharts 实现柱状、折线、饼图、散点、基因图、关系图等 6 类图表；封装统一点击事件代理层，让任意数据点或节点一键穿透到详情页，形成「看数 → 定位 → 分析」闭环。',
          ['ECharts', '数据可视化', '事件代理', 'Vue'],
          ['ai', 'general'],
          '6 类图表',
          'verified',
        ),
        bullet(
          'act-modal',
          'llmops',
          'TSX 声明式多重弹框管理',
          '基于 TSX 封装统一弹框管理方案，集中处理多级弹框的创建、嵌套与销毁，业务侧只声明配置即可接入，降低弹框状态与生命周期的高耦合。',
          ['TSX', '组件化', 'React', '状态管理'],
          ['ai', 'general'],
          '多级弹框声明式接入',
          'verified',
        ),
      ],
    },
  ],
  skills: [
    {
      id: 'skill-base',
      title: '前端基础',
      text: 'HTML5 / CSS3、JavaScript / TypeScript、ES6+、浏览器渲染与兼容性排查；能用 AI 辅助定位边界写法与报错堆栈，但关键逻辑人工复核。',
      tags: ['HTML5', 'CSS3', 'JavaScript', 'TypeScript'],
    },
    {
      id: 'skill-framework',
      title: '框架与组件化',
      text: 'Vue2 / Vue3 全家桶、React；组件设计、状态管理、路由、权限控制与接口层封装；Element Plus、Ant Design、ECharts 二次封装。',
      tags: ['Vue', 'React', 'Pinia', 'Ant Design'],
    },
    {
      id: 'skill-network',
      title: '浏览器与网络',
      text: 'HTTP / HTTPS、缓存协商、WebSocket 长连接、protobuf 二进制协议；XSS / CSRF 防护、登录态管理与 AuthGuard / 401 / 403 拦截。',
      tags: ['HTTP', 'WebSocket', 'protobuf', '安全'],
    },
    {
      id: 'skill-perf',
      title: '工程化与性能',
      text: 'Vite / Webpack、qiankun、代码分割、懒加载、虚拟滚动、骨架屏、错误边界与自动降级；使用 DevTools / Lighthouse 建立优化前后基线。',
      tags: ['Vite', 'Webpack', '性能', 'qiankun', 'Error Boundary'],
    },
    {
      id: 'skill-cross',
      title: '跨端与可视化',
      text: 'PC / H5 / WebView 响应式适配；Lightweight Charts、ECharts 实时数据与大数据量渲染；熟悉 tick 聚合、增量更新与多周期切换。',
      tags: ['WebView', '响应式', 'ECharts', '数据可视化'],
    },
    {
      id: 'skill-ai',
      title: 'AI 与研发提效',
      text: 'Claude Code、Codex、Cursor 辅助代码生成、重构、排错与单测；有大模型 API、Prompt、Dify Workflow 落地实践；了解 MCP、RAG 与 Agent 边界。',
      tags: ['Codex', 'Claude Code', 'Dify', 'Prompt', 'MCP', 'RAG'],
    },
    {
      id: 'skill-collab',
      title: '协作与交付',
      text: '需求评审、任务拆解、工时评估、接口联调、Code Review 与构建发布；习惯把接口约定与组件规范沉淀为团队可复用的 AI 协作上下文。',
      tags: ['协作', 'Code Review', '文档', '交付'],
    },
  ],
  strengths: [
    '复杂业务系统交付：经历过银行外汇、全球化账号中台与企业订阅授权三类复杂系统，能从需求、方案、联调到发布完整承接。',
    '实时数据与稳定性：理解行情链路、WebSocket 重同步、帧内合批与组件级降级，能把“高频更新”拆成数据层与视图层的不同问题。',
    '性能优化方法论：先建立基线，再做接口并行、代码分割、骨架屏与按需加载，并用固定环境与多次取中位数验证收益。',
    'AI 工程边界感：会把计算、校验与统计交给代码，把语言理解交给模型，并保留人工复核与证据不足降级。',
    '跨团队协作：能把业务、后端、测试与运维约束翻译成可执行的前端方案，并沉淀文档与复盘。',
  ],
  education: {
    school: '湖南科技大学',
    major: '计算机科学与技术',
    degree: '全日制本科',
    period: '2020.09 — 2024.06',
    honors: ['校综合类奖学金', 'CET-6', '软件设计师'],
  },
  updatedAt: BASE_TIME,
};

const cards: KnowledgeCard[] = [
  {
    id: 'card-market',
    projectId: 'fxcore',
    bulletId: 'fx-market',
    question: '高频行情为什么要做增量渲染？你怎么保证数据不乱？',
    answer:
      '先说频率差：上游 tick 可能 100ms 一条，而屏幕只需要约 60fps 更新。数据层按 symbol + interval 维护独立状态槽，tick 先归桶聚合；视图层只对最后一根 K 线做 series.update，同一帧内多次失效用 mask 合并，rAF 一帧画一次。乱序不靠前端猜，连接层用单连接有序、心跳检测与重订阅快照完成重同步。',
    followups: [
      {
        q: '如果服务端推送乱序怎么办？',
        a: '实时更新只接受时间不早于最后一根的数据；发现缺口或时间倒退时丢弃增量，重新拉取快照，不做事后缝合。',
      },
      {
        q: '为什么不用 setInterval？',
        a: 'rAF 与浏览器合成器对齐，后台自动暂停，且天然按帧合并；setInterval 会漂移并在后台继续空转。',
      },
      {
        q: '多周期切换会重建图表吗？',
        a: '不会。每个 symbol + interval 是独立订阅 key 与状态槽，切换只换数据源，不重建组件、不重算历史。',
      },
    ],
    mastery: 'ready',
    evidenceRisk: '需要能说清 BAR 快照与裸逐笔流的差异，不能混用 Binance 序列号口径。',
    updatedAt: BASE_TIME,
  },
  {
    id: 'card-lcp',
    projectId: 'fxcore',
    bulletId: 'fx-lcp',
    question: '首页 620ms → 144ms 具体是什么指标？如何证明是你的优化带来的？',
    answer:
      '先固定口径：如果讲 620→144ms，就必须说明它是 FCP、LCP 还是“图表可交互时间”，同时给出设备、网络档位、冷启动与取值方式。证明归因时，固定 Slow 4G、清缓存冷启动、同日前后各跑多次取中位数，并保留 manualChunks 负优化这样的对照实验。',
    followups: [
      {
        q: '如果面试官追问为什么不是 LCP？',
        a: '直接承认材料里存在两套口径，说明 620→144ms 需要回到原始报告核对；拿不出证据时改用可复现的 LCP 836→656ms，避免硬撑。',
      },
      {
        q: '优化顺序是什么？',
        a: '接口并行聚合 → 轻量 Shell 与按端懒加载 → CSS 骨架屏 → 图表库按需引入；先测后拆，不用 manualChunks 拍脑袋。',
      },
    ],
    mastery: 'learning',
    evidenceRisk: '证据冲突：现有材料有 620→144ms 与 LCP 836→656ms 两套数字，面试前必须定稿。',
    updatedAt: BASE_TIME,
  },
  {
    id: 'card-protobuf',
    projectId: 'fxcore',
    bulletId: 'fx-protobuf',
    question: 'protobuf 为什么快？它等于加密吗？',
    answer:
      'protobuf 快在三件事：字段号 + 变长编码减少体积、二进制解析比 JSON 文本解析便宜、前后端共享 schema 带来编译期类型校验；但它不是加密。传输安全靠 TLS，敏感字段还要单独脱敏。兼容性上字段号只增不删、不复用，破坏性变更用 buf 在 CI 拦住。',
    followups: [
      {
        q: '老客户端收到新字段怎么办？',
        a: 'proto3 会跳过未知字段并保留回写；新增字段必须可选，不能复用已删除字段号。',
      },
      {
        q: '解析失败如何降级？',
        a: '按连接维度下发 feature flag，错误率超阈值熔断回 JSON；同时保留版本协商与灰度。',
      },
      {
        q: '8KB→2KB 是怎么测的？',
        a: '用同一批行情快照对比序列化后的字节数，并说明样本量、字段构成与是否包含压缩。',
      },
    ],
    mastery: 'ready',
    updatedAt: BASE_TIME,
  },
  {
    id: 'card-oauth',
    projectId: 'user-center',
    bulletId: 'uc-oauth',
    question: '微信学生认证 OAuth 的完整链路是什么？',
    answer:
      '前端先根据场景选择 scope 与授权入口，拿到 code 后交给后端换 token；前端只处理 token 双写、静默登录、状态回跳与错误码，不接触 AppSecret。身份核验结果与原账号体系打通，老用户迁移要做到零感知。',
    followups: [
      {
        q: '为什么 token 要双写？',
        a: 'PC 主域与 WebView 内嵌页的登录态承载不同，需要分别写入并保证过期、刷新与登出同步；不能把 token 暴露在 URL。',
      },
      {
        q: '68% 和 14% 的分母是什么？',
        a: '68% 是进入认证流程后的核验完成率，14% 是完成核验人群的后续付费转化；必须明确统计窗口和去重口径。',
      },
    ],
    mastery: 'learning',
    updatedAt: BASE_TIME,
  },
  {
    id: 'card-ai',
    projectId: 'complaint-ai',
    bulletId: 'ai-dify',
    question: '客诉归因为什么用 Workflow 而不是自由 Agent？',
    answer:
      '这类结论要可复盘、可抽检，自由 Agent 的路径和统计都不可复现。Workflow 是固定 DAG，每个节点输入输出可单独检查；规则节点负责脱敏、码表、授权快照、计数与校验，模型只做事实抽取、分类、根因解释和趋势解读。证据不足时必须主动降级。',
    followups: [
      {
        q: '模型把场景分错了怎么办？',
        a: '代码层先做冲突检测，标记 need_human；报告同时给出必查证据清单。分类可能错，但证据清单必须能把人拉回正确方向。',
      },
      {
        q: '15→3 分钟是实测吗？',
        a: '目前是按六个环节拆解的测算值，不是产线实测；简历或面试中必须说清楚，下一步是灰度埋点验证。',
      },
      {
        q: '26 条评测集够吗？',
        a: '不够做统计显著性，只够做回归与口径校验；真实上线要扩充长尾场景、按场景分层评估，并持续监控 S12/S14 兜底类。',
      },
    ],
    mastery: 'learning',
    evidenceRisk: '提效数字为测算值，不应说成线上实测；Dify 实机导入与真实模型评测仍需补验。',
    updatedAt: BASE_TIME,
  },
];

const sampleJd = `岗位：高级前端开发工程师（金融科技）
职责：
1. 负责交易类 Web 产品的前端架构与核心模块开发，保障实时行情、下单与账户链路的稳定性；
2. 使用 Vue 或 React + TypeScript 构建复杂业务系统，推动组件化与工程化；
3. 优化首屏性能与大屏图表渲染，解决高频数据更新、WebSocket 重连与内存问题；
4. 参与安全、权限与灰度发布方案，保障生产稳定性；
5. 关注 AI 辅助研发，能够使用大模型 API、Prompt 或工作流提升研发效率。
要求：
- 3 年以上前端经验，熟练掌握 HTML/CSS/JavaScript/TypeScript；
- 熟悉 Vite 或 Webpack，理解浏览器渲染与 HTTP/WebSocket；
- 有金融、交易或实时数据产品经验优先；
- 具备良好的业务理解、文档与跨团队协作能力。`;

const sampleRequirements = [
  { id: 'req-ts', label: 'TypeScript / JavaScript', category: 'tech' as const, weight: 3, matched: true, evidence: '7 组技能与多个项目均覆盖 TypeScript / JavaScript。' },
  { id: 'req-framework', label: 'Vue 或 React 复杂业务', category: 'tech' as const, weight: 3, matched: true, evidence: '订阅授权、用户中心与 ACT 均有一线组件化交付。' },
  { id: 'req-realtime', label: '实时行情 / WebSocket', category: 'domain' as const, weight: 3, matched: true, evidence: 'FXCORE 行情适配层、重连快照与增量渲染。' },
  { id: 'req-perf', label: '首屏与大数据量性能', category: 'tech' as const, weight: 3, matched: true, evidence: '首页优化与 6 类图表渲染，但 620→144ms 口径待核实。' },
  { id: 'req-stability', label: '稳定性 / 灰度 / 容灾', category: 'domain' as const, weight: 2, matched: true, evidence: '组件级错误边界与自动降级。' },
  { id: 'req-security', label: '安全与权限', category: 'tech' as const, weight: 2, matched: true, evidence: '高危操作防护、多租户隔离与 AuthGuard。' },
  { id: 'req-ai', label: 'AI API / Prompt / 工作流', category: 'ai' as const, weight: 2, matched: true, evidence: 'AI 客诉归因与 Dify Workflow 实践。' },
  { id: 'req-domain', label: '金融 / 交易产品经验', category: 'domain' as const, weight: 3, matched: true, evidence: 'OCBC 外汇结算平台一线交付。' },
  { id: 'req-collab', label: '业务理解与跨团队协作', category: 'soft' as const, weight: 1, matched: true, evidence: '需求评审、任务拆解、联调与文档沉淀。' },
];

const financeVariant = {
  id: 'variant-finance-v1',
  name: '金融科技 · 前端开发工程师',
  industry: 'finance' as const,
  role: '前端开发工程师',
  company: '目标：金融科技公司',
  summary:
    '约 2.6 年 Web 前端经验，具备银行外汇交易平台、企业级订阅授权与全球化账号中台的一线交付经历。熟悉实时行情、WebSocket 重同步、protobuf、首屏性能与组件级容灾，能够在强稳定性约束下完成复杂业务前端落地。',
  projectIds: ['fxcore', 'license', 'user-center'],
  bulletIds: [
    'fx-market',
    'fx-protobuf',
    'fx-fallback',
    'fx-lcp',
    'lic-security',
    'lic-hmr',
    'uc-security',
    'uc-oauth',
  ],
  skillIds: ['skill-base', 'skill-framework', 'skill-network', 'skill-perf', 'skill-ai'],
  rationale: [
    'FXCORE 直接命中金融、实时行情与稳定性要求。',
    '订阅授权补充多租户、权限与 B 端复杂系统经验。',
    '用户中心提供高安全要求的账号体系与跨端交付证据。',
  ],
  score: 91,
  createdAt: BASE_TIME,
  sourceAt: BASE_TIME,
  mode: 'local' as const,
};

export const seedState: WorkbenchState = {
  schemaVersion: 1,
  resume,
  versions: [
    {
      id: 'ver-2026-11-02',
      label: 'V2026.11.02 · 基准事实版',
      createdAt: BASE_TIME,
      note: '从 PDF 样本与现有项目拆解文档整理，等待逐条确认口径。',
      resume,
    },
  ],
  review: {
    score: 78,
    at: BASE_TIME,
    sourceAt: BASE_TIME,
    summary:
      '结构完整，金融与 AI 两条能力线清晰；主要风险集中在数字口径与证据强度，而不是表达素材不足。',
    issues: [
      {
        id: 'issue-lcp',
        severity: 'high',
        title: '首屏指标存在两套口径',
        detail: '620→144ms 与 LCP 836→656ms 同时存在于材料中，面试时容易被追问穿帮。',
        bulletId: 'fx-lcp',
        fix: '回到原始报告确认指标、设备与取值方式；无法确认时改用可复现的 LCP 数据。',
      },
      {
        id: 'issue-contact',
        severity: 'medium',
        title: '联系方式在不同简历版本中不一致',
        detail: 'PDF 样本为 19849189130 / 2922594186@qq.com，旧 Markdown 版本为 19649189130 / 1292594186@qq.com。',
        fix: '以本次投递使用的 PDF 为准，统一所有版本并做一次导出前校验。',
      },
      {
        id: 'issue-ai-metric',
        severity: 'medium',
        title: 'AI 提效数字仍是测算值',
        detail: '15→3 分钟与 80% 目前来自工时拆分模型，不是产线实测。',
        bulletId: 'ai-time',
        fix: '在面试口径中明确标注“测算”，或等灰度埋点后补充实测数据。',
      },
      {
        id: 'issue-active-users',
        severity: 'low',
        title: '“活跃用户 20 亿+”需说明统计口径',
        detail: '该数字可能混用累计用户、覆盖用户与月活，直接写“活跃用户”风险较高。',
        fix: '改为更准确的累计用户 / 覆盖用户，或注明统计周期与来源。',
      },
    ],
    mode: 'local',
  },
  targets: [
    {
      id: 'target-finance-sample',
      company: '金融科技公司 · 示例目标',
      role: '高级前端开发工程师',
      industry: 'finance',
      raw: sampleJd,
      score: 88,
      requirements: sampleRequirements,
      gaps: ['补充可复现的首屏性能证据', '明确 AI 提效数字为测算值'],
      at: BASE_TIME,
      sourceAt: BASE_TIME,
      mode: 'local',
    },
  ],
  cards,
  recaps: [],
  variants: [financeVariant],
  settings: {
    baseUrl: 'https://api.openai.com/v1',
    model: 'gpt-4.1-mini',
    apiKey: '',
    rememberKey: false,
  },
  composer: {
    industry: 'finance',
    role: '前端开发工程师',
    company: '金融科技公司',
    jd: sampleJd,
    selectedProjectIds: [],
  },
  cardsGeneratedAt: BASE_TIME,
  cardsSourceAt: BASE_TIME,
  recapsSourceAt: null,
  exportedAt: null,
  activeVariantId: financeVariant.id,
};

export const sampleJD = sampleJd;
