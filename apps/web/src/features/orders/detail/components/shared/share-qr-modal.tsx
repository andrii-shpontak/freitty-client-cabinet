import { useState } from 'react';
import type { ShareLinkDto } from '@freitty/contracts';
import { Button } from '../../../../../components/ui/button';
import { Spinner } from '../../../../../components/ui/spinner';
import { ErrorState } from '../../../../../components/ui/error-state';
import { formatDate } from '../../../../../lib/order-display';
import { Modal } from './modal';

interface ShareQrModalProps {
  orderNumber: string;
  link: ShareLinkDto | undefined;
  isPending: boolean;
  error: Error | null;
  onRetry: () => void;
  onClose: () => void;
}

/**
 * Presentational — the owning chrome mints the link (`POST /orders/:number/share`)
 * in the click handler so this stays free of open/close effects.
 */
export function ShareQrModal({ orderNumber, link, isPending, error, onRetry, onClose }: ShareQrModalProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link.url);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  return (
    <Modal title={`Share ${orderNumber}`} open onClose={onClose}>
      {isPending && (
        <div className="flex justify-center py-10">
          <Spinner />
        </div>
      )}

      {error && <ErrorState message={error.message} onRetry={onRetry} />}

      {link && (
        <div className="flex flex-col items-center gap-3.5">
          {/* The API returns ready-made SVG markup so the client needs no QR library. */}
          <div
            className="rounded-lg border border-fc-border bg-white p-3 [&>svg]:h-[180px] [&>svg]:w-[180px]"
            dangerouslySetInnerHTML={{ __html: link.qrSvg }}
          />
          <div className="w-full break-all rounded-md bg-fc-bg px-3 py-2 text-[12px] text-fc-ink">{link.url}</div>
          <Button variant="secondary" onClick={() => void handleCopy()}>
            {copied ? '✓ Copied' : '⧉ Copy link'}
          </Button>
          <p className="text-[11px] text-fc-muted">
            Read-only link · expires {formatDate(link.expiresAt, { withTime: true })}
          </p>
        </div>
      )}
    </Modal>
  );
}
