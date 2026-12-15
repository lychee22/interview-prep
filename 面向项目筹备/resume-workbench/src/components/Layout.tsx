import { useMemo, useState, type ReactNode } from 'react';
import {
  BookOpenCheck,
  ChevronRight,
  FileDown,
  FilePenLine,
  FileSearch,
  LayoutDashboard,
  LibraryBig,
  Layers3,
  Menu,
  MessagesSquare,
  ScanSearch,
  Settings2,
  Sparkles,
  X,
} from 'lucide-react';
import { useStore } from '../lib/store';
import { getPipeline } from '../lib/analysis';
import { cn } from './ui';
import type { PageId } from '../types';

const navItems: Array<{ id: PageId; label: string; note: string; icon: typeof LayoutDashboard }> = [
  { id: 'dashboard', label: '总览', note: 'Pipeline', icon: LayoutDashboard },
  { id: 'resume', label: '简历工坊', note: 'Facts & polish', icon: FilePenLine },
  { id: 'jd', label: 'JD 对齐', note: 'Fit analysis', icon: ScanSearch },
  { id: 'interview', label: '考点工坊', note: 'Interview cards', icon: MessagesSquare },
  { id: 'evidence', label: '证据复盘', note: 'Evidence chain', icon: FileSearch },
  { id: 'library', label: '项目素材', note: 'Asset library', icon: LibraryBig },
  { id: 'composer', label: '组合生成', note: 'Tailor resume', icon: Layers3 },
  { id: 'export', label: '导出归档', note: 'PDF output', icon: FileDown },
];

export function Layout({ children }: { children: ReactNode }) {
  const { page, setPage, state, setSettingsOpen } = useStore();
  const [mobileOpen, setMobileOpen] = useState(false);
  const pipeline = useMemo(() => getPipeline(state), [state]);
  const done = pipeline.filter((stage) => stage.state === 'done').length;
  const aiReady = Boolean(state.settings.apiKey.trim());

  const navigate = (id: PageId) => {
    setPage(id);
    setMobileOpen(false);
  };

  return (
    <div className="app-shell">
      <button className="mobile-menu-btn" onClick={() => setMobileOpen(true)} aria-label="打开菜单">
        <Menu size={20} />
      </button>
      <aside className={cn('sidebar', mobileOpen && 'sidebar-open')}>
        <button className="sidebar-mobile-close" onClick={() => setMobileOpen(false)} aria-label="关闭菜单">
          <X size={18} />
        </button>
        <div className="brand" onClick={() => navigate('dashboard')}>
          <div className="brand-seal">履</div>
          <div>
            <strong>履历台</strong>
            <span>CAREER WORKBENCH</span>
          </div>
        </div>

        <div className="sidebar-rule" />

        <nav className="nav-list" aria-label="主导航">
          {navItems.map((item, index) => {
            const Icon = item.icon;
            const stage = pipeline[index];
            return (
              <button key={item.id} className={cn('nav-item', page === item.id && 'active')} onClick={() => navigate(item.id)}>
                <span className="nav-number">{String(index + 1).padStart(2, '0')}</span>
                <Icon size={17} strokeWidth={1.7} />
                <span className="nav-copy">
                  <strong>{item.label}</strong>
                  <small>{item.note}</small>
                </span>
                {stage && stage.state !== 'done' && <span className={cn('nav-state', `state-${stage.state}`)} />}
                {page === item.id && <ChevronRight size={14} className="nav-chevron" />}
              </button>
            );
          })}
        </nav>

        <div className="sidebar-spacer" />

        <div className="pipeline-mini">
          <div className="pipeline-mini-head">
            <span>当前流程</span>
            <strong>{done}/7</strong>
          </div>
          <div className="pipeline-mini-bar">
            {pipeline.map((stage) => (
              <span key={stage.key} className={cn('mini-seg', `seg-${stage.state}`)} title={`${stage.label}：${stage.detail}`} />
            ))}
          </div>
          <p>简历一变，下游全部标记为待更新。</p>
        </div>

        <button className="sidebar-settings" onClick={() => setSettingsOpen(true)}>
          <Settings2 size={16} />
          <span>AI 与数据设置</span>
          <i className={cn('ai-light', aiReady && 'is-ready')} />
        </button>

        <div className="sidebar-foot">
          <span className="mono">LOCAL-FIRST</span>
          <span>数据留在本机</span>
        </div>
      </aside>

      {mobileOpen && <div className="sidebar-scrim" onClick={() => setMobileOpen(false)} />}

      <div className="main-shell">
        <header className="topbar">
          <div className="topbar-path">
            <span className="path-root">WORKBENCH</span>
            <span>/</span>
            <strong>{navItems.find((item) => item.id === page)?.label ?? '总览'}</strong>
          </div>
          <div className="topbar-actions">
            <span className={cn('save-state', aiReady && 'save-state-ai')}>
              {aiReady ? <Sparkles size={13} /> : <BookOpenCheck size={13} />}
              {aiReady ? 'AI 已连接' : '本地规则模式'}
            </span>
            <span className="topbar-date">2026.11.02 · 深圳</span>
          </div>
        </header>
        <main className="main-content">{children}</main>
      </div>
    </div>
  );
}
