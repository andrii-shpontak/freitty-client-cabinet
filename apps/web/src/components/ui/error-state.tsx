import type { ReactNode } from 'react';
import clsx from 'clsx';
import { Button } from './button';

export interface ErrorStateProps {
  title?: string;
  message?: string;
  onRetry?: () => void;
  className?: string;
  children?: ReactNode;
}

export function ErrorState({ title = 'Something went wrong', message, onRetry, className, children }: ErrorStateProps) {
  return (
    <div className={clsx('flex flex-col items-center gap-2 py-16 text-center', className)}>
      <div className="text-3xl" aria-hidden>
        ⚠
      </div>
      <div className="text-[15px] font-semibold text-fc-red">{title}</div>
      {message && <div className="max-w-sm text-[13px] text-fc-muted">{message}</div>}
      {onRetry && (
        <Button variant="secondary" className="mt-3" onClick={onRetry}>
          Try again
        </Button>
      )}
      {children}
    </div>
  );
}
