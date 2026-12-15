import type { IndustryId } from '../types';

export interface ImportedProjectBullet {
  title: string;
  text: string;
  tags: string[];
}

export interface ImportedProject {
  name: string;
  org: string;
  period: string;
  role: string;
  context: string;
  industries: IndustryId[];
  bullets: ImportedProjectBullet[];
}

type FieldKey = 'name' | 'org' | 'period' | 'role' | 'context' | 'bullets';

const FIELD_ALIASES: Record<string, FieldKey> = {
  '项目名称': 'name',
  '项目名': 'name',
  '项目': 'name',
  '名称': 'name',
  '所属公司': 'org',
  '公司名称': 'org',
  '公司': 'org',
  '组织': 'org',
  '项目时间': 'period',
  '时间周期': 'period',
  '周期': 'period',
  '时间': 'period',
  '担任角色': 'role',
  '项目角色': 'role',
  '角色': 'role',
  '项目背景': 'context',
  '业务背景': 'context',
  '项目简介': 'context',
  '背景': 'context',
  '实现亮点': 'bullets',
  '项目亮点': 'bullets',
  '核心亮点': 'bullets',
  '技术亮点': 'bullets',
  '主要工作': 'bullets',
  '工作内容': 'bullets',
  '职责与亮点': 'bullets',
  '实现内容': 'bullets',
  '亮点': 'bullets',
};

const FIELD_LABEL_SOURCE = Object.keys(FIELD_ALIASES)
  .sort((a, b) => b.length - a.length)
  .join('|');

const LABEL_PATTERN = new RegExp(
  `^(?:[【\\[]\\s*)?(${FIELD_LABEL_SOURCE})\\s*(?:[】\\]])?\\s*[：:]\\s*(.*)$`,
);

const BULLET_PATTERN = /^\s*(?:[-*•·–—]\s*|\d{1,2}\s*[.、)）]\s*|[（(]\s*\d{1,2}\s*[)）]\s*|[一二三四五六七八九十]{1,2}\s*[、.．)]\s*|[①-⑳]\s*)/;

const BRACKET_LABEL_PATTERN = new RegExp(
  `^(?:[【\\[]\\s*)?(${FIELD_LABEL_SOURCE})\\s*[】\\]]\\s*(.*)$`,
);

const ACTION_PATTERN = /负责|主导|设计|实现|开发|搭建|建设|优化|重构|推动|落地|交付|引入|封装|解决|治理|维护|沉淀|制定|完成|上线/;

const PERIOD_PATTERN = /(?:19|20)\d{2}\s*[.\-/年]\s*\d{0,2}(?:\s*[.\-/月]\s*\d{0,2}\s*日?)?\s*(?:—|–|-|~|至)\s*(?:(?:19|20)\d{2}\s*[.\-/年]\s*\d{0,2}(?:\s*[.\-/月]\s*\d{0,2}\s*日?)?|至今|现在)/;

const TAG_RULES: Array<{ label: string; words: string[] }> = [
  { label: 'React', words: ['react'] },
  { label: 'Vue', words: ['vue'] },
  { label: 'TypeScript', words: ['typescript', ' ts '] },
  { label: 'JavaScript', words: ['javascript', ' js '] },
  { label: 'Vite', words: ['vite'] },
  { label: 'Webpack', words: ['webpack'] },
  { label: 'Next.js', words: ['next.js', 'nextjs'] },
  { label: 'Node.js', words: ['node.js', 'nodejs'] },
  { label: 'WebSocket', words: ['websocket'] },
  { label: 'protobuf', words: ['protobuf'] },
  { label: '微前端', words: ['微前端', 'qiankun'] },
  { label: '性能优化', words: ['性能', '首屏', 'lcp', '加载'] },
  { label: '可视化', words: ['可视化', '图表', 'echarts', 'd3', 'canvas'] },
  { label: '工程化', words: ['工程化', '构建', 'ci/cd', '流水线'] },
  { label: '组件化', words: ['组件库', '组件化', '设计系统'] },
  { label: '状态管理', words: ['redux', 'pinia', 'zustand', '状态管理'] },
  { label: '权限与安全', words: ['权限', '鉴权', '安全', 'oauth', 'jwt', 'rbac'] },
  { label: '多租户', words: ['多租户', '租户'] },
  { label: '国际化', words: ['国际化', '多语言', 'i18n'] },
  { label: '移动端', words: ['移动端', 'h5', '小程序', 'uni-app', 'taro', '响应式'] },
  { label: 'AI 应用', words: ['ai', 'llm', 'agent', 'dify', 'prompt', 'rag', 'mcp'] },
  { label: '后台系统', words: ['后台', '中台', '管理平台', '控制台'] },
  { label: '数据可视化', words: ['大屏', '看板', '仪表盘'] },
  { label: '稳定性', words: ['稳定性', '容灾', '降级', '监控', '错误边界'] },
];

