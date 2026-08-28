import { EmptyState } from '../../components/ui/empty-state';

/** Deliberate stub — settings is out of scope for this build (top-level-plan.md decision 4). */
export function SettingsPage() {
  return (
    <div className="p-6">
      <EmptyState icon="⚙️" title="Settings" description="Not part of this scope." />
    </div>
  );
}
