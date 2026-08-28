import { useQuery } from '@tanstack/react-query';
import type { CarrierDto, HubDto, OrderDetailDto } from '@freitty/contracts';
import { apiFetch } from '../../../lib/api-client';
import { queryKeys } from '../../../lib/query-keys';

export function useHubs() {
  return useQuery({
    queryKey: queryKeys.hubs.all(),
    queryFn: () => apiFetch<HubDto[]>('/hubs'),
    staleTime: 5 * 60_000,
  });
}

export function useCarriers() {
  return useQuery({
    queryKey: queryKeys.carriers.all(),
    queryFn: () => apiFetch<CarrierDto[]>('/carriers'),
    staleTime: 5 * 60_000,
  });
}

/** `draftNumber` is null outside `?draft=` edit mode — the query stays disabled. */
export function useDraftOrder(draftNumber: string | null) {
  return useQuery({
    queryKey: queryKeys.orders.detail(draftNumber ?? ''),
    queryFn: () => apiFetch<OrderDetailDto>(`/orders/${encodeURIComponent(draftNumber as string)}`),
    enabled: draftNumber !== null,
  });
}
