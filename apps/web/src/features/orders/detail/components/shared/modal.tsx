import { useEffect, type ReactNode } from 'react';
import clsx from 'clsx';

interface ModalProps {
  title: string;
  open: boolean;
  onClose: () => void;
  children: ReactNode;
  className?: string;
}

/** Centred dialog counterpart to `timeline-drawer.tsx`: backdrop click and Esc both close. */
export function Modal({ title, open, onClose, children, className }: ModalProps) {
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <button type="button" aria-label="Close dialog" onClick={onClose} className="absolute inset-0 bg-black/40" />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={clsx(
          'relative z-10 flex max-h-[90vh] w-full max-w-md flex-col overflow-hidden rounded-[10px] border border-fc-border bg-white shadow-xl',
          className,
        )}
      >
        <div className="flex items-center justify-between border-b border-fc-border px-4 py-3">
          <h2 className="text-[14px] font-bold text-fc-sidebar">{title}</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="text-fc-muted hover:text-fc-ink">
            ✕
          </button>
        </div>
        <div className="overflow-y-auto p-4">{children}</div>
      </div>
    </div>
  );
}
