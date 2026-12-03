// Turns the text of form fields into the values the API takes. Text that cannot be turned is
// passed on unchanged, so that the server rejects it and its message appears next to the field
// (decision 53, practice 7).

/** Digits only, e.g. whole euros. `null` for anything else. */
export function parseWholeNumber(text: string): number | null {
  const trimmed = text.trim();
  const value = /^\d+$/.test(trimmed) ? Number(trimmed) : NaN;
  return Number.isSafeInteger(value) ? value : null;
}

/** Digits with a dot for decimals; `null` for anything else. */
export function parseDecimal(text: string): number | null {
  const trimmed = text.trim();
  return /^\d+(\.\d+)?$/.test(trimmed) ? Number(trimmed) : null;
}

/**
 * Euros with at most two decimals, as whole cents; `null` for anything else. The digits are
 * read separately, because multiplying a decimal by 100 is not exact (4.35 * 100 = 434.99999999999994).
 */
export function parseCents(text: string): number | null {
  const parts = /^(\d+)(?:\.(\d{1,2}))?$/.exec(text.trim());
  if (parts === null) return null;
  const cents = Number(parts[1]) * 100 + Number((parts[2] ?? '').padEnd(2, '0'));
  return Number.isSafeInteger(cents) ? cents : null;
}

/** The value of a `datetime-local` field (local time) as an ISO time in UTC (practice 5). */
export function localToUtc(value: string): string {
  const time = new Date(value);
  return Number.isNaN(time.getTime()) ? value : time.toISOString();
}
