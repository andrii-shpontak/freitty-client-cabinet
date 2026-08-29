import { describe, expect, it } from 'vitest';
import {
  filtersToSearchParams,
  readOrderListFilters,
  toOrderListQuery,
  toQueryString,
  type OrderListFilters,
} from './list-url-state';

function roundTrip(search: string): string {
  return toQueryString(toOrderListQuery(readOrderListFilters(new URLSearchParams(search))));
}

describe('readOrderListFilters', () => {
  it('carries the topbar search term through to the API query', () => {
    const filters = readOrderListFilters(new URLSearchParams('q=FR001383'));

    expect(filters.q).toBe('FR001383');
    expect(toOrderListQuery(filters).q).toBe('FR001383');
    expect(new URLSearchParams(roundTrip('q=FR001383')).get('q')).toBe('FR001383');
  });

  it('treats a blank or whitespace-only q as no search at all', () => {
    expect(readOrderListFilters(new URLSearchParams('q=')).q).toBeUndefined();
    expect(readOrderListFilters(new URLSearchParams('q=%20%20')).q).toBeUndefined();
    expect(new URLSearchParams(roundTrip('q=%20%20')).has('q')).toBe(false);
  });
});

describe('filtersToSearchParams', () => {
  it('keeps an active search when another filter changes', () => {
    const filters = readOrderListFilters(new URLSearchParams('q=FR001383&view=table'));

    const next = filtersToSearchParams({ ...filters, hub: 'TORONTO', page: 1 });

    expect(next.get('q')).toBe('FR001383');
    expect(next.get('hub')).toBe('TORONTO');
    expect(next.get('view')).toBe('table');
  });

  it('drops q from the URL once the search is cleared', () => {
    const filters: OrderListFilters = { ...readOrderListFilters(new URLSearchParams('q=FR001383')), q: undefined };

    expect(filtersToSearchParams(filters).has('q')).toBe(false);
  });
});