const INDUSTRY_RULES: Array<{ id: IndustryId; words: string[] }> = [
  { id: 'finance', words: ['银行', '金融', '外汇', '交易', '行情', '证券', '支付', '结算', '风控', '合规'] },
  { id: 'saas', words: ['saas', '订阅', '授权', '租户', '企业服务', '后台', '控制台'] },
  { id: 'ai', words: ['ai', 'llm', 'agent', 'dify', 'prompt', 'rag', 'mcp', '智能体'] },
  { id: 'global', words: ['全球化', '跨境', '多语言', '国际化', 'webview', '海外', '出海'] },
];

const SAMPLE_TEXT = `项目名称：企业资金结算工作台
公司：示例科技有限公司
时间：2024.03 — 2025.06
角色：前端开发工程师
项目背景：面向企业财务人员的一站式资金结算系统，覆盖账户余额、批量付款、审批流与对账报表。旧系统页面分散、操作链路长，单笔复杂结算平均需要 8 分钟。
实现亮点：
- 结算流程重构：将分散在 4 个页面的录入、校验和确认合并为分步工作台，并支持草稿自动保存，复杂结算平均耗时从 8 分钟降至 5 分钟。
- 权限与审计：设计按钮级权限组件和操作审计时间线，关键操作都会记录操作人、变更前后值与来源单据。
- 性能优化：对账表格改用虚拟滚动并缓存筛选结果，万行数据首次可交互时间从 2.1 秒降至 0.7 秒。`;

function cleanLabel(line: string) {
  return line
    .replace(/^#{1,6}\s*/, '')
    .replace(/\*\*/g, '')
    .replace(/^[【\[]\s*/, '')
    .replace(/\s*[】\]]\s*(?=[：:])/, '');
}

function splitLabeledLine(line: string): { key: FieldKey; value: string } | null {
  const cleaned = cleanLabel(line);
  const match = cleaned.match(LABEL_PATTERN);
  if (match) return { key: FIELD_ALIASES[match[1]], value: match[2].trim() };

  const bracketMatch = cleaned.match(BRACKET_LABEL_PATTERN);
  if (bracketMatch) return { key: FIELD_ALIASES[bracketMatch[1]], value: bracketMatch[2].trim() };

  const heading = cleaned.replace(/[【\]]/g, '').trim();
  if (FIELD_ALIASES[heading]) return { key: FIELD_ALIASES[heading], value: '' };
  return null;
}

function stripBulletMarker(line: string) {
  return line.replace(BULLET_PATTERN, '').replace(/^[；;、，,\s]+/, '').trim();
}

function sentenceParts(text: string) {
  return text
    .replace(/\s+/g, ' ')
    .split(/(?<=[。！？!?])\s*/)
    .map((item) => item.trim())
    .filter(Boolean);
}

function splitBulletBlock(text: string) {
  // 编号（①②③ / 1、 / （1））和分号通常表示并列的实现点。
  const marked = text
    .replace(/(?=[①-⑳])/g, '\n')
    .replace(/(?<=[；;])/g, '\n')
    .replace(/(?<=[。！？!?])\s*(?=(?:\d{1,2}|[（(]\s*\d{1,2}|[一二三四五六七八九十]{1,2})\s*[.、)）．]\s*)/g, '\n');

  const parts = marked
    .split(/\n+/)
    .map((item) => stripBulletMarker(item).replace(/[；;]\s*$/, '').trim())
    .filter((item) => item.length >= 2);

  if (parts.length > 1) return parts;

  // 没有分号但包含多个“动作句”时，按完整句子拆分。
  const sentences = sentenceParts(text);
  const actionCount = sentences.filter((sentence) => ACTION_PATTERN.test(sentence)).length;
  if (sentences.length > 1 && actionCount >= 2) return sentences;
  return parts.length ? parts : [text.trim()].filter(Boolean);
}

