import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { CreateOrderInput, OrderDetailDto, UpdateOrderInput } from '@freitty/contracts';
import { apiFetch } from '../../../lib/api-client';
import { queryKeys } from '../../../lib/query-keys';

/** Both list (`queryKeys.orders.all`) and dashboard KPIs shift whenever an order is created, edited, or submitted. */
function useInvalidateOrderData() {
  const queryClient = useQueryClient();
  return () => {
    void queryClient.invalidateQueries({ queryKey: queryKeys.orders.all });
    void queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.all });
  };
}

export function useCreateOrder() {
  const invalidate = useInvalidateOrderData();
  return useMutation({
    mutationFn: (input: CreateOrderInput) =>
      apiFetch<OrderDetailDto>('/orders', { method: 'POST', body: JSON.stringify(input) }),
    onSuccess: invalidate,
  });
}

export function useUpdateOrder() {
  const invalidate = useInvalidateOrderData();
  return useMutation({
    mutationFn: ({ number, input }: { number: string; input: UpdateOrderInput }) =>
      apiFetch<OrderDetailDto>(`/orders/${encodeURIComponent(number)}`, {
        method: 'PATCH',
        body: JSON.stringify(input),
      }),
    onSuccess: invalidate,
  });
}

export function useSubmitOrder() {
  const invalidate = useInvalidateOrderData();
  return useMutation({
    mutationFn: (number: string) =>
      apiFetch<OrderDetailDto>(`/orders/${encodeURIComponent(number)}/submit`, { method: 'POST' }),
    onSuccess: invalidate,
  });
}
