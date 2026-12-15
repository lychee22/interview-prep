import { useEffect, useMemo, useState } from 'react';
import { ArrowRight, Loader2, ScanSearch, Sparkles, Target, Wand2 } from 'lucide-react';
import type { IndustryId, JDTarget, Requirement } from '../types';
import { industryPresets, sampleJD } from '../data/seed';
import { makeTarget } from '../lib/analysis';
import { aiAnalyzeJD } from '../lib/ai';
import { useStore } from '../lib/store';
import { cnDate, industryLabel, nowIso } from '../lib/utils';
import { Button, PageHead, ScoreRing, SectionHead, Tag, cn } from '../components/ui';

const CATEGORY_LABEL: Record<Requirement['category'], string> = {
  tech: '技术栈',
  domain: '行业经验',
  experience: '年限',
  ai: 'AI 能力',
  soft: '软技能',
};

export function JDAnalysis() {
  const { state, setComposer, addTarget, showToast, setPage } = useStore();
  const [target, setTarget] = useState<JDTarget>(() =>
    state.targets[0] ?? makeTarget('', '尚未分析目标岗位', '前端开发工程师', 'general', state.resume),
  );
  const latest = state.targets[0] ?? null;

  useEffect(() => {
    if (latest && latest.id !== target.id) setTarget(latest);
  }, [latest?.id]);
  const stale = Boolean(latest && new Date(latest.sourceAt).getTime() < new Date(state.resume.updatedAt).getTime());
  const aiReady = Boolean(state.settings.apiKey.trim());
  const [loading, setLoading] = useState<'local' | 'ai' | null>(null);

  const activeTarget = useMemo(() => target, [target]);
  const worthScore = activeTarget.score;

  const analyze = async (mode: 'local' | 'ai') => {
    if (!state.composer.jd.trim()) {
      showToast('请先粘贴目标 JD', 'error');
      return;
    }
    if (mode === 'local') {
      const result = makeTarget(
        state.composer.jd,
        state.composer.company,
        state.composer.role,
        state.composer.industry,
        state.resume,
        'local',
      );
      setTarget(result);
      addTarget(result);
      showToast('已完成本地关键词对齐；建议再用 AI 做语义级分析', 'info');
      return;
    }

    setLoading('ai');
    try {
      const aiResult = await aiAnalyzeJD(
        state.settings,
        state.composer.jd,
        state.resume,
        state.composer.company,
        state.composer.role,
        industryLabel(state.composer.industry),
      );
      const merged = makeTarget(
        state.composer.jd,
        state.composer.company,
        state.composer.role,
        state.composer.industry,
        state.resume,
        'ai',
        {
          ...aiResult,
          requirements: (aiResult.requirements ?? []).map((item) => ({ ...item, id: item.id ?? `req-${Math.random().toString(36).slice(2, 8)}` })),
          gaps: aiResult.gaps ?? [],
          score: Math.round(Number(aiResult.score) || 0),
          at: nowIso(),
          sourceAt: state.resume.updatedAt,
        },
      );
      setTarget(merged);
      addTarget(merged);
      showToast('AI 已完成证据级 JD 对齐');
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'AI 分析失败', 'error');
    } finally {
      setLoading(null);
    }
  };

  const patchComposer = (patch: Partial<typeof state.composer>) => setComposer({ ...state.composer, ...patch });

  return (
    <div className="page">
      <PageHead
        eyebrow="03 / JD ALIGNMENT · 岗位对齐"
        title="把招聘要求翻译成你的证据清单"
        description="不是看关键词命中率，而是逐条判断：岗位要什么、你哪段经历能证明、还缺什么。"
        actions={
          <Button
            variant="secondary"
            icon={<ArrowRight size={15} />}
            onClick={() => setPage('composer')}
          >
            带着结果去组合
          </Button>
        }
      />

      {stale && (
        <div className="banner banner-warn">
          <Target size={16} />
          <span>简历在上次 JD 分析后又改过，当前结论可能已过期。建议重新对齐。</span>
        </div>
      )}

      <div className="jd-grid">
        <section className="panel">
          <SectionHead
            index="A"
            title="目标岗位"
            aside={<Button variant="ghost" size="sm" icon={<Wand2 size={14} />} onClick={() => { patchComposer({ jd: sampleJD, company: '金融科技公司 · 示例目标', role: '高级前端开发工程师', industry: 'finance' }); }}>填入示例</Button>}
          />
          <div className="field-grid">
            <label className="field"><span>公司</span><input value={state.composer.company} onChange={(event) => patchComposer({ company: event.target.value })} placeholder="如 OCBC / 招银网络" /></label>
            <label className="field"><span>岗位</span><input value={state.composer.role} onChange={(event) => patchComposer({ role: event.target.value })} /></label>
          </div>
          <label className="field">
            <span>行业方向</span>
            <select value={state.composer.industry} onChange={(event) => patchComposer({ industry: event.target.value as IndustryId })}>
              {industryPresets.map((preset) => <option key={preset.id} value={preset.id}>{preset.label}</option>)}
            </select>
          </label>
          <label className="field">
            <span>JD 原文</span>
            <textarea
              rows={14}
              value={state.composer.jd}
              onChange={(event) => patchComposer({ jd: event.target.value })}
              placeholder="把 BOSS / 猎聘 / 公司官网的岗位描述整段粘贴进来，包含职责与要求。"
            />
          </label>
          <div className="form-actions split">
            <Button variant="secondary" icon={loading === 'local' ? <Loader2 size={14} className="spin" /> : <ScanSearch size={14} />} onClick={() => analyze('local')} disabled={Boolean(loading)}>
              本地关键词对齐
            </Button>
            <Button icon={loading === 'ai' ? <Loader2 size={14} className="spin" /> : <Sparkles size={14} />} onClick={() => analyze('ai')} disabled={Boolean(loading) || !aiReady}>
              {aiReady ? 'AI 证据级分析' : 'AI 未配置'}
            </Button>
          </div>
          {!aiReady && <p className="hint-line">未配置 API Key 时使用本地规则，只做关键词与证据状态匹配，语义深度有限。</p>}
        </section>

        <section className="panel result-panel">
          <SectionHead index="B" title="对齐结果" aside={<Tag tone={activeTarget.mode === 'ai' ? 'green' : 'muted'}>{activeTarget.mode === 'ai' ? 'AI 分析' : '规则分析'}</Tag>} />
          <div className="jd-score-row">
            <ScoreRing score={worthScore} size={128} label="匹配度" />
            <div className="jd-score-copy">
              <h3>{activeTarget.company}</h3>
              <p>{activeTarget.role} · {industryLabel(activeTarget.industry)}</p>
              <span className="mono">ANALYZED · {cnDate(activeTarget.at)}</span>
              <div className="jd-score-bar"><span style={{ width: `${worthScore}%` }} /></div>
            </div>
          </div>

          <div className="req-table">
            {activeTarget.requirements.map((requirement) => (
              <div key={requirement.id} className={cn('req-row', requirement.matched ? 'hit' : 'miss')}>
                <div className="req-status">{requirement.matched ? '✓' : '×'}</div>
                <div className="req-main">
                  <div className="req-title-line">
                    <strong>{requirement.label}</strong>
                    <span className="req-cat">{CATEGORY_LABEL[requirement.category]}</span>
                    <span className="req-weight mono">W{requirement.weight}</span>
                  </div>
                  <p>{requirement.evidence}</p>
                </div>
              </div>
            ))}
          </div>

          {activeTarget.gaps.length > 0 && (
            <div className="gap-box">
              <strong>需要补齐的缺口</strong>
              <ul>{activeTarget.gaps.map((gap) => <li key={gap}>{gap}</li>)}</ul>
            </div>
          )}
        </section>
      </div>

      <section className="panel">
        <SectionHead index="C" title="历史分析" aside={<span className="section-aside">最多保留 20 次，最近一次用于流水线状态</span>} />
        <div className="history-list">
          {state.targets.map((item) => (
            <button key={item.id} className={cn('history-row', item.id === activeTarget.id && 'active')} onClick={() => setTarget(item)}>
              <span className="history-score mono">{item.score}</span>
              <div>
                <strong>{item.company} · {item.role}</strong>
                <span>{industryLabel(item.industry)} · {cnDate(item.at)} · {item.mode === 'ai' ? 'AI' : '规则'}</span>
              </div>
              <ArrowRight size={14} />
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
