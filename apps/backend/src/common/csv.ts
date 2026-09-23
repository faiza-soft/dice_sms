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
    let str = value === null || value === undefined ? '' : String(value);
    // ADR-007: CSV formula injection — Excel/Sheets treat a cell whose text
    // starts with =, +, -, or @ as a formula to evaluate on open, which lets
    // a string field an admin exports (a user's display name, say) run
    // arbitrary spreadsheet logic on whoever opens the file. Only STRING
    // values can carry attacker-controlled text like that, so only string
    // values get neutralized — a leading '-' on a genuine number (this
    // codebase stores charges as negative amountCents/balanceAfterCents) is
    // real data, not a formula, and must round-trip unchanged.
    if (typeof value === 'string' && /^[=+\-@]/.test(str)) {
      str = `'${str}`;
    }
    return /[",\n]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
  };
  const lines = [
    headers.map(escape).join(','),
    ...rows.map((row) => row.map(escape).join(',')),
  ];
  return lines.join('\r\n');
}
