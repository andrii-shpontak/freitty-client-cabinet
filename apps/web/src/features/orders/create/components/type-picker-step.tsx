import clsx from 'clsx';
import { OrderType } from '@freitty/contracts';

export interface TypePickerStepProps {
  onSelect: (type: OrderType) => void;
}

interface TypeCardDef {
  type: OrderType;
  icon: string;
  title: string;
  description: string;
  features: string[];
  cta: string;
  iconBg: string;
  ctaBg: string;
}

const CARDS: TypeCardDef[] = [
  {
    type: OrderType.CROSS_DOCK,
    icon: '⇄',
    title: 'Cross-Dock',
    description: 'One trailer in, one trailer out. Freight is transloaded, staged, or picked up without a hold in storage.',
    features: ['Single ref number', 'Optional services: transload, restock, storage, pickup', 'Fastest turnaround'],
    cta: 'Start Cross-Dock →',
    iconBg: 'bg-[#EFF6FF]',
    ctaBg: 'bg-fc-blue-dark',
  },
  {
    type: OrderType.CONSOLIDATION,
    icon: '⛁',
    title: 'Consolidation',
    description: 'Multiple sub-orders combined into one master order, each with its own ref number and pallet count.',
    features: ['Dynamic sub-order list', 'Server-generated codes, e.g. FR00XXXX-1', 'Aggregated qty across sub-orders'],
    cta: 'Start Consolidation →',
    iconBg: 'bg-[#EDE9FE]',
    ctaBg: 'bg-[#5B21B6]',
  },
];

/** Matches the mockup's `.tp-card` / `.tp-wrap` type-picker (§ refs/Freitty_For_Candidate.html). */
export function TypePickerStep({ onSelect }: TypePickerStepProps) {
  return (
    <div>
      <h1 className="mb-1 text-xl font-bold text-fc-sidebar">New order</h1>
      <p className="mb-6 text-[13px] text-fc-muted">Pick the order type to continue — this determines which fields you'll fill in next.</p>
      <div
        className="grid grid-cols-1 gap-5 rounded-[14px] p-5 sm:grid-cols-2 sm:p-8"
        style={{ background: 'linear-gradient(135deg, #F7F9FC 0%, #E5EBF4 100%)' }}
      >
        {CARDS.map((card) => (
          <button
            key={card.type}
            type="button"
            onClick={() => onSelect(card.type)}
            className={clsx(
              'flex flex-col gap-4 rounded-[14px] border-2 border-transparent bg-white p-5 text-left transition-all sm:p-7',
              'hover:-translate-y-0.5 hover:border-fc-blue hover:shadow-[0_8px_24px_rgba(31,78,121,.12)]',
            )}
          >
            <span className={clsx('flex h-14 w-14 items-center justify-center rounded-xl text-2xl', card.iconBg)}>
              {card.icon}
            </span>
            <span className="text-xl font-bold text-fc-sidebar">{card.title}</span>
            <span className="text-[13px] leading-relaxed text-fc-muted">{card.description}</span>
            <ul className="mt-1 flex flex-col gap-1.5 text-xs text-gray-700">
              {card.features.map((feature) => (
                <li key={feature} className="flex gap-2">
                  <span className="font-bold text-fc-green" aria-hidden>
                    ✓
                  </span>
                  <span>{feature}</span>
                </li>
              ))}
            </ul>
            <span
              className={clsx('mt-auto rounded-lg px-4 py-2.5 text-center text-[13px] font-bold text-white', card.ctaBg)}
            >
              {card.cta}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}
