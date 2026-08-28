import { useQuery } from '@tanstack/react-query';
import type { SharedOrderDto } from '@freitty/contracts';
import { ApiError } from '../../../lib/api-client';

const API_BASE_URL = import.meta.env.VITE_API_URL ?? '';

/**
 * Deliberately not `apiFetch`: the share page is public, and sending the bearer
 * token (or triggering its refresh dance on a 401) would tie an anonymous
 * recipient's view to whoever happens to be logged in on that browser.
 */
async function fetchSharedOrder(token: string): Promise<SharedOrderDto> {
  const res = await fetch(`${API_BASE_URL}/orders/shared/${encodeURIComponent(token)}`);
  if (!res.ok) {
    throw new ApiError(res.status, null);
  }
  return (await res.json()) as SharedOrderDto;
}

export function useSharedOrder(token: string) {
  return useQuery({
    queryKey: ['shared-order', token] as const,
    queryFn: () => fetchSharedOrder(token),
    enabled: token.length > 0,
    // A dead or expired token stays dead — retrying only delays the error state.
    retry: (failureCount, error) => {
      if (error instanceof ApiError && error.status < 500) return false;
      return failureCount < 2;
    },
  });
}
