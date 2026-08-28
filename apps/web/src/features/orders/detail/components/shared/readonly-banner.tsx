export function ReadOnlyBanner() {
  return (
    <div className="mb-3.5 flex items-center gap-2.5 rounded-lg border border-l-[3px] border-[#FDE68A] border-l-[#F59E0B] bg-[#FFFBEB] px-3.5 py-2.5 text-[12px] text-[#78350F]">
      <span className="text-base" aria-hidden>
        ℹ️
      </span>
      <span>
        <strong>Read-only:</strong> Transfer between hubs is handled by the call center only. Use
        Chat to request one.
      </span>
    </div>
  );
}
