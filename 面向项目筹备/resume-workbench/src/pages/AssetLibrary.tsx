import { useMemo, useState } from 'react';
import { Filter, LibraryBig, ShieldCheck } from 'lucide-react';
import type { EvidenceStatus, IndustryId } from '../types';
import { industryPresets } from '../data/seed';
import { bulletQuality } from '../lib/analysis';
import { useStore } from '../lib/store';
import { flattenBullets } from '../lib/utils';
import { Button, EvidenceBadge, PageHead, QualityBar, SectionHead, Tag, cn } from '../components/ui';

const EVIDENCE_LABEL: Record<EvidenceStatus, string> = {
  verified: '证据完整',
  partial: '待补强',
  unverified: '未验证',
  conflict: '口径冲突',
};

export function AssetLibrary() {
  const { state, updateResume, setComposer, setPage, showToast } = useStore();
  const [industry, setIndustry] = useState<IndustryId | 'all'>('all');
  const [evidence, setEvidence] = useState<EvidenceStatus | 'all'>('all');
  const [query, setQuery] = useState('');

  const bullets = flattenBullets(state.resume);
  const pool = state.composer.selectedProjectIds;
  const pooled = state.resume.projects.filter((project) => pool.includes(project.id));

  const usage = useMemo(() => {
    const map = new Map<string, number>();
    for (const variant of state.variants) {
      for (const id of variant.bulletIds) map.set(id, (map.get(id) ?? 0) + 1);
    }
    return map;
  }, [state.variants]);

  const filteredProjects = useMemo(() => {
    return state.resume.projects
      .map((project) => ({
        project,
        bullets: project.bullets.filter((bullet) => {
          if (industry !== 'all' && !bullet.industries.includes(industry)) return false;
          if (evidence !== 'all' && bullet.evidence !== evidence) return false;
          if (query.trim() && !`${bullet.title} ${bullet.text} ${bullet.tags.join(' ')} ${project.name}`.toLowerCase().includes(query.trim().toLowerCase())) return false;
          return true;
        }),
      }))
      // 有匹配实现点的项目照常展示；实现点全被筛掉或空项目只在未启用筛选时可见，避免被过滤吞掉。
      .filter((entry) => entry.bullets.length > 0 || (industry === 'all' && evidence === 'all' && !query.trim()));
  }, [state.resume.projects, industry, evidence, query]);

  const stats = {
    projects: state.resume.projects.length,
    pooledProjects: pooled.length,
    bullets: bullets.length,
    pooledBullets: bullets.filter((bullet) => pool.includes(bullet.projectId)).length,
    verified: bullets.filter((bullet) => bullet.evidence === 'verified').length,
    risk: bullets.filter((bullet) => bullet.evidence === 'conflict' || bullet.evidence === 'unverified').length,
    skills: state.resume.skills.length,
  };

  const togglePool = (projectId: string) => {
    setComposer({
      ...state.composer,
      selectedProjectIds: pool.includes(projectId)
        ? pool.filter((id) => id !== projectId)
        : [...pool, projectId],
    });
  };

  const selectAll = () => {
    setComposer({ ...state.composer, selectedProjectIds: state.resume.projects.map((project) => project.id) });
    showToast(`已把 ${state.resume.projects.length} 个项目全部加入候选池`);
  };

  const clearPool = () => {
    setComposer({ ...state.composer, selectedProjectIds: [] });
    showToast('已清空候选池，组合时将使用全部项目', 'info');
  };

  return (
    <div className="page">
      <PageHead
        eyebrow="06 / ASSET LIBRARY · 素材库"
        title="项目仓库：先拆成零件，再按行业组装"
        description="勾选项目加入候选池，组合生成只从候选池里挑选项目与实现点；行业标签与技术标签随时可调，不改动原始事实源。"
        actions={
          <Button variant="secondary" icon={<LibraryBig size={15} />} onClick={() => setPage('composer')}>
            去组合生成 ({stats.pooledProjects})
          </Button>
        }
      />

      <div className="stat-strip">
        <div><strong>{stats.projects}</strong><span>项目总数</span></div>
        <div><strong className="text-green">{stats.pooledProjects}</strong><span>候选池项目</span></div>
        <div><strong>{stats.bullets}</strong><span>实现点</span></div>
        <div><strong>{stats.pooledBullets}</strong><span>候选池实现点</span></div>
        <div><strong className="text-red">{stats.risk}</strong><span>未验证 / 冲突</span></div>
        <div><strong>{stats.skills}</strong><span>技能组</span></div>
        <div><strong className="text-green">{stats.verified}</strong><span>证据完整</span></div>
      </div>

      {pooled.length > 0 && (
        <div className="banner banner-info">
          <LibraryBig size={16} />
          <span>
            候选池已有 {stats.pooledProjects} 个项目 / {stats.pooledBullets} 条实现点，组合生成只会从中挑选。
          </span>
        </div>
      )}

      <section className="panel">
        <SectionHead
          index="A"
          title="筛选素材"
          aside={
            <span className="section-aside">
              <Filter size={12} /> 过滤只影响展示；勾选项目才决定候选池
            </span>
          }
        />
        <div className="filter-row wide">
          <label className="search-field">
            <LibraryBig size={14} />
            <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="搜索技术、指标或项目名" />
          </label>
          <div className="chip-group">
            <button className={cn('chip', industry === 'all' && 'active')} onClick={() => setIndustry('all')}>全部行业</button>
            {industryPresets.map((preset) => (
              <button key={preset.id} className={cn('chip', industry === preset.id && 'active')} onClick={() => setIndustry(preset.id)}>
                {preset.short}
              </button>
            ))}
          </div>
          <select value={evidence} onChange={(event) => setEvidence(event.target.value as EvidenceStatus | 'all')}>
            <option value="all">全部证据状态</option>
            {(['verified', 'partial', 'unverified', 'conflict'] as EvidenceStatus[]).map((status) => (
              <option key={status} value={status}>{EVIDENCE_LABEL[status]}</option>
            ))}
          </select>
        </div>
      </section>

      <div className="asset-stack">
        {filteredProjects.map(({ project, bullets: projectBullets }) => {
          const inPool = pool.includes(project.id);
          return (
            <section key={project.id} className={cn('panel asset-project', inPool && 'is-pooled')}>
              <div className="asset-project-head">
                <label className="pool-toggle">
                  <input
                    type="checkbox"
                    checked={inPool}
                    onChange={() => togglePool(project.id)}
                  />
                  <div>
                    <div className="eyebrow">{project.org || '未填写公司'} · {project.period}</div>
                    <h2>{project.name}</h2>
                    <p>{project.context}</p>
                  </div>
                </label>
                <div className="asset-industries">
                  {industryPresets.map((preset) => (
                    <button
                      key={preset.id}
                      className={cn('chip small', project.industries.includes(preset.id) && 'active')}
                      onClick={() => toggleProjectIndustry(project.id, preset.id)}
                      title="切换项目行业标签"
                    >
                      {preset.short}
                    </button>
                  ))}
                </div>
              </div>

              <div className="asset-bullet-grid">
                {projectBullets.map((bullet) => (
                  <article key={bullet.id} className={cn('asset-bullet', !bullet.active && 'inactive', inPool && 'is-pooled')}>
                    <div className="asset-bullet-top">
                      <strong>{bullet.title}</strong>
                      <EvidenceBadge status={bullet.evidence} />
                    </div>
 <p>{bullet.text}</p>
                    <div className="asset-tags">{bullet.tags.map((tag) => <Tag key={tag}>{tag}</Tag>)}</div>
                    <div className="asset-bullet-foot">
                      <span className="quality-wrap"><QualityBar value={bulletQuality(bullet)} /><small className="mono">{bulletQuality(bullet)}</small></span>
                      <span className="mono">{bullet.metric || '无指标'}</span>
                      <span className="usage">被 {usage.get(bullet.id) ?? 0} 个版本引用</span>
                    </div>
                    {bullet.evidenceNote && (
                      <div className={cn('evidence-note', bullet.evidence === 'conflict' && 'is-conflict')}>
                        <ShieldCheck size={13} />
                        <span>{bullet.evidenceNote}</span>
                      </div>
                    )}
                  </article>
                ))}
                {!projectBullets.length && (
                  <div className="asset-empty-project">该项目在当前筛选下没有可见实现点。</div>
                )}
              </div>
            </section>
          );
        })}
      </div>

      {!filteredProjects.length && (
        <div className="panel">
          <p className="muted">没有符合条件的素材。放宽筛选，或到简历工坊补充实现点。</p>
          <Button variant="secondary" size="sm" onClick={() => { setIndustry('all'); setEvidence('all'); setQuery(''); showToast('已清空筛选'); }}>
            清空筛选
          </Button>
        </div>
      )}

      <section className="panel">
        <SectionHead
          index="B"
          title="技能组预览"
          aside={
            <span className="section-aside">
              技能组的挑选在「组合生成」页进行 <button className="text-link" onClick={() => setPage('composer')}>前往 →</button>
            </span>
          }
        />
        <div className="skill-rail">
          {state.resume.skills.map((skill) => (
            <div key={skill.id} className="skill-card">
              <strong>{skill.title}</strong>
              <p>{skill.text}</p>
              <div className="skill-tags">{skill.tags.map((tag) => <Tag key={tag}>{tag}</Tag>)}</div>
            </div>
          ))}
        </div>
      </section>

      <div className="pool-actions">
        <span className="mono">候选池 {stats.pooledProjects}/{stats.projects}</span>
        <Button size="sm" variant="ghost" onClick={clearPool} disabled={!pool.length}>清空候选池</Button>
        <Button size="sm" variant="secondary" onClick={selectAll}>全部入选</Button>
        <Button size="sm" icon={<LibraryBig size={13} />} onClick={() => setPage('composer')} disabled={!pool.length}>
          用候选池生成组合
        </Button>
      </div>
    </div>
  );

  function toggleProjectIndustry(projectId: string, preset: IndustryId) {
    updateResume((current) => ({
      ...current,
      projects: current.projects.map((project) => {
        if (project.id !== projectId) return project;
        const has = project.industries.includes(preset);
        return {
          ...project,
          industries: has ? project.industries.filter((item) => item !== preset) : [...project.industries, preset],
        };
      }),
    }));
  }
}
