import { useState, type ReactNode } from 'react';
import type { OrderDetailDto } from '@freitty/contracts';
import { OrderHeader } from './order-header';
import { OrderIconBar } from './order-icon-bar';
import { ReadOnlyBanner } from './readonly-banner';
import { OrderMetaGrid } from './order-meta-grid';
import { TimelineDrawer } from './timeline-drawer';
import { ChatDrawer } from './chat-drawer';
import { PhotoViewer } from './photo-viewer';
import { ShareQrModal } from './share-qr-modal';
import { useBolDownload, useShareLink } from '../../hooks/use-order-actions';

interface OrderDetailChromeProps {
  order: OrderDetailDto;
  children: ReactNode;
}

/**
 * Chrome shared by both detail layouts (top-level-plan.md decision 5): header,
 * icon bar, read-only banner, meta grid, and every icon-bar surface (chat, photos,
 * timeline, share link, BOL). Each layout supplies its own body as children — the
 * two layouts stay separate components, not branches of one mega-component.
 */
export function OrderDetailChrome({ order, children }: OrderDetailChromeProps) {
  const [timelineOpen, setTimelineOpen] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [photoIndex, setPhotoIndex] = useState<number | null>(null);
  const bolDownload = useBolDownload(order.number);
  const shareLink = useShareLink(order.number);

  return (
    <div>
      <OrderHeader order={order} />
      <OrderIconBar
        order={order}
        onOpenChat={() => setChatOpen(true)}
        onOpenPhotos={() => setPhotoIndex(0)}
        onOpenTimeline={() => setTimelineOpen(true)}
        onOpenShare={() => {
          setShareOpen(true);
          shareLink.mutate();
        }}
        onDownloadBol={() => bolDownload.mutate()}
        bolPending={bolDownload.isPending}
      />
      {bolDownload.isError && (
        <p className="mb-3.5 text-[12px] font-medium text-fc-red">
          {bolDownload.error instanceof Error ? bolDownload.error.message : 'Could not generate the BOL.'}
        </p>
      )}
      <ReadOnlyBanner />
      <OrderMetaGrid order={order} />
      {children}
      <TimelineDrawer
        orderNumber={order.number}
        open={timelineOpen}
        onClose={() => setTimelineOpen(false)}
      />
      <ChatDrawer orderNumber={order.number} open={chatOpen} onClose={() => setChatOpen(false)} />
      {shareOpen && (
        <ShareQrModal
          orderNumber={order.number}
          link={shareLink.data}
          isPending={shareLink.isPending}
          error={shareLink.error}
          onRetry={() => shareLink.mutate()}
          onClose={() => {
            setShareOpen(false);
            shareLink.reset();
          }}
        />
      )}
      <PhotoViewer
        photos={order.photos}
        activeIndex={photoIndex}
        onSelect={setPhotoIndex}
        onClose={() => setPhotoIndex(null)}
      />
    </div>
  );
}
