import { useEffect } from 'react';
import type { OrderDetailDto } from '@freitty/contracts';
import clsx from 'clsx';
import { EmptyState } from '../../../../../components/ui/empty-state';

export type OrderPhoto = OrderDetailDto['photos'][number];

interface PhotoViewerProps {
  photos: OrderPhoto[];
  /** Index of the photo shown large; `null` keeps the viewer closed. */
  activeIndex: number | null;
  onSelect: (index: number) => void;
  onClose: () => void;
}

/**
 * Lightbox over the order's attachments. An order with no attachments still opens
 * — showing an empty state rather than a placeholder tile that implies a missing image.
 */
export function PhotoViewer({ photos, activeIndex, onSelect, onClose }: PhotoViewerProps) {
  const open = activeIndex !== null;

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  if (activeIndex === null) return null;

  const active = photos[activeIndex];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <button type="button" aria-label="Close photo" onClick={onClose} className="absolute inset-0 bg-black/70" />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Order photos"
        className="relative z-10 flex max-h-[90vh] w-[calc(100%-2rem)] max-w-2xl flex-col overflow-hidden rounded-[10px] bg-white sm:w-full"
      >
        <div className="flex min-w-0 items-center justify-between border-b border-fc-border px-4 py-3">
          <h2 className="min-w-0 truncate text-[14px] font-bold text-fc-sidebar">
            📷 Photos {photos.length > 0 && <span className="font-medium text-fc-muted">{activeIndex + 1} / {photos.length}</span>}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="-mr-1.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-fc-muted hover:bg-fc-bg-alt hover:text-fc-ink"
          >
            ✕
          </button>
        </div>

        {active ? (
          <>
            <div className="flex flex-1 items-center justify-center overflow-auto bg-fc-bg p-4">
              <img src={active.url} alt={active.label} className="max-h-[60vh] w-auto max-w-full rounded object-contain" />
            </div>
            <div className="border-t border-fc-border px-4 py-3">
              <div className="text-[13px] font-semibold text-fc-ink">{active.label}</div>
              {photos.length > 1 && (
                <div className="mt-2.5 flex gap-1.5 overflow-x-auto">
                  {photos.map((photo, index) => (
                    <button
                      key={photo.id}
                      type="button"
                      onClick={() => onSelect(index)}
                      title={photo.label}
                      className={clsx(
                        'h-[38px] w-[38px] shrink-0 overflow-hidden rounded border',
                        index === activeIndex ? 'border-fc-blue' : 'border-fc-border',
                      )}
                    >
                      <img src={photo.url} alt={photo.label} className="h-full w-full object-cover" />
                    </button>
                  ))}
                </div>
              )}
            </div>
          </>
        ) : (
          <EmptyState
            icon="📷"
            title="No photos yet"
            description="The warehouse app hasn't attached any photos to this order."
          />
        )}
      </div>
    </div>
  );
}
