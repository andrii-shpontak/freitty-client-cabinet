import { UserRole, type ServiceType } from '@freitty/contracts';
import { SERVICE_LABELS } from '../../../lib/domain-labels';

export function roleLabel(role: UserRole): string {
  return role === UserRole.ADMIN ? 'Admin' : 'Dispatcher';
}

export function serviceLabel(service: ServiceType): string {
  return SERVICE_LABELS[service];
}

// Fixed per-user avatar colors for the seeded U1-U6 fixture (mirrors the mockup's
// .oc-by .ava.u1..u4 palette); any other shortCode cycles through the same hues
// deterministically so newly created users still get a stable color.
const AVATAR_PALETTE = ['#5B21B6', '#0EA5E9', '#16A34A', '#D97706', '#DB2777', '#0891B2'];

export function avatarColor(shortCode: string): string {
  const known: Record<string, string> = { U1: '#5B21B6', U2: '#0EA5E9', U3: '#16A34A', U4: '#D97706' };
  const knownColor = known[shortCode];
  if (knownColor) return knownColor;

  let hash = 0;
  for (let i = 0; i < shortCode.length; i++) hash = (hash * 31 + shortCode.charCodeAt(i)) >>> 0;
  return AVATAR_PALETTE[hash % AVATAR_PALETTE.length] ?? '#5B21B6';
}
