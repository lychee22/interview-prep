import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronRight,
  ClipboardCheck,
  ClipboardPaste,
  Eye,
  History,
  Loader2,
  Plus,
  Save,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type { Bullet, EvidenceStatus, Project, ResumeData, WorkExperience } from '../types';
import { bulletQuality, localReview } from '../lib/analysis';
import { aiPolishBullet, aiReviewResume } from '../lib/ai';
import { useStore } from '../lib/store';
import { cnDate, nowIso, uid } from '../lib/utils';
import { Button, EvidenceBadge, Modal, PageHead, QualityBar, ScoreRing, SectionHead, Tag, cn } from '../components/ui';
import { ProjectImportModal } from '../components/ProjectImportModal';
import type { ImportedProject } from '../lib/projectImport';

const EVIDENCE_OPTIONS: Array<{ value: EvidenceStatus; label: string }> = [
  { value: 'verified', label: '证据完整' },
  { value: 'partial', label: '待补强' },
  { value: 'unverified', label: '未验证' },
  { value: 'conflict', label: '口径冲突' },
];

export function ResumeWorkshop() {
  const { state, updateResume, setReview, saveVersion, restoreVersion, showToast, setPage } = useStore();
  const [reviewing, setReviewing] = useState(false);
  const [polishTarget, setPolishTarget] = useState<{ project: Project; bullet: Bullet } | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [newProjectId, setNewProjectId] = useState<string | null>(null);
  const [newBulletId, setNewBulletId] = useState<string | null>(null);
  const { resume } = state;
  const aiReady = Boolean(state.settings.apiKey.trim());

  const bullets = useMemo(() => resume.projects.flatMap((project) => project.bullets), [resume]);
  const activeCount = bullets.filter((bullet) => bullet.active).length;
  const conflicts = bullets.filter((bullet) => bullet.evidence === 'conflict' && bullet.active).length;

  const runReview = async () => {
    setReviewing(true);
    try {
      if (aiReady) {
        const result = await aiReviewResume(state.settings, resume, state.targets[0] ?? null);
        setReview(result);
        showToast('AI 审校完成');
      } else {
        setReview(localReview(resume));
        showToast('本地规则体检完成；配置 AI 后可获得更深的语义审校', 'info');
      }
    } catch (error) {
      setReview(localReview(resume));
      showToast(error instanceof Error ? error.message : 'AI 审校失败，已回退到本地规则', 'error');
    } finally {
      setReviewing(false);
    }
  };

  const patchProfile = (patch: Partial<ResumeData['profile']>) => {
    updateResume((current) => ({ ...current, profile: { ...current.profile, ...patch } }));
  };

  const updateExperience = (id: string, patch: Partial<WorkExperience>) => {
    updateResume((current) => ({
      ...current,
      experiences: current.experiences.map((item) => (item.id === id ? { ...item, ...patch } : item)),
    }));
  };

  const moveExperience = (id: string, direction: -1 | 1) => {
    updateResume((current) => {
      const index = current.experiences.findIndex((item) => item.id === id);
      const target = index + direction;
      if (index < 0 || target < 0 || target >= current.experiences.length) return current;
      const experiences = [...current.experiences];
      [experiences[index], experiences[target]] = [experiences[target], experiences[index]];
      return { ...current, experiences: experiences.map((item, i) => ({ ...item, order: i + 1 })) };
    });
  };

  const addExperience = () => {
    const id = uid('exp');
    updateResume((current) => ({
      ...current,
      experiences: [
        ...current.experiences,
        {
          id,
          company: '',
          role: resume.profile.role || '前端开发工程师',
          department: '',
          period: '20XX.XX - 20XX.XX',
          summary: '',
          order: current.experiences.length + 1,
        },
      ],
    }));
  };

  const removeExperience = (id: string) => {
    updateResume((current) => ({
      ...current,
      experiences: current.experiences.filter((item) => item.id !== id).map((item, i) => ({ ...item, order: i + 1 })),
    }));
    showToast('已删除工作经历');
  };

  const updateProject = (projectId: string, patch: Partial<Project>) => {
    updateResume((current) => ({
      ...current,
      projects: current.projects.map((project) => (project.id === projectId ? { ...project, ...patch } : project)),
    }));
  };

  const updateBullet = (projectId: string, bulletId: string, patch: Partial<Bullet>) => {
    updateResume((current) => ({
      ...current,
      projects: current.projects.map((project) =>
        project.id === projectId
          ? {
              ...project,
              bullets: project.bullets.map((bullet) =>
                bullet.id === bulletId ? { ...bullet, ...patch, updatedAt: nowIso() } : bullet,
              ),
            }
          : project,
      ),
    }));
  };

  const removeBullet = (projectId: string, bulletId: string) => {
    updateResume((current) => ({
      ...current,
      projects: current.projects.map((project) =>
        project.id === projectId ? { ...project, bullets: project.bullets.filter((bullet) => bullet.id !== bulletId) } : project,
      ),
    }));
    showToast('已删除实现点');
  };

  const moveBullet = (projectId: string, bulletId: string, direction: -1 | 1) => {
    updateResume((current) => ({
      ...current,
      projects: current.projects.map((project) => {
        if (project.id !== projectId) return project;
        const index = project.bullets.findIndex((bullet) => bullet.id === bulletId);
        const target = index + direction;
        if (index < 0 || target < 0 || target >= project.bullets.length) return project;
        const bullets = [...project.bullets];
        [bullets[index], bullets[target]] = [bullets[target], bullets[index]];
        return { ...project, bullets };
      }),
    }));
  };

  const addBullet = (projectId: string) => {
    const bulletId = uid('bullet');
    updateResume((current) => ({
      ...current,
      projects: current.projects.map((project) =>
        project.id === projectId
          ? {
              ...project,
              bullets: [
                ...project.bullets,
                {
                  id: bulletId,
                  projectId,
                  title: '',
                  text: '',
                  tags: [],
                  industries: project.industries,
                  metric: '',
                  evidence: 'unverified',
                  evidenceNote: '',
                  active: true,
                  updatedAt: nowIso(),
                },
              ],
            }
          : project,
      ),
    }));
    setNewBulletId(bulletId);
  };

  const addProject = () => {
    const id = uid('proj');
    updateResume((current) => ({
      ...current,
      projects: [
        ...current.projects,
        {
          id,
          name: '新的项目',
          org: '',
          period: '20XX.XX — 20XX.XX',
          role: resume.profile.role || '前端开发工程师',
          context: '',
          industries: ['general'],
          bullets: [],
          order: current.projects.length + 1,
        },
      ],
    }));
    setNewProjectId(id);
  };

  const createImportedProject = (imported: ImportedProject) => {
    const projectId = uid('proj');
    updateResume((current) => ({
      ...current,
      projects: [
        ...current.projects,
        {
          id: projectId,
          name: imported.name,
          org: imported.org,
          period: imported.period,
          role: imported.role,
          context: imported.context,
          industries: imported.industries,
          order: current.projects.length + 1,
          bullets: imported.bullets.map((bullet) => ({
            id: uid('bullet'),
            projectId,
            title: bullet.title,
            text: bullet.text,
            tags: bullet.tags,
            industries: imported.industries,
            metric: '',
            evidence: 'unverified' as const,
            evidenceNote: '',
            active: true,
            updatedAt: nowIso(),
          })),
        },
      ],
    }));
    setNewProjectId(projectId);
    setImportOpen(false);
    showToast(`已创建「${imported.name}」，请复核事实与证据状态`);
  };

  return (
    <div className="page">
      <PageHead
        eyebrow="02 / FACT SOURCE · 事实源"
        title="简历工坊"
        description="先保证事实准确，再谈表达。所有下游的 JD 对齐、考点与行业组合都从这里的项目与实现点派生。"
        actions={
          <>
            <Button variant="secondary" icon={<Save size={15} />} onClick={() => saveVersion('在简历工坊手动存档')}>
              存版本
            </Button>
            <Button icon={reviewing ? <Loader2 size={15} className="spin" /> : <ClipboardCheck size={15} />} onClick={runReview} disabled={reviewing}>
              {aiReady ? 'AI 审校' : '规则体检'}
            </Button>
          </>
        }
      />

      <div className="workshop-grid">
        <div className="workshop-main">
          <section className="panel">
            <SectionHead index="01" title="基本信息" aside={<span className="section-aside">导出时直接进入 PDF 页眉</span>} />
            <div className="field-grid">
              <label className="field"><span>姓名</span><input value={resume.profile.name} onChange={(event) => patchProfile({ name: event.target.value })} /></label>
              <label className="field"><span>求职岗位</span><input value={resume.profile.role} onChange={(event) => patchProfile({ role: event.target.value })} /></label>
              <label className="field"><span>手机</span><input value={resume.profile.phone} onChange={(event) => patchProfile({ phone: event.target.value })} /></label>
              <label className="field"><span>邮箱</span><input value={resume.profile.email} onChange={(event) => patchProfile({ email: event.target.value })} /></label>
              <label className="field"><span>城市</span><input value={resume.profile.location} onChange={(event) => patchProfile({ location: event.target.value })} /></label>
              <label className="field"><span>经验年限</span><input value={resume.profile.experience} onChange={(event) => patchProfile({ experience: event.target.value })} /></label>
            </div>
            <label className="field">
              <span>能力标签（用逗号分隔）</span>
              <input
                value={resume.profile.tags.join(', ')}
                onChange={(event) => patchProfile({ tags: event.target.value.split(/[,，]/).map((item) => item.trim()).filter(Boolean) })}
              />
            </label>
            <label className="field">
              <span>个人摘要</span>
              <textarea
                rows={3}
                value={resume.profile.summary}
                onChange={(event) => patchProfile({ summary: event.target.value })}
                placeholder="一段话说明你的主赛道、最强证据与可迁移能力。"
              />
            </label>
          </section>

          <section className="panel">
            <SectionHead
              index="02"
              title={`工作经历 · ${resume.experiences.length} 段`}
              aside={<span className="section-aside">公司级时间线，导出时独立于项目经历展示</span>}
            />
            <div className="experience-list">
              {resume.experiences.map((experience, index) => (
                <div key={experience.id} className="experience-row">
                  <div className="experience-head">
                    <span className="project-order mono">{String(index + 1).padStart(2, '0')}</span>
                    <div className="experience-copy">
                      <strong>{experience.company || '未填写公司'}</strong>
                      <span>
                        {experience.role}
                        {experience.department ? ` · ${experience.department}` : ''} · {experience.period}
                      </span>
                    </div>
                    <div className="experience-actions">
                      <button className="icon-btn" onClick={() => moveExperience(experience.id, -1)} disabled={index === 0} title="上移">
                        <ArrowUp size={14} />
                      </button>
                      <button
                        className="icon-btn"
                        onClick={() => moveExperience(experience.id, 1)}
                        disabled={index === resume.experiences.length - 1}
                        title="下移"
                      >
                        <ArrowDown size={14} />
                      </button>
                      <button
                        className="icon-btn danger"
                        onClick={() => {
                          if (window.confirm(`删除「${experience.company || '未填写公司'}」的工作经历？`)) removeExperience(experience.id);
                        }}
                        title="删除"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                  <div className="field-grid">
                    <label className="field"><span>公司</span><input value={experience.company} onChange={(event) => updateExperience(experience.id, { company: event.target.value })} /></label>
                    <label className="field"><span>角色</span><input value={experience.role} onChange={(event) => updateExperience(experience.id, { role: event.target.value })} /></label>
                    <label className="field"><span>部门 / 团队</span><input value={experience.department} onChange={(event) => updateExperience(experience.id, { department: event.target.value })} /></label>
                    <label className="field"><span>时间</span><input value={experience.period} onChange={(event) => updateExperience(experience.id, { period: event.target.value })} /></label>
                  </div>
                  <label className="field">
                    <span>职责概述（一句话，导出时显示在公司与角色下方）</span>
                    <textarea
                      rows={2}
                      value={experience.summary}
                      onChange={(event) => updateExperience(experience.id, { summary: event.target.value })}
                      placeholder="如：主导某平台前端架构升级，覆盖哪些核心链路。"
                    />
                  </label>
                </div>
              ))}
              {!resume.experiences.length && (
                <p className="muted">还没有工作经历，点击下方按钮添加。</p>
              )}
              <Button variant="ghost" size="sm" icon={<Plus size={14} />} onClick={addExperience}>新增工作经历</Button>
            </div>
          </section>

          <section className="panel">
            <SectionHead
              index="03"
              title={`项目与实现点 · ${activeCount} 条在用`}
              aside={
                <div className="section-head-actions">
                  <Button variant="ghost" size="sm" icon={<ClipboardPaste size={14} />} onClick={() => setImportOpen(true)}>
                    粘贴成项目
                  </Button>
                  <Button variant="ghost" size="sm" icon={<Plus size={14} />} onClick={addProject}>
                    新增项目
                  </Button>
                </div>
              }
            />
            <div className="project-stack">
              {resume.projects.map((project, index) => (
                <ProjectCard
                  key={project.id}
                  project={project}
                  index={index}
                  onUpdate={(patch) => updateProject(project.id, patch)}
                  onUpdateBullet={(bulletId, patch) => updateBullet(project.id, bulletId, patch)}
                  onMoveBullet={(bulletId, direction) => moveBullet(project.id, bulletId, direction)}
                  onRemoveBullet={(bulletId) => removeBullet(project.id, bulletId)}
                  onAddBullet={() => addBullet(project.id)}
                  onPolish={(bullet) => setPolishTarget({ project, bullet })}
                  aiReady={aiReady}
                  autoOpen={project.id === newProjectId}
                  newBulletId={newBulletId}
                />
              ))}
            </div>
          </section>

          <section className="panel">
            <SectionHead index="04" title="技能与教育" aside={<span className="section-aside">技能组会随组合版本一起筛选</span>} />
            <div className="skill-editor">
              {resume.skills.map((skill) => (
                <div key={skill.id} className="skill-editor-row">
                  <input
                    className="skill-title-input"
                    value={skill.title}
                    onChange={(event) =>
                      updateResume((current) => ({
                        ...current,
                        skills: current.skills.map((item) => (item.id === skill.id ? { ...item, title: event.target.value } : item)),
                      }))
                    }
                  />
                  <textarea
                    rows={2}
                    value={skill.text}
                    onChange={(event) =>
                      updateResume((current) => ({
                        ...current,
                        skills: current.skills.map((item) => (item.id === skill.id ? { ...item, text: event.target.value } : item)),
                      }))
                    }
                  />
                </div>
              ))}
            </div>
            <div className="field-grid education-grid">
              <label className="field"><span>学校</span><input value={resume.education.school} onChange={(event) => updateResume((current) => ({ ...current, education: { ...current.education, school: event.target.value } }))} /></label>
              <label className="field"><span>专业</span><input value={resume.education.major} onChange={(event) => updateResume((current) => ({ ...current, education: { ...current.education, major: event.target.value } }))} /></label>
              <label className="field"><span>学历</span><input value={resume.education.degree} onChange={(event) => updateResume((current) => ({ ...current, education: { ...current.education, degree: event.target.value } }))} /></label>
              <label className="field"><span>时间</span><input value={resume.education.period} onChange={(event) => updateResume((current) => ({ ...current, education: { ...current.education, period: event.target.value } }))} /></label>
            </div>
          </section>
        </div>

        <aside className="workshop-rail">
          <section className="panel rail-panel">
            <div className="rail-head">
              <div>
                <span className="eyebrow">REVIEW</span>
                <h2>体检报告</h2>
              </div>
              <ScoreRing score={state.review?.score ?? 0} size={78} label="分" />
            </div>
            <div className="rail-meta">
              <span>{state.review?.mode === 'ai' ? 'AI 语义审校' : '本地规则'}</span>
              <span className="mono">{cnDate(state.review?.at)}</span>
            </div>
            {state.review ? (
              <>
                <p className="rail-summary">{state.review.summary}</p>
                <div className="issue-list">
                  {state.review.issues.map((issue) => (
                    <div key={issue.id} className={cn('issue-item', `sev-${issue.severity}`)}>
                      <div className="issue-head">
                        <span className={cn('sev-dot', `sev-${issue.severity}`)} />
                        <strong>{issue.title}</strong>
                      </div>
                      <p>{issue.detail}</p>
                      <span className="issue-fix">改法：{issue.fix}</span>
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <p className="muted">还没有体检记录，点击右上角开始。</p>
            )}
            <div className="rail-foot">
              <span>{conflicts > 0 ? `${conflicts} 条口径冲突待处理` : '暂无口径冲突'}</span>
              <Button variant="ghost" size="sm" onClick={() => setPage('jd')}>去对齐 JD <ChevronRight size={13} /></Button>
            </div>
          </section>

          <section className="panel rail-panel">
            <div className="rail-head">
              <div>
                <span className="eyebrow">VERSIONS</span>
                <h2>版本快照</h2>
              </div>
              <History size={18} />
            </div>
            <div className="version-list">
              {state.versions.map((version) => (
                <div key={version.id} className="version-item">
                  <div>
                    <strong>{version.label}</strong>
                    <span>{version.note}</span>
                    <small className="mono">{cnDate(version.createdAt)}</small>
                  </div>
                  <button
                    className="text-link"
                    onClick={() => {
                      if (window.confirm(`恢复「${version.label}」？当前未存档的修改会丢失。`)) restoreVersion(version.id);
                    }}
                  >
                    恢复
                  </button>
                </div>
              ))}
            </div>
          </section>
        </aside>
      </div>

      <ProjectImportModal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        onImport={createImportedProject}
        defaultRole={resume.profile.role || '前端开发工程师'}
      />

      {polishTarget && (
        <PolishModal
          project={polishTarget.project}
          bullet={polishTarget.bullet}
          onClose={() => setPolishTarget(null)}
          onApply={(text) => {
            updateBullet(polishTarget.project.id, polishTarget.bullet.id, { text });
            setPolishTarget(null);
            showToast('已应用润色结果；请复核数字与事实');
          }}
        />
      )}
    </div>
  );
}

function ProjectCard({
  project,
  index,
  onUpdate,
  onUpdateBullet,
  onMoveBullet,
  onRemoveBullet,
  onAddBullet,
  onPolish,
  aiReady,
  autoOpen,
  newBulletId,
}: {
  project: Project;
  index: number;
  onUpdate: (patch: Partial<Project>) => void;
  onUpdateBullet: (bulletId: string, patch: Partial<Bullet>) => void;
  onMoveBullet: (bulletId: string, direction: -1 | 1) => void;
  onRemoveBullet: (bulletId: string) => void;
  onAddBullet: () => void;
  onPolish: (bullet: Bullet) => void;
  aiReady: boolean;
  autoOpen: boolean;
  newBulletId: string | null;
}) {
  const [open, setOpen] = useState(index === 0 || autoOpen);
  const cardRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!autoOpen) return;
    setOpen(true);
    const timer = window.setTimeout(() => cardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 80);
    return () => window.clearTimeout(timer);
  }, [autoOpen]);

  return (
    <article ref={cardRef} className={cn('project-card', open && 'open')} data-project-id={project.id}>
      <button className="project-head" onClick={() => setOpen((value) => !value)}>
        <span className="project-order mono">{String(index + 1).padStart(2, '0')}</span>
        <div className="project-copy">
          <strong>{project.name}</strong>
          <span>{project.org} · {project.period} · {project.bullets.filter((bullet) => bullet.active).length}/{project.bullets.length} 条在用</span>
        </div>
        <ChevronDown size={16} className={cn('chev', open && 'rot')} />
      </button>

      {open && (
        <div className="project-body">
          <div className="field-grid">
            <label className="field"><span>项目名称</span><input value={project.name} onChange={(event) => onUpdate({ name: event.target.value })} /></label>
            <label className="field"><span>公司</span><input value={project.org} onChange={(event) => onUpdate({ org: event.target.value })} /></label>
            <label className="field"><span>时间</span><input value={project.period} onChange={(event) => onUpdate({ period: event.target.value })} /></label>
            <label className="field"><span>角色</span><input value={project.role} onChange={(event) => onUpdate({ role: event.target.value })} /></label>
          </div>
          <label className="field">
            <span>项目背景（问题、规模、约束）</span>
            <textarea rows={2} value={project.context} onChange={(event) => onUpdate({ context: event.target.value })} />
          </label>

          <div className="bullet-list">
            {project.bullets.map((bullet, bulletIndex) => (
              <BulletEditor
                key={bullet.id}
                bullet={bullet}
                onChange={(patch) => onUpdateBullet(bullet.id, patch)}
                onMove={(direction) => onMoveBullet(bullet.id, direction)}
                canMoveUp={bulletIndex > 0}
                canMoveDown={bulletIndex < project.bullets.length - 1}
                onRemove={() => {
                  if (window.confirm(`删除「${bullet.title}」？`)) onRemoveBullet(bullet.id);
                }}
                onPolish={() => onPolish(bullet)}
                aiReady={aiReady}
                autoEdit={bullet.id === newBulletId}
              />
            ))}
          </div>
          <Button variant="ghost" size="sm" icon={<Plus size={14} />} onClick={onAddBullet}>添加实现点</Button>
        </div>
      )}
    </article>
  );
}

