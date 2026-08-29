import type { ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { HubDto, UserRole } from '@freitty/contracts';
import { apiFetch } from '../../lib/api-client';
import { queryKeys } from '../../lib/query-keys';
import { initials } from '../../lib/user-display';
import { useAuth } from '../auth/auth-context';
import { Badge, type BadgeVariant } from '../../components/ui/badge';
import { Button } from '../../components/ui/button';
import { Card } from '../../components/ui/card';
import { ErrorState } from '../../components/ui/error-state';
import { Spinner } from '../../components/ui/spinner';
import { Table } from '../../components/ui/table';

interface HealthResponse {
  status: string;
  db: string;
}

const ROLE_BADGES: Record<UserRole, { variant: BadgeVariant; label: string }> = {
  ADMIN: { variant: 'consol', label: 'Admin' },
  DISPATCHER: { variant: 'simple', label: 'Dispatcher' },
};

const HUB_COLUMNS = [
  { key: 'code', header: 'Code', render: (hub: HubDto) => <span className="font-semibold text-fc-blue-dark">{hub.code}</span> },
  { key: 'name', header: 'Name', render: (hub: HubDto) => hub.name },
  { key: 'city', header: 'City', render: (hub: HubDto) => hub.city },
  { key: 'province', header: 'Province', render: (hub: HubDto) => hub.province },
];

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4 border-b border-fc-border py-2 last:border-b-0">
      <span className="shrink-0 text-[12px] text-fc-muted">{label}</span>
      <span className="min-w-0 break-words text-[13px] font-semibold text-fc-ink">{children}</span>
    </div>
  );
}

export function SettingsPage() {
  const { user, logout } = useAuth();

  const hubsQuery = useQuery({
    queryKey: queryKeys.hubs.all(),
    queryFn: () => apiFetch<HubDto[]>('/hubs'),
    staleTime: 5 * 60_000,
  });

  const healthQuery = useQuery({
    queryKey: queryKeys.health.all(),
    queryFn: () => apiFetch<HealthResponse>('/health'),
    staleTime: 30_000,
  });

  const role = user ? ROLE_BADGES[user.role] : null;

  return (
    <div>
      <h1 className="mb-5 text-[22px] font-bold text-fc-sidebar">Settings</h1>

      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
        <Card accent="blue">
          <h2 className="mb-3 text-sm font-bold text-fc-sidebar">Profile</h2>
          <div className="mb-3 flex items-center gap-3">
            {user?.avatarUrl ? (
              <img src={user.avatarUrl} alt="" className="h-12 w-12 shrink-0 rounded-full object-cover" />
            ) : (
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-fc-blue to-fc-blue-dark text-sm font-bold text-white">
                {user ? initials(user.name) : '·'}
              </div>
            )}
            <div className="min-w-0">
              <div className="break-words text-[15px] font-bold text-fc-ink">{user?.name}</div>
              <div className="break-words text-[12px] text-fc-muted">{user?.email}</div>
            </div>
          </div>
          <Row label="Short code">{user?.shortCode}</Row>
          <Row label="Role">{role && <Badge variant={role.variant}>{role.label}</Badge>}</Row>
          <Row label="Company">{user?.companyName}</Row>
          <div className="mt-4">
            <Button variant="secondary" onClick={() => void logout()}>
              Sign out
            </Button>
          </div>
        </Card>

        <Card>
          <h2 className="mb-3 text-sm font-bold text-fc-sidebar">Application</h2>
          <Row label="Environment">{import.meta.env.MODE}</Row>
          <Row label="API endpoint">{import.meta.env.VITE_API_URL || 'same origin'}</Row>
          <Row label="API status">
            {healthQuery.isLoading && <Spinner size="sm" />}
            {healthQuery.isError && <span className="text-fc-red">unreachable</span>}
            {healthQuery.data && (
              <span className="text-fc-green">
                {healthQuery.data.status} · db {healthQuery.data.db}
              </span>
            )}
          </Row>

          <h3 className="mb-2 mt-5 text-[12px] font-bold uppercase tracking-wide text-fc-muted">
            Not part of this build
          </h3>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" disabled title="Notification preferences are not part of this build.">
              Notifications
            </Button>
            <Button variant="secondary" disabled title="Billing is not part of this build.">
              Billing
            </Button>
            <Button variant="secondary" disabled title="Team management is not part of this build.">
              Team members
            </Button>
          </div>
        </Card>
      </div>

      <Card className="mt-3.5">
        <h2 className="mb-3 text-sm font-bold text-fc-sidebar">Hubs</h2>
        {hubsQuery.isLoading && (
          <div className="flex justify-center py-8">
            <Spinner />
          </div>
        )}
        {hubsQuery.isError && <ErrorState title="Couldn't load hubs" onRetry={() => void hubsQuery.refetch()} />}
        {hubsQuery.data && (
          <Table columns={HUB_COLUMNS} data={hubsQuery.data} getRowKey={(hub) => hub.code} emptyMessage="No hubs" />
        )}
      </Card>
    </div>
  );
}
