import { useMutation, useQueryClient } from '@tanstack/react-query';
import type {
  CreateOperationInput,
  CreateSupplyInput,
  OrderDetailDto,
  ShareLinkDto,
} from '@freitty/contracts';
import { apiFetch, downloadFile } from '../../../../lib/api-client';
import { queryKeys } from '../../../../lib/query-keys';

/**
 * `POST /operations` and `POST /supplies` both answer with the whole refreshed
 * `OrderDetailDto`, so the cache is seeded from the response instead of being
 * invalidated into a second round trip. The list and dashboard still need one,
 * since operation and supply totals feed both.
 */
function useOrderDetailWriter(number: string) {
  const queryClient = useQueryClient();
  return (order: OrderDetailDto) => {
    queryClient.setQueryData(queryKeys.orders.detail(number), order);
    void queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.all });
  };
}

export function useAddOperation(number: string) {
  const writeOrder = useOrderDetailWriter(number);
  return useMutation({
    mutationFn: (input: CreateOperationInput) =>
      apiFetch<OrderDetailDto>(`/orders/${encodeURIComponent(number)}/operations`, {
        method: 'POST',
        body: JSON.stringify(input),
      }),
    onSuccess: writeOrder,
  });
}

export function useAddSupply(number: string) {
  const writeOrder = useOrderDetailWriter(number);
  return useMutation({
    mutationFn: (input: CreateSupplyInput) =>
      apiFetch<OrderDetailDto>(`/orders/${encodeURIComponent(number)}/supplies`, {
        method: 'POST',
        body: JSON.stringify(input),
      }),
    onSuccess: writeOrder,
  });
}

export function useShareLink(number: string) {
  return useMutation({
    mutationFn: () =>
      apiFetch<ShareLinkDto>(`/orders/${encodeURIComponent(number)}/share`, { method: 'POST' }),
  });
}

export function useBolDownload(number: string) {
  return useMutation({
    mutationFn: () => downloadFile(`/orders/${encodeURIComponent(number)}/bol.pdf`, `${number}-BOL.pdf`),
  });
}
