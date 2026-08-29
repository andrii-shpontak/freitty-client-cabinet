import { downloadFile } from '../../../../lib/api-client';
import { toOrderListQuery, toQueryString, type OrderListFilters } from './list-url-state';

/**
 * Streams `GET /orders/export.csv` for the current filters (page/limit dropped —
 * export always covers every matching row, not just the visible page) and saves
 * the response as a file.
 */
export function exportOrdersCsv(filters: OrderListFilters): Promise<void> {
  const query = new URLSearchParams(toQueryString(toOrderListQuery(filters)));
  query.delete('page');
  query.delete('limit');
  return downloadFile(`/orders/export.csv?${query.toString()}`, 'orders.csv');
}
