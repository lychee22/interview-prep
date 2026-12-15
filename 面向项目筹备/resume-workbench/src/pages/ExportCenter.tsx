import { useMemo, useRef, useState } from 'react';
import { AlertTriangle, Camera, Check, FileCode2, FileDown, ImagePlus, PencilLine, Printer, ShieldAlert, Trash2, Upload } from 'lucide-react';
import type { Bullet, Education, Project, ResumeData, SkillGroup, WorkExperience } from '../types';
import { chooseVariant, variantBullets, variantProjects } from '../lib/analysis';
import { buildResumeMarkdown, downloadTextFile, resumeMdFileName } from '../lib/markdown';
import { useStore } from '../lib/store';
import { cnDate, industryLabel, nowIso } from '../lib/utils';
import { Button, PageHead, SectionHead, Tag, cn } from '../components/ui';
import { EditableText } from '../components/EditableText';

function photoFileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) {
      reject(new Error('请选择 JPG、PNG 或 WebP 图片。'));
      return;
    }
    if (file.size > 12 * 1024 * 1024) {
      reject(new Error('原图请控制在 12 MB 以内。'));
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => reject(new Error('照片读取失败，请重新选择。'));
    reader.onload = () => {
      const image = new Image();
      image.onerror = () => reject(new Error('图片无法解析，请换一张照片。'));
      image.onload = () => {
        // Center-crop to the 25 x 35 mm (5:7) portrait ratio, then compress
        // enough to keep localStorage comfortably below its quota.
        const targetRatio = 5 / 7;
        let sourceWidth = image.width;
        let sourceHeight = image.height;
        let sourceX = 0;
        let sourceY = 0;
        if (image.width / image.height > targetRatio) {
          sourceWidth = image.height * targetRatio;
          sourceX = (image.width - sourceWidth) / 2;
        } else {
          sourceHeight = image.width / targetRatio;
          sourceY = (image.height - sourceHeight) / 2;
        }

        const canvas = document.createElement('canvas');
        canvas.width = 500;
        canvas.height = 700;
        const context = canvas.getContext('2d');
        if (!context) {
          reject(new Error('浏览器无法处理这张图片。'));
          return;
        }
        context.fillStyle = '#ffffff';
        context.fillRect(0, 0, canvas.width, canvas.height);
        context.drawImage(
          image,
          sourceX,
          sourceY,
          sourceWidth,
          sourceHeight,
          0,
          0,
          canvas.width,
          canvas.height,
        );
        resolve(canvas.toDataURL('image/jpeg', 0.86));
      };
      image.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export function ExportCenter() {
  const { state, markExported, showToast, setActiveVariant, setPage, setPhoto, updateResume, updateVariant } = useStore();
  const variant = chooseVariant(state);
  const [dense, setDense] = useState(false);
  const [showRisks, setShowRisks] = useState(false);
  const [showPhotoFrame, setShowPhotoFrame] = useState(true);
  const [editEnabled, setEditEnabled] = useState(true);
  const [photoBusy, setPhotoBusy] = useState(false);
  const photoInputRef = useRef<HTMLInputElement>(null);

  const projects = useMemo(() => (variant ? variantProjects(state, variant) : []), [state, variant]);
  const bullets = useMemo(() => (variant ? variantBullets(state, variant) : []), [state, variant]);
  const conflicts = bullets.filter((bullet) => bullet.evidence === 'conflict');
  const reviewStale = Boolean(state.review && new Date(state.review.sourceAt).getTime() < new Date(state.resume.updatedAt).getTime());
  const variantStale = Boolean(variant && new Date(variant.sourceAt).getTime() < new Date(state.resume.updatedAt).getTime());
  const skills = state.resume.skills.filter((skill) => !variant || variant.skillIds.includes(skill.id));
  const photo = state.resume.profile.photoDataUrl;

  const checklist = [
    { ok: Boolean(variant), label: '已选择要导出的行业版本' },
    { ok: !variantStale, label: '组合版本基于最新简历' },
    { ok: !reviewStale && Boolean(state.review), label: '简历已完成最新体检' },
    { ok: conflicts.length === 0, label: '版本中没有口径冲突的实现点' },
    { ok: bullets.length >= 6, label: '实现点数量足够支撑完整简历' },
    { ok: Boolean(state.resume.profile.phone && state.resume.profile.email), label: '联系方式已填写' },
  ];
  const ready = checklist.every((item) => item.ok);
  const dateStamp = new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit' })
    .format(new Date())
    .replaceAll('/', '.');

  const doExport = () => {
    if (!variant) {
      showToast('请先生成行业组合版本', 'error');
      return;
    }
    markExported();
    window.setTimeout(() => window.print(), 120);
  };

  const markdown = useMemo(
    () => buildResumeMarkdown(state, variant),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [state.resume, state.variants, state.activeVariantId, variant?.id],
  );

  const [previewMode, setPreviewMode] = useState<'sheet' | 'md'>('sheet');
  const doExportMd = () => {
    if (!variant) {
      showToast('请先生成行业组合版本', 'error');
      return;
    }
    downloadTextFile(resumeMdFileName(state, variant), markdown);
    markExported();
    showToast('Markdown 已导出');
  };

  const handlePhoto = async (file?: File) => {
    if (!file) return;
    setPhotoBusy(true);
    try {
      const dataUrl = await photoFileToDataUrl(file);
      setPhoto(dataUrl);
      setShowPhotoFrame(true);
      showToast('一寸照已加入导出预览');
    } catch (error) {
      showToast(error instanceof Error ? error.message : '照片处理失败，请重试。', 'error');
    } finally {
      setPhotoBusy(false);
      if (photoInputRef.current) photoInputRef.current.value = '';
    }
  };

  // 导出页行内编辑：只改动对应字段并写回事实源；版本摘要走 updateVariant。
  const patchProfile = (patch: Partial<ResumeData['profile']>) => {
    updateResume((current) => ({ ...current, profile: { ...current.profile, ...patch } }));
  };
  const patchEducation = (patch: Partial<Education>) => {
    updateResume((current) => ({ ...current, education: { ...current.education, ...patch } }));
  };
  const patchExperience = (id: string, patch: Partial<WorkExperience>) => {
    updateResume((current) => ({
      ...current,
      experiences: current.experiences.map((item) => (item.id === id ? { ...item, ...patch } : item)),
    }));
  };
  const patchProject = (projectId: string, patch: Partial<Project>) => {
    updateResume((current) => ({
      ...current,
      projects: current.projects.map((project) => (project.id === projectId ? { ...project, ...patch } : project)),
    }));
  };
  const patchBullet = (projectId: string, bulletId: string, patch: Partial<Bullet>) => {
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
  const patchSkill = (skillId: string, patch: Partial<SkillGroup>) => {
    updateResume((current) => ({
      ...current,
      skills: current.skills.map((skill) => (skill.id === skillId ? { ...skill, ...patch } : skill)),
    }));
  };

  return (
    <div className="page export-page">
      <PageHead
        eyebrow="08 / EXPORT · 导出归档"
        title="确认口径，再生成投递 PDF"
        description="浏览器打印为 PDF 能保留清晰的中文排版与可选文本；内容超出一页时会自动续页，预览区可独立滚动。"
        actions={
          <>
            <Button variant="secondary" icon={<FileCode2 size={15} />} onClick={doExportMd} disabled={!variant}>
              导出 Markdown
            </Button>
            <Button icon={<Printer size={15} />} onClick={doExport} disabled={!variant}>
              打印 / 导出 PDF
            </Button>
          </>
        }
      />

      <div className="export-grid">
        <aside className="export-side">
          <section className="panel">
            <SectionHead index="A" title="选择版本" />
            <div className="variant-list compact">
              {state.variants.map((item) => (
                <button key={item.id} className={cn('variant-row', variant?.id === item.id && 'active')} onClick={() => setActiveVariant(item.id)}>
                  <span className="variant-score mono">{item.score}</span>
                  <div>
                    <strong>{item.name}</strong>
                    <span>{industryLabel(item.industry)} · {cnDate(item.createdAt)}</span>
                  </div>
                </button>
              ))}
            </div>
            {!state.variants.length && (
              <Button variant="secondary" size="sm" onClick={() => setPage('composer')}>去生成组合</Button>
            )}
          </section>

          <section className="panel">
            <SectionHead index="B" title="导出前检查" />
            <div className="checklist">
              {checklist.map((item) => (
                <div key={item.label} className={cn('check-item', item.ok ? 'ok' : 'warn')}>
                  {item.ok ? <Check size={14} /> : <AlertTriangle size={14} />}
                  <span>{item.label}</span>
                </div>
              ))}
            </div>
            {!ready && (
              <p className="hint-line">仍有未通过项。你仍然可以导出，但强烈建议先回到对应关卡修正。</p>
            )}
          </section>

          <section className="panel">
            <SectionHead index="C" title="照片与排版" />
            <div className={cn('photo-control', !photo && 'empty')}>
              <div className="photo-control-thumb">
                {photo ? <img src={photo} alt="已上传的一寸证件照" /> : <Camera size={20} />}
              </div>
              <div className="photo-control-copy">
                <strong>{photo ? '已添加一寸照' : '预留一寸照位置'}</strong>
                <span>25 × 35 mm · 自动按 5:7 居中裁切</span>
                <div className="photo-actions">
                  <label className={cn('photo-action', photoBusy && 'disabled')} aria-disabled={photoBusy}>
                    {photo ? <ImagePlus size={12} /> : <Upload size={12} />}
                    {photoBusy ? '处理中…' : photo ? '更换照片' : '上传照片'}
                    <input
                      ref={photoInputRef}
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={(event) => void handlePhoto(event.target.files?.[0])}
                      disabled={photoBusy}
                    />
                  </label>
                  {photo && (
                    <button type="button" className="photo-action danger" onClick={() => setPhoto(undefined)}>
                      <Trash2 size={12} /> 移除
                    </button>
                  )}
                </div>
              </div>
            </div>
            <p className="photo-tip">也可以不传照片，直接打印空白框，再把实体一寸照贴在框内。</p>
            <label className="check-row">
              <input type="checkbox" checked={showPhotoFrame} onChange={(event) => setShowPhotoFrame(event.target.checked)} />
              <span>在简历中显示一寸照位置</span>
            </label>
            <label className="check-row">
              <input type="checkbox" checked={dense} onChange={(event) => setDense(event.target.checked)} />
              <span>紧凑排版（页数较多时使用）</span>
            </label>
            <label className="check-row">
              <input type="checkbox" checked={showRisks} onChange={(event) => setShowRisks(event.target.checked)} />
              <span>在预览中显示证据标记（不会打印）</span>
            </label>
            <div className="file-name">
              <span>文件名建议</span>
              <code className="mono">{state.resume.profile.name}-{state.resume.profile.role}-{variant ? industryLabel(variant.industry) : '通用'}-{dateStamp}.pdf</code>
              <code className="mono">{resumeMdFileName(state, variant)}</code>
            </div>
          </section>

          <section className="panel">
            <SectionHead index="D" title="导出步骤" />
            <ol className="steps">
              <li>点击「打印 / 导出 PDF」，浏览器打印面板会打开。</li>
              <li>目标打印机选择「另存为 PDF / Save as PDF」。</li>
              <li>纸张选 A4，边距选「默认 / Default」，勾选「背景图形」。</li>
              <li>内容超过一页时继续保存，系统会自动续页；检查分页处的项目条目、照片框与中文是否完整。</li>
              <li>需要 Markdown 版本时点「导出 Markdown」：内容与 PDF 预览一致，可直接投递或粘贴到 AI 工具。</li>
            </ol>
            {conflicts.length > 0 && (
              <div className="risk-box compact">
                <ShieldAlert size={15} />
                <div>
                  <strong>当前版本仍有 {conflicts.length} 条口径冲突</strong>
                  <p>{conflicts.map((bullet) => bullet.title).join('、')}</p>
                </div>
              </div>
            )}
          </section>

          <div className="export-foot">
            <span className="mono">LAST EXPORT · {cnDate(state.exportedAt)}</span>
            <span>{state.resume.profile.name} · {state.resume.profile.location}</span>
          </div>
        </aside>

        <div className="export-preview">
          <div className="preview-bar">
            <span><FileDown size={14} /> A4 连续预览 · 超出内容自动分页</span>
            <div className="preview-mode-tabs">
              <button className={cn('preview-tab', previewMode === 'sheet' && 'active')} onClick={() => setPreviewMode('sheet')}>版式预览</button>
              <button className={cn('preview-tab', previewMode === 'md' && 'active')} onClick={() => setPreviewMode('md')}>Markdown</button>
            </div>
            <div className="preview-mode-tabs">
              <button
                className={cn('preview-tab', editEnabled && 'active')}
                title={editEnabled ? '关闭后预览为纯展示，点击不再进入编辑' : '开启后点击预览中的文字即可直接修改'}
                onClick={() => setEditEnabled((value) => !value)}
              >
                <PencilLine size={12} /> {editEnabled ? '点击编辑：开' : '点击编辑：关'}
              </button>
              <span className="mono">{dense ? '紧凑 / COMPACT' : '标准 / STANDARD'}</span>
            </div>
          </div>

          {previewMode === 'md' ? (
            <>
              <pre className="md-preview">{markdown}</pre>
              <div className="preview-meta">
                <span>Markdown · {markdown.length} 字符 · 与 PDF 内容一致</span>
                <Button size="sm" variant="secondary" icon={<FileCode2 size={13} />} onClick={doExportMd} disabled={!variant}>
                  下载 .md
                </Button>
              </div>
            </>
          ) : (
          <article id="print-sheet" className={cn('print-sheet', dense && 'dense')}>
            <header className="sheet-hero">
              <div className="sheet-hero-copy">
                <p className="sheet-kicker"><span>RESUME</span> 个人简历</p>
                <h1><EditableText enabled={editEnabled} value={state.resume.profile.name} onCommit={(next) => patchProfile({ name: next })} /></h1>
                <div className="sheet-contact">
                  <span><small>岗位 / POSITION</small><EditableText enabled={editEnabled} value={state.resume.profile.role} onCommit={(next) => patchProfile({ role: next })} /></span>
                  <span><small>电话 / TEL</small><EditableText enabled={editEnabled} value={state.resume.profile.phone} onCommit={(next) => patchProfile({ phone: next })} /></span>
                  <span><small>邮箱 / EMAIL</small><EditableText enabled={editEnabled} value={state.resume.profile.email} onCommit={(next) => patchProfile({ email: next })} /></span>
                  <span><small>坐标 / LOCATION</small><EditableText enabled={editEnabled} value={state.resume.profile.location} onCommit={(next) => patchProfile({ location: next })} /></span>
                  <span><small>经验 / EXPERIENCE</small><EditableText enabled={editEnabled} value={state.resume.profile.experience} onCommit={(next) => patchProfile({ experience: next })} /></span>
                </div>
              </div>
              {showPhotoFrame && (
                <div className="sheet-photo" aria-label="一寸照位置">
                  {photo ? (
                    <img src={photo} alt={`${state.resume.profile.name}的一寸证件照`} />
                  ) : (
                    <div className="sheet-photo-empty">
                      <strong>一寸照</strong>
                      <span>PHOTO / 照片</span>
                      <em>25 × 35 mm</em>
                    </div>
                  )}
                </div>
              )}
            </header>

            <div className="sheet-main">
              <div className="sheet-intro">
                <p className="sheet-summary">
                  <EditableText
                    enabled={editEnabled}
                    multiline
                    value={variant?.summary ?? state.resume.profile.summary}
                    onCommit={(next) => {
                      if (variant) updateVariant(variant.id, { summary: next });
                      else patchProfile({ summary: next });
                    }}
                  />
                </p>
                <div className="sheet-tags">
                  {state.resume.profile.tags.map((tag) => <span key={tag}>{tag}</span>)}
                </div>
              </div>

              <section className="sheet-section">
                <h2><span>01</span>工作经历<small>EXPERIENCE / 经历</small></h2>
                {state.resume.experiences.length ? (
                  state.resume.experiences.map((experience) => (
                    <div key={experience.id} className="sheet-exp">
                      <div className="sheet-project-head">
                        <strong><EditableText enabled={editEnabled} value={experience.company} onCommit={(next) => patchExperience(experience.id, { company: next })} /></strong>
                        <span><EditableText enabled={editEnabled} value={experience.period} onCommit={(next) => patchExperience(experience.id, { period: next })} /></span>
                      </div>
                      <div className="sheet-project-sub">
                        <span><EditableText enabled={editEnabled} value={experience.role} onCommit={(next) => patchExperience(experience.id, { role: next })} /></span>
                        {(experience.department || editEnabled) && (
                          <>
                            <i aria-hidden="true">·</i>
                            <span><EditableText enabled={editEnabled} value={experience.department} onCommit={(next) => patchExperience(experience.id, { department: next })} /></span>
                          </>
                        )}
                      </div>
                      {(experience.summary || editEnabled) && (
                        <p className="sheet-exp-summary">
                          <EditableText enabled={editEnabled} multiline value={experience.summary} onCommit={(next) => patchExperience(experience.id, { summary: next })} />
                        </p>
                      )}
                    </div>
                  ))
                ) : (
                  <p className="muted">尚未填写工作经历。</p>
                )}
              </section>

              <section className="sheet-section">
                <h2><span>02</span>项目经历<small>PROJECTS / 项目</small></h2>
                {projects.map((project) => (
                  <div key={project.id} className="sheet-project">
                    <div className="sheet-project-head">
                      <strong><EditableText enabled={editEnabled} value={project.name} onCommit={(next) => patchProject(project.id, { name: next })} /></strong>
                      <span><EditableText enabled={editEnabled} value={project.period} onCommit={(next) => patchProject(project.id, { period: next })} /></span>
                    </div>
                    <div className="sheet-project-sub">
                      <span><EditableText enabled={editEnabled} value={project.org} onCommit={(next) => patchProject(project.id, { org: next })} /></span>
                      <i aria-hidden="true">·</i>
                      <span><EditableText enabled={editEnabled} value={project.role} onCommit={(next) => patchProject(project.id, { role: next })} /></span>
                    </div>
                    <ul>
                      {/* 实现点按组合内 bulletIds 顺序渲染：组合页的顺序调整直接生效 */}
                      {variant.bulletIds
                        .map((id) => project.bullets.find((bullet) => bullet.id === id))
                        .filter((bullet): bullet is NonNullable<typeof bullet> => Boolean(bullet))
                        .map((bullet) => (
                          <li key={bullet.id}>
                            <strong><EditableText enabled={editEnabled} value={bullet.title} onCommit={(next) => patchBullet(project.id, bullet.id, { title: next })} /></strong>
                            <span><EditableText enabled={editEnabled} multiline value={bullet.text} onCommit={(next) => patchBullet(project.id, bullet.id, { text: next })} /></span>
                            {showRisks && (
                              <em className={cn('risk-mark', `ev-${bullet.evidence}`)}>
                                [{bullet.evidence === 'conflict' ? '口径冲突' : bullet.evidence === 'partial' ? '待补强' : bullet.evidence === 'unverified' ? '未验证' : '已核实'}]
                              </em>
                            )}
                          </li>
                        ))}
                    </ul>
                  </div>
                ))}
                {!projects.length && <p className="muted">当前版本没有选择项目。</p>}
              </section>

              <section className="sheet-section">
                <h2><span>03</span>专业技能<small>SKILLS / 技能</small></h2>
                <div className="sheet-skills">
                  {skills.map((skill) => (
                    <p key={skill.id}>
                      <strong><EditableText enabled={editEnabled} value={skill.title} onCommit={(next) => patchSkill(skill.id, { title: next })} /></strong>
                      <span><EditableText enabled={editEnabled} multiline value={skill.text} onCommit={(next) => patchSkill(skill.id, { text: next })} /></span>
                    </p>
                  ))}
                </div>
              </section>

              <section className="sheet-section">
                <h2><span>04</span>教育背景<small>EDUCATION / 教育</small></h2>
                <div className="sheet-edu">
                  <div className="sheet-project-head">
                    <strong><EditableText enabled={editEnabled} value={state.resume.education.school} onCommit={(next) => patchEducation({ school: next })} /></strong>
                    <span><EditableText enabled={editEnabled} value={state.resume.education.period} onCommit={(next) => patchEducation({ period: next })} /></span>
                  </div>
                  <div className="sheet-project-sub">
                    <span><EditableText enabled={editEnabled} value={state.resume.education.major} onCommit={(next) => patchEducation({ major: next })} /></span>
                    <i aria-hidden="true">·</i>
                    <span><EditableText enabled={editEnabled} value={state.resume.education.degree} onCommit={(next) => patchEducation({ degree: next })} /></span>
                  </div>
                  {state.resume.education.honors.length > 0 && (
                    <p className="sheet-honors">{state.resume.education.honors.join(' · ')}</p>
                  )}
                </div>
              </section>
            </div>
          </article>
          )}

          <div className="preview-meta">
            <span>已选 {bullets.length} 条实现点 · {projects.length} 个项目 · {skills.length} 组技能</span>
            <span>{conflicts.length ? <Tag tone="red">{conflicts.length} 条风险</Tag> : <Tag tone="green">口径通过</Tag>}</span>
          </div>
        </div>
      </div>
    </div>
  );
}