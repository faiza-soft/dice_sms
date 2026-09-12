/**
 * Minimal CSV serializer — deliberately not a dependency. Admin exports here
 * are small (paginated-query-sized, not full-table dumps), so the only thing
 * that actually matters is correct RFC 4180 quoting, which is a few lines.
 */
export function toCsv(
  headers: string[],
  rows: Array<Array<string | number | boolean | null | undefined>>,
): string {
  const escape = (
    value: string | number | boolean | null | undefined,
  ): string => {
    const str = value === null || value === undefined ? '' : String(value);
    return /[",\n]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
  };
  const lines = [
    headers.map(escape).join(','),
    ...rows.map((row) => row.map(escape).join(',')),
  ];
  return lines.join('\r\n');
}
