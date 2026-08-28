import type { ReactNode } from 'react';
import clsx from 'clsx';

export type BadgeVariant = 'new' | 'prog' | 'alert' | 'done' | 'warn' | 'consol' | 'simple';

const VARIANT_CLASSES: Record<BadgeVariant, string> = {
  new: 'bg-fc-badge-new-bg text-fc-badge-new-text',
  prog: 'bg-fc-badge-prog-bg text-fc-badge-prog-text',
  alert: 'bg-fc-badge-alert-bg text-fc-badge-alert-text',
  done: 'bg-fc-badge-done-bg text-fc-badge-done-text',
  warn: 'bg-fc-badge-warn-bg text-fc-badge-warn-text',
  consol: 'bg-fc-badge-consol-bg text-fc-badge-consol-text',
  simple: 'bg-fc-badge-simple-bg text-fc-badge-simple-text',
};

export interface BadgeProps {
  variant: BadgeVariant;
  children: ReactNode;
  className?: string;
}

export function Badge({ variant, children, className }: BadgeProps) {
  return (
    <span
      className={clsx(
        'inline-block rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide',
        VARIANT_CLASSES[variant],
        className,
      )}
    >
      {children}
    </span>
  );
}
