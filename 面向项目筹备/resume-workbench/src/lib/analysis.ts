import type {
  Bullet,
  EffectGrade,
  EvidenceRecap,
  DeliveryStage,
  IndustryId,
  JDTarget,
  KnowledgeCard,
  PipelineStage,
  Project,
  Requirement,
  ResumeData,
  ReviewIssue,
  ReviewResult,
  Variant,
  WorkbenchState,
} from '../types';
import { industryPresets, sampleJD } from '../data/seed';
import { clone, findProject, flattenBullets, nowIso, resumeText, uid } from './utils';

const ACTION_WORDS = ['主导', '推动', '设计', '重构', '封装', '定位', '搭建', '落地', '优化', '治理', '交付', '建立', '修复'];
const VAGUE_WORDS = ['显著', '明显', '大量', '一定程度', '较好', '较强', '丰富'];

export function bulletQuality(bullet: Bullet) {
  let score = 52;
  if (bullet.metric.trim()) score += 16;
  if (/\d/.test(bullet.text)) score += 8;
  if (ACTION_WORDS.some((word) => bullet.text.includes(word))) score += 8;
  if (bullet.text.length >= 60) score += 6;
  if (bullet.text.length > 190) score -= 5;
  if (bullet.tags.length >= 3) score += 5;
  if (bullet.evidence === 'verified') score += 5;
  if (bullet.evidence === 'partial') score -= 2;
  if (bullet.evidence === 'unverified') score -= 8;
  if (bullet.evidence === 'conflict') score -= 14;
  if (VAGUE_WORDS.some((word) => bullet.text.includes(word)) && !/\d/.test(bullet.text)) score -= 5;
  return Math.max(20, Math.min(96, score));
}

export function resumeHealth(resume: ResumeData) {
  const bullets = flattenBullets(resume).filter((bullet) => bullet.active);
  const quality = bullets.reduce((sum, bullet) => sum + bulletQuality(bullet), 0) / Math.max(1, bullets.length);
  const conflicts = bullets.filter((bullet) => bullet.evidence === 'conflict').length;
  const partial = bullets.filter((bullet) => bullet.evidence === 'partial').length;
  return Math.round(Math.max(35, Math.min(96, quality - conflicts * 3 - partial * 0.8)));
}

