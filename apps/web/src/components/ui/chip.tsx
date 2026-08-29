import type { ButtonHTMLAttributes } from 'react';
import clsx from 'clsx';

export interface ChipProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  active?: boolean;
}

/** Filter pill — e.g. hub/date/status quick filters on the order list. */
export function Chip({ active, className, type = 'button', ...props }: ChipProps) {
  return (
    <button
      type={type}
      aria-pressed={active}
      className={clsx(
        'rounded-full border px-2.5 py-1.5 text-[11px] font-semibold transition-colors sm:py-1',
        active
          ? 'border-fc-sidebar bg-fc-sidebar text-white'
          : 'border-fc-border bg-white text-gray-700 hover:border-fc-blue',
        className,
      )}
      {...props}
    />
  );
}
