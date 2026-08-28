import { getAccessToken } from '../../../../lib/api-client';

const API_BASE_URL = import.meta.env.VITE_API_URL ?? '';

/**
 * Saves `GET /orders/:number/bol.pdf`. Bypasses `apiFetch`, which only knows how
 * to parse JSON bodies, and attaches the bearer token by hand — a plain `<a href>`
 * would reach the route unauthenticated.
 */
export async function downloadBolPdf(number: string): Promise<void> {
  const token = getAccessToken();
  const res = await fetch(`${API_BASE_URL}/orders/${encodeURIComponent(number)}/bol.pdf`, {
    headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    credentials: 'include',
  });

  if (!res.ok) {
    throw new Error(`BOL export failed with status ${res.status}`);
  }

  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${number}-BOL.pdf`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