export function localReview(resume: ResumeData): ReviewResult {
  const bullets = flattenBullets(resume).filter((bullet) => bullet.active);
  const issues: ReviewIssue[] = [];
  const seen = new Set<string>();

  for (const bullet of bullets) {
    if (bullet.evidence === 'conflict' && bullet.evidenceNote) {
      issues.push({
        id: `conflict-${bullet.id}`,
        severity: 'high',
        title: `${bullet.title}：数字口径冲突`,
        detail: bullet.evidenceNote,
        bulletId: bullet.id,
        fix: '回到原始记录锁定唯一口径，并在简历、考点、面试话术中统一。',
      });
      seen.add(bullet.id);
    } else if (bullet.evidence === 'partial' && bullet.evidenceNote) {
      issues.push({
        id: `partial-${bullet.id}`,
        severity: 'medium',
        title: `${bullet.title}：证据需要补强`,
        detail: bullet.evidenceNote,
        bulletId: bullet.id,
        fix: '补充测量口径、分母、时间窗口或验证方式；无法补强时降低措辞强度。',
      });
      seen.add(bullet.id);
    }

    if (bulletQuality(bullet) < 66 && !seen.has(bullet.id)) {
      issues.push({
        id: `quality-${bullet.id}`,
        severity: 'low',
        title: `${bullet.title}：行动与结果不够具体`,
        detail: '当前描述缺少可验证的动作链或结果指标，容易被追问“你具体做了什么”。',
        bulletId: bullet.id,
        fix: '按「问题 → 动作 → 结果 → 口径」补齐一句话，不新增未发生的事实。',
      });
    }

    if (VAGUE_WORDS.some((word) => bullet.text.includes(word)) && !/\d/.test(bullet.text)) {
      issues.push({
        id: `vague-${bullet.id}`,
        severity: 'low',
        title: `${bullet.title}：形容词多于证据`,
        detail: '出现“显著 / 明显 / 大量”等无法验证的词，但没有对应数字。',
        bulletId: bullet.id,
        fix: '替换为可量化的变化，或明确说明为什么无法量化。',
      });
    }
  }

  const skillText = resume.skills.map((skill) => skill.text).join(' ');
  if (!/AI|Prompt|大模型|Dify|Agent/.test(skillText)) {
    issues.push({
      id: 'ai-skill-gap',
      severity: 'low',
      title: 'AI 能力只存在于项目里',
      detail: '如果目标 JD 强调 AI 研发提效，技能栏缺少关键词会降低初筛命中率。',
      fix: '在技能栏增加 AI 编码工具、Prompt 或工作流实践，但保持与真实经历一致。',
    });
  }

  const score = Math.max(40, Math.min(96, resumeHealth(resume) - Math.min(8, issues.length)));
  return {
    score,
    at: nowIso(),
    sourceAt: resume.updatedAt,
    summary:
      issues.some((issue) => issue.severity === 'high')
        ? '整体结构可投递，但存在会直接影响面试可信度的高风险口径。建议先解决高风险项，再生成行业版本。'
        : issues.length
          ? '内容结构完整，剩余问题主要是证据强度与表达精度。可以先投递，但最好在面试前补齐口径。'
          : '未发现结构性风险，可以进入 JD 对齐与行业组合。',
    issues,
    mode: 'local',
  };
}

type KeywordRule = {
  label: string;
  category: Requirement['category'];
  words: string[];
  weight: number;
};

const KEYWORD_RULES: KeywordRule[] = [
  { label: 'TypeScript / JavaScript', category: 'tech', words: ['typescript', 'javascript', 'es6'], weight: 3 },
  { label: 'Vue / React 复杂业务', category: 'tech', words: ['vue', 'react'], weight: 3 },
  { label: 'HTML / CSS / 响应式', category: 'tech', words: ['html', 'css', '响应式', 'h5'], weight: 2 },
  { label: 'Vite / Webpack 工程化', category: 'tech', words: ['vite', 'webpack', '工程化', '构建'], weight: 2 },
  { label: '性能优化 / 首屏', category: 'tech', words: ['性能', '首屏', 'lcp', '白屏', '懒加载', '代码分割'], weight: 3 },
  { label: '实时数据 / WebSocket', category: 'domain', words: ['websocket', '实时', '行情', '图表', 'echarts', 'lightweight'], weight: 3 },
  { label: '金融 / 交易业务', category: 'domain', words: ['金融', '银行', '交易', '外汇', '结算'], weight: 3 },
  { label: '稳定性 / 容灾 / 灰度', category: 'domain', words: ['稳定性', '容灾', '灰度', '故障', '降级', '错误边界'], weight: 2 },
  { label: '安全 / 权限 / 合规', category: 'tech', words: ['安全', '权限', 'xss', 'csrf', 'oauth', '多租户', '合规'], weight: 2 },
  { label: 'AI API / Prompt / 工作流', category: 'ai', words: ['ai', 'prompt', '大模型', 'agent', 'rag', 'mcp', 'dify', 'coze', '工作流'], weight: 2 },
  { label: '业务理解 / 跨团队协作', category: 'soft', words: ['协作', '沟通', '文档', '业务理解', 'code review'], weight: 1 },
];

