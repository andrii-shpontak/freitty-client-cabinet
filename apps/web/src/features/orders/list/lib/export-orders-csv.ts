import { getAccessToken } from '../../../../lib/api-client';
import { toOrderListQuery, toQueryString, type OrderListFilters } from './list-url-state';

const API_BASE_URL = import.meta.env.VITE_API_URL ?? '';

/**
 * Streams `GET /orders/export.csv` for the current filters (page/limit dropped —
 * export always covers every matching row, not just the visible page) and saves
 * the response as a file. Bypasses `apiFetch`, which only knows how to parse JSON.
 */
export async function exportOrdersCsv(filters: OrderListFilters): Promise<void> {
  const query = new URLSearchParams(toQueryString(toOrderListQuery(filters)));
  query.delete('page');
  query.delete('limit');

  const token = getAccessToken();
  const res = await fetch(`${API_BASE_URL}/orders/export.csv?${query.toString()}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    credentials: 'include',
  });

  if (!res.ok) {
    throw new Error(`Export failed with status ${res.status}`);
  }

  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'orders.csv';
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
