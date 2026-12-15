export type IndustryId = 'finance' | 'saas' | 'ai' | 'global' | 'general';
export type EvidenceStatus = 'verified' | 'partial' | 'unverified' | 'conflict';
export type PageId =
  | 'dashboard'
  | 'resume'
  | 'jd'
  | 'interview'
  | 'evidence'
  | 'library'
  | 'composer'
  | 'export';

/** 九段证据链中的单段内容。AI 与本地规则共用同一结构。 */
export interface RecapSection {
  /** 段落固定 key：problem / decision / actions / delivery / scope / effect / boundary / missing / followup */
  key: string;
  /** 展示标题，例如「问题背景」。 */
  title: string;
  /** 正文，支持换行。 */
  text: string;
}

/** 交付阶段，与 evidence-recap 技能的分级一致。 */
export type DeliveryStage = 'production' | 'pilot' | 'prototype' | 'planned';

/** 效果证据的分级：实测 / 阶段 / 技术验证 / 估算。 */
export type EffectGrade = 'measured' | 'staged' | 'verified-tech' | 'estimated';

export interface EvidenceRecap {
  id: string;
  /** 关联的项目，空字符串表示整份简历复盘。 */
  projectId: string;
  title: string;
  /** 九段内容，顺序固定。 */
  sections: RecapSection[];
  /** 交付阶段标签。 */
  deliveryStage: DeliveryStage;
  /** 效果证据分级标签。 */
  effectGrade: EffectGrade;
  createdAt: string;
  sourceAt: string;
  mode: 'local' | 'ai';
}

export interface Profile {
  name: string;
  role: string;
  phone: string;
  email: string;
  location: string;
  experience: string;
  tags: string[];
  summary: string;
  /** Base64 data URL for the one-inch ID photo. Optional for old backups. */
  photoDataUrl?: string;
}

/** 一段工作经历（公司级），与项目经历解耦：导出时独立成「工作经历」区块。 */
export interface WorkExperience {
  id: string;
  company: string;
  role: string;
  /** 部门 / 代表处等组织后缀，可为空。 */
  department: string;
  period: string;
  /** 一句话职责概述，导出时显示在公司与角色下方。 */
  summary: string;
  /** 展示顺序：数字越小越靠前（最新经历在前）。 */
  order: number;
}

export interface Bullet {
  id: string;
  projectId: string;
  title: string;
  text: string;
  tags: string[];
  industries: IndustryId[];
  metric: string;
  evidence: EvidenceStatus;
  evidenceNote?: string;
  active: boolean;
  updatedAt: string;
}

export interface Project {
  id: string;
  name: string;
  org: string;
  period: string;
  role: string;
  context: string;
  industries: IndustryId[];
  bullets: Bullet[];
  order: number;
}

export interface SkillGroup {
  id: string;
  title: string;
  text: string;
  tags: string[];
}

export interface Education {
  school: string;
  major: string;
  degree: string;
  period: string;
  honors: string[];
}

export interface ResumeData {
  profile: Profile;
  /** 工作经历（公司级时间线），导出时独立于项目经历展示。 */
  experiences: WorkExperience[];
  projects: Project[];
  skills: SkillGroup[];
  strengths: string[];
  education: Education;
  updatedAt: string;
}

export interface ResumeVersion {
  id: string;
  label: string;
  createdAt: string;
  note: string;
  resume: ResumeData;
}

export interface ReviewIssue {
  id: string;
  severity: 'high' | 'medium' | 'low';
  title: string;
  detail: string;
  bulletId?: string;
  fix: string;
}

export interface ReviewResult {
  score: number;
  at: string;
  sourceAt: string;
  summary: string;
  issues: ReviewIssue[];
  mode: 'local' | 'ai';
}

export type RequirementCategory = 'tech' | 'domain' | 'experience' | 'ai' | 'soft';

export interface Requirement {
  id: string;
  label: string;
  category: RequirementCategory;
  weight: number;
  matched: boolean;
  evidence: string;
}

export interface JDTarget {
  id: string;
  company: string;
  role: string;
  industry: IndustryId;
  raw: string;
  score: number;
  requirements: Requirement[];
  gaps: string[];
  at: string;
  sourceAt: string;
  mode: 'local' | 'ai';
}

export interface Followup {
  q: string;
  a: string;
}

export interface KnowledgeCard {
  id: string;
  projectId: string;
  bulletId: string;
  question: string;
  answer: string;
  followups: Followup[];
  mastery: 'new' | 'learning' | 'ready';
  evidenceRisk?: string;
  updatedAt: string;
}

export interface Variant {
  id: string;
  name: string;
  industry: IndustryId;
  role: string;
  company: string;
  summary: string;
  projectIds: string[];
  bulletIds: string[];
  skillIds: string[];
  rationale: string[];
  score: number;
  createdAt: string;
  sourceAt: string;
  mode: 'local' | 'ai';
}

export interface AISettings {
  baseUrl: string;
  model: string;
  apiKey: string;
  rememberKey: boolean;
}

export interface ComposerDraft {
  industry: IndustryId;
  role: string;
  company: string;
  jd: string;
  /** 素材库勾选的候选项目池；空数组表示未做过挑选，组合时视为全量。 */
  selectedProjectIds: string[];
}

export interface WorkbenchState {
  schemaVersion: number;
  resume: ResumeData;
  versions: ResumeVersion[];
  review: ReviewResult | null;
  targets: JDTarget[];
  cards: KnowledgeCard[];
  recaps: EvidenceRecap[];
  variants: Variant[];
  settings: AISettings;
  composer: ComposerDraft;
  cardsGeneratedAt: string | null;
  cardsSourceAt: string | null;
  recapsSourceAt: string | null;
  exportedAt: string | null;
  activeVariantId: string | null;
}

export interface PipelineStage {
  id: number;
  key: string;
  label: string;
  short: string;
  page: PageId;
  state: 'done' | 'attention' | 'todo';
  detail: string;
}

export interface IndustryPreset {
  id: IndustryId;
  label: string;
  short: string;
  description: string;
  keywords: string[];
  accent: string;
}