function BulletEditor({
  bullet,
  onChange,
  onMove,
  canMoveUp,
  canMoveDown,
  onRemove,
  onPolish,
  aiReady,
  autoEdit,
}: {
  bullet: Bullet;
  onChange: (patch: Partial<Bullet>) => void;
  onMove: (direction: -1 | 1) => void;
  canMoveUp: boolean;
  canMoveDown: boolean;
  onRemove: () => void;
  onPolish: () => void;
  aiReady: boolean;
  autoEdit: boolean;
}) {
  const [editing, setEditing] = useState(autoEdit);
  const [draft, setDraft] = useState(bullet);
  const bulletRef = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLInputElement>(null);
  const quality = bulletQuality(bullet);

  useEffect(() => {
    if (!autoEdit) return;
    setDraft(bullet);
    setEditing(true);
    const timer = window.setTimeout(() => {
      bulletRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      titleRef.current?.focus();
    }, 120);
    return () => window.clearTimeout(timer);
  }, [autoEdit]);

  const start = () => {
    setDraft(bullet);
    setEditing(true);
  };
  const commit = () => {
    onChange({
      title: draft.title,
      text: draft.text,
      metric: draft.metric,
      tags: draft.tags,
      evidence: draft.evidence,
      evidenceNote: draft.evidenceNote,
      active: draft.active,
    });
    setEditing(false);
  };

  return (
    <div ref={bulletRef} className={cn('bullet-row', !bullet.active && 'inactive')} data-bullet-id={bullet.id}>
      <div className="bullet-top">
        <div className="bullet-title">
          <span className={cn('bullet-dot', `ev-${bullet.evidence}`)} />
          <strong>{bullet.title || '未命名实现点'}</strong>
          <EvidenceBadge status={bullet.evidence} />
          {!bullet.active && <Tag>已停用</Tag>}
        </div>
        <div className="bullet-actions">
          <span className="quality-wrap"><QualityBar value={quality} /><small className="mono">{quality}</small></span>
          <button className="icon-btn" onClick={() => onMove(-1)} disabled={!canMoveUp} title="上移"><ArrowUp size={14} /></button>
          <button className="icon-btn" onClick={() => onMove(1)} disabled={!canMoveDown} title="下移"><ArrowDown size={14} /></button>
          <button className="icon-btn" onClick={onPolish} title={aiReady ? 'AI 润色' : '需先配置 API Key'}>
            <Sparkles size={14} />
          </button>
          <button className="icon-btn" onClick={start} title="编辑"><Eye size={14} /></button>
          <button className="icon-btn danger" onClick={onRemove} title="删除"><Trash2 size={14} /></button>
        </div>
      </div>

      {editing ? (
        <div className="bullet-form">
          <label className="field">
            <span>小标题</span>
            <input ref={titleRef} value={draft.title} onChange={(event) => setDraft({ ...draft, title: event.target.value })} placeholder="概括这一条实现点，如：传输协议升级" />
          </label>
          <label className="field">
            <span>正文（问题、动作、结果）</span>
            <textarea rows={4} value={draft.text} onChange={(event) => setDraft({ ...draft, text: event.target.value })} placeholder="先写清事实；没有可核实数字时不要补写。" autoFocus={autoEdit} />
          </label>
          <div className="field-grid">
            <label className="field"><span>关键指标</span><input value={draft.metric} onChange={(event) => setDraft({ ...draft, metric: event.target.value })} placeholder="如 8KB → 2KB" /></label>
            <label className="field"><span>技术标签（逗号分隔）</span><input value={draft.tags.join(', ')} onChange={(event) => setDraft({ ...draft, tags: event.target.value.split(/[,，]/).map((item) => item.trim()).filter(Boolean) })} /></label>
          </div>
          <label className="field">
            <span>证据状态</span>
            <select value={draft.evidence} onChange={(event) => setDraft({ ...draft, evidence: event.target.value as EvidenceStatus })}>
              {EVIDENCE_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
            </select>
          </label>
          <label className="field"><span>证据备注（口径、来源、待补项）</span><textarea rows={2} value={draft.evidenceNote ?? ''} onChange={(event) => setDraft({ ...draft, evidenceNote: event.target.value })} /></label>
          <label className="check-row"><input type="checkbox" checked={draft.active} onChange={(event) => setDraft({ ...draft, active: event.target.checked })} /><span>在默认版本中启用这条实现点</span></label>
          <div className="form-actions">
            <Button variant="ghost" size="sm" onClick={() => setEditing(false)}>取消</Button>
            <Button size="sm" icon={<Save size={13} />} onClick={commit}>保存修改</Button>
          </div>
        </div>
      ) : (
        <>
          <p className="bullet-text">{bullet.text || '尚未填写正文。'}</p>
          <div className="bullet-foot">
            <div className="bullet-tags">{bullet.tags.map((tag) => <Tag key={tag}>{tag}</Tag>)}</div>
            <span className="bullet-metric mono">{bullet.metric || '无量化指标'}</span>
          </div>
          {bullet.evidenceNote && bullet.evidence !== 'verified' && (
            <div className={cn('evidence-note', bullet.evidence === 'conflict' && 'is-conflict')}>
              <AlertTriangle size={13} />
              <span>{bullet.evidenceNote}</span>
            </div>
          )}
        </>
      )}
    </div>
  );
}

function PolishModal({
  project,
  bullet,
  onClose,
  onApply,
}: {
  project: Project;
  bullet: Bullet;
  onClose: () => void;
  onApply: (text: string) => void;
}) {
  const { state, showToast } = useStore();
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<{ polished: string; rationale: string; risk: string } | null>(null);
  const [error, setError] = useState('');

  const run = async () => {
    setLoading(true);
    setError('');
    try {
      setResult(await aiPolishBullet(state.settings, bullet, project, state.targets[0] ?? null));
    } catch (err) {
      setError(err instanceof Error ? err.message : '润色失败');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal
      open
      wide
      onClose={onClose}
      title="AI 润色单条实现点"
      description={`${project.name} · ${bullet.title}`}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>关闭</Button>
          {result && (
            <Button
              icon={<Save size={15} />}
              onClick={() => {
                onApply(result.polished);
                showToast('已应用润色结果');
              }}
            >
              应用到简历
            </Button>
          )}
        </>
      }
    >
      <div className="polish-grid">
        <div className="polish-col">
          <div className="polish-label">原文</div>
          <p className="polish-text">{bullet.text}</p>
        </div>
        <div className="polish-col">
          <div className="polish-label">润色候选 {result && <Tag tone="green">已生成</Tag>}</div>
          {result ? <p className="polish-text">{result.polished}</p> : <p className="muted">点击下方按钮生成候选，不会自动覆盖原文。</p>}
        </div>
      </div>
      {result && (
        <>
          <div className="polish-note"><strong>改动说明</strong><p>{result.rationale}</p></div>
          <div className={cn('polish-note', result.risk !== '无' && 'is-risk')}><strong>仍需核实</strong><p>{result.risk}</p></div>
        </>
      )}
      {error && <div className="form-error">{error}</div>}
      <div className="form-actions">
        <Button variant="secondary" icon={loading ? <Loader2 size={14} className="spin" /> : <Sparkles size={14} />} onClick={run} disabled={loading}>
          {loading ? '生成中…' : result ? '重新生成' : '开始润色'}
        </Button>
      </div>
    </Modal>
  );
}
