import type { ReactNode } from 'react';
import clsx from 'clsx';

export interface FormFieldProps {
  label: string;
  htmlFor?: string;
  error?: string;
  required?: boolean;
  className?: string;
  children: ReactNode;
}

/** Label + control + inline zod error — the one field shell every wizard input shares. */
export function FormField({ label, htmlFor, error, required, className, children }: FormFieldProps) {
  return (
    <div className={className}>
      <label htmlFor={htmlFor} className="mb-1.5 block text-[11px] font-bold uppercase tracking-wide text-gray-700">
        {label}
        {required && <span className="ml-0.5 text-fc-accent">*</span>}
      </label>
      {children}
      {error && <p className="mt-1 text-[11px] font-medium text-fc-red">{error}</p>}
    </div>
  );
}

export const INPUT_CLASS = (hasError?: boolean) =>
  clsx(
    'w-full rounded-md border bg-white px-3 py-2 text-[13px] text-fc-ink focus:border-fc-blue',
    hasError ? 'border-fc-red' : 'border-fc-border',
  );
