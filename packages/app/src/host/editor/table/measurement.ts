// ED-NOV-08: a table of measurements and what its numbers say of their own precision. It only warns: the student's
// numbers are never rewritten.
import { measurementHr as t } from "./measurement.messages.hr.ts";
import { decimalOf } from "./table-calc.ts";

export const MEASUREMENT_HEADER: readonly string[] = [t.quantity, t.value, t.uncertainty, t.unit];

/** The figures that carry meaning: leading zeros do not, nor do the closing zeros of a whole number (±100 is one). */
const significant = ({ units, decimals }: { units: bigint; decimals: number }) => {
  const digits = String(units < 0n ? -units : units).replace(/^0$/u, "");
  return (decimals === 0 ? digits.replace(/0+$/u, "") : digits).length;
};

/**
 * One sentence for each row whose value and uncertainty disagree: an uncertainty of more than two significant figures,
 * or a value written to another decimal place than its uncertainty. Rows that lack either number say nothing.
 */
export function measurementWarnings(rows: readonly (readonly string[])[]): string[] {
  if (!MEASUREMENT_HEADER.every((name, at) => rows[0]?.[at]?.trim() === name)) return [];
  return rows.flatMap((row, index) => {
    if (index === 0) return [];
    const value = decimalOf(row[1] ?? ""), uncertainty = decimalOf((row[2] ?? "").replace(/^\s*±/u, ""));
    if (!value || !uncertainty) return [];
    if (significant(uncertainty) > 2) return [t.tooPrecise(index + 1)];
    return value.decimals !== uncertainty.decimals ? [t.decimalsDiffer(index + 1)] : [];
  });
}
