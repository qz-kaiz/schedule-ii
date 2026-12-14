/**
 * In-game money is stored as integer cents so balances never pick up floating-point drift.
 * Game data is authored in whole dollars for readability; convert at the boundary.
 */
export type Cents = number;

/** Converts a dollar amount (may be fractional) to integer cents, rounding half away from zero. */
export function dollarsToCents(dollars: number): Cents {
  // `1.005 * 100` is 100.49999999999999 in binary floating point. Trimming to 15 significant
  // digits (the precision a double reliably holds) restores 100.5 before rounding. Past 1e15
  // cents that trim would drop whole cents, and there are no fractions left to fix anyway.
  const raw = Math.abs(dollars) * 100;
  const cents = Math.round(raw < 1e15 ? Number(raw.toPrecision(15)) : raw);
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
