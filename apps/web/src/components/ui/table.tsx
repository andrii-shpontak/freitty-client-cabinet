import type { ReactNode } from 'react';
import clsx from 'clsx';

export interface TableColumn<T> {
  key: string;
  header: string;
  render: (row: T) => ReactNode;
  align?: 'left' | 'right' | 'center';
  className?: string;
}

export interface TableProps<T> {
  columns: TableColumn<T>[];
  data: T[];
  getRowKey: (row: T) => string;
  emptyMessage?: string;
  /** Tailwind `min-w-*` floor for the table inside its scroller. Omit for tables whose columns already fit a phone. */
  minWidth?: string;
  className?: string;
}

export function Table<T>({ columns, data, getRowKey, emptyMessage = 'No data', minWidth, className }: TableProps<T>) {
  if (data.length === 0) {
    return <div className="py-8 text-center text-[13px] text-fc-muted">{emptyMessage}</div>;
  }

  return (
    <div className="overflow-x-auto">
      <table className={clsx('w-full border-collapse text-xs', minWidth, className)}>
        <thead>
          <tr className="bg-fc-sidebar">
            {columns.map((col) => (
              <th
                key={col.key}
                className={clsx(
                  'px-3 py-2 text-left text-[11px] font-bold uppercase tracking-wide text-white',
                  col.align === 'right' && 'text-right',
                  col.align === 'center' && 'text-center',
                )}
              >
                {col.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {data.map((row, index) => (
            <tr key={getRowKey(row)} className={index % 2 === 1 ? 'bg-[#FAFAFB]' : undefined}>
              {columns.map((col) => (
                <td
                  key={col.key}
                  className={clsx(
                    'border-b border-fc-border px-3 py-2.5',
                    col.align === 'right' && 'text-right',
                    col.align === 'center' && 'text-center',
                    col.className,
                  )}
                >
                  {col.render(row)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
