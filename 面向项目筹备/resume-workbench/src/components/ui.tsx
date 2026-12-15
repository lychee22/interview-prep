import { useEffect, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { AlertTriangle, Check, CircleDashed, FileWarning, Info, X } from 'lucide-react';
import type { EvidenceStatus } from '../types';

export const cn = (...values: Array<string | false | null | undefined>) => values.filter(Boolean).join(' ');

export function Button({
  variant = 'primary',
  size = 'md',
  icon,
  children,
  className,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger' | 'ink';
  size?: 'sm' | 'md' | 'lg';
  icon?: ReactNode;
}) {
  return (
    <button className={cn('btn', `btn-${variant}`, `btn-${size}`, className)} {...props}>
      {icon}
      <span>{children}</span>
    </button>
  );
}

export function Tag({ children, tone = 'muted' }: { children: ReactNode; tone?: 'muted' | 'red' | 'green' | 'gold' | 'blue' }) {
  return <span className={cn('tag', `tag-${tone}`)}>{children}</span>;
}

export function PageHead({
  eyebrow,
  title,
  description,
  actions,
}: {
  eyebrow: string;
  title: string;
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <header className="page-head">
      <div>
        <div className="eyebrow">{eyebrow}</div>
        <h1>{title}</h1>
        {description && <p className="page-desc">{description}</p>}
      </div>
      {actions && <div className="page-actions">{actions}</div>}
    </header>
  );
}

export function SectionHead({
  index,
  title,
  aside,
}: {
  index?: string;
  title: string;
  aside?: ReactNode;
}) {
  return (
    <div className="section-head">
      <div className="section-title-wrap">
        {index && <span className="section-index">{index}</span>}
        <h2>{title}</h2>
      </div>
      {aside}
    </div>
  );
}

export function ScoreRing({ score, label = '健康分', size = 116 }: { score: number; label?: string; size?: number }) {
  const radius = 45;
  const circumference = 2 * Math.PI * radius;
  const dash = (Math.max(0, Math.min(100, score)) / 100) * circumference;
  return (
    <div className="score-ring" style={{ width: size, height: size }} aria-label={`${label} ${score}`}>
      <svg viewBox="0 0 110 110" width={size} height={size}>
        <circle className="score-track" cx="55" cy="55" r={radius} />
        <circle
          className="score-progress"
          cx="55"
          cy="55"
          r={radius}
          strokeDasharray={`${dash} ${circumference - dash}`}
        />
      </svg>
      <div className="score-center">
        <strong>{score}</strong>
        <span>{label}</span>
      </div>
    </div>
  );
}

export function EvidenceBadge({ status }: { status: EvidenceStatus }) {
  const map = {
    verified: { label: '证据完整', icon: <Check size={12} />, tone: 'green' as const },
    partial: { label: '待补强', icon: <Info size={12} />, tone: 'gold' as const },
    unverified: { label: '未验证', icon: <CircleDashed size={12} />, tone: 'muted' as const },
    conflict: { label: '口径冲突', icon: <AlertTriangle size={12} />, tone: 'red' as const },
  };
  const item = map[status];
  return (
    <span className={cn('evidence-badge', `evidence-${status}`)}>
      {item.icon}
      {item.label}
    </span>
  );
}

export function QualityBar({ value }: { value: number }) {
  return (
    <div className="quality-bar" title={`质量分 ${value}`}>
      <span style={{ width: `${value}%` }} />
    </div>
  );
}

export function Modal({
  open,
  title,
  description,
  onClose,
  children,
  footer,
  wide = false,
}: {
  open: boolean;
  title: string;
  description?: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    document.body.classList.add('modal-open');
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.classList.remove('modal-open');
    };
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <section className={cn('modal', wide && 'modal-wide')} onMouseDown={(event) => event.stopPropagation()} role="dialog" aria-modal="true">
        <button className="modal-close" onClick={onClose} aria-label="关闭">
          <X size={18} />
        </button>
        <div className="modal-head">
          <div className="eyebrow">CAREER WORKBENCH</div>
          <h2>{title}</h2>
          {description && <p>{description}</p>}
        </div>
        <div className="modal-body">{children}</div>
        {footer && <footer className="modal-footer">{footer}</footer>}
      </section>
    </div>
  );
}

export function Toast({ toast }: { toast: { tone: 'ok' | 'error' | 'info'; text: string } | null }) {
  if (!toast) return null;
  return (
    <div className={cn('toast', `toast-${toast.tone}`)} role="status">
      {toast.tone === 'error' ? <FileWarning size={16} /> : toast.tone === 'info' ? <Info size={16} /> : <Check size={16} />}
      <span>{toast.text}</span>
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="empty-state">
      <div className="empty-mark">∅</div>
      <h3>{title}</h3>
      <p>{description}</p>
      {action}
    </div>
  );
}
