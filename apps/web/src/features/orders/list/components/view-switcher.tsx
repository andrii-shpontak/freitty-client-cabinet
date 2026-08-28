import clsx from 'clsx';
import type { OrderListView } from '../lib/list-url-state';

const PIPELINE_TOOLTIP =
  'Pipeline view (coming soon): Draft · Ready · In Progress · Consolidated · In Transit · Deconsolidated · Closed';

export interface ViewSwitcherProps {
  view: OrderListView;
  onChange: (view: OrderListView) => void;
}

const OPTION_CLASS = (active: boolean) =>
  clsx(
    'rounded px-2.5 py-1 text-[12px] font-semibold transition-colors',
    active ? 'bg-white text-fc-ink shadow-sm' : 'text-fc-muted hover:text-fc-ink',
  );

/** Cards/Table are real, switchable views; Pipeline is a disabled tab (top-level-plan.md decision 2). */
export function ViewSwitcher({ view, onChange }: ViewSwitcherProps) {
  return (
    <div className="flex gap-1 rounded-md bg-fc-bg-alt p-[3px]" role="group" aria-label="View">
      <button type="button" aria-pressed={view === 'cards'} onClick={() => onChange('cards')} className={OPTION_CLASS(view === 'cards')}>
        ⊞ Cards
      </button>
      <button type="button" aria-pressed={view === 'table'} onClick={() => onChange('table')} className={OPTION_CLASS(view === 'table')}>
        ☰ Table
      </button>
      <button
        type="button"
        disabled
        aria-disabled="true"
        title={PIPELINE_TOOLTIP}
        className="cursor-not-allowed rounded px-2.5 py-1 text-[12px] font-semibold text-fc-muted/60"
      >
        ⎔ Pipeline
      </button>
    </div>
  );
}