export function localAnalyzeJD(raw: string, resume: ResumeData): Omit<JDTarget, 'company' | 'role' | 'industry'> {
  const lower = raw.toLowerCase();
  const allText = `${raw}\n${resumeText(resume)}`.toLowerCase();
  const resumeOnly = resumeText(resume).toLowerCase();
  const matchedRules = KEYWORD_RULES.filter((rule) => rule.words.some((word) => lower.includes(word)));
  const rules = matchedRules.length ? matchedRules : KEYWORD_RULES.slice(0, 7);

  const requirements: Requirement[] = rules.map((rule) => {
    const hitWord = rule.words.find((word) => resumeOnly.includes(word));
    const evidence = hitWord
      ? `简历中可定位到「${hitWord}」相关经历，需在面试中补齐具体动作与结果。`
      : '简历未覆盖该关键词，属于明确差距。';
    return {
      id: uid('req'),
      label: rule.label,
      category: rule.category,
      weight: rule.weight,
      matched: Boolean(hitWord),
      evidence,
    };
  });

  const experienceMatch = /(\d+)\s*年/.exec(raw);
  if (experienceMatch) {
    requirements.push({
      id: uid('req'),
      label: `工作经验 ${experienceMatch[1]}+ 年`,
      category: 'experience',
      weight: 3,
      matched: Number(experienceMatch[1]) <= 2.6,
      evidence: `简历自述约 2.6 年（含实习），需要确认岗位是否接受实习期计入。`,
    });
  }

  const total = requirements.reduce((sum, item) => sum + item.weight, 0);
  const got = requirements.reduce((sum, item) => sum + (item.matched ? item.weight : 0), 0);
  const score = Math.round((got / Math.max(1, total)) * 100);
  const gaps = requirements.filter((item) => !item.matched).map((item) => `补充或明确「${item.label}」证据`);

  return {
    id: uid('target'),
    raw,
    score,
    requirements,
    gaps,
    at: nowIso(),
    sourceAt: resume.updatedAt,
    mode: 'local',
  };
}

