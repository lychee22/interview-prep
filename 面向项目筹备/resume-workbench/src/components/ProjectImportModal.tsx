import { useEffect, useMemo, useState } from 'react';
import { ArrowDown, ArrowLeft, ArrowUp, Plus, Sparkles, Trash2, WandSparkles } from 'lucide-react';
import type { IndustryId } from '../types';
import { industryPresets } from '../data/seed';
import { parseProjectText, SAMPLE_TEXT, type ImportedProject } from '../lib/projectImport';
import { Button, Modal, Tag, cn } from './ui';

export function ProjectImportModal({
  open,
  onClose,
  onImport,
  defaultRole,
}: {
  open: boolean;
  onClose: () => void;
  onImport: (project: ImportedProject) => void;
  defaultRole: string;
}) {
  const [raw, setRaw] = useState('');
  const [draft, setDraft] = useState<ImportedProject | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setRaw('');
    setDraft(null);
    setError('');
  }, [open]);

  const bulletCount = draft?.bullets.length ?? 0;
  const previewHint = useMemo(() => {
    if (!draft) return '';
    if (!bulletCount) return '没有识别到独立实现点，可在下方手动补充。';
    return `已拆出 ${bulletCount} 条实现点；逐条检查后再创建，系统不会自动补写数字或事实。`;
  }, [bulletCount, draft]);

  const parse = () => {
    if (!raw.trim()) {
      setError('请先粘贴包含项目背景和实现亮点的文本。');
      return;
    }
    setError('');
    setDraft(parseProjectText(raw, defaultRole));
  };

  const updateDraft = (patch: Partial<ImportedProject>) => {
    setDraft((current) => (current ? { ...current, ...patch } : current));
  };

  const updateBullet = (index: number, patch: Partial<ImportedProject['bullets'][number]>) => {
    setDraft((current) =>
      current
        ? {
            ...current,
            bullets: current.bullets.map((bullet, bulletIndex) => (bulletIndex === index ? { ...bullet, ...patch } : bullet)),
          }
        : current,
    );
  };

  const addBullet = () => {
    setDraft((current) =>
      current ? { ...current, bullets: [...current.bullets, { title: '', text: '', tags: [] }] } : current,
    );
  };

  const moveBullet = (index: number, direction: -1 | 1) => {
    setDraft((current) => {
      if (!current) return current;
      const target = index + direction;
      if (target < 0 || target >= current.bullets.length) return current;
      const bullets = [...current.bullets];
      [bullets[index], bullets[target]] = [bullets[target], bullets[index]];
      return { ...current, bullets };
    });
  };

  const toggleIndustry = (industry: IndustryId) => {
    if (!draft) return;
    const exists = draft.industries.includes(industry);
    const next = exists ? draft.industries.filter((item) => item !== industry) : [...draft.industries, industry];
    updateDraft({ industries: next.length ? next : ['general'] });
  };

  const create = () => {
    if (!draft) return;
    const bullets = draft.bullets
      .map((bullet) => ({ ...bullet, title: bullet.title.trim(), text: bullet.text.trim() }))
      .filter((bullet) => bullet.title || bullet.text)
      .map((bullet) => ({ ...bullet, title: bullet.title || '未命名实现点' }));
    onImport({
      ...draft,
      name: draft.name.trim() || '待命名项目',
      context: draft.context.trim() || '项目背景待补充。',
      industries: draft.industries.length ? draft.industries : ['general'],
      bullets,
    });
  };

  return (
    <Modal
      open={open}
      wide
      onClose={onClose}
      title={draft ? '检查自动拆解结果' : '粘贴整段项目，自动填入'}
      description={
        draft
          ? '预览区可以继续修改。确认创建后才会写入简历事实源，并触发下游内容过期提醒。'
          : '把项目背景、职责和技术亮点一次粘贴进来，系统会按标题、列表和段落自动拆分。无需 API Key（接口密钥）。'
      }
      footer={
        draft ? (
          <>
            <Button variant="ghost" icon={<ArrowLeft size={14} />} onClick={() => setDraft(null)}>
              返回修改
            </Button>
            <Button icon={<Plus size={14} />} onClick={create}>
              创建并填入项目
            </Button>
          </>
        ) : (
          <>
            <Button variant="ghost" onClick={onClose}>取消</Button>
            <Button icon={<WandSparkles size={15} />} onClick={parse}>拆分并预览</Button>
          </>
        )
      }
    >
      {!draft ? (
        <div className="import-input-stage">
          <div className="import-guide">
            <div>
              <strong>推荐格式</strong>
              <p>有字段名时识别更准确；没有字段名，也会按段落和句号尝试拆分。</p>
            </div>
            <button type="button" className="text-link" onClick={() => setRaw(SAMPLE_TEXT)}>
              填入示例
            </button>
          </div>
          <pre className="import-format">{`项目名称：企业资金结算工作台
公司：示例科技有限公司
时间：2024.03 — 2025.06
角色：前端开发工程师
项目背景：面向谁、解决什么问题、业务规模或约束。
实现亮点：
- 亮点标题：动作 + 方法 + 可核实结果
- 亮点标题：动作 + 方法 + 可核实结果`}</pre>
          <label className="field import-raw-field">
            <span>原始项目文本</span>
            <textarea
              autoFocus
              rows={12}
              value={raw}
              onChange={(event) => setRaw(event.target.value)}
              placeholder="在这里粘贴项目背景和实现亮点……"
            />
          </label>
          <div className="import-input-foot">
            <span>支持「项目背景 / 实现亮点」字段、编号列表、项目符号和自然段。</span>
            <span className="mono">{raw.length} 字</span>
          </div>
          {error && <div className="form-error">{error}</div>}
        </div>
      ) : (
        <div className="import-preview-stage">
          <div className="import-preview-head">
            <div>
              <span className="eyebrow">PARSED PREVIEW · 解析预览</span>
              <strong>{previewHint}</strong>
            </div>
            <Tag tone="green">本地规则可用</Tag>
          </div>

          <div className="field-grid">
            <label className="field"><span>项目名称</span><input value={draft.name} onChange={(event) => updateDraft({ name: event.target.value })} /></label>
            <label className="field"><span>公司</span><input value={draft.org} onChange={(event) => updateDraft({ org: event.target.value })} placeholder="可留空后补充" /></label>
            <label className="field"><span>时间</span><input value={draft.period} onChange={(event) => updateDraft({ period: event.target.value })} placeholder="如 2024.03 — 2025.06" /></label>
            <label className="field"><span>角色</span><input value={draft.role} onChange={(event) => updateDraft({ role: event.target.value })} /></label>
          </div>

          <label className="field import-context-field">
            <span>项目背景（问题、规模、约束）</span>
            <textarea rows={3} value={draft.context} onChange={(event) => updateDraft({ context: event.target.value })} />
          </label>

          <div className="import-subhead">
            <div>
              <strong>行业标签</strong>
              <span>用于后续行业组合筛选，可多选。</span>
            </div>
          </div>
          <div className="import-industries">
            {industryPresets.map((industry) => (
              <button
                key={industry.id}
                type="button"
                className={cn('import-industry', draft.industries.includes(industry.id) && 'active')}
                onClick={() => toggleIndustry(industry.id)}
              >
                {industry.short}
              </button>
            ))}
          </div>

          <div className="import-subhead">
            <div>
              <strong>实现点</strong>
              <span>每条会生成独立事实卡片，标题与正文都可直接修改。</span>
            </div>
            <Button variant="ghost" size="sm" icon={<Plus size={13} />} onClick={addBullet}>补一条</Button>
          </div>

          <div className="import-bullet-list">
            {draft.bullets.map((bullet, index) => (
              <div key={index} className="import-bullet">
                <div className="import-bullet-head">
                  <span className="import-bullet-index mono">{String(index + 1).padStart(2, '0')}</span>
                  <input
                    className="import-bullet-title"
                    value={bullet.title}
                    onChange={(event) => updateBullet(index, { title: event.target.value })}
                    placeholder="实现点小标题"
                  />
                  <button
                    type="button"
                    className="icon-btn"
                    title="上移"
                    disabled={index === 0}
                    onClick={() => moveBullet(index, -1)}
                  >
                    <ArrowUp size={14} />
                  </button>
                  <button
                    type="button"
                    className="icon-btn"
                    title="下移"
                    disabled={index === draft.bullets.length - 1}
                    onClick={() => moveBullet(index, 1)}
                  >
                    <ArrowDown size={14} />
                  </button>
                  <button
                    type="button"
                    className="icon-btn danger"
                    title="删除这条实现点"
                    onClick={() => updateDraft({ bullets: draft.bullets.filter((_, bulletIndex) => bulletIndex !== index) })}
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
                <textarea
                  rows={3}
                  value={bullet.text}
                  onChange={(event) => updateBullet(index, { text: event.target.value })}
                  placeholder="动作、方法、结果；没有量化结果也可以先保留事实。"
                />
                {bullet.tags.length > 0 && (
                  <div className="import-bullet-tags">
                    {bullet.tags.map((tag) => <Tag key={tag}>{tag}</Tag>)}
                  </div>
                )}
              </div>
            ))}
            {!draft.bullets.length && (
              <div className="import-empty">未识别到实现点。可以返回修改原文，或点击右上角“补一条”手动添加。</div>
            )}
          </div>
          <div className="hint-line">
            <Sparkles size={12} /> 拆分只做结构整理，不生成新事实。创建后可在项目卡片中继续编辑，并用 AI（人工智能）逐条润色。
          </div>
        </div>
      )}
    </Modal>
  );
}
