import type { ReactNode } from 'react';

export interface FilterGroupProps {
  label: string;
  children: ReactNode;
}

/** One labelled row of filter chips, e.g. "Hub: All | Markham | Toronto". */
export function FilterGroup({ label, children }: FilterGroupProps) {
  return (
    <div className="flex items-center gap-1.5">
      <span className="text-[11px] font-semibold text-fc-muted">{label}:</span>
      <div className="flex flex-wrap gap-1.5">{children}</div>
    </div>
  );
}