export function recommendVariant(
  resume: ResumeData,
  industry: IndustryId,
  role: string,
  company: string,
  jd: string,
  mode: 'local' | 'ai' = 'local',
  selectedProjectIds: string[] = [],
): Variant {
  const preset = industryPresets.find((item) => item.id === industry) ?? industryPresets[4];
  const jdLower = jd.toLowerCase();
  const keywords = preset.keywords.map((word) => word.toLowerCase());
  const scoreText = (text: string, tags: string[]) => {
    const lower = `${text} ${tags.join(' ')}`.toLowerCase();
    return keywords.reduce((score, keyword) => score + (lower.includes(keyword) ? 4 : 0), 0);
  };

  // 素材库挑选的候选池：空数组视为未挑选（全量参与）；挑选后只从候选项目里组合。
  const pool = selectedProjectIds.length
    ? resume.projects.filter((project) => selectedProjectIds.includes(project.id))
    : resume.projects;

  const rankedProjects = pool
    .map((project) => {
      const industryHits = project.industries.includes(industry) ? 15 : 0;
      const keywordHits = scoreText(`${project.name} ${project.context}`, project.industries);
      const bulletHits = project.bullets.reduce(
        (sum, bullet) => sum + scoreText(`${bullet.title} ${bullet.text}`, bullet.tags),
        0,
      );
      const quality = project.bullets
        .filter((bullet) => bullet.active)
        .reduce((sum, bullet) => sum + bulletQuality(bullet), 0) / Math.max(1, project.bullets.filter((bullet) => bullet.active).length);
      const jdHits = project.bullets.reduce(
        (sum, bullet) => sum + bullet.tags.filter((tag) => jdLower.includes(tag.toLowerCase())).length * 3,
        0,
      );
      return { project, score: industryHits + keywordHits + bulletHits + quality + jdHits };
    })
    .sort((a, b) => b.score - a.score);

  // 候选池（或全部）项目都保留：规则引擎不截断项目数量，也不重排顺序——
  // 项目与实现点一律按事实源时间顺序（project.order / bullets 原始顺序）展示，
  // 规则打分只决定每个项目里挑选哪些实现点。
  const selectedProjects = [...rankedProjects]
    .map((item) => item.project)
    .sort((a, b) => a.order - b.order);
  const selectedBullets: Bullet[] = [];
  for (const project of selectedProjects) {
    // 按打分挑选每个项目的实现点（默认前 3 条），再还原为事实源顺序。
    const picked = project.bullets
      .filter((bullet) => bullet.active)
      .map((bullet, index) => ({
        bullet,
        index,
        score:
          scoreText(`${bullet.title} ${bullet.text}`, bullet.tags) +
          (bullet.industries.includes(industry) ? 10 : 0) +
          bulletQuality(bullet) +
          (jdLower.includes(bullet.title.toLowerCase()) ? 3 : 0),
      }))
      .sort((a, b) => b.score - a.score)
      .slice(0, 3)
      .sort((a, b) => a.index - b.index);
    selectedBullets.push(...picked.map((item) => item.bullet));
  }

  // 摘要直接沿用事实源的 profile.summary，规则生成不改写摘要内容；
  // 定制摘要由「AI 定制摘要」或用户在结果上手动编辑产生。
  const summary = resume.profile.summary;
  const rationale = [
    `候选池 ${selectedProjects.length} 个项目全部保留，按事实源时间顺序排列；规则打分只决定每个项目挑选哪些实现点。`,
    `关键词覆盖：优先覆盖 ${preset.keywords.slice(0, 5).join(' / ')}。`,
    '证据优先：同等匹配下，优先保留有量化结果、且证据状态更完整的 bullet。',
    '摘要沿用简历事实源的个人总结，未被规则生成改写；需要定制摘要请用「AI 定制摘要」。',
    '组合分按行业项目覆盖、行业实现点、关键词覆盖与内容质量综合计算，仅用于版本间比较。',
  ];
  // 组合分衡量「投递适配度」，不是简历健康分。直接命中行业的项目占主要权重，
  // 行业标签实现点、岗位关键词覆盖与内容质量做补充；单一维度缺席时不会被压到 50 分附近。
  const industryProjectHits = selectedProjects.filter((project) => project.industries.includes(industry)).length;
  const industryBulletHits = selectedBullets.filter((bullet) => bullet.industries.includes(industry)).length;
  const projectCoverage =
    industry === 'general'
      ? 0.7
      : Math.min(1, industryProjectHits / Math.max(1, Math.min(2, selectedProjects.length)));
  const bulletCoverage =
    industry === 'general'
      ? 0.65
      : Math.min(1, industryBulletHits / Math.max(2, selectedBullets.length * 0.5));
  const matchedKeywords = keywords.filter((keyword) =>
    selectedBullets.some((bullet) =>
      `${bullet.title} ${bullet.text} ${bullet.tags.join(' ')}`.toLowerCase().includes(keyword),
    ),
  ).length;
  const keywordCoverage = Math.min(1, (matchedKeywords / Math.max(1, keywords.length)) * 1.4);
  const averageQuality =
    selectedBullets.reduce((sum, bullet) => sum + bulletQuality(bullet), 0) /
    Math.max(1, selectedBullets.length);
  const score = Math.round(
    Math.min(94, 55 + projectCoverage * 16 + bulletCoverage * 8 + keywordCoverage * 10 + (averageQuality / 96) * 9),
  );

  return {
    id: uid('variant'),
    name: `${preset.short} · ${role || '前端开发工程师'}`,
    industry,
    role: role || resume.profile.role,
    company: company || `目标：${preset.label}`,
    summary,
    projectIds: selectedProjects.map((project) => project.id),
    bulletIds: selectedBullets.map((bullet) => bullet.id),
    skillIds: resume.skills.map((skill) => skill.id),
    rationale,
    score,
    createdAt: nowIso(),
    sourceAt: resume.updatedAt,
    mode,
  };
}

