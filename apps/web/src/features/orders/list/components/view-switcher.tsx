import clsx from 'clsx';
import type { OrderListView } from '../lib/list-url-state';

export interface ViewSwitcherProps {
  view: OrderListView;
  onChange: (view: OrderListView) => void;
}

const OPTIONS: { value: OrderListView; label: string }[] = [
  { value: 'cards', label: '⊞ Cards' },
  { value: 'table', label: '☰ Table' },
  { value: 'pipeline', label: '⎔ Pipeline' },
];

const OPTION_CLASS = (active: boolean) =>
  clsx(
    'rounded px-2.5 py-2 text-[12px] font-semibold transition-colors sm:py-1',
    active ? 'bg-white text-fc-ink shadow-sm' : 'text-fc-muted hover:text-fc-ink',
  );

export function ViewSwitcher({ view, onChange }: ViewSwitcherProps) {
  return (
    <div className="flex gap-1 rounded-md bg-fc-bg-alt p-[3px]" role="group" aria-label="View">
      {OPTIONS.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={view === option.value}
          onClick={() => onChange(option.value)}
          className={OPTION_CLASS(view === option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
