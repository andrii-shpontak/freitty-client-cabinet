import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import clsx from 'clsx';
import type { DashboardSummaryDto } from '@freitty/contracts';
import { apiFetch } from '../lib/api-client';
import { queryKeys } from '../lib/query-keys';
import { useAuth } from '../features/auth/auth-context';

const BREADCRUMB_LABELS: Record<string, string> = {
  dashboard: 'Dashboard',
  orders: 'Orders',
  new: 'New Order',
  settings: 'Settings',
};

interface Breadcrumb {
  label: string;
  path: string;
}

function useBreadcrumbs(): Breadcrumb[] {
  const location = useLocation();
  const segments = location.pathname.split('/').filter(Boolean);
  return segments.map((segment, index) => ({
    label: BREADCRUMB_LABELS[segment] ?? segment,
    path: `/${segments.slice(0, index + 1).join('/')}`,
  }));
}

function initials(name: string): string {
  return name
    .split(' ')
    .map((part) => part[0])
    .filter(Boolean)
    .slice(0, 2)
    .join('')
    .toUpperCase();
}

const NAV_LINK_CLASS = ({ isActive }: { isActive: boolean }) =>
  clsx(
    'flex items-center gap-2.5 border-l-[3px] px-5 py-2.5 text-sm',
    isActive
      ? 'border-fc-accent bg-fc-blue/15 font-semibold text-white'
      : 'border-transparent text-[#B0B8C4] hover:text-white',
  );

export function AppShell() {
  const { user, logout } = useAuth();
  const breadcrumbs = useBreadcrumbs();

  // The mockup's sidebar badge tracks orders that need the client's attention
  // (same figure as the dashboard's "Need Attention" KPI), not a raw order count.
  const { data: summary } = useQuery({
    queryKey: queryKeys.dashboard.summary('30d'),
    queryFn: () => apiFetch<DashboardSummaryDto>('/dashboard/summary?period=30d'),
    staleTime: 60_000,
  });
  const needAttentionCount = summary?.needAttention.value;

  return (
    <div className="grid min-h-screen grid-cols-[220px_1fr]">
      <aside className="flex flex-col bg-fc-sidebar py-5 text-white">
        <div className="px-5 pb-6 text-[22px] font-extrabold tracking-tight">
          FREITT<span className="text-fc-accent">Y</span>
        </div>

        <nav className="flex-1">
          <ul>
            <li>
              <NavLink to="/orders" className={NAV_LINK_CLASS}>
                <span aria-hidden>📦</span>
                <span>Orders</span>
                {!!needAttentionCount && (
                  <span className="ml-auto rounded-full bg-fc-accent px-1.5 py-0.5 text-[10px] font-bold text-white">
                    {needAttentionCount}
                  </span>
                )}
              </NavLink>
            </li>
            <li>
              <NavLink to="/settings" className={NAV_LINK_CLASS}>
                <span aria-hidden>⚙️</span>
                <span>Settings</span>
              </NavLink>
            </li>
          </ul>
        </nav>

        <div className="mt-5 border-t border-white/10 px-5 pt-5">
          <Link
            to="/orders/new"
            className="flex w-full items-center justify-center gap-1.5 rounded-md bg-fc-accent px-4 py-2 text-[13px] font-semibold text-white hover:bg-[#d4192a]"
          >
            + New Order
          </Link>
        </div>
      </aside>

      <div className="flex flex-col bg-fc-bg">
        <header className="flex items-center gap-4 border-b border-fc-border bg-white px-6 py-3">
          <div className="flex max-w-[420px] flex-1 items-center gap-2 rounded-lg bg-fc-bg-alt px-3.5 py-2 text-[13px] text-fc-muted">
            <span aria-hidden>🔍</span>
            <span>Search orders, invoices, documents…</span>
          </div>
          <div className="flex-1" />
          <button
            type="button"
            title="Current balance · click → Billing"
            className="mr-1 flex items-center gap-1.5 rounded-full border border-[#FECACA] bg-[#FEF2F2] px-3 py-1.5 text-[12px] font-bold text-[#B8142A]"
          >
            <span>💳 $0</span>
            <span className="text-[10px] font-semibold text-fc-red">Top up →</span>
          </button>
          <button
            type="button"
            aria-label="Notifications"
            className="relative flex h-9 w-9 items-center justify-center rounded-lg bg-fc-bg-alt text-sm"
          >
            🔔
            <span className="absolute right-2 top-1.5 h-2 w-2 rounded-full border-2 border-white bg-fc-accent" />
          </button>
          <button
            type="button"
            aria-label="Help"
            className="flex h-9 w-9 items-center justify-center rounded-lg bg-fc-bg-alt text-sm"
          >
            ❓
          </button>
          <div className="flex items-center gap-2.5 rounded-full bg-fc-bg-alt py-1 pl-1 pr-2">
            <div className="flex h-7 w-7 items-center justify-center rounded-full bg-gradient-to-br from-fc-blue to-fc-blue-dark text-[11px] font-bold text-white">
              {user ? initials(user.name) : '·'}
            </div>
            <span className="text-[13px] font-semibold">{user?.name}</span>
            <button
              type="button"
              onClick={() => void logout()}
              aria-label="Log out"
              className="ml-1 rounded px-1 text-[11px] text-fc-muted hover:text-fc-ink"
            >
              ⏻
            </button>
          </div>
        </header>

        <div className="p-6">
          <nav aria-label="Breadcrumb" className="mb-2 text-xs text-fc-muted">
            Home
            {breadcrumbs.map((crumb) => (
              <span key={crumb.path}>
                {' '}
                <span className="text-fc-blue">›</span> {crumb.label}
              </span>
            ))}
          </nav>
          <Outlet />
        </div>
      </div>
    </div>
  );
}