export function localGenerateCards(resume: ResumeData): KnowledgeCard[] {
  const projects = resume.projects;
  const cards: KnowledgeCard[] = [];
  for (const project of projects) {
    for (const bullet of project.bullets.filter((item) => item.active)) {
      const risk =
        bullet.evidence === 'conflict'
          ? bullet.evidenceNote
          : bullet.evidence === 'partial'
            ? bullet.evidenceNote
            : undefined;
      cards.push({
        id: `card-${bullet.id}`,
        projectId: project.id,
        bulletId: bullet.id,
        question: `请用 90 秒讲清楚「${bullet.title}」：问题、动作和结果分别是什么？`,
        answer: `${bullet.text} 回答时先给出业务背景与约束，再按“问题 → 方案 → 结果”展开；涉及数字时主动说明指标口径、统计周期和验证方式。`,
        followups: [
          {
            q: '如果面试官问“为什么不用另一种方案”？',
            a: '先给出当时的约束（性能、稳定性、团队栈、交付周期），再比较至少一种替代方案，说明取舍而不是只说“因为更好”。',
          },
          {
            q: '你个人具体负责哪一部分？',
            a: `把「${bullet.title}」拆成你独立完成、协同完成和未覆盖的部分，避免把团队成果全部归为个人产出。`,
          },
          {
            q: '结果数据怎么证明？',
            a: bullet.metric
              ? `当前材料里的关键结果是「${bullet.metric}」。需要补充测量方法、样本、环境和对照基线。`
              : '当前缺少量化结果，优先补充前后对照；无法量化时说明观测指标与用户反馈。',
          },
        ],
        mastery: 'new',
        evidenceRisk: risk,
        updatedAt: nowIso(),
      });
    }
  }
  return cards;
}

