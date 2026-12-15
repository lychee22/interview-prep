import { useEffect, useRef, useState } from 'react';
import { cn } from './ui';

/**
 * 导出预览内的行内编辑文本：点击进入编辑，失焦保存，Esc 取消。
 * - 非受控实现：编辑期间 React 不回写 DOM，光标位置稳定；
 * - multiline=false 时按 Enter 直接提交；multiline=true 时 Enter 换行；
 * - 粘贴一律转纯文本，避免富文本破坏排版。
 */
export function EditableText({
  value,
  onCommit,
  enabled = true,
  multiline = false,
  className,
  title,
}: {
  value: string;
  onCommit: (next: string) => void;
  enabled?: boolean;
  multiline?: boolean;
  className?: string;
  title?: string;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const [focused, setFocused] = useState(false);

  // 外部数据变化时同步 DOM；正在编辑时不动，避免打断输入。
  useEffect(() => {
    const el = ref.current;
    if (!el || focused) return;
    if (el.innerText.replace(/\u00a0/g, ' ') !== value) el.innerText = value;
  }, [value, focused]);

  const commit = () => {
    const el = ref.current;
    if (!el) return;
    const next = el.innerText
      .replace(/\u00a0/g, ' ')
      .replace(/\n+$/, '')
      .trim();
    if (next !== value) onCommit(next);
  };

  if (!enabled) return <span className={className}>{value}</span>;

  return (
    <span
      ref={ref}
      className={cn('editable', className)}
      contentEditable
      suppressContentEditableWarning
      spellCheck={false}
      data-multiline={multiline || undefined}
      title={title ?? '点击编辑 · 失焦自动保存 · Esc 取消'}
      onFocus={() => setFocused(true)}
      onBlur={() => {
        setFocused(false);
        commit();
      }}
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          if (ref.current) ref.current.innerText = value;
          ref.current?.blur();
          return;
        }
        if (!multiline && event.key === 'Enter') {
          event.preventDefault();
          ref.current?.blur();
        }
        event.stopPropagation();
      }}
      onPaste={(event) => {
        event.preventDefault();
        const text = event.clipboardData.getData('text/plain');
        document.execCommand('insertText', false, multiline ? text : text.replace(/\s*\n+\s*/g, ' '));
      }}
    >
      {value}
    </span>
  );
}
