// ED-POB-168 (EF-157): the numbers of a sentence that mentions a table, against the numbers of that table. The numbers
// are read with Lekta's own readers of units and counted people or samples; only the comparison with a table is new.
// Principle, as in summary-figures.ts: rather miss than warn wrongly. A total, a sum or difference inside one row or
// column, a share, a change and a rounded value all count as the same. Not read: money, years, numbers without a unit,
// numbers written as words, counts up to ten and numbers given as approximate.
import { NUMBER_UNIT_RE } from '../src/analysis/domains.ts';
import { countedMentions } from '../src/audits/numeric-study-claims.ts';

const NUMBER_RE = /(?<![\p{L}\d]|\d[.,])(?:\d{1,3}(?:[.\u0020\u00a0\u202f]\d{3})+(?:,\d+)?|\d+(?:[.,]\d+)*)(?!\d|[.,]\d)/gu;
const PERCENT_RE = /^\s?(?:%|posto(?:taka|tka)?(?!\p{L}))/iu;
const SHARE_LABEL_RE = /%|post[oa]|udi?[oj]/iu;
/** Units easily mistaken for a word or a mark ("skupina 12 A"), as in summary-figures.ts. */
const DOUBTFUL_UNIT = /^(?:s|A|N|°)$/;
const HEDGE_RE = /(?:oko|približno|otprilike|gotovo|skoro|(?:više|manje|veći|manji|već\p{L}|manj\p{L}) od|preko|ispod|iznad|najmanje|najviše|barem|do|blizu|između|(?:između|od) \d+(?:,\d+)?\s?%? (?:i|do)|\d\s?%?\s?[-\u2010-\u2015])\s?$/iu;
const RANGE_RE = /^\s?%?\s?[-\u2010-\u2015]\s?\d/u;
const MIN_COUNT = 11;
const LONGEST = 60;

/** Every way a written number can be read: "1.250" is 1250 and 1,25. Empty for a date or a number of a chapter. */
function readings(raw) {
  const flat = raw.replace(/[\u0020\u00a0\u202f]/g, '');
  const out = [];
  if (/^\d{1,3}(?:\.\d{3})+(?:,\d+)?$/.test(flat)) out.push(flat.replace(/\./g, '').replace(',', '.'));
  if (/^\d+(?:[.,]\d+)?$/.test(flat)) out.push(flat.replace(',', '.'));
  return out.map((text) => ({ value: Number(text), decimals: (text.split('.')[1] ?? '').length }));
}

const numbersOf = (text) => [...text.matchAll(NUMBER_RE)].flatMap((m) => readings(m[0]));
const near = (a, b, tolerance) => Math.abs(a - b) <= tolerance + 1e-9;

/** The values a text holds, for "does this count stand anywhere else in the work". @param {string} text */
export const valuesIn = (text) => new Set(numbersOf(text).map((n) => n.value));

function claimsOf(sentence) {
  const counted = countedMentions(sentence);
  return [...sentence.matchAll(NUMBER_RE)].flatMap((m) => {
    const from = m.index, end = from + m[0].length, after = sentence.slice(end);
    if (HEDGE_RE.test(sentence.slice(Math.max(0, from - 40), from)) || RANGE_RE.test(after)) return [];
    const read = readings(m[0]);
    const claim = (kind, length) => [{ kind, read, from, to: end + length, raw: sentence.slice(from, end + length) }];
    const percent = PERCENT_RE.exec(after);
    if (percent) return read.every((n) => n.value > 0 && n.value < 100) ? claim('share', percent[0].length) : [];
    if (counted.some((c) => c.index >= from && c.index < end)) return read.some((n) => n.value >= MIN_COUNT) ? claim('count', 0) : [];
    NUMBER_UNIT_RE.lastIndex = 0;
    const unit = NUMBER_UNIT_RE.exec(`1${after.slice(0, 12)}`);
    NUMBER_UNIT_RE.lastIndex = 0;
    return unit?.index === 0 && !DOUBTFUL_UNIT.test(unit[2]) && read.some((n) => n.value > 0) ? claim('measure', unit[0].length - 1) : [];
  });
}

/** Sums of neighbours, sums and differences of two, and the average, inside one row or column. */
function derived(values) {
  const out = [];
  if (values.length > LONGEST) return out;
  values.forEach((first, i) => {
    let sum = first;
    for (let j = i + 1; j < values.length; j += 1) {
      sum += values[j];
      out.push(sum, sum / (j - i + 1), first + values[j], Math.abs(first - values[j]));
    }
  });
  return out;
}