export function localGenerateRecap(resume: ResumeData, projectId: string): EvidenceRecap | null {
  const project = resume.projects.find((item) => item.id === projectId);
  if (!project) return null;
  const bullets = project.bullets.filter((item) => item.active);
  const graded = bullets.map((bullet) => ({ bullet, status: bullet.evidence }));
  const counts = {
    verified: graded.filter((item) => item.status === 'verified').length,
    partial: graded.filter((item) => item.status === 'partial').length,
    unverified: graded.filter((item) => item.status === 'unverified').length,
    conflict: graded.filter((item) => item.status === 'conflict').length,
  };

  const deliveryStage: DeliveryStage = (() => {
    const text = `${project.context}${bullets.map((bullet) => bullet.text).join('')}`;
    if (/上线|生产|投产|现网/.test(text)) return 'production';
    if (/试点|灰度|内测/.test(text)) return 'pilot';
    if (/个人项目|side project|练手|学习/.test(text)) return 'prototype';
    return 'prototype';
  })();

  const effectGrade: EffectGrade = (() => {
    if (counts.conflict > 0) return 'estimated';
    if (counts.verified >= Math.max(2, bullets.length / 2)) return 'measured';
    if (counts.verified >= 1) return 'staged';
    return 'estimated';
  })();

  const sections: EvidenceRecap['sections'] = [
    {
      key: 'problem',
      title: '问题背景',
      text: `${project.name}（${project.org}，${project.period}，角色：${project.role}）。${project.context || '暂无背景描述，需补充业务场景与原有问题。'}`,
    },
    {
      key: 'decision',
      title: '方案决策',
      text: bullets.length
        ? `材料中可见的技术决策：${bullets
            .map((bullet) => bullet.title)
            .slice(0, 5)
            .join('；')}。每项决策的取舍理由（为什么采用、放弃了什么）尚未记录，需在复盘时补充。`
        : '当前项目没有活跃的实现点，无法推导决策链。',
    },
    {
      key: 'actions',
      title: '个人动作',
      text: bullets.length
        ? `简历中的动作条目：\n${bullets.map((bullet) => `· ${bullet.title}：${bullet.text}`).join('\n')}\n注意：以上来自简历自述，个人独立完成、团队协同与 AI 辅助的边界尚未区分，需逐条确认。`
        : '没有可核验的动作记录。',
    },
    {
      key: 'delivery',
      title: '交付状态',
      text:
        deliveryStage === 'production'
          ? '材料中出现「上线 / 生产 / 现网」等表述，初步按生产落地记录；仍需补充上线时间、用户范围等验收证据。'
          : deliveryStage === 'pilot'
            ? '材料中出现「试点 / 灰度 / 内测」表述，按内部试点记录；需要补充试点范围与结果。'
            : '材料中未见上线或试点证据，按原型 / 技术验证记录，不得对外表述为业务上线。',
    },
    {
      key: 'scope',
      title: '落地范围',
      text: `环境与范围信息不足：需补充运行环境（线上 / 内部 / 本地）、覆盖的团队或用户范围、持续时间、覆盖的技术流程边界。当前仅有时间区间「${project.period}」与 ${bullets.length} 条实现点。`,
    },
    {
      key: 'effect',
      title: '效果证据',
      text: bullets.some((bullet) => bullet.metric)
        ? `材料中的量化结果：\n${bullets
            .filter((bullet) => bullet.metric)
            .map((bullet) => `· ${bullet.title} → ${bullet.metric}`)
            .join('\n')}\n以上口径需逐条确认：实测、阶段结果、技术验证还是估算，并保留原始范围。`
        : '当前没有量化结果记录，优先补充前后对照；无法量化时使用可核验的定性表达。',
    },
    {
      key: 'boundary',
      title: '个人边界',
      text: `需明确三件事：1）本项目中本人独立负责的部分（${project.role}）；2）团队 / 平台完成的部分；3）AI 辅助完成的部分。当前材料未区分，面试前必须逐条划清，避免把团队成果表述为个人主导。`,
    },
    {
      key: 'missing',
      title: '待补证据',
      text: [
        counts.conflict ? `${counts.conflict} 条实现点存在口径冲突，必须先锁定唯一口径。` : '',
        counts.unverified ? `${counts.unverified} 条实现点完全未验证，需要原始记录。` : '',
        counts.partial ? `${counts.partial} 条实现点证据待补强（口径 / 分母 / 时间窗口）。` : '',
        '上线或运行的直接证据（日志、截图、验收记录）尚未归档。',
        'AI 辅助与个人动作的边界记录缺失。',
      ]
        .filter(Boolean)
        .join('\n'),
    },
    {
      key: 'followup',
      title: '面试追问',
      text: bullets
        .slice(0, 3)
        .map((bullet) => `·「${bullet.title}」：为什么选这个方案，放弃了什么？结果数据的测量口径是什么？`)
        .join('\n') + (bullets.length ? '' : '当前无可生成的追问。'),
    },
  ];

  return {
    id: uid('recap'),
    projectId,
    title: `${project.name} · 证据链复盘`,
    sections,
    deliveryStage,
    effectGrade,
    createdAt: nowIso(),
    sourceAt: resume.updatedAt,
    mode: 'local',
  };
}

