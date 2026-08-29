import clsx from 'clsx';
import type { WizardStep } from '../order-form-types';

const STEPS: { step: WizardStep; label: string }[] = [
  { step: 1, label: 'Choose type' },
  { step: 2, label: 'Order details' },
  { step: 3, label: 'Review & create' },
];

export interface StepIndicatorProps {
  current: WizardStep;
}

/** Mirrors the mockup's `.wz` wizard header: numbered circles, done/active states. */
export function StepIndicator({ current }: StepIndicatorProps) {
  return (
    <div className="flex rounded-t-[10px] border-b border-fc-border bg-fc-bg px-3 py-4 sm:px-6">
      {STEPS.map(({ step, label }) => {
        const isActive = step === current;
        const isDone = step < current;
        return (
          <div
            key={step}
            className={clsx(
              'flex min-w-0 flex-1 items-center gap-2.5 text-xs',
              isActive ? 'font-bold text-fc-sidebar' : 'text-fc-muted',
            )}
          >
            <span
              className={clsx(
                'flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold',
                isDone && 'bg-fc-green text-white',
                isActive && 'bg-fc-blue text-white',
                !isActive && !isDone && 'bg-fc-border text-fc-muted',
              )}
            >
              {isDone ? '✓' : step}
            </span>
            <span className={clsx('truncate', !isActive && 'hidden sm:inline')}>{label}</span>
          </div>
        );
      })}
    </div>
  );
}
