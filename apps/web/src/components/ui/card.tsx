import type { HTMLAttributes } from 'react';
import clsx from 'clsx';

export type CardAccent = 'blue' | 'green' | 'orange' | 'red';

export interface CardProps extends HTMLAttributes<HTMLDivElement> {
  accent?: CardAccent;
}

const ACCENT_CLASSES: Record<CardAccent, string> = {
  blue: 'border-t-[3px] border-t-fc-blue',
  green: 'border-t-[3px] border-t-fc-green',
  orange: 'border-t-[3px] border-t-fc-orange',
  red: 'border-t-[3px] border-t-fc-red',
};

export function Card({ accent, className, ...props }: CardProps) {
  return (
    <div
      className={clsx(
        'rounded-[10px] border border-fc-border bg-white p-4',
        accent && ACCENT_CLASSES[accent],
        className,
      )}
      {...props}
    />
  );
}
