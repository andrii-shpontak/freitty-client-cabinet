import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis } from 'recharts';
import type { ActivityGranularity, DashboardActivityDto } from '@freitty/contracts';
import { apiFetch } from '../../../lib/api-client';
import { queryKeys } from '../../../lib/query-keys';
import { formatMoney } from '../../../lib/order-display';
import { Chip } from '../../../components/ui/chip';
import { Spinner } from '../../../components/ui/spinner';
import { ErrorState } from '../../../components/ui/error-state';

const GRANULARITY_OPTIONS: { key: ActivityGranularity; label: string }[] = [
  { key: 'DAY', label: 'Day' },
  { key: 'CW', label: 'CW' },
  { key: 'MONTH', label: 'Month' },
  { key: 'QUARTER', label: 'Quarter' },
];

const AXIS_TICK = { fontSize: 9, fill: '#94A3B8' };

// Matches --color-fc-green / --color-fc-accent in styles/index.css (and the
// mockup's chart colors); recharts needs literal values, not var() refs.
const CHART_COMPLETED_COLOR = '#16A34A';
const CHART_SPEND_COLOR = '#ED1C2E';

// What one bucket is called, per granularity. The summary line below reports a
// "best bucket" and a "previous period", and naming both after weeks/months
// regardless of the active chip produced "Best week: Aug 2026".
const BUCKET_NOUN: Record<ActivityGranularity, { one: string; previous: string }> = {
  DAY: { one: 'day', previous: 'previous fortnight' },
  CW: { one: 'week', previous: 'previous month' },
  MONTH: { one: 'month', previous: 'previous half-year' },
  QUARTER: { one: 'quarter', previous: 'previous year' },
};

export function ActivityPanel() {
  // CW is the mockup's default and the only granularity the seed pins invariants
  // to (10 populated buckets, W7 the peak). MONTH spans six buckets over ~10 weeks
  // of history, so half of them are empty and the spend area flattens onto the axis.
  const [granularity, setGranularity] = useState<ActivityGranularity>('CW');

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: queryKeys.dashboard.activity(granularity),
    queryFn: () => apiFetch<DashboardActivityDto>(`/dashboard/activity?granularity=${granularity}`),
  });

  return (
    <div className="mt-6 rounded-[10px] border border-[#E2E8F0] bg-white p-4 shadow-[0_1px_2px_rgba(0,0,0,0.04)] sm:p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-base font-bold text-fc-sidebar">📊 Your activity</h2>
        <div className="flex flex-wrap gap-1.5">
          {GRANULARITY_OPTIONS.map((option) => (
            <Chip key={option.key} active={granularity === option.key} onClick={() => setGranularity(option.key)}>
              {option.label}
            </Chip>
          ))}
        </div>
      </div>

      {isLoading && (
        <div className="flex justify-center py-10">
          <Spinner />
        </div>
      )}

      {isError && <ErrorState title="Couldn't load activity" onRetry={() => void refetch()} />}

      {data && (
        <>
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
            <div className="min-w-0">
              <div className="mb-2 flex items-baseline justify-between">
                <span className="text-[12px] font-semibold uppercase tracking-wide text-[#64748B]">Completed orders</span>
                <span className="text-xl font-extrabold text-fc-green">
                  {data.summary.completedTotal} <span className="text-[11px] font-semibold text-[#64748B]">this period</span>
                </span>
              </div>
              <ResponsiveContainer width="100%" height={120}>
                <BarChart data={data.buckets}>
                  <CartesianGrid vertical={false} stroke="#F1F5F9" />
                  <XAxis dataKey="label" tick={AXIS_TICK} axisLine={false} tickLine={false} />
                  <Tooltip formatter={(value) => [Number(value), 'Completed orders']} />
                  {/* isAnimationActive=false: e2e screenshots capture the chart mid-entry
                      animation otherwise, rendering a broken-looking result. */}
                  <Bar
                    dataKey="completedOrders"
                    fill={CHART_COMPLETED_COLOR}
                    radius={[3, 3, 0, 0]}
                    isAnimationActive={false}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>

            <div className="min-w-0">
              <div className="mb-2 flex items-baseline justify-between">
                <span className="text-[12px] font-semibold uppercase tracking-wide text-[#64748B]">Spend</span>
                <span className="text-xl font-extrabold text-fc-accent">
                  {formatMoney(data.summary.spendTotalCents)} <span className="text-[11px] font-semibold text-[#64748B]">this period</span>
                </span>
              </div>
              <ResponsiveContainer width="100%" height={120}>
                <AreaChart data={data.buckets}>
                  <defs>
                    <linearGradient id="dashboard-spend-gradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor={CHART_SPEND_COLOR} stopOpacity={0.35} />
                      <stop offset="95%" stopColor={CHART_SPEND_COLOR} stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid vertical={false} stroke="#F1F5F9" />
                  <XAxis dataKey="label" tick={AXIS_TICK} axisLine={false} tickLine={false} />
                  <Tooltip formatter={(value) => [formatMoney(Number(value)), 'Spend']} />
                  <Area
                    type="monotone"
                    dataKey="spendCents"
                    stroke={CHART_SPEND_COLOR}
                    strokeWidth={2}
                    fill="url(#dashboard-spend-gradient)"
                    dot={{ r: 3, fill: CHART_SPEND_COLOR }}
                    isAnimationActive={false}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="mt-3.5 flex flex-wrap gap-4 rounded-md bg-[#F1F5F9] px-3.5 py-2.5 text-xs text-[#475569]">
            <span>
              📈 <strong className="text-fc-green">{data.summary.completedDeltaPct >= 0 ? '+' : ''}{data.summary.completedDeltaPct}%</strong>{' '}
              completed orders vs {BUCKET_NOUN[granularity].previous}
            </span>
            <span>
              💰 <strong className="text-fc-accent">{formatMoney(data.summary.spendTotalCents)}</strong> spent · avg{' '}
              {formatMoney(data.summary.avgPerOrderCents)}/order
            </span>
            <span>
              ⭐ Best {BUCKET_NOUN[granularity].one}: {data.summary.bestBucketLabel} (peak spend{' '}
              {formatMoney(data.summary.bestBucketSpendCents)})
            </span>
          </div>
        </>
      )}
    </div>
  );
}
