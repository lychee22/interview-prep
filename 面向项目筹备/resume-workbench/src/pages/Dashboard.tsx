import {
  ArrowRight,
  ArrowUpRight,
  BookOpenCheck,
  Check,
  CircleAlert,
  Clock3,
  FileText,
  ScanSearch,
  ShieldAlert,
  Sparkles,
  Target,
} from 'lucide-react';
import type { CSSProperties } from 'react';
import { industryPresets } from '../data/seed';
import { getPipeline, bulletQuality } from '../lib/analysis';
import { useStore } from '../lib/store';
import { cnDate, flattenBullets, industryLabel } from '../lib/utils';
import { Button, PageHead, ScoreRing, SectionHead, Tag, cn } from '../components/ui';

export function Dashboard() {
  const { state, setPage, setComposer } = useStore();
  const pipeline = getPipeline(state);
  const bullets = flattenBullets(state.resume).filter((bullet) => bullet.active);
  const conflicts = bullets.filter((bullet) => bullet.evidence === 'conflict').length;
  const partials = bullets.filter((bullet) => bullet.evidence === 'partial').length;
  const avgQuality = Math.round(bullets.reduce((sum, bullet) => sum + bulletQuality(bullet), 0) / Math.max(1, bullets.length));
  const health = state.review?.score ?? 0;
  const latestTarget = state.targets[0];
  const latestVariant = state.variants[0];
  const nextStage = pipeline.find((stage) => stage.state !== 'done') ?? pipeline[pipeline.length - 1];
  const issues = state.review?.issues.slice(0, 3) ?? [];

  return (
    <div className="page dashboard-page">
      <PageHead
        eyebrow="01 / COMMAND CENTER · 指挥台"
        title="把每一次修改，变成一次更准确的表达。"
        description="简历、考点、项目素材和行业版本共用一套事实源。上游一改，下游自动失效，避免旧口径流入投递版本。"
        actions={
          <Button variant="secondary" icon={<Sparkles size={16} />} onClick={() => setPage('resume')}>
            开始修订
          </Button>
        }
      />

      <section className="hero-grid">
        <div className="hero-panel">
          <div className="hero-topline">
            <span>当前工作版本</span>
            <span className="mono">V2026.11.02</span>
          </div>
          <div className="hero-title">
            <span>面向</span>
            <strong>{latestTarget ? industryLabel(latestTarget.industry) : '通用前端'}</strong>
            <span>的求职台账</span>
          </div>
          <p>
            {latestTarget
              ? `最近对齐：${latestTarget.company} / ${latestTarget.role}，匹配度 ${latestTarget.score}%。`
              : '尚未建立目标岗位，先粘贴一份 JD 建立基线。'}
          </p>
          <div className="hero-actions">
            <Button variant="primary" icon={<ArrowRight size={16} />} onClick={() => setPage(nextStage.page)}>
              {nextStage.state === 'attention' ? '处理风险项' : nextStage.id === 7 ? '导出当前版本' : `继续：${nextStage.label}`}
            </Button>
            <button className="text-link" onClick={() => setPage('composer')}>
              看行业组合 <ArrowUpRight size={14} />
            </button>
          </div>
          <div className="hero-stamp">
            <span>NEXT REVIEW</span>
            <strong>先事实，后表达</strong>
          </div>
        </div>

        <div className="score-panel">
          <div className="score-panel-head">
            <div>
              <span className="eyebrow">RESUME HEALTH</span>
              <h2>简历健康度</h2>
            </div>
            <span className="score-mode">{state.review?.mode === 'ai' ? 'AI 审校' : '规则体检'}</span>
          </div>
          <div className="score-panel-main">
            <ScoreRing score={health} size={132} />
            <div className="score-copy">
              <strong>{health >= 85 ? '可以投递' : health >= 70 ? '修改后可投' : '先补事实'}</strong>
              <p>{state.review?.summary ?? '尚未进行体检。'}</p>
              <span className="mono">LAST · {cnDate(state.review?.at)}</span>
            </div>
          </div>
          <div className="score-metrics">
            <div><strong>{bullets.length}</strong><span>有效 bullet</span></div>
            <div><strong>{avgQuality}</strong><span>平均质量分</span></div>
            <div><strong className={conflicts ? 'text-red' : ''}>{conflicts}</strong><span>口径冲突</span></div>
            <div><strong>{partials}</strong><span>待补证据</span></div>
          </div>
        </div>
      </section>

      <section className="pipeline-section">
        <SectionHead
          index="A"
          title="投递生产流水线"
          aside={<span className="section-aside">7 个关卡，任一上游变化都会触发下游失效</span>}
        />
        <div className="pipeline-board">
          {pipeline.map((stage) => (
            <button key={stage.key} className={cn('pipeline-card', `stage-${stage.state}`)} onClick={() => setPage(stage.page)}>
              <div className="pipeline-card-top">
                <span className={cn('pipeline-index', stage.state === 'done' && 'is-done')}>
                  {stage.state === 'done' ? <Check size={14} /> : String(stage.id).padStart(2, '0')}
                </span>
                <span className="pipeline-state">
                  {stage.state === 'done' ? '完成' : stage.state === 'attention' ? '需处理' : '待开始'}
                </span>
              </div>
              <strong>{stage.label}</strong>
              <p>{stage.detail}</p>
            </button>
          ))}
        </div>
      </section>

      <div className="dashboard-columns">
        <section className="panel issue-panel">
          <SectionHead
            index="B"
            title="需要你处理"
            aside={
              <button className="text-link" onClick={() => setPage('resume')}>
                全部风险 <ArrowRight size={14} />
              </button>
            }
          />
          <div className="issue-list">
            {issues.map((issue) => (
              <button className="issue-row" key={issue.id} onClick={() => setPage('resume')}>
                <span className={cn('issue-icon', `severity-${issue.severity}`)}>
                  {issue.severity === 'high' ? <ShieldAlert size={17} /> : <CircleAlert size={17} />}
                </span>
                <span className="issue-copy">
                  <strong>{issue.title}</strong>
                  <small>{issue.detail}</small>
                </span>
                <ArrowUpRight size={15} className="issue-arrow" />
              </button>
            ))}
            {!issues.length && <div className="clean-state"><Check size={18} /> 当前没有未处理风险</div>}
          </div>
        </section>

        <section className="panel target-panel">
          <SectionHead
            index="C"
            title="最近一次 JD 对齐"
            aside={
              <button className="text-link" onClick={() => setPage('jd')}>
                新建分析 <ArrowRight size={14} />
              </button>
            }
          />
          {latestTarget ? (
            <>
              <div className="target-head">
                <div>
                  <span className="tagline">{latestTarget.company}</span>
                  <h3>{latestTarget.role}</h3>
                </div>
                <div className="target-score">
                  <strong>{latestTarget.score}</strong><span>%</span>
                </div>
              </div>
              <div className="requirement-mini-list">
                {latestTarget.requirements.slice(0, 5).map((requirement) => (
                  <div key={requirement.id} className="requirement-mini">
                    <span className={cn('req-dot', requirement.matched ? 'hit' : 'miss')} />
                    <span>{requirement.label}</span>
                    <small>{requirement.matched ? '有证据' : '缺口'}</small>
                  </div>
                ))}
              </div>
              <div className="target-foot">
                <span><Clock3 size={13} /> {cnDate(latestTarget.at)}</span>
                <span>{latestTarget.mode === 'ai' ? 'AI 分析' : '规则分析'}</span>
              </div>
            </>
          ) : (
            <p className="muted">尚未分析 JD。</p>
          )}
        </section>
      </div>

      <section className="industry-section">
        <SectionHead
          index="D"
          title="按行业快速开一版"
          aside={<span className="section-aside">选择行业后，系统会按行业标签、关键词与证据强度重排项目组合</span>}
        />
        <div className="industry-grid">
          {industryPresets.map((preset, index) => (
            <button
              key={preset.id}
              className={cn('industry-card', state.composer.industry === preset.id && 'active')}
              onClick={() => {
                setComposer({ ...state.composer, industry: preset.id });
                setPage('composer');
              }}
              style={{ '--industry-accent': preset.accent } as CSSProperties}
            >
              <div className="industry-card-top">
                <span className="mono">0{index + 1}</span>
                <ArrowUpRight size={16} />
              </div>
              <h3>{preset.short}</h3>
              <p>{preset.description}</p>
              <div className="industry-keywords">
                {preset.keywords.slice(0, 4).map((keyword) => <Tag key={keyword}>{keyword}</Tag>)}
              </div>
            </button>
          ))}
        </div>
      </section>

      <section className="panel recent-panel">
        <SectionHead index="E" title="最近产物" aside={<span className="section-aside">所有版本只在本机浏览器保存</span>} />
        <div className="recent-grid">
          <button className="recent-item" onClick={() => setPage('resume')}>
            <FileText size={18} />
            <div>
              <strong>{state.versions[0]?.label ?? '基准事实版'}</strong>
              <span>{state.versions.length} 个版本快照 · {cnDate(state.versions[0]?.createdAt)}</span>
            </div>
            <ArrowRight size={15} />
          </button>
          <button className="recent-item" onClick={() => setPage('interview')}>
            <BookOpenCheck size={18} />
            <div>
              <strong>{state.cards.length} 张面试考点卡</strong>
              <span>最近同步 · {cnDate(state.cardsGeneratedAt)}</span>
            </div>
            <ArrowRight size={15} />
          </button>
          <button className="recent-item" onClick={() => setPage('export')}>
            <Target size={18} />
            <div>
              <strong>{latestVariant?.name ?? '尚未生成行业版本'}</strong>
              <span>{latestVariant ? `组合评分 ${latestVariant.score} · ${cnDate(latestVariant.createdAt)}` : '去组合生成创建'}</span>
            </div>
            <ArrowRight size={15} />
          </button>
          <button className="recent-item" onClick={() => setPage('jd')}>
            <ScanSearch size={18} />
            <div>
              <strong>{state.targets.length} 个目标岗位</strong>
              <span>最近分析 · {cnDate(state.targets[0]?.at)}</span>
            </div>
            <ArrowRight size={15} />
          </button>
        </div>
      </section>
    </div>
  );
}

