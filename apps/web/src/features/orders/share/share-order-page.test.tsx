import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { SharedOrderDto } from '@freitty/contracts';
import { SharePage } from './share-order-page';

const consolidation: SharedOrderDto = {
  number: 'FR001725',
  type: 'CONSOLIDATION',
  status: 'READY',
  refN: null,
  hubName: 'Markham',
  scheduledAt: '2026-08-28T12:00:00.000Z',
  qtyLabel: '3 Std',
  destination: null,
  carrierLabel: 'R-way Transport Inc.',
  trailerSummary: null,
  subOrders: [{ code: 'FR001725-1', refN: 'REF-1006', palletQty: 3, flags: [] }],
};

function renderSharePage() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={['/share/token-123']}>
        <Routes>
          <Route path="/share/:token" element={<SharePage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

// vitest runs without `globals`, so RTL never registers its own afterEach cleanup.
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('SharePage', () => {
  it('renders the shipment card and sub-orders for a live token', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response(JSON.stringify(consolidation), { status: 200 })),
    );

    renderSharePage();

    expect(await screen.findByText('FR001725')).toBeInTheDocument();
    expect(screen.getByText('Consolidation')).toBeInTheDocument();
    expect(screen.getByText('R-way Transport Inc.')).toBeInTheDocument();
    expect(screen.getByText('FR001725-1')).toBeInTheDocument();
  });

  it('never sends an Authorization header — the page is public', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(new Response(JSON.stringify(consolidation), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    renderSharePage();
    await screen.findByText('FR001725');

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0]?.[1]).toBeUndefined();
  });

  it('shows a dead-link state instead of crashing on an expired token', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('{}', { status: 404 })));

    renderSharePage();

    expect(await screen.findByText('This link is no longer valid')).toBeInTheDocument();
  });
});