function titleAndBody(text: string, index: number): ImportedProjectBullet {
  const clean = text.replace(/\s+/g, ' ').trim();
  const colon = clean.match(/^([^：:]{2,32})[：:]\s*(.+)$/);
  if (colon) {
    return { title: colon[1].trim(), text: colon[2].trim(), tags: extractTags(clean) };
  }

  const firstClause = clean.split(/[，,。；;！？!?]/)[0].trim();
  let title = firstClause.replace(
    /^(通过|基于|针对|围绕|使用|采用|将|以|为了|同时|此外|还|并|负责|主导|参与|完成)\s*/,
    '',
  );
  title = title.replace(/[：:].*$/, '').trim();
  if (title.length > 28) title = `${title.slice(0, 26).replace(/[、，,\s]+$/, '')}…`;
  return {
    title: title || `实现亮点 ${index + 1}`,
    text: clean,
    tags: extractTags(clean),
  };
}

export function extractTags(text: string) {
  const haystack = ` ${text.toLowerCase()} `;
  return TAG_RULES.filter((rule) =>
    rule.words.some((word) => {
      const needle = word.toLowerCase();
      if (/^[a-z][a-z0-9.+/# -]*$/i.test(needle) && !needle.includes(' ')) {
        const escaped = needle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        return new RegExp(`(^|[^a-z0-9])${escaped}([^a-z0-9]|$)`, 'i').test(haystack);
      }
      return haystack.includes(needle);
    }),
  )
    .map((rule) => rule.label)
    .filter((tag, index, list) => list.indexOf(tag) === index)
    .slice(0, 7);
}

function inferIndustries(text: string): IndustryId[] {
  const haystack = text.toLowerCase();
  const found = INDUSTRY_RULES.filter((rule) => rule.words.some((word) => haystack.includes(word))).map((rule) => rule.id);
  return found.length ? Array.from(new Set(found)) : ['general'];
}

function inferPeriod(text: string) {
  const match = text.match(PERIOD_PATTERN);
  if (!match) return '';
  return match[0]
    .replace(/\s*(?:—|–|~|至)\s*/, ' — ')
    .replace(/\s+/g, ' ')
    .trim();
}

function inferName(text: string) {
  const match = text.match(
    /([^，。；;\n：:]{2,42}?(?:工作台|平台|系统|中台|控制台|官网|小程序|App|应用|工具|看板|大屏|Agent|网站|产品))(?=[，。；;\n]|$)/i,
  );
  if (!match) return '';

  let name = match[1].split('的').at(-1)?.trim() ?? '';
  name = name
    .replace(/^(我参与|我负责|参与|负责)(?:了|过)?(?:一个|一款|一套)?/, '')
    .replace(/^(一个|一款|一套|这个|该|这款)\s*/, '')
    .replace(/^[，。；;：:\s]+/, '')
    .trim();
  return name;
}

function normalizeProjectText(raw: string) {
  let text = raw
    .replace(/\r\n?/g, '\n')
    .replace(/\u00a0/g, ' ')
    .replace(/[ \t]+/g, ' ')
    .trim();

  // 同一行里出现多个字段时，在字段名前补换行。
  const labelBefore = new RegExp(
    `(^|[\\n。；;！？!?]|[ \\t]+)(?=(?:[【\\[]\\s*)?(?:${FIELD_LABEL_SOURCE})\\s*(?:[】\\]])?\\s*[：:])`,
    'gm',
  );
  text = text.replace(labelBefore, '$1\n');

  // 【项目背景】…【实现亮点】… 这类无冒号标题也要断开。
  const bracketBefore = new RegExp(
    `([^\\n])\\s*(?=[【\\[]\\s*(?:${FIELD_LABEL_SOURCE})\\s*[】\\]])`,
    'g',
  );
  text = text.replace(bracketBefore, '$1\n');

  // ①…②…③ 这类编号在段落中通常是并列实现点。
  text = text.replace(/(?<=[；;。])\s*(?=[①-⑳])/g, '\n');

  return text.replace(/\n{3,}/g, '\n\n').replace(/[ \t]+\n/g, '\n').trim();
}

export function parseProjectText(raw: string, defaultRole = '前端开发工程师'): ImportedProject {
  const normalized = normalizeProjectText(raw);
  const lines = normalized.split('\n');
  const fields: Record<'name' | 'org' | 'period' | 'role' | 'context', string> = {
    name: '',
    org: '',
    period: '',
    role: defaultRole,
    context: '',
  };
  const contextParts: string[] = [];
  const bodyParts: string[] = [];
  const bulletBlocks: string[] = [];
  let currentBullet: string[] = [];
  let mode: 'unknown' | 'context' | 'bullets' = 'unknown';
  let pendingScalar: 'name' | 'org' | 'period' | 'role' | null = null;

  const assignScalar = (key: 'name' | 'org' | 'period' | 'role', value: string) => {
    if (key === 'period') {
      const dateMatch = value.match(PERIOD_PATTERN);
      if (dateMatch?.index !== undefined) {
        const dateValue = dateMatch[0];
        fields.period = dateValue;
        const remainder = value.slice(dateMatch.index + dateValue.length).replace(/^[。；;\s]+/, '').trim();
        if (remainder) bodyParts.push(remainder);
      } else {
        fields.period = value.split(/[。；;]/)[0].trim();
      }
      return;
    }
    fields[key] = value.trim();
  };

  const flushBullet = () => {
    const value = currentBullet.join(' ').trim();
    if (value) bulletBlocks.push(value);
    currentBullet = [];
  };

  for (const original of lines) {
    const line = original.trim();
    if (!line) {
      if (mode === 'context') contextParts.push('\n');
      if (mode === 'bullets') flushBullet();
      continue;
    }

    const labeled = splitLabeledLine(line);
    if (labeled) {
      if (labeled.key === 'context') {
        mode = 'context';
        pendingScalar = null;
        if (labeled.value) contextParts.push(labeled.value);
        continue;
      }
      if (labeled.key === 'bullets') {
        mode = 'bullets';
        pendingScalar = null;
        flushBullet();
        if (labeled.value) bulletBlocks.push(...splitBulletBlock(labeled.value));
        continue;
      }
      if (labeled.value) {
        assignScalar(labeled.key, labeled.value);
        pendingScalar = null;
      } else {
        // Markdown 式标题：## 项目名称，下一行才是字段值。
        pendingScalar = labeled.key;
      }
      mode = 'unknown';
      continue;
    }

    if (pendingScalar) {
      assignScalar(pendingScalar, line);
      pendingScalar = null;
      mode = 'unknown';
      continue;
    }

    if (BULLET_PATTERN.test(line)) {
      mode = 'bullets';
      flushBullet();
      currentBullet.push(stripBulletMarker(line));
      continue;
    }

    if (mode === 'bullets') {
      currentBullet.push(line);
    } else if (mode === 'context') {
      contextParts.push(line);
    } else {
      bodyParts.push(line);
    }
  }
  flushBullet();

  const rawBody = bodyParts.join('\n').trim();
  let context = contextParts.join('\n').replace(/\n{3,}/g, '\n\n').trim();

  // 没有字段名时：优先按并列分句拆出背景与亮点；否则按完整句子识别动作句。
  if (!bulletBlocks.length && !context && rawBody) {
    const clauses = splitBulletBlock(rawBody);
    if (clauses.length > 1) {
      context = clauses[0];
      bulletBlocks.push(...clauses.slice(1));
    } else {
      const sentences = sentenceParts(rawBody);
      const firstAction = sentences.findIndex((sentence) => ACTION_PATTERN.test(sentence));
      if (sentences.length > 1) {
        const contextCount = firstAction > 0 ? firstAction : 1;
        context = sentences.slice(0, contextCount).join('');
        bulletBlocks.push(...sentences.slice(contextCount));
      } else if (sentences.length === 1) {
        context = sentences[0];
      }
    }
  } else if (!bulletBlocks.length && rawBody) {
    const sentences = sentenceParts(rawBody);
    const firstAction = sentences.findIndex((sentence) => ACTION_PATTERN.test(sentence));
    if (firstAction > 0) {
      context = [context, ...sentences.slice(0, firstAction)].filter(Boolean).join('\n');
      bulletBlocks.push(...sentences.slice(firstAction));
    } else {
      bulletBlocks.push(...sentences);
    }
  }

  if (!context && bodyParts.length) context = bodyParts.join('\n').trim();
  if (!context && contextParts.length) context = contextParts.join('\n').trim();

  const expandedBullets = bulletBlocks
    .flatMap((block) => splitBulletBlock(block))
    .map((block) => block.trim())
    .filter(Boolean)
    .filter((block, blockIndex, list) => list.indexOf(block) === blockIndex)
    .filter((block) => block !== context);

  const bullets = expandedBullets.map(titleAndBody);
  const sourceForFallback = `${fields.name}\n${context}\n${expandedBullets.join('\n')}\n${rawBody}`;
  const name = fields.name.trim() || inferName(sourceForFallback) || '待命名项目';
  const period = fields.period.trim() || inferPeriod(sourceForFallback);

  return {
    name,
    org: fields.org.trim(),
    period,
    role: fields.role.trim() || defaultRole,
    context: context || '项目背景待补充。',
    industries: inferIndustries(sourceForFallback),
    bullets,
  };
}

export { SAMPLE_TEXT };
