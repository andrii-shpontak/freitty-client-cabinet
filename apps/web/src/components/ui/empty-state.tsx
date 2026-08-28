import type { ReactNode } from 'react';
import clsx from 'clsx';

export interface EmptyStateProps {
  icon?: ReactNode;
  title: string;
  description?: string;
  action?: ReactNode;
  className?: string;
}

export function EmptyState({ icon, title, description, action, className }: EmptyStateProps) {
  return (
    <div className={clsx('flex flex-col items-center gap-2 py-16 text-center', className)}>
      {icon && <div className="mb-1 text-3xl text-fc-muted">{icon}</div>}
      <div className="text-[15px] font-semibold text-fc-ink">{title}</div>
      {description && <div className="max-w-sm text-[13px] text-fc-muted">{description}</div>}
      {action && <div className="mt-3">{action}</div>}
    </div>
  );
}
