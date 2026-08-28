import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { CommentDto, CreateCommentInput, OrderDetailDto } from '@freitty/contracts';
import { apiFetch } from '../../../../lib/api-client';
import { queryKeys } from '../../../../lib/query-keys';

// Derived from `orders.all` rather than added to the shared key factory so the
// thread still falls inside the orders invalidation subtree.
function commentsKey(number: string) {
  return [...queryKeys.orders.all, 'comments', number] as const;
}

/** `enabled` gates the fetch until the chat drawer is actually opened. */
export function useOrderComments(number: string, enabled: boolean) {
  return useQuery({
    queryKey: commentsKey(number),
    queryFn: () => apiFetch<CommentDto[]>(`/orders/${encodeURIComponent(number)}/comments`),
    enabled,
  });
}

export function useCreateComment(number: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: CreateCommentInput) =>
      apiFetch<CommentDto>(`/orders/${encodeURIComponent(number)}/comments`, {
        method: 'POST',
        body: JSON.stringify(input),
      }),
    onSuccess: (created) => {
      queryClient.setQueryData<CommentDto[]>(commentsKey(number), (previous) => [
        ...(previous ?? []),
        created,
      ]);
      // The icon-bar badge reads OrderDetailDto.counts.comments, which the POST
      // response doesn't carry — bump it here instead of refetching the order.
      queryClient.setQueryData<OrderDetailDto>(queryKeys.orders.detail(number), (previous) =>
        previous
          ? { ...previous, counts: { ...previous.counts, comments: previous.counts.comments + 1 } }
          : previous,
      );
    },
  });
}
