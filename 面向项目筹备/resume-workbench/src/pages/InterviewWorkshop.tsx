import { useMemo, useState } from 'react';
import { AlertTriangle, BookOpenCheck, CheckCircle2, Loader2, MessageSquareQuote, RefreshCw, Search, Sparkles } from 'lucide-react';
import type { KnowledgeCard } from '../types';
import { localGenerateCards } from '../lib/analysis';
import { aiGenerateCards } from '../lib/ai';
import { useStore } from '../lib/store';
import { cnDate } from '../lib/utils';
import { Button, EmptyState, PageHead, SectionHead, Tag, cn } from '../components/ui';

const MASTERY: Array<{ id: KnowledgeCard['mastery']; label: string; tone: 'muted' | 'gold' | 'green' }> = [
  { id: 'new', label: '未准备', tone: 'muted' },
  { id: 'learning', label: '打磨中', tone: 'gold' },
  { id: 'ready', label: '可开口', tone: 'green' },
];

export function InterviewWorkshop() {
  const { state, setCards, updateCard, showToast, setPage } = useStore();
  const [loading, setLoading] = useState<'local' | 'ai' | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(state.cards[0]?.id ?? null);
  const [query, setQuery] = useState('');
  const [projectFilter, setProjectFilter] = useState('all');
  const [masteryFilter, setMasteryFilter] = useState('all');

  const aiReady = Boolean(state.settings.apiKey.trim());
  const stale = Boolean(state.cardsSourceAt && new Date(state.cardsSourceAt).getTime() < new Date(state.resume.updatedAt).getTime());

  const projectName = (projectId: string) => state.resume.projects.find((project) => project.id === projectId)?.name ?? '未知项目';

  const filtered = useMemo(() => {
    return state.cards.filter((card) => {
      if (projectFilter !== 'all' && card.projectId !== projectFilter) return false;
      if (masteryFilter !== 'all' && card.mastery !== masteryFilter) return false;
      if (query.trim()) {
        const haystack = `${card.question} ${card.answer} ${projectName(card.projectId)}`.toLowerCase();
        if (!haystack.includes(query.trim().toLowerCase())) return false;
      }
      return true;
    });
  }, [state.cards, projectFilter, masteryFilter, query]);

  const selected = state.cards.find((card) => card.id === selectedId) ?? filtered[0] ?? null;

  const counts = {
    total: state.cards.length,
    ready: state.cards.filter((card) => card.mastery === 'ready').length,
    learning: state.cards.filter((card) => card.mastery === 'learning').length,
    atRisk: state.cards.filter((card) => card.evidenceRisk).length,
  };

  const generate = async (mode: 'local' | 'ai') => {
    if (mode === 'local') {
      const cards = localGenerateCards(state.resume).map((card) => ({ ...card, id: `${card.id}-${Date.now().toString(36)}` }));
      setCards(cards);
      setSelectedId(cards[0]?.id ?? null);
      showToast(`已按 ${cards.length} 条实现点生成考点卡`);
      return;
    }
    setLoading('ai');
    try {
      const cards = await aiGenerateCards(state.settings, state, state.targets[0] ?? null);
      setCards(cards);
      setSelectedId(cards[0]?.id ?? null);
      showToast(`AI 已生成 ${cards.length} 张考点卡`);
    } catch (error) {
      showToast(error instanceof Error ? error.message : '生成失败', 'error');
    } finally {
      setLoading(null);
    }
  };

  return (
    <div className="page">
      <PageHead
        eyebrow="04 / INTERVIEW CARDS · 考点工坊"
        title="每一条简历，都要经得起三连追问"
        description="考点卡跟随简历自动过期。答案按「背景 → 问题 → 动作 → 结果 → 口径」组织，数字有风险的地方直接标红。"
        actions={
          <>
            <Button variant="secondary" icon={loading === 'local' ? <Loader2 size={15} className="spin" /> : <RefreshCw size={15} />} onClick={() => generate('local')} disabled={Boolean(loading)}>
              规则生成
            </Button>
            <Button icon={loading === 'ai' ? <Loader2 size={15} className="spin" /> : <Sparkles size={15} />} onClick={() => generate('ai')} disabled={Boolean(loading) || !aiReady}>
              {aiReady ? 'AI 深度生成' : 'AI 未配置'}
            </Button>
          </>
        }
      />

      {stale && (
        <div className="banner banner-warn">
          <AlertTriangle size={16} />
          <span>简历在 {cnDate(state.cardsSourceAt)} 之后有修改，当前考点卡已过期，请重新生成。</span>
        </div>
      )}

      <div className="stat-strip">
        <div><strong>{counts.total}</strong><span>考点总数</span></div>
        <div><strong className="text-green">{counts.ready}</strong><span>可以直接开口</span></div>
        <div><strong>{counts.learning}</strong><span>正在打磨</span></div>
        <div><strong className="text-red">{counts.atRisk}</strong><span>带证据风险</span></div>
      </div>

      <div className="interview-grid">
        <section className="panel card-list-panel">
          <SectionHead index="A" title="考点清单" aside={<span className="section-aside">{filtered.length} / {state.cards.length}</span>} />
          <div className="filter-row">
            <label className="search-field">
              <Search size={14} />
              <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="搜索问题或项目" />
            </label>
            <select value={projectFilter} onChange={(event) => setProjectFilter(event.target.value)}>
              <option value="all">全部项目</option>
              {state.resume.projects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}
            </select>
            <select value={masteryFilter} onChange={(event) => setMasteryFilter(event.target.value)}>
              <option value="all">全部状态</option>
              {MASTERY.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
            </select>
          </div>

          {filtered.length ? (
            <div className="card-list">
              {filtered.map((card) => {
                const mastery = MASTERY.find((item) => item.id === card.mastery);
                return (
                  <button key={card.id} className={cn('card-row', selected?.id === card.id && 'active')} onClick={() => setSelectedId(card.id)}>
                    <div className="card-row-top">
                      <span className="mono card-project">{projectName(card.projectId)}</span>
                      <Tag tone={mastery?.tone ?? 'muted'}>{mastery?.label}</Tag>
                    </div>
                    <strong>{card.question}</strong>
                    <div className="card-row-foot">
                      <span>{card.followups.length} 个追问</span>
                      {card.evidenceRisk && <span className="risk-flag"><AlertTriangle size={12} /> 有风险</span>}
                    </div>
                  </button>
                );
              })}
            </div>
          ) : (
            <EmptyState
              title="没有匹配的考点"
              description="调整筛选条件，或按当前简历重新生成考点卡。"
              action={<Button size="sm" variant="secondary" onClick={() => generate('local')}>按简历生成</Button>}
            />
          )}
        </section>

        <section className="panel card-detail-panel">
          {selected ? (
            <>
              <div className="detail-head">
                <div>
                  <span className="eyebrow">{projectName(selected.projectId)}</span>
                  <h2>{selected.question}</h2>
                </div>
                <BookOpenCheck size={22} />
              </div>

              <div className="mastery-row">
                {MASTERY.map((item) => (
                  <button
                    key={item.id}
                    className={cn('mastery-btn', selected.mastery === item.id && 'active')}
                    onClick={() => updateCard(selected.id, { mastery: item.id })}
                  >
                    {selected.mastery === item.id && <CheckCircle2 size={13} />}
                    {item.label}
                  </button>
                ))}
              </div>

              {selected.evidenceRisk && (
                <div className="risk-box">
                  <AlertTriangle size={15} />
                  <div><strong>证据风险</strong><p>{selected.evidenceRisk}</p></div>
                </div>
              )}

              <div className="answer-block">
                <div className="block-label">90 秒主答</div>
                <p>{selected.answer}</p>
              </div>

              <div className="followup-block">
                <div className="block-label"><MessageSquareQuote size={14} /> 追问与接招</div>
                {selected.followups.map((followup, index) => (
                  <div key={`${selected.id}-fu-${index}`} className="followup-item">
                    <strong>Q{index + 1}. {followup.q}</strong>
                    <p>{followup.a}</p>
                  </div>
                ))}
              </div>

              <div className="detail-foot">
                <span className="mono">UPDATED · {cnDate(selected.updatedAt)}</span>
                <Button variant="ghost" size="sm" onClick={() => setPage('evidence')}>下一关：证据复盘</Button>
              </div>
            </>
          ) : (
            <EmptyState
              title="选择一张考点卡"
              description="左侧列表选择卡片后，这里会显示主答、追问和证据风险。"
            />
          )}
        </section>
      </div>
    </div>
  );
}
