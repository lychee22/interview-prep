import { useMemo, useState } from 'react';
import type { CSSProperties } from 'react';
import { ArrowRight, CheckCircle2, ChevronDown, ChevronUp, Layers3, Loader2, RotateCcw, Sparkles, Wand2 } from 'lucide-react';
import type { IndustryId, Variant } from '../types';
import { industryPresets } from '../data/seed';
import { bulletQuality, chooseVariant, recommendVariant, variantBullets, variantProjects } from '../lib/analysis';
import { aiComposeSummary } from '../lib/ai';
import { useStore } from '../lib/store';
import { cnDate, flattenBullets, industryLabel } from '../lib/utils';
import { Button, EvidenceBadge, PageHead, ScoreRing, SectionHead, Tag, cn } from '../components/ui';

export function ResumeComposer() {
  const { state, setComposer, addVariant, updateVariant, setActiveVariant, showToast, setPage } = useStore();
  const [loading, setLoading] = useState<'local' | 'ai' | null>(null);
  const [summaryDraft, setSummaryDraft] = useState<string | null>(null);
  const variant = chooseVariant(state);
  const aiReady = Boolean(state.settings.apiKey.trim());

  const projects = useMemo(() => (variant ? variantProjects(state, variant) : []), [state, variant]);
  const bullets = useMemo(() => (variant ? variantBullets(state, variant) : []), [state, variant]);
  const stale = Boolean(variant && new Date(variant.sourceAt).getTime() < new Date(state.resume.updatedAt).getTime());

  const generate = async (mode: 'local' | 'ai') => {
    if (mode === 'local') {
      const next = recommendVariant(
        state.resume,
        state.composer.industry,
        state.composer.role,
        state.composer.company,
        state.composer.jd,
        'local',
        state.composer.selectedProjectIds,
      );
      addVariant(next);
      setSummaryDraft(null);
      showToast(`已生成「${next.name}」，评分 ${next.score}`);
      return;
    }

    setLoading('ai');
    try {
      const base = recommendVariant(
        state.resume,
        state.composer.industry,
        state.composer.role,
        state.composer.company,
        state.composer.jd,
        'local',
        state.composer.selectedProjectIds,
      );
      const projectNames = base.projectIds
        .map((id) => state.resume.projects.find((project) => project.id === id)?.name ?? '')
        .filter(Boolean);
      const ai = await aiComposeSummary(
        state.settings,
        state.resume,
        industryLabel(state.composer.industry),
        state.composer.role,
        state.composer.company,
        state.composer.jd,
        projectNames,
      );
      const next: Variant = {
        ...base,
        summary: ai.summary,
        rationale: [...ai.rationale, ...base.rationale],
        mode: 'ai',
      };
      addVariant(next);
      setSummaryDraft(null);
      showToast('AI 已生成定制摘要与组合');
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'AI 生成失败，可先用规则生成', 'error');
    } finally {
      setLoading(null);
    }
  };

  const toggleBullet = (bulletId: string) => {
    if (!variant) return;
    const has = variant.bulletIds.includes(bulletId);
    const bullet = flattenBullets(state.resume).find((item) => item.id === bulletId);
    if (!bullet) return;
    const nextBulletIds = has ? variant.bulletIds.filter((id) => id !== bulletId) : [...variant.bulletIds, bulletId];
    const stillHasProject = flatBulletsOfProject(bullet.projectId, nextBulletIds);
    updateVariant(variant.id, {
      bulletIds: nextBulletIds,
      projectIds: stillHasProject
        ? variant.projectIds
        : variant.projectIds.filter((id) => id !== bullet.projectId),
    });
  };

  const flatBulletsOfProject = (projectId: string, ids: string[]) =>
    state.resume.projects
      .find((project) => project.id === projectId)
      ?.bullets.some((bullet) => ids.includes(bullet.id)) ?? false;

  // 项目排序：直接在 variant.projectIds 内前后移动，顺序即导出顺序。
  const moveProject = (projectId: string, direction: -1 | 1) => {
    if (!variant) return;
    const ids = [...variant.projectIds];
    const index = ids.indexOf(projectId);
    const target = index + direction;
    if (index < 0 || target < 0 || target >= ids.length) return;
    [ids[index], ids[target]] = [ids[target], ids[index]];
    updateVariant(variant.id, { projectIds: ids });
  };

  // 实现点排序：在 variant.bulletIds 全序内移动（顺序即每个项目内实现点的展示顺序）。
  const moveBullet = (bulletId: string, direction: -1 | 1) => {
    if (!variant) return;
    const ids = [...variant.bulletIds];
    const index = ids.indexOf(bulletId);
    const target = index + direction;
    if (index < 0 || target < 0 || target >= ids.length) return;
    [ids[index], ids[target]] = [ids[target], ids[index]];
    updateVariant(variant.id, { bulletIds: ids });
  };

  const selectedSkills = variant
    ? state.resume.skills.filter((skill) => variant.skillIds.includes(skill.id))
    : [];
  const excludedSkills = variant
    ? state.resume.skills.filter((skill) => !variant.skillIds.includes(skill.id))
    : [];
  const poolCount = state.composer.selectedProjectIds.length;

  const toggleSkill = (skillId: string) => {
    if (!variant) return;
    updateVariant(variant.id, {
      skillIds: variant.skillIds.includes(skillId)
        ? variant.skillIds.filter((id) => id !== skillId)
        : [...variant.skillIds, skillId],
    });
  };

  return (
    <div className="page">
      <PageHead
        eyebrow="07 / TAILORING · 行业组合"
        title="同一份事实，组装成不同的投递版本"
        description="系统按行业标签、JD 关键词、证据强度与技术匹配度重排项目。你可以在结果上手动增删，不会改动原始事实源。"
        actions={
          <Button variant="secondary" icon={<ArrowRight size={15} />} onClick={() => setPage('export')}>
            进入导出
          </Button>
        }
      />

      <div className="composer-grid">
        <section className="panel">
          <SectionHead index="A" title="目标设定" aside={<span className="section-aside">行业决定默认权重</span>} />
          {poolCount > 0 && (
            <div className="pool-hint">
              <Layers3 size={13} />
              <span>
                素材库候选池：{poolCount} 个项目参与组合
                <button className="text-link" onClick={() => setPage('library')}>调整 →</button>
              </span>
            </div>
          )}
          <div className="industry-chip-row">
            {industryPresets.map((preset) => (
              <button
                key={preset.id}
                className={cn('industry-chip', state.composer.industry === preset.id && 'active')}
                onClick={() => setComposer({ ...state.composer, industry: preset.id })}
                style={{ '--chip-accent': preset.accent } as CSSProperties}
              >
                <strong>{preset.short}</strong>
                <span>{preset.description}</span>
              </button>
            ))}
          </div>
          <div className="field-grid">
            <label className="field"><span>目标公司</span><input value={state.composer.company} onChange={(event) => setComposer({ ...state.composer, company: event.target.value })} /></label>
            <label className="field"><span>目标岗位</span><input value={state.composer.role} onChange={(event) => setComposer({ ...state.composer, role: event.target.value })} /></label>
          </div>
          <label className="field">
            <span>目标 JD（可留空，仅按行业规则组合）</span>
            <textarea rows={6} value={state.composer.jd} onChange={(event) => setComposer({ ...state.composer, jd: event.target.value })} />
          </label>
          <div className="form-actions split">
            <Button variant="secondary" icon={loading === 'local' ? <Loader2 size={14} className="spin" /> : <Wand2 size={14} />} onClick={() => generate('local')} disabled={Boolean(loading)}>
              规则生成组合
            </Button>
            <Button icon={loading === 'ai' ? <Loader2 size={14} className="spin" /> : <Sparkles size={14} />} onClick={() => generate('ai')} disabled={Boolean(loading) || !aiReady}>
              {aiReady ? 'AI 定制摘要' : 'AI 未配置'}
            </Button>
          </div>
        </section>

        <section className="panel">
          <SectionHead index="B" title="历史组合" aside={<span className="section-aside">{state.variants.length} 个</span>} />
          <div className="variant-list">
            {state.variants.map((item) => (
              <button key={item.id} className={cn('variant-row', variant?.id === item.id && 'active')} onClick={() => { setActiveVariant(item.id); setSummaryDraft(null); }}>
                <span className="variant-score mono">{item.score}</span>
                <div>
                  <strong>{item.name}</strong>
                  <span>{item.company} · {item.bulletIds.length} 条实现点 · {cnDate(item.createdAt)}</span>
                </div>
                {variant?.id === item.id && <CheckCircle2 size={15} />}
              </button>
            ))}
            {!state.variants.length && <p className="muted">还没有组合版本。</p>}
          </div>
        </section>
      </div>

      {variant && (
        <>
          {stale && (
            <div className="banner banner-warn">
              <RotateCcw size={16} />
              <span>该组合基于旧版简历生成，请重新生成后再导出。</span>
            </div>
          )}

          <section className="panel variant-hero">
            <div className="variant-hero-main">
              <div>
                <div className="eyebrow">ACTIVE VARIANT · {industryLabel(variant.industry)}</div>
                <h2>{variant.name}</h2>
                <p className="variant-company">{variant.company} · 生成于 {cnDate(variant.createdAt)} · {variant.mode === 'ai' ? 'AI 摘要' : '规则组合'}</p>
              </div>
              <ScoreRing score={variant.score} size={104} label="组合分" />
            </div>

            <label className="field">
              <span>定制摘要（会进入 PDF 首段）</span>
              <textarea
                rows={4}
                value={summaryDraft ?? variant.summary}
                onChange={(event) => setSummaryDraft(event.target.value)}
              />
            </label>
            {summaryDraft !== null && summaryDraft !== variant.summary && (
              <div className="form-actions">
                <Button size="sm" variant="ghost" onClick={() => setSummaryDraft(null)}>放弃修改</Button>
                <Button size="sm" onClick={() => { updateVariant(variant.id, { summary: summaryDraft }); setSummaryDraft(null); showToast('摘要已更新'); }}>保存摘要</Button>
              </div>
            )}

            <div className="rationale-grid">
              {variant.rationale.slice(0, 6).map((item, index) => (
                <div key={`${variant.id}-r-${index}`} className="rationale-item">
                  <span className="mono">0{index + 1}</span>
                  <p>{item}</p>
                </div>
              ))}
            </div>
          </section>

          <section className="panel">
            <SectionHead
              index="C"
              title={`入选项目与实现点 · ${projects.length} 个项目 / ${bullets.length} 条`}
              aside={<span className="section-aside">箭头调整顺序（即导出顺序）；取消勾选只移出当前版本</span>}
            />
            <div className="compose-projects">
              {projects.map((project, projectIndex) => {
                // 实现点按 bulletIds 顺序渲染：顺序调整立即反映到导出。
                const orderedBullets = variant.bulletIds
                  .map((id) => project.bullets.find((bullet) => bullet.id === id))
                  .filter((bullet): bullet is NonNullable<typeof bullet> => Boolean(bullet));
                return (
                  <div key={project.id} className="compose-project">
                    <div className="compose-project-head">
                      <div>
                        <h3>{project.name}</h3>
                        <span>{project.org} · {project.period}</span>
                      </div>
                      <div className="compose-project-actions">
                        <span className="order-controls">
                          <button
                            type="button"
                            aria-label="上移项目"
                            disabled={projectIndex === 0}
                            onClick={() => moveProject(project.id, -1)}
                          ><ChevronUp size={14} /></button>
                          <button
                            type="button"
                            aria-label="下移项目"
                            disabled={projectIndex === projects.length - 1}
                            onClick={() => moveProject(project.id, 1)}
                          ><ChevronDown size={14} /></button>
                        </span>
                        <Tag tone="green">已入选</Tag>
                      </div>
                    </div>
                    {orderedBullets.map((bullet, bulletIndex) => (
                      <div key={bullet.id} className="compose-bullet-row">
                        <label className="compose-bullet">
                          <input type="checkbox" checked onChange={() => toggleBullet(bullet.id)} />
                          <div>
                            <div className="compose-bullet-title">
                              <strong>{bullet.title}</strong>
                              <EvidenceBadge status={bullet.evidence} />
                              <span className="mono q-mini">Q{bulletQuality(bullet)}</span>
                            </div>
                            <p>{bullet.text}</p>
                          </div>
                        </label>
                        <span className="order-controls">
                          <button
                            type="button"
                            aria-label="上移实现点"
                            disabled={bulletIndex === 0}
                            onClick={() => moveBullet(bullet.id, -1)}
                          ><ChevronUp size={13} /></button>
                          <button
                            type="button"
                            aria-label="下移实现点"
                            disabled={bulletIndex === orderedBullets.length - 1}
                            onClick={() => moveBullet(bullet.id, 1)}
                          ><ChevronDown size={13} /></button>
                        </span>
                      </div>
                    ))}
                  </div>
                );
              })}
            </div>

            <details className="excluded-block">
              <summary>查看未入选的实现点</summary>
              <div className="excluded-list">
                {flattenBullets(state.resume)
                  .filter((bullet) => !variant.bulletIds.includes(bullet.id))
                  .map((bullet) => {
                    const project = state.resume.projects.find((item) => item.id === bullet.projectId);
                    return (
                      <label key={bullet.id} className="excluded-row">
                        <input type="checkbox" checked={false} onChange={() => toggleBullet(bullet.id)} />
                        <span><strong>{bullet.title}</strong> · {project?.name}</span>
                        <Tag>{bullet.evidence === 'conflict' ? '有冲突' : bullet.evidence === 'verified' ? '已验证' : '待补强'}</Tag>
                      </label>
                    );
                  })}
              </div>
            </details>
          </section>

          <section className="panel">
            <SectionHead
              index="D"
              title={`专业技能 · ${selectedSkills.length}/${state.resume.skills.length} 组`}
              aside={<span className="section-aside">勾选的技能组会进入导出 PDF 的技能板块</span>}
            />
            <div className="compose-skills">
              {selectedSkills.map((skill) => (
                <label key={skill.id} className="compose-skill-card">
                  <input type="checkbox" checked onChange={() => toggleSkill(skill.id)} />
                  <div>
                    <strong>{skill.title}</strong>
                    <p>{skill.text}</p>
                    <div className="asset-tags">{skill.tags.map((tag) => <Tag key={tag}>{tag}</Tag>)}</div>
                  </div>
                </label>
              ))}
              {!selectedSkills.length && (
                <p className="muted">当前版本没有勾选任何技能组，导出的 PDF 将不包含专业技能板块。</p>
              )}
            </div>
            {excludedSkills.length > 0 && (
              <details className="excluded-block">
                <summary>查看未入选的技能组</summary>
                <div className="excluded-list">
                  {excludedSkills.map((skill) => (
                    <label key={skill.id} className="excluded-row">
                      <input type="checkbox" checked={false} onChange={() => toggleSkill(skill.id)} />
                      <span><strong>{skill.title}</strong> · {skill.tags.slice(0, 4).join(' / ')}</span>
                    </label>
                  ))}
                </div>
              </details>
            )}
          </section>
        </>
      )}
    </div>
  );
}

