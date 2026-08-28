import { useQuery } from '@tanstack/react-query';
import type { OrderTimelineEntryDto } from '@freitty/contracts';
import { apiFetch } from '../../../../lib/api-client';
import { queryKeys } from '../../../../lib/query-keys';

/** `enabled` gates the fetch until the timeline drawer is actually opened. */
export function useOrderTimeline(number: string, enabled: boolean) {
  return useQuery({
    queryKey: queryKeys.orders.timeline(number),
    queryFn: () => apiFetch<OrderTimelineEntryDto[]>(`/orders/${number}/timeline`),
    enabled,
  });
}
