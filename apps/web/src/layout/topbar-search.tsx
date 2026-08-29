import { useState, type FormEvent } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';

const ORDERS_PATH = '/orders';

/** Topbar search. Submits into the order list's `q` param (spec §7) — the backend matches order number, Ref N and sub-order Ref N. */
export function TopbarSearch({ autoFocus = false }: { autoFocus?: boolean }) {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();

  const urlTerm = location.pathname === ORDERS_PATH ? (searchParams.get('q') ?? '') : '';
  const [term, setTerm] = useState(urlTerm);
  // The URL owns the active search, so a `q` arriving from anywhere else (back button,
  // a link, a filter change on the list) re-seeds the box instead of being overwritten.
  const [syncedTerm, setSyncedTerm] = useState(urlTerm);
  if (syncedTerm !== urlTerm) {
    setSyncedTerm(urlTerm);
    setTerm(urlTerm);
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    const trimmed = term.trim();
    // Searching from the list keeps its other filters; searching from anywhere else starts clean.
    const params = location.pathname === ORDERS_PATH ? new URLSearchParams(searchParams) : new URLSearchParams();
    if (trimmed) {
      params.set('q', trimmed);
    } else {
      params.delete('q');
    }
    params.delete('page');
    const query = params.toString();
    navigate(query ? `${ORDERS_PATH}?${query}` : ORDERS_PATH);
  }

  return (
    <form
      role="search"
      onSubmit={handleSubmit}
      className="flex min-w-0 max-w-[420px] flex-1 items-center gap-2 rounded-lg bg-fc-bg-alt px-2.5 py-2 text-[13px] sm:px-3.5"
    >
      <button type="submit" aria-label="Search" className="text-fc-muted">
        🔍
      </button>
      <input
        type="search"
        autoFocus={autoFocus}
        value={term}
        onChange={(event) => setTerm(event.target.value)}
        aria-label="Search orders, invoices, documents"
        placeholder="Search orders, invoices, documents…"
        className="w-full min-w-0 bg-transparent text-fc-ink placeholder:text-fc-muted focus:outline-none"
      />
    </form>
  );
}
