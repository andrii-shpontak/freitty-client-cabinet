import { useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import clsx from 'clsx';
import type { DashboardActivityDto, DashboardSummaryDto } from '@freitty/contracts';
import { apiFetch } from '../lib/api-client';
import { queryKeys } from '../lib/query-keys';
import { formatMoney } from '../lib/order-display';
import { initials } from '../lib/user-display';
import { useAuth } from '../features/auth/auth-context';
import { TopbarSearch } from './topbar-search';
import { RouteErrorBoundary } from './route-error-boundary';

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
  const location = useLocation();

  // Below `lg` the sidebar is an off-canvas drawer; navigating from inside it has to
  // close it, otherwise the drawer stays over the page the user just asked for. The URL
  // owns that, not the click handler, so the back button closes it too.
  const [navOpen, setNavOpen] = useState(false);
  // A search box wide enough to read is worth more than one that is always on screen:
  // below `sm` the topbar shows a magnifier that drops the full-width field underneath.
  const [searchOpen, setSearchOpen] = useState(false);
  const url = location.pathname + location.search;
  const [syncedUrl, setSyncedUrl] = useState(url);
  if (syncedUrl !== url) {
    setSyncedUrl(url);
    setNavOpen(false);
    setSearchOpen(false);
  }

  // The mockup's sidebar badge tracks orders that need the client's attention
  // (same figure as the dashboard's "Need Attention" KPI), not a raw order count.
  const { data: summary } = useQuery({
    queryKey: queryKeys.dashboard.summary('30d'),
    queryFn: () => apiFetch<DashboardSummaryDto>('/dashboard/summary?period=30d'),
    staleTime: 60_000,
  });
  const needAttentionCount = summary?.needAttention.value;

  // The mockup's topbar chip shows an account balance; this cabinet has no billing
  // ledger, so it reports the spend the API can actually prove instead of inventing one.
  const { data: activity } = useQuery({
    queryKey: queryKeys.dashboard.activity('DAY'),
    queryFn: () => apiFetch<DashboardActivityDto>('/dashboard/activity?granularity=DAY'),
    staleTime: 60_000,
  });
  const spendCents = activity?.summary.spendTotalCents;

  // The shell owns the viewport and only the main column scrolls, so the
  // sidebar's "+ New Order" button stays reachable on long pages instead of
  // scrolling away with the document.
  return (
    <div className="grid h-screen grid-cols-1 overflow-hidden lg:grid-cols-[220px_1fr]">
      {navOpen && (
        <button
          type="button"
          aria-label="Close navigation"
          onClick={() => setNavOpen(false)}
          className="fixed inset-0 z-30 bg-black/50 lg:hidden"
        />
      )}

      <aside
        className={clsx(
          'fixed inset-y-0 left-0 z-40 flex w-[260px] max-w-[80vw] flex-col overflow-hidden bg-fc-sidebar py-5 text-white transition-transform duration-200',
          'lg:visible lg:static lg:z-auto lg:w-auto lg:max-w-none lg:translate-x-0',
          // `invisible` while closed keeps the off-canvas links out of the tab order
          // and the accessibility tree — a translated-away drawer is still focusable.
          navOpen ? 'translate-x-0' : 'invisible -translate-x-full',
        )}
      >
        <div className="flex items-center justify-between px-5 pb-6">
          <div className="text-[22px] font-extrabold tracking-tight">
            FREITT<span className="text-fc-accent">Y</span>
          </div>
          <button
            type="button"
            onClick={() => setNavOpen(false)}
            aria-label="Close navigation"
            className="-mr-1 flex h-9 w-9 items-center justify-center rounded-lg text-lg text-[#B0B8C4] hover:text-white lg:hidden"
          >
            ✕
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto">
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

        <div className="mt-5 shrink-0 border-t border-white/10 px-5 pt-5">
          <Link
            to="/orders/new"
            className="flex w-full items-center justify-center gap-1.5 rounded-md bg-fc-accent px-4 py-2 text-[13px] font-semibold text-white hover:bg-[#d4192a]"
          >
            + New Order
          </Link>
        </div>
      </aside>

      {/* min-w-0: a grid item defaults to min-width:auto, so without this the
          1fr track refuses to shrink below its content's min-content width and a
          wide child (the seven-column pipeline board) widens the whole document
          instead of scrolling inside its own overflow-x-auto container. */}
      <div className="flex min-w-0 flex-col overflow-hidden bg-fc-bg">
        <header className="flex shrink-0 items-center gap-2 border-b border-fc-border bg-white px-3 py-3 lg:gap-4 lg:px-6">
          <button
            type="button"
            onClick={() => setNavOpen(true)}
            aria-label="Open navigation"
            aria-expanded={navOpen}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-fc-bg-alt text-base lg:hidden"
          >
            ☰
          </button>
          <div className="hidden min-w-0 max-w-[420px] flex-1 sm:flex">
            <TopbarSearch />
          </div>
          <div className="flex-1" />
          <button
            type="button"
            onClick={() => setSearchOpen((open) => !open)}
            aria-label="Open search"
            aria-expanded={searchOpen}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-fc-bg-alt text-sm sm:hidden"
          >
            🔍
          </button>
          <div
            title="Total spend over the last 14 days. This cabinet has no billing balance."
            className="mr-1 hidden items-center gap-1.5 rounded-full border border-[#FECACA] bg-[#FEF2F2] px-3 py-1.5 text-[12px] font-bold text-[#B8142A] md:flex"
          >
            <span>💳 {spendCents === undefined ? '—' : formatMoney(spendCents)}</span>
            <span className="text-[10px] font-semibold text-fc-red">Spend · 14 d</span>
          </div>
          <Link
            to="/orders?tab=alerts"
            aria-label={
              needAttentionCount
                ? `Notifications: ${needAttentionCount} orders need attention`
                : 'Notifications: nothing needs attention'
            }
            title={
              needAttentionCount
                ? `${needAttentionCount} orders need attention`
                : 'Nothing needs attention'
            }
            className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-fc-bg-alt text-sm"
          >
            🔔
            {!!needAttentionCount && (
              <span className="absolute right-2 top-1.5 h-2 w-2 rounded-full border-2 border-white bg-fc-accent" />
            )}
          </Link>
          <button
            type="button"
            disabled
            aria-label="Help"
            title="Help centre is not part of this build."
            className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-fc-bg-alt text-sm disabled:cursor-not-allowed disabled:opacity-50 sm:flex"
          >
            ❓
          </button>
          <Link
            to="/orders/new"
            aria-label="New order"
            title="New order"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-fc-accent text-base font-bold text-white lg:hidden"
          >
            +
          </Link>
          <div className="flex shrink-0 items-center gap-2.5 rounded-full bg-fc-bg-alt py-1 pl-1 pr-2">
            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-fc-blue to-fc-blue-dark text-[11px] font-bold text-white">
              {user ? initials(user.name) : '·'}
            </div>
            <span className="hidden text-[13px] font-semibold md:inline">{user?.name}</span>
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

        {searchOpen && (
          <div className="shrink-0 border-b border-fc-border bg-white px-3 pb-3 sm:hidden">
            <TopbarSearch autoFocus />
          </div>
        )}

        <div className="flex-1 overflow-y-auto p-4 lg:p-6">
          <nav aria-label="Breadcrumb" className="mb-2 text-xs text-fc-muted">
            Home
            {breadcrumbs.map((crumb) => (
              <span key={crumb.path}>
                {' '}
                <span className="text-fc-blue">›</span> {crumb.label}
              </span>
            ))}
          </nav>
          <RouteErrorBoundary>
            <Outlet />
          </RouteErrorBoundary>
        </div>
      </div>
    </div>
  );
}
