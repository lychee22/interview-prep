import type {
  AISettings,
  Bullet,
  DeliveryStage,
  EffectGrade,
  EvidenceRecap,
  JDTarget,
  KnowledgeCard,
  Project,
  ResumeData,
  ReviewIssue,
  ReviewResult,
  WorkbenchState,
} from '../types';
import { nowIso, resumeText, uid } from './utils';

function endpoint(baseUrl: string) {
  const clean = baseUrl.replace(/\/+$/, '');
  return clean.endsWith('/chat/completions') ? clean : `${clean}/chat/completions`;
}

function parseJson<T>(content: string): T {
  const clean = content.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  try {
    return JSON.parse(clean) as T;
  } catch {
    const start = clean.indexOf('{');
    const end = clean.lastIndexOf('}');
    if (start >= 0 && end > start) return JSON.parse(clean.slice(start, end + 1)) as T;
    throw new Error('AI 返回的内容不是有效 JSON，请重试或更换模型。');
  }
}

async function callAI(settings: AISettings, system: string, user: string, expectJson = true): Promise<string> {
  if (!settings.apiKey.trim()) throw new Error('尚未配置 API Key。请先打开「AI 设置」。');
  if (!settings.model.trim()) throw new Error('尚未配置模型名称。');

  const response = await fetch(endpoint(settings.baseUrl), {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${settings.apiKey.trim()}`,
    },
    body: JSON.stringify({
      model: settings.model.trim(),
      temperature: 0.2,
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: user },
      ],
    }),
  });

  if (!response.ok) {
    const detail = await response.text().catch(() => '');
    throw new Error(`AI 请求失败（${response.status}）：${detail.slice(0, 260) || response.statusText}`);
  }

  const data = (await response.json()) as {
    choices?: Array<{ message?: { content?: string | Array<{ text?: string }> } }>;
    error?: { message?: string };
  };
  if (data.error?.message) throw new Error(data.error.message);
  const content = data.choices?.[0]?.message?.content;
  if (typeof content === 'string') {
    if (expectJson) return content;
    return content;
  }
  if (Array.isArray(content)) return content.map((part) => part.text ?? '').join('\n');
  throw new Error('AI 返回为空，请检查模型与 API 地址。');
}

const SYSTEM = `你是资深前端技术面试官与招聘经理。你的首要原则是：不得编造候选人没有提供的经历、技术、指标或职责。你必须区分“事实”“合理改写”“证据缺口”。中文输出，技术名词保留英文。所有数字必须保留原口径；如果口径不明，必须明确标注“需核实”。`;

export async function aiReviewResume(settings: AISettings, resume: ResumeData, target?: JDTarget | null): Promise<ReviewResult> {
  const user = `请审校下面这份前端简历，重点评估：
1. 是否符合目标岗位的技术栈、行业经验和能力要求；
2. 是否存在夸大、口径冲突、无法被追问证明的数字；
3. 每条项目 bullet 是否具备“问题 → 动作 → 结果”；
4. 给出可直接执行的修改建议，但不得编造新事实。

目标岗位：${target ? `${target.company} / ${target.role} / ${target.industry}` : '暂未指定'}
目标 JD：${target?.raw.slice(0, 4000) ?? '暂未提供'}

简历正文：
${resumeText(resume)}

只返回 JSON，结构如下：
{
  "score": 0-100,
  "summary": "一句话结论",
  "issues": [
    {
      "severity": "high|medium|low",
      "title": "问题标题",
      "detail": "为什么是问题",
      "bulletId": "如果能定位到 bullet 就填 id，否则省略",
      "fix": "具体怎么改，不得编造事实"
    }
  ]
}`;
  const raw = await callAI(settings, SYSTEM, user);
  const parsed = parseJson<{
    score: number;
    summary: string;
    issues: Array<Omit<ReviewIssue, 'id'>>;
  }>(raw);
  return {
    score: Math.max(0, Math.min(100, Number(parsed.score) || 0)),
    at: nowIso(),
    sourceAt: resume.updatedAt,
    summary: parsed.summary,
    issues: (parsed.issues ?? []).map((issue) => ({ ...issue, id: uid('issue') })),
    mode: 'ai',
  };
}

export async function aiPolishBullet(
  settings: AISettings,
  bullet: Bullet,
  project: Project,
  target: JDTarget | null,
): Promise<{ polished: string; rationale: string; risk: string }> {
  const user = `请润色一条前端简历 bullet。不得新增任何事实，不得把团队成果改写为个人成果，不得改变数字口径。保留技术关键词，优先使用“动作 + 方法 + 结果”的紧凑结构。若原文缺结果或口径，不要硬编，在 risk 中指出。

项目：${project.name}（${project.org}，${project.period}）
项目背景：${project.context}
目标岗位：${target ? `${target.company} / ${target.role}` : '通用前端'}
目标 JD：${target?.raw.slice(0, 3000) ?? '未提供'}
原文标题：${bullet.title}
原文：${bullet.text}
现有指标：${bullet.metric || '无'}
证据状态：${bullet.evidence}
证据备注：${bullet.evidenceNote ?? '无'}

只返回 JSON：
{"polished":"润色后的正文","rationale":"改了什么以及为什么","risk":"仍需候选人核实的内容，没有则填无"}`;
  const raw = await callAI(settings, SYSTEM, user);
  return parseJson(raw);
}

export async function aiAnalyzeJD(
  settings: AISettings,
  rawJd: string,
  resume: ResumeData,
  company: string,
  role: string,
  industry: string,
): Promise<Partial<JDTarget>> {
  const user = `分析下面的 JD，并与候选人简历做证据级匹配。不要因为简历出现关键词就判定“完全满足”，要指出证据强度。输出每项要求的权重（1-3）、是否匹配、对应证据和缺口。

公司：${company}
岗位：${role}
行业：${industry}
JD：
${rawJd}

简历：
${resumeText(resume)}

只返回 JSON：
{
  "score": 0-100,
  "gaps": ["缺口1"],
  "requirements": [
    {
      "label": "要求名称",
      "category": "tech|domain|experience|ai|soft",
      "weight": 1,
      "matched": true,
      "evidence": "简历中的证据；没有则说明缺什么"
    }
  ]
}`;
  const content = await callAI(settings, SYSTEM, user);
  return parseJson(content);
}

export async function aiGenerateCards(
  settings: AISettings,
  state: WorkbenchState,
  target: JDTarget | null,
): Promise<KnowledgeCard[]> {
  const selected = state.resume.projects.flatMap((project) =>
    project.bullets.filter((bullet) => bullet.active).map((bullet) => ({ project, bullet })),
  );
  const user = `请为下面每条简历 bullet 生成一张面试考点卡。每张卡必须：
1. 问题要像真实面试官，不要问“请介绍一下”这种空题；
2. 答案必须严格基于给定事实，按“背景 → 问题 → 动作 → 结果 → 口径”组织；
3. 给 2-3 个追问，每个给 30 秒接招；
4. 如果数字口径不明或证据不足，evidenceRisk 必须写清楚。

目标岗位：${target ? `${target.company} / ${target.role}` : '通用前端'}
目标 JD：${target?.raw.slice(0, 3000) ?? '未提供'}

素材：
${selected
  .map(
    ({ project, bullet }) =>
      `projectId=${project.id}; bulletId=${bullet.id}; project=${project.name}; title=${bullet.title}; text=${bullet.text}; metric=${bullet.metric}; evidence=${bullet.evidence}; risk=${bullet.evidenceNote ?? ''}`,
  )
  .join('\n')}

只返回 JSON：
{"cards":[{"projectId":"","bulletId":"","question":"","answer":"","followups":[{"q":"","a":""}],"evidenceRisk":""}]}`;
  const raw = await callAI(settings, SYSTEM, user);
  const parsed = parseJson<{
    cards: Array<Omit<KnowledgeCard, 'id' | 'mastery' | 'updatedAt'>>;
  }>(raw);
  return parsed.cards.map((card) => ({
    ...card,
    id: `card-${card.bulletId}-${uid('v')}`,
    mastery: 'new',
    updatedAt: nowIso(),
  }));
}

export async function aiComposeSummary(
  settings: AISettings,
  resume: ResumeData,
  industry: string,
  role: string,
  company: string,
  jd: string,
  selectedProjectNames: string[],
): Promise<{ summary: string; rationale: string[] }> {
  const user = `请为候选人写一段 3-4 行的求职摘要，用于 ${company || '目标公司'} 的 ${role} 岗位，行业方向：${industry}。
只能使用给定项目与事实，不得添加未出现的公司、技术、指标或职责。摘要要突出与该行业最相关的能力，而不是罗列所有技能。

已选项目：${selectedProjectNames.join('、')}
候选人事实：
${resumeText(resume)}
JD：${jd.slice(0, 4000)}

只返回 JSON：
{"summary":"摘要","rationale":["选择理由1","选择理由2"]}`;
  const raw = await callAI(settings, SYSTEM, user);
  return parseJson(raw);
}

export async function testAIConnection(settings: AISettings) {
  if (!settings.apiKey.trim()) throw new Error('请先填写 API Key。');
  const content = await callAI(settings, '你是连通性测试助手。', '只回复 OK 两个字母。', false);
  return content.trim().slice(0, 80) || 'OK';
}

const RECAP_SYSTEM = `你是求职证据审计员。你把候选人的项目材料还原成可核验的九段证据链。你的最高原则：
1. 不得编造候选人没有提供的经历、指标或职责；材料缺失时明确写「需补充」，不用推断补成事实。
2. 已落地、内部试点、原型验证、计划估算必须显式区分；实测结果、阶段结果、技术验证、估算收益必须显式区分。
3. 个人动作、团队 / 平台动作、AI 辅助动作必须分开表述，不把团队成果升级为个人主导。
4. 机制命名必须能回到材料中的真实行为。中文输出，技术名词保留英文。`;

const DELIVERY_STAGES: Array<{ id: DeliveryStage; label: string }> = [
  { id: 'production', label: '生产落地' },
  { id: 'pilot', label: '内部试点' },
  { id: 'prototype', label: '原型 / 技术验证' },
  { id: 'planned', label: '计划 / 估算' },
];

const EFFECT_GRADES: Array<{ id: EffectGrade; label: string }> = [
  { id: 'measured', label: '实测结果' },
  { id: 'staged', label: '阶段结果' },
  { id: 'verified-tech', label: '技术验证' },
  { id: 'estimated', label: '估算收益' },
];

export async function aiGenerateRecap(
  settings: AISettings,
  resume: ResumeData,
  projectId: string,
): Promise<EvidenceRecap> {
  const project = resume.projects.find((item) => item.id === projectId);
  if (!project) throw new Error('未找到该项目，请刷新后重试。');

  const user = `请把下面的项目材料整理为九段证据链（顺序固定）：
1. problem 问题背景：真实场景、原有问题、限制、希望达成的结果。
2. decision 方案决策：采用了什么方案、为什么、放弃了什么、关键取舍。
3. actions 个人动作：候选人实际完成的设计 / 实现 / 联调 / 验证动作；团队、平台、AI 完成的部分单独标注。
4. delivery 交付状态：从 production / pilot / prototype / planned 中选一个并说明依据。
5. scope 落地范围：环境、用户或团队范围、持续时间、覆盖流程与技术范围；材料没有就写需补充。
6. effect 效果证据：逐项标注 measured / staged / verified-tech / estimated，保持指标原始范围。
7. boundary 个人边界：负责、参与、接入、验证、未负责的部分；不把团队或平台成果升级为个人主导。
8. missing 待补证据：缺少的用户、范围、时间、指标、验收、使用记录。
9. followup 面试追问：围绕方案取舍、失败路径、落地范围、效果证据、责任边界生成可由现有材料回答的追问。

项目：${project.name}（${project.org}，${project.period}，角色：${project.role}）
项目背景：${project.context}
实现点：
${project.bullets
  .filter((bullet) => bullet.active)
  .map((bullet) => `- 标题：${bullet.title}\n  正文：${bullet.text}\n  指标：${bullet.metric || '无'}\n  证据状态：${bullet.evidence}${bullet.evidenceNote ? `（${bullet.evidenceNote}）` : ''}`)
  .join('\n')}

只返回 JSON：
{
  "deliveryStage": "production|pilot|prototype|planned",
  "effectGrade": "measured|staged|verified-tech|estimated",
  "sections": [
    {"key":"problem","title":"问题背景","text":"..."},
    {"key":"decision","title":"方案决策","text":"..."},
    {"key":"actions","title":"个人动作","text":"..."},
    {"key":"delivery","title":"交付状态","text":"..."},
    {"key":"scope","title":"落地范围","text":"..."},
    {"key":"effect","title":"效果证据","text":"..."},
    {"key":"boundary","title":"个人边界","text":"..."},
    {"key":"missing","title":"待补证据","text":"..."},
    {"key":"followup","title":"面试追问","text":"..."}
  ]
}`;

  const raw = await callAI(settings, RECAP_SYSTEM, user);
  const parsed = parseJson<{
    deliveryStage?: string;
    effectGrade?: string;
    sections: Array<{ key: string; title: string; text: string }>;
  }>(raw);

  const deliveryStage = DELIVERY_STAGES.find((item) => item.id === parsed.deliveryStage)?.id ?? 'prototype';
  const effectGrade = EFFECT_GRADES.find((item) => item.id === parsed.effectGrade)?.id ?? 'estimated';
  const order = ['problem', 'decision', 'actions', 'delivery', 'scope', 'effect', 'boundary', 'missing', 'followup'];
  const sections = order
    .map((key) => parsed.sections.find((section) => section.key === key))
    .filter((section): section is { key: string; title: string; text: string } => Boolean(section))
    .map((section) => ({ ...section, text: section.text ?? '' }));

  return {
    id: uid('recap'),
    projectId,
    title: `${project.name} · 证据链复盘`,
    sections,
    deliveryStage,
    effectGrade,
    createdAt: nowIso(),
    sourceAt: resume.updatedAt,
    mode: 'ai',
  };
}
