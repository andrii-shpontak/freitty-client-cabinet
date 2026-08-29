import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  OrderStatus,
  type OrderDetailDto,
  type OrderListItemDto,
  type PipelineQuery,
  type PipelineResponse,
  type UpdateOrderStatusInput,
} from '@freitty/contracts';
import { apiFetch } from '../../../../lib/api-client';
import { queryKeys } from '../../../../lib/query-keys';
import { toPipelineQueryString } from './list-url-state';

export function usePipeline(query: PipelineQuery) {
  return useQuery({
    queryKey: queryKeys.orders.pipeline(query),
    queryFn: () => apiFetch<PipelineResponse>(`/orders/pipeline?${toPipelineQueryString(query)}`),
  });
}

/**
 * Drops whatever card is filed under `previousNumber` and files `card` in the column
 * matching its own status. Keyed on the old number as well as the new one because
 * DRAFT -> READY renumbers the order (DRAFT-003 becomes its real FR number).
 * `total` is the server's true column count and can exceed `orders.length`, so it is
 * adjusted by one rather than recomputed from the visible cards.
 */
function placeCard(data: PipelineResponse, previousNumber: string, card: OrderListItemDto): PipelineResponse {
  return {
    columns: data.columns.map((column) => {
      const remaining = column.orders.filter(
        (order) => order.number !== previousNumber && order.number !== card.number,
      );
      const removed = remaining.length !== column.orders.length;
      if (column.status === card.status) {
        return { ...column, orders: [card, ...remaining], total: removed ? column.total : column.total + 1 };
      }
      return removed ? { ...column, orders: remaining, total: column.total - 1 } : column;
    }),
  };
}

function moveCard(data: PipelineResponse, number: string, to: OrderStatus): PipelineResponse {
  const card = data.columns.flatMap((column) => column.orders).find((order) => order.number === number);
  if (!card) return data;
  return placeCard(data, number, { ...card, status: to, isDraft: to === OrderStatus.DRAFT });
}

export interface MoveOrderVariables {
  number: string;
  to: OrderStatus;
}

/**
 * Optimistic move against the board currently on screen. It writes through
 * `queryKeys.orders.pipeline(query)`, so it must be given the same filters the
 * visible board was fetched with — a stale key would leave the drop un-reverted.
 */
export function useMoveOrderStatus(query: PipelineQuery) {
  const queryClient = useQueryClient();
  const pipelineQueryKey = queryKeys.orders.pipeline(query);

  return useMutation({
    mutationFn: ({ number, to }: MoveOrderVariables) =>
      apiFetch<OrderDetailDto>(`/orders/${encodeURIComponent(number)}/status`, {
        method: 'POST',
        body: JSON.stringify({ status: to } satisfies UpdateOrderStatusInput),
      }),
    onMutate: async ({ number, to }: MoveOrderVariables) => {
      await queryClient.cancelQueries({ queryKey: pipelineQueryKey });
      const previous = queryClient.getQueryData<PipelineResponse>(pipelineQueryKey);
      if (previous) {
        queryClient.setQueryData(pipelineQueryKey, moveCard(previous, number, to));
      }
      return { previous };
    },
    onError: (_error, _variables, context) => {
      // A rejected move must never stay on screen: restore the exact pre-drop snapshot.
      if (context?.previous) {
        queryClient.setQueryData(pipelineQueryKey, context.previous);
      }
    },
    onSuccess: (order, { number }) => {
      // Trust the order the server actually returned over the one the drop guessed.
      queryClient.setQueryData<PipelineResponse>(pipelineQueryKey, (current) =>
        current ? placeCard(current, number, order) : current,
      );
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.orders.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.all });
    },
  });
}
