import { OrderStatus, type OrderDetailDto } from '@freitty/contracts';
import { Button } from '../../../../../components/ui/button';
import { Spinner } from '../../../../../components/ui/spinner';

interface OrderIconBarProps {
  order: OrderDetailDto;
  onOpenChat: () => void;
  onOpenPhotos: () => void;
  onOpenTimeline: () => void;
  onOpenShare: () => void;
  onDownloadBol: () => void;
  bolPending: boolean;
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

export function OrderIconBar({
  order,
  onOpenChat,
  onOpenPhotos,
  onOpenTimeline,
  onOpenShare,
  onDownloadBol,
  bolPending,
}: OrderIconBarProps) {
  return (
    <div className="mb-4 flex flex-wrap items-center gap-2">
      <Button variant="secondary" onClick={onOpenChat} title="Order chat">
        💬 <span className="text-fc-muted">{order.counts.comments}</span>
      </Button>
      <Button variant="secondary" onClick={onOpenPhotos} title="Order photos">
        📷 <span className="text-fc-muted">{order.photos.length}/5</span>
      </Button>
      <StubButton label="$" title="Billing view is not part of this build yet" />
      <StubButton label="🖨" title="Print is not part of this build yet" />
      <StubButton label="📦" title="Packages view is not part of this build yet" />
      <Button variant="secondary" onClick={onOpenTimeline} title="Order timeline">
        🕘
      </Button>
      <div className="ml-auto flex flex-wrap gap-2">
        <Button variant="secondary" onClick={onOpenShare} title="Create a read-only share link">
          📷 Share QR
        </Button>
        <Button onClick={onDownloadBol} disabled={bolPending} title="Download the bill of lading">
          {bolPending ? <Spinner size="sm" className="border-t-white" /> : '📥'} BOL PDF
        </Button>
        <StubButton
          label="✏️ Edit"
          title={
            order.status === OrderStatus.DRAFT
              ? 'Draft editing happens in the New Order wizard'
              : 'Editing is only available for draft orders'
          }
        />
      </div>
    </div>
  );
}
