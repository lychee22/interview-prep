import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FileSearch,
  Loader2,
  RefreshCw,
  ScrollText,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type { DeliveryStage, EffectGrade, EvidenceRecap } from '../types';
import { localGenerateRecap } from '../lib/analysis';
import { aiGenerateRecap } from '../lib/ai';
import { useStore } from '../lib/store';
import { cnDate } from '../lib/utils';
import { Button, EmptyState, Modal, PageHead, SectionHead, Tag, cn } from '../components/ui';

const DELIVERY_LABEL: Record<DeliveryStage, string> = {
  production: '生产落地',
  pilot: '内部试点',
  prototype: '原型 / 技术验证',
  planned: '计划 / 估算',
};

const EFFECT_LABEL: Record<EffectGrade, string> = {
  measured: '实测结果',
  staged: '阶段结果',
  'verified-tech': '技术验证',
  estimated: '估算收益',
};

const SECTION_INDEX: Record<string, string> = {
  problem: '壹',
  decision: '贰',
  actions: '叁',
  delivery: '肆',
  scope: '伍',
  effect: '陆',
  boundary: '柒',
  missing: '捌',
  followup: '玖',
};

export function EvidenceRecapPage() {
  const { state, addRecap, setRecaps, updateRecap, removeRecap, showToast, setPage } = useStore();
  const [selectedId, setSelectedId] = useState<string | null>(state.recaps[0]?.id ?? null);
  const [generating, setGenerating] = useState(false);
  const [pickOpen, setPickOpen] = useState(false);
  const [pickTarget, setPickTarget] = useState<'local' | 'ai'>('local');

  const stale = Boolean(
    state.recapsSourceAt &&
      new Date(state.recapsSourceAt).getTime() < new Date(state.resume.updatedAt).getTime(),
  );
  const aiReady = Boolean(state.settings.apiKey.trim());

  const projectName = (projectId: string) =>
    state.resume.projects.find((project) => project.id === projectId)?.name ?? '未知项目';

  const selected = state.recaps.find((recap) => recap.id === selectedId) ?? state.recaps[0] ?? null;

  const missingProjects = useMemo(
    () => state.resume.projects.filter((project) => !state.recaps.some((recap) => recap.projectId === project.id)),
    [state.resume.projects, state.recaps],
  );

  const generate = async (mode: 'local' | 'ai', projectId?: string) => {
    const target = projectId ?? missingProjects[0]?.id;
    if (!target) {
      showToast('所有项目都已有证据链，可在下方重新生成', 'info');
      setPickOpen(false);
      return;
    }
    if (mode === 'local') {
      const recap = localGenerateRecap(state.resume, target);
      if (!recap) {
        showToast('未找到该项目', 'error');
        return;
      }
      addRecap(recap);
      setSelectedId(recap.id);
      setPickOpen(false);
      showToast(`已生成「${projectName(target)}」的证据链`);
      return;
    }
    setGenerating(true);
    try {
      const recap = await aiGenerateRecap(state.settings, state.resume, target);
      addRecap(recap);
      setSelectedId(recap.id);
      setPickOpen(false);
      showToast(`AI 已生成「${projectName(target)}」的证据链`);
    } catch (error) {
      showToast(error instanceof Error ? error.message : '生成失败', 'error');
    } finally {
      setGenerating(false);
    }
  };

  const regenerateAll = () => {
    const next = state.resume.projects.flatMap((project) => {
      const recap = localGenerateRecap(state.resume, project.id);
      return recap ? [recap] : [];
    });
    setRecaps(next);
    setSelectedId(next[0]?.id ?? null);
    showToast(`已按 ${next.length} 个项目重建证据链`);
  };

  return (
    <div className="page">
      <PageHead
        eyebrow="05 / EVIDENCE RECAP · 证据复盘"
        title="九段证据链：把项目经历还原成可核验的证据"
        description="按问题 → 决策 → 动作 → 交付 → 范围 → 效果 → 边界 → 缺口 → 追问的固定顺序复盘。交付阶段与效果证据显式分级，个人动作与团队 / AI 动作分开。"
        actions={
          <>
            <Button variant="secondary" icon={<RefreshCw size={15} />} onClick={regenerateAll}>
              重建全部
            </Button>
            <Button
              icon={generating ? <Loader2 size={15} className="spin" /> : <Sparkles size={15} />}
              onClick={() => {
                setPickTarget('ai');
                setPickOpen(true);
              }}
              disabled={generating || !aiReady}
            >
              {aiReady ? 'AI 深度复盘' : 'AI 未配置'}
            </Button>
          </>
        }
      />

      {stale && (
        <div className="banner banner-warn">
          <AlertTriangle size={16} />
          <span>简历在 {cnDate(state.recapsSourceAt)} 之后有修改，证据链已过期，请重新生成。</span>
        </div>
      )}

      <div className="stat-strip">
        <div><strong>{state.recaps.length}</strong><span>证据链</span></div>
        <div><strong className="text-green">{state.recaps.filter((recap) => recap.deliveryStage === 'production').length}</strong><span>生产落地</span></div>
        <div><strong>{state.recaps.filter((recap) => recap.deliveryStage === 'pilot' || recap.deliveryStage === 'prototype').length}</strong><span>试点 / 原型</span></div>
        <div><strong className="text-red">{state.recaps.filter((recap) => recap.effectGrade === 'estimated').length}</strong><span>效果仅为估算</span></div>
      </div>

      <div className="interview-grid">
        <section className="panel card-list-panel">
          <SectionHead
            index="A"
            title="证据链清单"
            aside={
              <button className="text-link" onClick={() => { setPickTarget('local'); setPickOpen(true); }}>
                + 为项目生成
              </button>
            }
          />
          {state.recaps.length ? (
            <div className="card-list">
              {state.recaps.map((recap) => (
                <button
                  key={recap.id}
                  className={cn('card-row', selected?.id === recap.id && 'active')}
                  onClick={() => setSelectedId(recap.id)}
                >
                  <div className="card-row-top">
                    <span className="mono card-project">{projectName(recap.projectId)}</span>
                    <Tag tone={recap.mode === 'ai' ? 'blue' : 'muted'}>{recap.mode === 'ai' ? 'AI' : '规则'}</Tag>
                  </div>
                  <strong>{recap.title}</strong>
                  <div className="card-row-foot">
                    <span>{DELIVERY_LABEL[recap.deliveryStage]}</span>
                    <span>{EFFECT_LABEL[recap.effectGrade]}</span>
                  </div>
                </button>
              ))}
            </div>
          ) : (
            <EmptyState
              title="还没有证据链"
              description="为项目生成九段证据链，复盘交付状态、效果分级与个人边界。"
              action={
                <Button size="sm" variant="secondary" onClick={() => { setPickTarget('local'); setPickOpen(true); }}>
                  为项目生成
                </Button>
              }
            />
          )}
        </section>

        <section className="panel card-detail-panel">
          {selected ? (
            <div className="recap-detail">
              <div className="detail-head">
                <div>
                  <span className="eyebrow">{projectName(selected.projectId)} · EVIDENCE CHAIN</span>
                  <h2>{selected.title}</h2>
                </div>
                <div className="recap-head-tags">
                  <Tag tone={selected.deliveryStage === 'production' ? 'green' : 'gold'}>
                    {DELIVERY_LABEL[selected.deliveryStage]}
                  </Tag>
                  <Tag tone={selected.effectGrade === 'measured' ? 'green' : selected.effectGrade === 'estimated' ? 'red' : 'gold'}>
                    {EFFECT_LABEL[selected.effectGrade]}
                  </Tag>
                </div>
              </div>

              <div className="recap-stages">
                {selected.sections.map((section) => (
                  <div key={`${selected.id}-${section.key}`} className="recap-stage">
                    <div className="recap-stage-head">
                      <span className="recap-stage-index">{SECTION_INDEX[section.key] ?? '·'}</span>
                      <strong>{section.title}</strong>
                    </div>
                    <p>{section.text}</p>
                  </div>
                ))}
              </div>

              <div className="detail-foot">
                <div className="detail-foot-left">
                  <span className="mono">
                    {selected.mode === 'ai' ? 'AI' : '规则'} · {cnDate(selected.createdAt)}
                  </span>
                  <Button
                    variant="ghost"
                    size="sm"
                    icon={<Trash2 size={13} />}
                    onClick={() => {
                      removeRecap(selected.id);
                      showToast('已删除该证据链', 'info');
                    }}
                  >
                    删除
                  </Button>
                </div>
                <Button variant="ghost" size="sm" onClick={() => setPage('library')}>
                  下一关：项目素材
                </Button>
              </div>
            </div>
          ) : (
            <EmptyState title="选择一条证据链" description="左侧选择后，这里展示九段内容：问题、决策、动作、交付、范围、效果、边界、缺口、追问。" />
          )}
        </section>
      </div>

      <Modal
        open={pickOpen}
        onClose={() => setPickOpen(false)}
        title="为项目生成证据链"
        description="选择一个还没有证据链的项目。规则模式不调用 API；AI 模式按九段结构深度复盘。"
      >
        <div className="pick-project-list">
          {missingProjects.length ? (
            missingProjects.map((project) => (
              <button
                key={project.id}
                className="pick-project-row"
                disabled={generating}
                onClick={() => generate(pickTarget, project.id)}
              >
                <ScrollText size={16} />
                <div>
                  <strong>{project.name}</strong>
                  <span>{project.org} · {project.period} · {project.bullets.filter((bullet) => bullet.active).length} 条实现点</span>
                </div>
                {generating ? <Loader2 size={16} className="spin" /> : pickTarget === 'ai' ? <Sparkles size={15} /> : <CheckCircle2 size={15} />}
              </button>
            ))
          ) : (
            <EmptyState title="所有项目已覆盖" description="每个项目都已有证据链。可用「重建全部」按当前简历刷新。" />
          )}
        </div>
      </Modal>
    </div>
  );
}
