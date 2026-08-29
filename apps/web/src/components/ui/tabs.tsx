import clsx from 'clsx';

export interface TabItem {
  key: string;
  label: string;
  count?: number;
  countVariant?: 'default' | 'alert';
}

export interface TabsProps {
  items: TabItem[];
  activeKey: string;
  onChange: (key: string) => void;
  className?: string;
}

export function Tabs({ items, activeKey, onChange, className }: TabsProps) {
  return (
    <div className={clsx('mb-4 overflow-x-auto border-b border-fc-border', className)}>
      <div className="flex flex-nowrap gap-1" role="tablist">
        {items.map((item) => {
          const isActive = item.key === activeKey;
          return (
            <button
              key={item.key}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => onChange(item.key)}
              className={clsx(
                '-mb-px shrink-0 whitespace-nowrap border-b-2 px-4 py-2.5 text-[13px] font-semibold',
                isActive
                  ? 'border-fc-accent text-fc-blue-dark'
                  : 'border-transparent text-fc-muted hover:text-fc-ink',
              )}
            >
              {item.label}
              {item.count !== undefined && (
                <span
                  className={clsx(
                    'ml-1.5 rounded-full px-1.5 py-0.5 text-[10px] font-bold',
                    item.countVariant === 'alert'
                      ? 'bg-fc-badge-alert-bg text-fc-badge-alert-text'
                      : 'bg-fc-badge-done-bg text-fc-badge-done-text',
                  )}
                >
                  {item.count}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
