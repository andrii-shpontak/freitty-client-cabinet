export interface QtyCellProps {
  declaredQty: number;
  actualQty: number | null;
  qtyLabel: string;
}

/**
 * Mirrors the mockup: once a warehouse count disagrees with the declared qty,
 * the card/table stop showing the plain `qtyLabel` and instead call out the
 * actual count in orange ("20 decl · 18 act").
 */
export function QtyCell({ declaredQty, actualQty, qtyLabel }: QtyCellProps) {
  if (actualQty !== null && actualQty !== declaredQty) {
    return (
      <span>
        {declaredQty} decl · <span className="font-semibold text-fc-orange">{actualQty} act</span>
      </span>
    );
  }
  return <span>{qtyLabel || '—'}</span>;
}
