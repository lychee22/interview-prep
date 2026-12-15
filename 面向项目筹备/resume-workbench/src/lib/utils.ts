import type { Bullet, IndustryId, Project, ResumeData, WorkbenchState } from '../types';
import { industryPresets } from '../data/seed';

export const cnDate = (iso: string | null | undefined) => {
  if (!iso) return '尚未';
  return new Intl.DateTimeFormat('zh-CN', {
    timeZone: 'Asia/Shanghai',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(iso));
};

export const fullDate = (iso: string | null | undefined) => {
  if (!iso) return '尚未';
  return new Intl.DateTimeFormat('zh-CN', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  }).format(new Date(iso));
};

export const nowIso = () => new Date().toISOString();

export const uid = (prefix = 'id') =>
  `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

export const clone = <T,>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

export const industryLabel = (id: IndustryId) =>
  industryPresets.find((item) => item.id === id)?.short ?? id;

export function flattenBullets(resume: ResumeData): Bullet[] {
  return resume.projects.flatMap((project) => project.bullets);
}

export function findBullet(resume: ResumeData, bulletId: string) {
  for (const project of resume.projects) {
    const bullet = project.bullets.find((item) => item.id === bulletId);
    if (bullet) return { project, bullet };
  }
  return null;
}

export function findProject(resume: ResumeData, projectId: string): Project | undefined {
  return resume.projects.find((project) => project.id === projectId);
}

export function resumeText(resume: ResumeData) {
  return [
    resume.profile.name,
    resume.profile.role,
    resume.profile.summary,
    ...resume.experiences.map((experience) =>
      [experience.company, experience.role, experience.department, experience.period, experience.summary].filter(Boolean).join(' '),
    ),
    ...resume.projects.map((project) =>
      [project.name, project.org, project.context, ...project.bullets.map((bullet) => `${bullet.title} ${bullet.text} ${bullet.tags.join(' ')}`)].join(' '),
    ),
    ...resume.skills.map((skill) => `${skill.title} ${skill.text} ${skill.tags.join(' ')}`),
    ...resume.strengths,
    `${resume.education.school} ${resume.education.major} ${resume.education.degree}`,
  ].join('\n');
}

export function esc(text: string) {
  return text.replace(/[&<>"]/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[char] ?? char));
}

export function summarizeIssueCount(state: WorkbenchState) {
  return state.review?.issues.length ?? 0;
}
