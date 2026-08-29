import type { ReactNode } from 'react';
import { ORDER_STATUS_LABELS, type OrderDetailDto } from '@freitty/contracts';
import { Card } from '../../../../../components/ui/card';
import { Badge } from '../../../../../components/ui/badge';
import { formatDate } from '../../../../../lib/order-display';
import { HUB_PROVINCE, SERVICE_BADGE_VARIANT, SERVICE_LABELS, TRAILER_TYPE_LABELS } from './labels';

interface OrderMetaGridProps {
  order: OrderDetailDto;
}

const EM_DASH = '—';

function MetaRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <>
      <div className="text-fc-muted">{label}</div>
      <div>{children}</div>
    </>
  );
}

function isToday(iso: string): boolean {
  return new Date(iso).toDateString() === new Date().toDateString();
}

/** Mockup's 2×7 meta grid (domain-and-api-spec.md §5/§11 — several fields nullable). */
export function OrderMetaGrid({ order }: OrderMetaGridProps) {
  const province = HUB_PROVINCE[order.hubCode];
  const truckTrailer =
    order.truckNumber || order.trailerNumber
      ? `${order.truckNumber ?? EM_DASH} / ${order.trailerNumber ?? EM_DASH}`
      : EM_DASH;
  const currentStepLabel = ORDER_STATUS_LABELS[order.status];

  return (
    <Card className="mb-4 grid grid-cols-1 gap-3.5 sm:grid-cols-2">
      <div className="grid grid-cols-[100px_1fr] gap-x-3.5 gap-y-1.5 text-[13px] sm:grid-cols-[130px_1fr]">
        <MetaRow label="Customer">
          <span className="font-semibold">{order.customerName ?? EM_DASH}</span>
        </MetaRow>
        <MetaRow label="Hub">
          <span>
            {order.hubName}
            {province ? ` (${province})` : ''}
          </span>
        </MetaRow>
        <MetaRow label="Services">
          {order.services.length === 0 ? (
            EM_DASH
          ) : (
            <span className="flex flex-wrap gap-1">
              {order.services.map((service) => (
                <Badge key={service} variant={SERVICE_BADGE_VARIANT[service]}>
                  {SERVICE_LABELS[service]}
                </Badge>
              ))}
            </span>
          )}
        </MetaRow>
        <MetaRow label="Date">
          <span className={isToday(order.scheduledAt) ? 'font-semibold text-fc-red' : ''}>
            {formatDate(order.scheduledAt)}
            {isToday(order.scheduledAt) ? ' · today' : ''}
          </span>
        </MetaRow>
        <MetaRow label="Declared q-ty">
          <span className="font-semibold">
            {order.expected.qty}{' '}
            <span className="text-[11px] font-medium text-fc-muted">{order.expected.unitLabel}</span>
          </span>
        </MetaRow>
        <MetaRow label="Actual q-ty">
          {order.actual ? (
            <span className="font-semibold text-[#78350F]">
              {order.actual.qty}
              {order.actual.delta !== 0 && (
                <Badge variant="warn" className="ml-1.5">
                  Δ {order.actual.delta > 0 ? '+' : ''}
                  {order.actual.delta}
                </Badge>
              )}
            </span>
          ) : (
            EM_DASH
          )}
        </MetaRow>
        <MetaRow label="Trailer type">
          {order.trailerType ? (
            <Badge variant="done">{TRAILER_TYPE_LABELS[order.trailerType]}</Badge>
          ) : (
            EM_DASH
          )}
        </MetaRow>
      </div>
      <div className="grid grid-cols-[100px_1fr] gap-x-3.5 gap-y-1.5 text-[13px] sm:grid-cols-[130px_1fr]">
        <MetaRow label="Carrier">
          <span className="font-semibold">{order.carrierLabel}</span>
        </MetaRow>
        <MetaRow label="Phone">{order.carrierPhone ?? EM_DASH}</MetaRow>
        <MetaRow label="Truck / trailer">{truckTrailer}</MetaRow>
        <MetaRow label="Dock">
          {order.dock ? <strong className="text-fc-accent">{order.dock}</strong> : EM_DASH}
        </MetaRow>
        <MetaRow label="Assigned to">
          {order.assignedTo ? (
            <span className="font-semibold text-fc-accent">{order.assignedTo.name}</span>
          ) : (
            EM_DASH
          )}
        </MetaRow>
        <MetaRow label="Status flow">
          <span className="text-[11px] text-gray-700">
            {order.statusFlow.map((step, index) => (
              <span key={step}>
                {index > 0 && ' → '}
                {step === currentStepLabel ? <strong className="text-fc-blue">{step}</strong> : step}
              </span>
            ))}
          </span>
        </MetaRow>
        <MetaRow label="Deltas detected">
          {order.deltaCount > 0 ? (
            <span className="inline-flex flex-wrap items-center gap-1.5">
              <Badge variant="warn">{order.deltaCount} (q-ty)</Badge>
              <span className="text-[11px] text-fc-muted">see Operations below</span>
            </span>
          ) : (
            EM_DASH
          )}
        </MetaRow>
      </div>
    </Card>
  );
}
