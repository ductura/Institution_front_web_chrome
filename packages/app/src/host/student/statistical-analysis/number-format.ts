const nf = (decimals: number) => new Intl.NumberFormat("hr-HR", { minimumFractionDigits: decimals, maximumFractionDigits: decimals, useGrouping: false });
const COMMA = nf(2);
const ONE = nf(1);

/** Two decimals with the Croatian comma; `null`/non-finite is `null` (never 0); -0 is 0. */
export function fixed2(value: number | null): string | null {
  if (value === null || !Number.isFinite(value)) return null;
  const text = COMMA.format(Object.is(value, -0) ? 0 : value).replace(/\u2212/g, "-");
  return /^-0,00$/.test(text) ? "0,00" : text;
}

/** APA: a value that cannot exceed 1 in size (r) has no leading zero: ",62", "-,62". */
export function noLeadingZero(value: number | null): string | null {
  const text = fixed2(value);
  return text === null ? null : text.replace(/^(-?)0,/, "$1,");
}

/** A share 0..1 as a percentage with one decimal ("12,5"); `null` stays `null`. */
export function percentOne(share: number | null): string | null {
  if (share === null || !Number.isFinite(share)) return null;
  return ONE.format(Object.is(share, -0) ? 0 : share * 100).replace(/\u2212/g, "-");
}

export const integer = (value: number): string => String(Math.trunc(value));
