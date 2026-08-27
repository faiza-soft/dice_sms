/** Money is always integer cents on the wire — this is the one place that turns it into a display string. */
export function formatPrice(cents: number): string {
  const sign = cents < 0 ? '-' : '';
  return `${sign}$${(Math.abs(cents) / 100).toFixed(2)}`;
}

export function formatDate(iso: string): string {
  return new Date(iso).toLocaleString();
}