export function getPipeline(state: WorkbenchState): PipelineStage[] {
  const latestTarget = state.targets[0];
  const latestVariant = state.variants[0];
  const resumeAt = new Date(state.resume.updatedAt).getTime();
  const reviewOk = Boolean(state.review && new Date(state.review.sourceAt).getTime() >= resumeAt);
  const jdOk = Boolean(latestTarget && new Date(latestTarget.sourceAt).getTime() >= resumeAt);
  const cardsOk = Boolean(
    state.cardsGeneratedAt &&
      state.cardsSourceAt &&
      new Date(state.cardsSourceAt).getTime() >= resumeAt,
  );
  const variantOk = Boolean(latestVariant && new Date(latestVariant.sourceAt).getTime() >= resumeAt);
  const recapOk = Boolean(
    state.recaps.length &&
      state.recapsSourceAt &&
      new Date(state.recapsSourceAt).getTime() >= resumeAt,
  );
  const exportOk = Boolean(
    state.exportedAt &&
      latestVariant &&
      new Date(state.exportedAt).getTime() >= new Date(latestVariant.createdAt).getTime(),
  );

  return [
    {
      id: 1,
      key: 'facts',
      label: '事实源',
      short: '事实',
      page: 'resume',
      state: 'done',
      detail: `${state.resume.projects.length} 个项目 / ${flattenBullets(state.resume).filter((item) => item.active).length} 条有效实现点`,
    },
    {
      id: 2,
      key: 'review',
      label: 'AI 审校',
      short: '审校',
      page: 'resume',
      state: reviewOk ? (state.review?.issues.some((issue) => issue.severity === 'high') ? 'attention' : 'done') : 'todo',
      detail: reviewOk ? `健康分 ${state.review?.score ?? 0} / ${state.review?.issues.length ?? 0} 个风险` : '简历已变更，需要重新体检',
    },
    {
      id: 3,
      key: 'jd',
      label: 'JD 对齐',
      short: '对齐',
      page: 'jd',
      state: jdOk ? 'done' : 'todo',
      detail: jdOk ? `匹配度 ${latestTarget?.score ?? 0}%` : '目标岗位分析已过期',
    },
    {
      id: 4,
      key: 'interview',
      label: '考点同步',
      short: '考点',
      page: 'interview',
      state: cardsOk ? 'done' : 'todo',
      detail: cardsOk ? `${state.cards.length} 张考点卡` : '考点仍基于旧简历',
    },
    {
      id: 5,
      key: 'evidence',
      label: '证据复盘',
      short: '证据',
      page: 'evidence',
      state: recapOk ? 'done' : 'todo',
      detail: recapOk ? `${state.recaps.length} 份证据链` : '项目证据链尚未复盘',
    },
    {
      id: 6,
      key: 'compose',
      label: '行业组合',
      short: '组合',
      page: 'composer',
      state: variantOk ? 'done' : 'todo',
      detail: variantOk ? `最新组合 ${latestVariant?.name ?? ''}` : '尚未生成适配版本',
    },
    {
      id: 7,
      key: 'export',
      label: 'PDF 归档',
      short: '归档',
      page: 'export',
      state: exportOk ? 'done' : 'todo',
      detail: exportOk ? '已导出当前版本' : '等待确认后导出',
    },
  ];
}

export function makeTarget(
  raw: string,
  company: string,
  role: string,
  industry: IndustryId,
  resume: ResumeData,
  mode: 'local' | 'ai' = 'local',
  aiResult?: Partial<JDTarget>,
): JDTarget {
  const local = localAnalyzeJD(raw, resume);
  return {
    ...local,
    ...aiResult,
    company: company || '未命名目标',
    role: role || '前端开发工程师',
    industry,
    raw,
    mode,
  };
}

export function sampleTargetTemplate() {
  return { raw: sampleJD };
}

export function chooseVariant(state: WorkbenchState) {
  return state.variants.find((variant) => variant.id === state.activeVariantId) ?? state.variants[0] ?? null;
}

export function variantBullets(state: WorkbenchState, variant: Variant) {
  return variant.bulletIds
    .map((id) => flattenBullets(state.resume).find((bullet) => bullet.id === id))
    .filter((bullet): bullet is Bullet => Boolean(bullet));
}

export function variantProjects(state: WorkbenchState, variant: Variant) {
  return variant.projectIds
    .map((id) => findProject(state.resume, id))
    .filter((project): project is Project => Boolean(project));
}

export function restoreVersion(state: WorkbenchState, versionId: string) {
  const version = state.versions.find((item) => item.id === versionId);
  if (!version) return state.resume;
  return { ...clone(version.resume), updatedAt: nowIso() };
}
