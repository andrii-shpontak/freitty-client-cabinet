import { useState } from 'react';
import { PhotoViewer, type OrderPhoto } from './photo-viewer';

interface PhotoStripProps {
  photos: OrderPhoto[];
  /** Thumbnails rendered before the "+N" overflow tile. */
  max?: number;
}

/** The mockup's `📷 📷 +3` row on the Warehouse-note card, wired to real attachments. */
export function PhotoStrip({ photos, max = 2 }: PhotoStripProps) {
  const [activeIndex, setActiveIndex] = useState<number | null>(null);

  if (photos.length === 0) return null;

  const shown = photos.slice(0, max);
  const overflow = photos.length - shown.length;

  return (
    <>
      <div className="mt-1.5 flex gap-1">
        {shown.map((photo, index) => (
          <button
            key={photo.id}
            type="button"
            title={photo.label}
            onClick={() => setActiveIndex(index)}
            className="h-[34px] w-[34px] overflow-hidden rounded border border-fc-border"
          >
            <img src={photo.url} alt={photo.label} className="h-full w-full object-cover" />
          </button>
        ))}
        {overflow > 0 && (
          <button
            type="button"
            onClick={() => setActiveIndex(shown.length)}
            className="flex h-[34px] w-[34px] items-center justify-center rounded bg-fc-border text-[11px] text-fc-muted"
          >
            +{overflow}
          </button>
        )}
      </div>
      <PhotoViewer
        photos={photos}
        activeIndex={activeIndex}
        onSelect={setActiveIndex}
        onClose={() => setActiveIndex(null)}
      />
    </>
  );
}
