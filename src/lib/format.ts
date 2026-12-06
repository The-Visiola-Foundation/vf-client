/** Thousands-separated integer, or an em dash when there is no value. */
export const fmt = (n: number | null | undefined): string =>
  n === null || n === undefined || Number.isNaN(n) ? '—' : n.toLocaleString('en-US');

/** One-decimal percentage, or an em dash. */
export const pct = (n: number | null | undefined): string =>
  n === null || n === undefined || Number.isNaN(n) ? '—' : n.toFixed(1) + '%';

/**
 * Age is derived at read time, so it is right on whatever day this is opened.
 * Returns null for missing, unparseable, or implausible dates.
 */
export function ageOf(dob: unknown): number | null {
  if (dob === null || dob === undefined || dob === '') return null;
  const d = new Date(String(dob));
  if (Number.isNaN(d.getTime())) return null;
  const now = new Date();
  let a = now.getFullYear() - d.getFullYear();
  const m = now.getMonth() - d.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < d.getDate())) a--;
  return a < 0 || a > 100 ? null : a;
}

//write a function that formats dates in the format of "dd/mm/yyyy" or returns an em dash if the date is invalid or missing
export function fmtDate(d: unknown): string {
  if (d === null || d === undefined || d === '') return '—';
  const date = new Date(String(d));
  if (Number.isNaN(date.getTime())) return '—';
  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0'); // Months are zero-based
  const year = date.getFullYear();
  return `${day}-${month}-${year}`;
}

//Write a function that changes strings to proper nouns
export function properNoun(s: unknown): string {
  if (s === null || s === undefined || s === '') return '';
  const str = String(s);
  return str.charAt(0).toUpperCase() + str.slice(1).toLowerCase();
}

/** A value is "blank" when it was never collected — never confused with zero. */
export function isBlank(v: unknown): boolean {
  return v === null || v === undefined || v === '';
}

/** Human-readable rendering of a cell value (falls back to em dash). */
export function cellText(v: unknown): string {
  if (isBlank(v)) return '';
  if (typeof v === 'boolean') return v ? 'Yes' : 'No';
  return String(v);
}

/** Currency amount: `₦` + thousands separator, 2 decimals, or em dash. */
export function fmtCurrency(
  amount: number | null | undefined,
  currency: string | null | undefined = null,
): string {
  if (amount === null || amount === undefined || Number.isNaN(amount)) return '—';
  const sym = currency === 'NGN' ? '₦' : currency ?? '₦';
  return `${sym}${amount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}
