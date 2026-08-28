import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type { CommentDto } from '@freitty/contracts';
import { ChatDrawer } from './chat-drawer';

vi.mock('../../../../auth/auth-context', () => ({
  useAuth: () => ({
    user: { id: 'u1', email: 'user1@freitty.demo', name: 'User 1', shortCode: 'U1', role: 'ADMIN', avatarUrl: null, companyName: 'Acme' },
    isLoading: false,
    login: vi.fn(),
    logout: vi.fn(),
  }),
}));

const existing: CommentDto = {
  id: 'c1',
  body: 'Trailer TRL-8830 is on Dock 12.',
  createdAt: '2026-08-28T08:50:00.000Z',
  author: { shortCode: 'U6', name: 'User 6', avatarUrl: null },
};

function renderDrawer() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={queryClient}>
      <ChatDrawer orderNumber="FR001383" open onClose={vi.fn()} />
    </QueryClientProvider>,
  );
  return queryClient;
}

// jsdom ships no scrollIntoView; the drawer's auto-scroll-to-latest needs one to exist.
const realScrollIntoView = HTMLElement.prototype.scrollIntoView;
beforeAll(() => {
  HTMLElement.prototype.scrollIntoView = vi.fn();
});
afterAll(() => {
  HTMLElement.prototype.scrollIntoView = realScrollIntoView;
});

// vitest runs without `globals`, so RTL never registers its own afterEach cleanup.
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('ChatDrawer', () => {
  it('appends a posted comment to the thread', async () => {
    const created: CommentDto = {
      id: 'c2',
      body: 'On my way',
      createdAt: '2026-08-28T09:00:00.000Z',
      author: { shortCode: 'U1', name: 'User 1', avatarUrl: null },
    };
    vi.stubGlobal(
      'fetch',
      vi.fn((_url: string, init?: RequestInit) =>
        Promise.resolve(
          new Response(JSON.stringify(init?.method === 'POST' ? created : [existing]), { status: 200 }),
        ),
      ),
    );

    renderDrawer();
    expect(await screen.findByText('Trailer TRL-8830 is on Dock 12.')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Message'), { target: { value: 'On my way' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));

    expect(await screen.findByText('On my way')).toBeInTheDocument();
  });

  it('rejects an empty message through the shared zod schema rather than posting it', async () => {
    const fetchMock = vi.fn(() => Promise.resolve(new Response('[]', { status: 200 })));
    vi.stubGlobal('fetch', fetchMock);

    renderDrawer();
    await screen.findByText('No messages yet. Start the conversation.');

    fireEvent.click(screen.getByRole('button', { name: 'Send' }));

    expect(await screen.findByText('Comment cannot be empty')).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
