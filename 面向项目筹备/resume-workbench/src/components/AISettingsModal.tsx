import { useEffect, useRef, useState } from 'react';
import { Download, KeyRound, Loader2, RotateCcw, Save, Upload, Wifi } from 'lucide-react';
import type { AISettings } from '../types';
import { testAIConnection } from '../lib/ai';
import { useStore } from '../lib/store';
import { Button, Modal } from './ui';

const PRESETS = [
  { label: 'OpenAI', baseUrl: 'https://api.openai.com/v1', model: 'gpt-4.1-mini' },
  { label: 'DeepSeek', baseUrl: 'https://api.deepseek.com/v1', model: 'deepseek-chat' },
  { label: '通义千问', baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1', model: 'qwen-plus' },
  { label: '本地 Ollama', baseUrl: 'http://127.0.0.1:11434/v1', model: 'qwen2.5:14b' },
];

export function AISettingsModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { state, setSettings, showToast, importState, resetAll } = useStore();
  const [draft, setDraft] = useState<AISettings>(state.settings);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setDraft(state.settings);
      setTestResult('');
    }
  }, [open, state.settings]);

  const patch = (next: Partial<AISettings>) => setDraft((current) => ({ ...current, ...next }));

  const runTest = async () => {
    setTesting(true);
    setTestResult('');
    try {
      const result = await testAIConnection(draft);
      setTestResult(`连接成功：${result}`);
      showToast('AI 连接测试通过');
    } catch (error) {
      setTestResult(error instanceof Error ? error.message : '连接失败');
    } finally {
      setTesting(false);
    }
  };

  const save = () => {
    setSettings({ ...draft, apiKey: draft.apiKey.trim() });
    showToast('AI 设置已保存');
    onClose();
  };

  const exportData = () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `career-workbench-${new Date().toISOString().slice(0, 10)}.json`;
    anchor.click();
    URL.revokeObjectURL(url);
    showToast('工作台数据已导出');
  };

  const importData = async (file: File) => {
    try {
      const text = await file.text();
      importState(JSON.parse(text));
    } catch (error) {
      showToast(error instanceof Error ? error.message : '导入失败，文件格式不正确', 'error');
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="AI 与数据设置"
      description="工作台默认使用本地规则运行；填写兼容 OpenAI 协议的接口后，可启用 AI 润色、审校、JD 分析、证据复盘与组合摘要。"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>取消</Button>
          <Button icon={<Save size={15} />} onClick={save}>保存设置</Button>
        </>
      }
    >
      <div className="settings-block">
        <div className="settings-label">快速填充</div>
        <div className="preset-row">
          {PRESETS.map((preset) => (
            <button
              key={preset.label}
              className={`preset-chip${draft.baseUrl === preset.baseUrl ? ' active' : ''}`}
              onClick={() => patch({ baseUrl: preset.baseUrl, model: preset.model })}
            >
              {preset.label}
            </button>
          ))}
        </div>
      </div>

      <div className="field-grid">
        <label className="field">
          <span>Base URL（接口地址）</span>
          <input value={draft.baseUrl} onChange={(event) => patch({ baseUrl: event.target.value })} placeholder="https://api.openai.com/v1" />
        </label>
        <label className="field">
          <span>Model（模型名）</span>
          <input value={draft.model} onChange={(event) => patch({ model: event.target.value })} placeholder="gpt-4.1-mini" />
        </label>
      </div>

      <label className="field">
        <span><KeyRound size={13} /> API Key</span>
        <input
          type="password"
          value={draft.apiKey}
          onChange={(event) => patch({ apiKey: event.target.value })}
          placeholder="sk-..."
          autoComplete="off"
        />
      </label>

      <label className="check-row">
        <input
          type="checkbox"
          checked={draft.rememberKey}
          onChange={(event) => patch({ rememberKey: event.target.checked })}
        />
        <span>在这台电脑上记住 Key（默认只存在当前会话，关闭浏览器即清空）</span>
      </label>

      <div className="test-row">
        <Button variant="secondary" size="sm" icon={testing ? <Loader2 size={14} className="spin" /> : <Wifi size={14} />} onClick={runTest} disabled={testing}>
          测试连接
        </Button>
        {testResult && <span className={testResult.startsWith('连接成功') ? 'test-ok' : 'test-fail'}>{testResult}</span>}
      </div>

      <div className="settings-divider" />

      <div className="settings-block">
        <div className="settings-label">数据管理</div>
        <p className="settings-hint">
          简历、考点、证据链与组合数据保存在本机浏览器 localStorage。换电脑或重装前请先导出 JSON 备份。
        </p>
        <div className="data-actions">
          <Button variant="secondary" size="sm" icon={<Download size={14} />} onClick={exportData}>导出全部数据</Button>
          <Button variant="secondary" size="sm" icon={<Upload size={14} />} onClick={() => fileRef.current?.click()}>导入数据</Button>
          <Button
            variant="danger"
            size="sm"
            icon={<RotateCcw size={14} />}
            onClick={() => {
              if (window.confirm('确定恢复内置样本数据吗？当前本地修改会丢失，建议先导出备份。')) {
                resetAll();
                onClose();
              }
            }}
          >
            恢复样本
          </Button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json"
            hidden
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) void importData(file);
              event.target.value = '';
            }}
          />
        </div>
      </div>
    </Modal>
  );
}
