import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { OrderListItemDto, OrderStatus, PipelineQuery, PipelineResponse } from '@freitty/contracts';
import { OrderPipeline } from './order-pipeline';

vi.mock('../../../auth/auth-context', () => ({
  useAuth: () => ({
    user: {
      id: 'u1',
      email: 'user1@freitty.demo',
      name: 'User 1',
      shortCode: 'U1',
      role: 'ADMIN',
      avatarUrl: null,
      companyName: 'Acme',
    },
    isLoading: false,
    login: vi.fn(),
    logout: vi.fn(),
  }),
}));

function card(number: string, status: OrderStatus): OrderListItemDto {
  return {
    number,
    type: 'CROSS_DOCK',
    status,
    flags: [],
    refN: null,
    subOrders: [],
    subOrderCount: 0,
    services: [],
    hubCode: 'MARKHAM',
    hubName: 'Markham Hub',
    scheduledAt: '2026-04-12T09:00:00.000Z',
    qtyLabel: '10 × Standard',
    declaredQty: 10,
    actualQty: null,
    carrierLabel: 'Self pickup',
    destination: null,
    createdBy: { shortCode: 'U2', name: 'Dispatcher', role: 'DISPATCHER' },
    nextAction: null,
    nextActionDueLabel: null,
    trailerSummary: null,
    isDraft: status === 'DRAFT',
    counts: { comments: 0, photos: 0 },
  };
}

const board: PipelineResponse = {
  columns: [
    { status: 'DRAFT', label: 'Draft', total: 0, orders: [] },
    { status: 'READY', label: 'Ready', total: 1, orders: [card('FR000002', 'READY')] },
    { status: 'IN_PROGRESS', label: 'In Progress', total: 0, orders: [] },
    { status: 'CONSOLIDATED', label: 'Consolidated', total: 0, orders: [] },
    { status: 'IN_TRANSIT', label: 'In Transit', total: 0, orders: [] },
    { status: 'DECONSOLIDATED', label: 'Deconsolidated', total: 0, orders: [] },
    { status: 'CLOSED', label: 'Closed', total: 4, orders: [card('FR000009', 'CLOSED')] },
  ],
};

const query: PipelineQuery = { tab: 'all', hub: 'ALL', dateRange: 'ALL_TIME', status: 'ANY' };

function renderBoard() {
  const calls: { url: string; init?: RequestInit }[] = [];
  const fetchMock = vi.fn((url: string, init?: RequestInit) => {
    calls.push({ url, init });
    const body = init?.method === 'POST' ? card('FR000002', 'IN_PROGRESS') : board;
    return Promise.resolve(new Response(JSON.stringify(body), { status: 200 }));
  });
  vi.stubGlobal('fetch', fetchMock);

  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <OrderPipeline query={query} />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return calls;
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('OrderPipeline', () => {
  it('sends the active filters to the board endpoint', async () => {
    const calls = renderBoard();
    await screen.findByText('FR000002');

    expect(calls[0]?.url).toContain('/orders/pipeline?tab=all&hub=ALL&dateRange=ALL_TIME&status=ANY');
  });

  it('advances a card from the keyboard with the same request a drop would send', async () => {
    const calls = renderBoard();
    await screen.findByText('FR000002');

    // The drag gesture is unreachable without a pointer, so the button is the only
    // path a keyboard or screen-reader user has to this transition.
    fireEvent.click(screen.getByRole('button', { name: 'Move FR000002 to In Progress' }));

    await waitFor(() => expect(calls.some((call) => call.init?.method === 'POST')).toBe(true));
    const post = calls.find((call) => call.init?.method === 'POST');
    expect(post?.url).toContain('/orders/FR000002/status');
    expect(post?.init?.body).toBe(JSON.stringify({ status: 'IN_PROGRESS' }));
  });

  it('offers no move control on a card that has nowhere left to go', async () => {
    renderBoard();
    await screen.findByText('FR000009');

    expect(screen.queryByRole('button', { name: /Move FR000009/ })).toBeNull();
  });

  it('labels each column with its name and its full filtered count', async () => {
    renderBoard();
    await screen.findByText('FR000002');

    expect(screen.getByRole('group', { name: 'Closed, 4 orders' })).toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'Ready, 1 orders' })).toBeInTheDocument();
  });
});
