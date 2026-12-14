/**
 * In-game money is stored as integer cents so balances never pick up floating-point drift.
 * Game data is authored in whole dollars for readability; convert at the boundary.
 */
export type Cents = number;

/** Converts a dollar amount (may be fractional) to integer cents, rounding half away from zero. */
export function dollarsToCents(dollars: number): Cents {
  const cents = Math.round(Math.abs(dollars) * 100);
  return dollars < 0 ? -cents : cents;
}

export function centsToDollars(cents: Cents): number {
  return cents / 100;
}

/** Formats cents as a HUD-style dollar string, e.g. 4258000 -> "$42,580". */
export function formatMoney(cents: Cents, options: { showCents?: boolean } = {}): string {
  const { showCents = false } = options;
  const sign = cents < 0 ? '-' : '';
  const abs = Math.abs(cents);
  const dollars = showCents ? abs / 100 : Math.floor(abs / 100);
  const formatted = dollars.toLocaleString('en-US', {
    minimumFractionDigits: showCents ? 2 : 0,
    maximumFractionDigits: showCents ? 2 : 0,
  });
  return `${sign}$${formatted}`;
}
