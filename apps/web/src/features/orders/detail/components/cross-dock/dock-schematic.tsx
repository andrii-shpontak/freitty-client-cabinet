import type { OrderDetailDto } from '@freitty/contracts';
import { formatDate } from '../../../../../lib/order-display';

interface DockSchematicProps {
  order: OrderDetailDto;
}

/** Static bay/trailer schematic built from CSS boxes — no image asset in the seed. */
export function DockSchematic({ order }: DockSchematicProps) {
  const bay = order.dock?.match(/\d+/)?.[0] ?? '—';
  const bayNumber = Number(bay);
  const hasBayNumber = !Number.isNaN(bayNumber);

  return (
    <div className="rounded-[10px] border border-fc-border bg-white p-3.5">
      <div className="mb-2.5 text-[11px] font-bold uppercase text-fc-muted">Your assigned dock</div>
      <div className="relative h-[150px] overflow-hidden rounded-lg bg-gradient-to-b from-[#F9FAFB] to-[#E5E7EB] p-3.5">
        <div className="absolute left-3 right-3 top-3 flex h-[22px] items-center justify-center rounded bg-fc-sidebar text-[10px] font-bold tracking-widest text-white">
          {order.hubName.toUpperCase()} HUB
        </div>
        <div className="absolute left-[30px] top-11 flex h-[50px] w-[38px] items-center justify-center rounded bg-gray-400 text-[9px] text-white">
          {hasBayNumber && bayNumber > 1 ? bayNumber - 1 : '—'}
        </div>
        <div className="absolute left-1/2 top-11 flex h-[50px] w-[70px] -translate-x-1/2 items-center justify-center rounded border-2 border-[#991B1B] bg-fc-accent text-[11px] font-bold text-white">
          DOCK {bay}
        </div>
        <div className="absolute right-[30px] top-11 flex h-[50px] w-[38px] items-center justify-center rounded bg-gray-400 text-[9px] text-white">
          {hasBayNumber ? bayNumber + 1 : '—'}
        </div>
        <div className="absolute bottom-2.5 left-1/2 flex h-7 w-14 -translate-x-1/2 items-center justify-center rounded border-2 border-fc-sidebar bg-white text-[9px] font-bold">
          🚚 {order.trailerNumber ?? '—'}
        </div>
      </div>
      <div className="mt-2.5 text-xs leading-relaxed">
        <div className="font-semibold">{order.dock ?? '—'}</div>
        {/* No dedicated "dock assigned at" timestamp on OrderDetailDto — scheduledAt stands in. */}
        <div className="text-fc-muted">Assigned {formatDate(order.scheduledAt, { withTime: true })}</div>
        <div className="mt-1 font-semibold text-fc-green">● {order.nextAction ?? 'On stock'}</div>
      </div>
    </div>
  );
}
