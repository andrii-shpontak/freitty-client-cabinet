import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, downloadFile, setAccessToken } from './api-client';

function jsonResponse(status: number, body: unknown): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => JSON.stringify(body),
  } as unknown as Response;
}

function blobResponse(status: number, blob: Blob): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    blob: async () => blob,
  } as unknown as Response;
}

// Shaped like the real POST /auth/refresh body (authResponseSchema): the client only
// accepts a refresh that carries the session it belongs to, since AuthProvider restores
// the signed-in user straight from it.
const REFRESHED_SESSION = {
  accessToken: 'fresh-token',
  expiresIn: 900,
  user: { id: 'u1', email: 'user1@freitty.demo', name: 'User 1', shortCode: 'U1', role: 'ADMIN' },
};

describe('downloadFile', () => {
  beforeEach(() => {
    setAccessToken('expired-token');
    vi.stubGlobal('fetch', vi.fn());
    URL.createObjectURL = vi.fn(() => 'blob:mock-url');
    URL.revokeObjectURL = vi.fn();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    setAccessToken(null);
  });

  it('refreshes an expired access token and retries the download, like apiFetch does', async () => {
    const fetchMock = fetch as unknown as ReturnType<typeof vi.fn>;
    fetchMock
      .mockResolvedValueOnce(jsonResponse(401, { message: 'Unauthorized' })) // initial download attempt
      .mockResolvedValueOnce(jsonResponse(200, REFRESHED_SESSION)) // refresh
      .mockResolvedValueOnce(blobResponse(200, new Blob(['csv-data']))); // retried download

    await downloadFile('/orders/export.csv', 'export.csv');

    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(fetchMock.mock.calls[1]?.[0]).toContain('/auth/refresh');

    const retryHeaders = fetchMock.mock.calls[2]?.[1]?.headers as Headers;
    expect(retryHeaders.get('Authorization')).toBe('Bearer fresh-token');
  });

  it('throws ApiError without retrying when the refresh itself fails', async () => {
    const fetchMock = fetch as unknown as ReturnType<typeof vi.fn>;
    fetchMock
      .mockResolvedValueOnce(jsonResponse(401, { message: 'Unauthorized' }))
      .mockResolvedValueOnce(jsonResponse(401, { message: 'Refresh failed' }));

    await expect(downloadFile('/orders/export.csv', 'export.csv')).rejects.toBeInstanceOf(ApiError);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
