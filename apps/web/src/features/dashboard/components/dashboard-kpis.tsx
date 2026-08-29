import { Link } from 'react-router-dom';
import type { DashboardSummaryDto } from '@freitty/contracts';
import { Card } from '../../../components/ui/card';

export interface DashboardKpisProps {
  summary: DashboardSummaryDto;
}

const TREND_COLOR: Record<DashboardSummaryDto['activeOrders']['direction'], string> = {
  up: 'text-fc-green',
  flat: 'text-fc-muted',
  down: 'text-fc-red',
};

const TREND_ARROW: Record<DashboardSummaryDto['activeOrders']['direction'], string> = {
  up: '▲',
  flat: '⟶',
  down: '▼',
};

export function DashboardKpis({ summary }: DashboardKpisProps) {
  const { activeOrders, completed, needAttention } = summary;

  return (
    <div className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <Card accent="blue">
        <div className="mb-1.5 text-[11px] uppercase tracking-wide text-fc-muted">Active Orders</div>
        <div className="text-2xl font-bold text-fc-sidebar">{activeOrders.value}</div>
        <div className={`mt-1 text-[11px] ${TREND_COLOR[activeOrders.direction]}`}>
          {TREND_ARROW[activeOrders.direction]} {activeOrders.deltaLabel}
        </div>
      </Card>

      <Card accent="green">
        <div className="mb-1.5 text-[11px] uppercase tracking-wide text-fc-muted">Completed (30 d)</div>
        <div className="text-2xl font-bold text-fc-sidebar">{completed.value}</div>
        <div className={`mt-1 text-[11px] ${TREND_COLOR[completed.direction]}`}>
          {TREND_ARROW[completed.direction]} {completed.deltaLabel}
        </div>
      </Card>

      <Link to="/orders?tab=alerts" className="col-span-2 block no-underline">
        <Card
          accent="red"
          className="relative h-full cursor-pointer bg-gradient-to-r from-[#FEF2F2] to-[#FEE2E2]"
          title="Orders that need your action or have alerts"
        >
          <div className="flex items-center gap-2 text-[11px] font-bold text-[#B8142A]">
            <span>⚠ Need Attention</span>
          </div>
          <div className="mt-0.5 flex flex-wrap items-baseline gap-4">
            <div>
              <div className="text-2xl font-bold text-[#B8142A]">{needAttention.value}</div>
              <div className="text-[10px] font-bold uppercase tracking-wide text-[#991B1B]">Total</div>
            </div>
            <div className="flex flex-wrap gap-2">
              {needAttention.awaitingAction > 0 && (
                <span className="rounded-lg bg-[#FED7AA] px-2 py-0.5 text-[11px] font-bold text-[#9A3412]">
                  {needAttention.awaitingAction} · awaiting your action
                </span>
              )}
              {needAttention.alerts.map((alert, index) => (
                <span key={alert.orderNumber} className="rounded-lg bg-[#FECACA] px-2 py-0.5 text-[11px] font-bold text-[#7F1D1D]">
                  {index + 1} · alert ({alert.reason} · {alert.orderNumber})
                </span>
              ))}
            </div>
          </div>
          <div className="absolute bottom-2.5 right-3 text-[11px] font-extrabold text-[#B8142A]">Open list →</div>
        </Card>
      </Link>
    </div>
  );
}
