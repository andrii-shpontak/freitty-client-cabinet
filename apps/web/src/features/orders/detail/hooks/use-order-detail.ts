import { useQuery } from '@tanstack/react-query';
import type { OrderDetailDto } from '@freitty/contracts';
import { apiFetch, ApiError } from '../../../../lib/api-client';
import { queryKeys } from '../../../../lib/query-keys';

export function useOrderDetail(number: string) {
  return useQuery({
    queryKey: queryKeys.orders.detail(number),
    queryFn: () => apiFetch<OrderDetailDto>(`/orders/${number}`),
    enabled: number.length > 0,
    // A 404 means the order doesn't exist — retrying won't change that.
    retry: (failureCount, error) => {
      if (error instanceof ApiError && error.status === 404) return false;
      return failureCount < 2;
    },
  });
}
