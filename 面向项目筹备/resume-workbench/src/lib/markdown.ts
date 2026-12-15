import type { Variant, WorkbenchState } from '../types';
import { variantProjects } from './analysis';
import { industryLabel } from './utils';

function dateStamp() {
  return new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit' })
    .format(new Date())
    .replaceAll('/', '.');
}

/** 与 PDF 建议文件名同构的 Markdown 文件名（Windows 非法字符已过滤）。 */
export function resumeMdFileName(state: WorkbenchState, variant: Variant | null): string {
  const base = `${state.resume.profile.name}-${state.resume.profile.role}-${
    variant ? industryLabel(variant.industry) : '通用'
  }-${dateStamp()}`;
  return `${base.replace(/[\\/:*?"<>|\s]+/g, '')}.md`;
}

/**
 * 把当前组合版本序列化为 Markdown，内容与导出预览 sheet 一一对应：
 * 头部信息 → 定制摘要与标签 → 工作经历 → 项目经历（仅入选实现点）→ 专业技能 → 教育背景。
 * 不包含证据标记等预览辅助信息，可直接用于投递或粘贴到 AI 工具。
 */
export function buildResumeMarkdown(state: WorkbenchState, variant: Variant | null): string {
  const { profile, education } = state.resume;
  const projects = variant ? variantProjects(state, variant) : state.resume.projects;
  const skills = variant ? state.resume.skills.filter((skill) => variant.skillIds.includes(skill.id)) : state.resume.skills;

  const lines: string[] = [];

  lines.push(`# ${profile.name}`);
  lines.push('');
  lines.push(`**${profile.role}**`);
  lines.push('');
  lines.push(
    `电话 ${profile.phone} ｜ 邮箱 ${profile.email} ｜ 坐标 ${profile.location} ｜ 经验 ${profile.experience}`,
  );
  lines.push('');
  lines.push(`> ${variant?.summary ?? profile.summary}`);
  lines.push('');
  if (profile.tags.length) {
    lines.push(profile.tags.map((tag) => `\`${tag}\``).join(' '));
    lines.push('');
  }

  lines.push('## 工作经历');
  lines.push('');
  for (const experience of state.resume.experiences) {
    lines.push(`### ${experience.company}（${experience.period}）`);
    lines.push('');
    const sub = [experience.role, experience.department].filter(Boolean).join(' · ');
    if (sub) {
      lines.push(sub);
      lines.push('');
    }
    if (experience.summary) {
      lines.push(experience.summary);
      lines.push('');
    }
  }

  lines.push('## 项目经历');
  lines.push('');
  for (const project of projects) {
    lines.push(`### ${project.name}（${project.period}）`);
    lines.push('');
    lines.push(`${project.org} · ${project.role}`);
    lines.push('');
    // 实现点按组合内 bulletIds 顺序输出：组合页的顺序调整直接生效。
    const bulletIds = variant ? variant.bulletIds : null;
    const bullets = bulletIds
      ? bulletIds
          .map((id) => project.bullets.find((bullet) => bullet.id === id))
          .filter((bullet): bullet is NonNullable<typeof bullet> => Boolean(bullet))
      : project.bullets;
    if (bullets.length) {
      for (const bullet of bullets) lines.push(`- **${bullet.title}**：${bullet.text}`);
      lines.push('');
    }
  }

  lines.push('## 专业技能');
  lines.push('');
  for (const skill of skills) lines.push(`- **${skill.title}**：${skill.text}`);
  lines.push('');

  lines.push('## 教育背景');
  lines.push('');
  lines.push(`### ${education.school}（${education.period}）`);
  lines.push('');
  lines.push(`${education.major} · ${education.degree}`);
  if (education.honors.length) {
    lines.push('');
    lines.push(`荣誉：${education.honors.join(' · ')}`);
  }
  lines.push('');

  lines.push('---');
  lines.push('');
  lines.push(`${variant ? `${industryLabel(variant.industry)} · 行业定制版` : '通用版'} · ${dateStamp()}`);

  // 末尾统一去空行重复，保证段落间恰好一个空行。
  return lines
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim() + '\n';
}

/** 触发浏览器下载一段文本文件。 */
export function downloadTextFile(filename: string, text: string) {
  const blob = new Blob([text], { type: 'text/markdown;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}