/** Parts of a whole (the total, the total without a last row that is itself a total, that last cell) and changes. */
function shares(values) {
  const total = values.reduce((sum, v) => sum + v, 0);
  const last = values.at(-1) ?? 0;
  const parts = [total, total - last, last].filter((whole) => whole > 0).flatMap((whole) => values.map((v) => (v / whole) * 100));
  const changes = values.flatMap((v, i) => (i > 0 && v > 0 && values[i - 1] > 0 ? [(v / values[i - 1]) * 100, (values[i - 1] / v) * 100] : []));
  return [...parts.flatMap((p) => [p, 100 - p]), ...changes.flatMap((c) => [c, Math.abs(c - 100)])];
}

function readTable({ rows, header, title }) {
  const width = Math.max(0, ...rows.map((row) => row.length));
  const lines = [...rows.slice(header ? 1 : 0), ...Array.from({ length: width }, (_, c) => rows.slice(header ? 1 : 0).map((row) => row[c] ?? ''))];
  const columnShare = Array.from({ length: width }, (_, c) => header && SHARE_LABEL_RE.test(rows[0]?.[c] ?? ''));
  const wholeShare = SHARE_LABEL_RE.test(title);
  const isShare = (r, c) => wholeShare || columnShare[c] || SHARE_LABEL_RE.test(rows[r]?.[c] ?? '') || SHARE_LABEL_RE.test(rows[r]?.[0] ?? '');
  const shareLines = [];
  const first = (text) => numbersOf(text).slice(0, 1).map((n) => n.value);
  const start = header ? 1 : 0;
  for (let r = start; r < rows.length; r += 1) shareLines.push(rows[r].flatMap((cell, c) => (isShare(r, c) ? first(cell) : [])));
  for (let c = 0; c < width; c += 1) shareLines.push(rows.slice(start).flatMap((row, r) => (isShare(r + start, c) ? first(row[c] ?? '') : [])));
  const all = lines.map((line) => line.flatMap(first));
  return {
    cells: rows.flat().flatMap(numbersOf),
    amounts: all.flatMap(derived),
    shares: [...shareLines.flatMap((line) => [...derived(line), ...line.map((v) => 100 - v), ...shares(line)]), ...all.flatMap(shares)],
  };
}

function standsIn(claim, table) {
  return claim.read.some(({ value, decimals }) => {
    const own = 0.5 * 10 ** -decimals;
    if (claim.kind === 'share') {
      return table.cells.some((n) => near(value, n.value, Math.max(own, 0.5 * 10 ** -n.decimals)) || near(value, n.value * 100, own))
        || table.shares.some((v) => near(value, v, own));
    }
    const exact = claim.kind === 'count' ? 0 : own;
    // "2,5 m" and "250 cm", or a table in thousands, hold the same value.
    const same = (v, tolerance) => [0, 1, 2, 3, 6, -1, -2, -3, -6].some((power) => near(value, v * 10 ** power, power === 0 ? tolerance : exact));
    return table.cells.some((n) => same(n.value, claim.kind === 'count' ? 0 : Math.max(own, 0.5 * 10 ** -n.decimals))) || table.amounts.some((v) => same(v, exact));
  });
}

/**
 * The numbers of the sentence that none of the tables holds or gives. `elsewhere` are the values of the rest of the
 * work: a count or a measure told there ("120 ispitanika" in the methodology) is not looked for in the table.
 * `checked` counts only the numbers that were really compared: with none of them the table confirms nothing.
 * @param {string} sentence
 * @param {readonly { rows: readonly (readonly string[])[], header: boolean, title: string }[]} tables
 * @param {ReadonlySet<number>} elsewhere
 */
export function numbersOutsideTables(sentence, tables, elsewhere) {
  const read = tables.map(readTable);
  // A table of words, or with a single number, says nothing about a number in the text.
  if (read.length === 0 || read.some((table) => table.cells.length < 2)) return { checked: 0, outside: [] };
  const claims = claimsOf(sentence).map((claim) => ({ claim, stands: read.some((table) => standsIn(claim, table)) }))
    .filter(({ claim, stands }) => stands || claim.kind === 'share' || !claim.read.some((n) => elsewhere.has(n.value)));
  return { checked: claims.length, outside: claims.filter(({ stands }) => !stands).map(({ claim: { raw, from, to } }) => ({ raw, from, to })) };
}
