import { useState, type ReactNode } from 'react';
import type { OrderDetailDto } from '@freitty/contracts';
import { OrderHeader } from './order-header';
import { OrderIconBar } from './order-icon-bar';
import { ReadOnlyBanner } from './readonly-banner';
import { OrderMetaGrid } from './order-meta-grid';
import { TimelineDrawer } from './timeline-drawer';

interface OrderDetailChromeProps {
  order: OrderDetailDto;
  children: ReactNode;
}

/**
 * Chrome shared by both detail layouts (top-level-plan.md decision 5): header,
 * icon bar, read-only banner, meta grid, and the timeline drawer. Each layout
 * supplies its own body as children — the two layouts stay separate components,
 * not branches of one mega-component.
 */
export function OrderDetailChrome({ order, children }: OrderDetailChromeProps) {
  const [timelineOpen, setTimelineOpen] = useState(false);

  return (
    <div>
      <OrderHeader order={order} />
      <OrderIconBar order={order} onOpenTimeline={() => setTimelineOpen(true)} />
      <ReadOnlyBanner />
      <OrderMetaGrid order={order} />
      {children}
      <TimelineDrawer
        orderNumber={order.number}
        open={timelineOpen}
        onClose={() => setTimelineOpen(false)}
      />
    </div>
  );
}
