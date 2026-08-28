import type { OrderDetailDto } from '@freitty/contracts';
import { Button } from '../../../../../components/ui/button';

interface OrderIconBarProps {
  order: OrderDetailDto;
  onOpenTimeline: () => void;
}

interface StubButtonProps {
  label: string;
  title: string;
}

// Every "coming soon" icon renders through here so it's consistently inert
// (disabled, not just styled to look disabled) with an explanatory tooltip —
// top-level-plan.md decision 4 says stub, never fake, these actions.
function StubButton({ label, title }: StubButtonProps) {
  return (
    <Button variant="secondary" disabled title={title} className="text-fc-muted">
      {label}
    </Button>
  );
}

export function OrderIconBar({ order, onOpenTimeline }: OrderIconBarProps) {
  return (
    <div className="mb-4 flex flex-wrap items-center gap-2">
      <StubButton
        label={`💬 ${order.counts.comments}/${order.counts.comments}`}
        title="Chat is not part of this build yet"
      />
      <StubButton
        label={`📷 ${order.counts.photos}/5`}
        title="Photo uploads are handled by the warehouse app"
      />
      <StubButton label="$" title="Billing view is not part of this build yet" />
      <StubButton label="🖨" title="Print is not part of this build yet" />
      <StubButton label="📦" title="Packages view is not part of this build yet" />
      <Button variant="secondary" onClick={onOpenTimeline} title="Order timeline">
        🕘
      </Button>
      <div className="ml-auto flex gap-2">
        <StubButton label="📷 Share QR" title="Share QR is not part of this build yet" />
        <StubButton label="📥 BOL PDF" title="BOL PDF export is not part of this build yet" />
        <StubButton
          label="✏️ Edit"
          title={
            order.status === 'DRAFT'
              ? 'Draft editing happens in the New Order wizard'
              : 'Editing is only available for draft orders'
          }
        />
      </div>
    </div>
  );
}
