import type { ActivityGranularity, OrderListQuery, PipelineQuery } from '@freitty/contracts';

/** Typed TanStack Query key factory — keep every feature's query keys colliding on purpose, not by accident. */
export const queryKeys = {
  dashboard: {
    all: ['dashboard'] as const,
    summary: (period: string) => ['dashboard', 'summary', period] as const,
    activity: (granularity: ActivityGranularity) => ['dashboard', 'activity', granularity] as const,
  },
  orders: {
    all: ['orders'] as const,
    list: (query: Partial<OrderListQuery>) => ['orders', 'list', query] as const,
    // Nested under `orders` so every existing order invalidation also refreshes the board.
    pipeline: (query: PipelineQuery) => ['orders', 'pipeline', query] as const,
    detail: (number: string) => ['orders', 'detail', number] as const,
    timeline: (number: string) => ['orders', 'timeline', number] as const,
  },
  hubs: {
    all: () => ['hubs'] as const,
  },
  carriers: {
    all: () => ['carriers'] as const,
  },
  auth: {
    me: () => ['auth', 'me'] as const,
  },
  health: {
    all: () => ['health'] as const,
  },
} as const;
