// ED-POB-168 (EF-157): the numbers of a sentence that mentions a table, against the numbers of that table. The numbers
// are read with Lekta's own readers of units and counted people or samples; only the comparison with a table is new.
// Principle, as in summary-figures.ts: rather miss than warn wrongly. A total, a sum or difference inside one row or
// column, a share, a change and a rounded value all count as the same. A different order of magnitude is the same only
// when the units say so ("250 cm" and 2,5 in a column of metres, or a table in thousands). Not read: money, years,
// numbers without a unit, numbers written as words, counts up to ten and numbers given as approximate.
import { NUMBER_UNIT_RE } from '../src/analysis/domains.ts';
import { countedMentions } from '../src/audits/numeric-study-claims.ts';

const NUMBER_RE = /(?<![\p{L}\d]|\d[.,])(?:\d{1,3}(?:[.\u0020\u00a0\u202f]\d{3})+(?:,\d+)?|\d+(?:[.,]\d+)*)(?!\d|[.,]\d)/gu;
const PERCENT_RE = /^\s?(?:%|posto(?:taka|tka)?(?!\p{L}))/iu;
const SHARE_LABEL_RE = /%|post[oa]|udi?[oj]/iu;
/** Units easily mistaken for a word or a mark ("skupina 12 A"), as in summary-figures.ts. */
const DOUBTFUL_UNIT = /^(?:s|A|N|°)$/;
const HEDGE_RE = /(?:oko|približno|otprilike|gotovo|skoro|(?:više|manje|veći|manji|već\p{L}|manj\p{L}) od|preko|ispod|iznad|najmanje|najviše|barem|do|blizu|između|(?:između|od) \d+(?:,\d+)?\s?%? (?:i|do)|\d\s?%?\s?[-\u2010-\u2015])\s?$/iu;
const RANGE_RE = /^\s?%?\s?[-\u2010-\u2015]\s?\d/u;
/** A percentage by name; a column of shares may also hold 0,39. */
const PERCENT_LABEL_RE = /%|posto(?:t|c|(?!\p{L}))/iu;
/** The size of the units a table may use, by what they measure. Any other unit is the same only as itself. */
const UNITS = new Map(Object.entries({
  length: { mm: 1e-3, cm: 1e-2, dm: 0.1, m: 1, km: 1e3 }, mass: { mg: 1e-3, g: 1, dag: 10, kg: 1e3, t: 1e6 },
  volume: { ml: 1e-3, mL: 1e-3, cl: 1e-2, dl: 0.1, dL: 0.1, l: 1, L: 1, hl: 100 }, frequency: { Hz: 1, kHz: 1e3, MHz: 1e6, GHz: 1e9 },
  pressure: { Pa: 1, kPa: 1e3, bar: 1e5, MPa: 1e6, GPa: 1e9 }, memory: { kB: 1e-3, MB: 1, GB: 1e3, TB: 1e6 },
  voltage: { mV: 1e-3, V: 1, kV: 1e3 }, power: { W: 1, kW: 1e3, MW: 1e6 }, apparent: { VA: 1, kVA: 1e3 },
  force: { kN: 1 }, current: { mA: 1 }, time: { ms: 1 }, torque: { Nm: 1 }, turns: { rpm: 1, 'min-1': 1 }, speed: { 'm/s': 1 }, temperature: { '°C': 1 },
}).flatMap(([measures, sizes]) => Object.entries(sizes).map(([unit, size]) => [unit, { measures, size }])));
const UNIT = [...UNITS.keys()].sort((a, b) => b.length - a.length).join('|');
/** What makes another unit of it: "kg/m³", "cm²". */
const UNIT_REST = '(?:\\s?/\\s?\\p{L}+)?[²³23]?(?![\\p{L}\\p{N}])';
/** A unit in a title or a heading: a single letter only where a unit is expected ("u m", "(t)", "Masa, g"). */
const LABEL_UNIT_RE = new RegExp(`(?<![\\p{L}\\p{N}/])(?:(?=[^\\s\\p{L}]|\\p{L}[^\\s)\\],;.])|(?<=(?:(?<!\\p{L})u\\s|[([]|[,/]\\s|\\s\\/|(?:tisuć|milijun|milijard)\\p{L}*\\s|(?:tis|mil|mlrd)\\.\\s)))(${UNIT})(${UNIT_REST})`, 'gu');
const WRITTEN_UNIT_RE = new RegExp(`^\\s?(${UNIT})(${UNIT_REST})`, 'u');
/** "u tisućama", "(tis.)", "milijuni kuna"; "na tisuću stanovnika" is a rate and does not match. */
const SCALES = [[1e3, /(?<!\p{L})(?:tisuć(?:e|ama)(?!\p{L})|tis\.)/iu], [1e6, /(?<!\p{L})(?:milijun(?:i|ima)(?!\p{L})|mil\.)/iu], [1e9, /(?<!\p{L})(?:milijard(?:e|ama)(?!\p{L})|mlrd)/iu]];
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

const unitOf = (unit, rest) => (rest ? { measures: `${unit}${rest}`.replace(/\s/g, '').replace('²', '2').replace('³', '3'), size: 1 } : UNITS.get(unit));
/** The one unit a label names; undefined for none, or for two of them ("masa (kg) i visina (cm)"). */
function labelUnit(label) {
  const units = [...label.matchAll(LABEL_UNIT_RE)].map((m) => unitOf(m[1], m[2]));
  return units.every((u) => u.measures === units[0].measures && u.size === units[0].size) ? units[0] : undefined;
}
const scaleOf = (label) => SCALES.find(([, re]) => re.test(label))?.[0];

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
    const claim = (kind, length, own) => [{ kind, read, unit: own, from, to: end + length, raw: sentence.slice(from, end + length) }];
    const percent = PERCENT_RE.exec(after);
    if (percent) return read.every((n) => n.value > 0 && n.value < 100) ? claim('share', percent[0].length) : [];
    if (counted.some((c) => c.index >= from && c.index < end)) return read.some((n) => n.value >= MIN_COUNT) ? claim('count', 0) : [];
    NUMBER_UNIT_RE.lastIndex = 0;
    const unit = NUMBER_UNIT_RE.exec(`1${after.slice(0, 12)}`);
    NUMBER_UNIT_RE.lastIndex = 0;
    const written = WRITTEN_UNIT_RE.exec(after);
    return unit?.index === 0 && !DOUBTFUL_UNIT.test(unit[2]) && read.some((n) => n.value > 0)
      ? claim('measure', unit[0].length - 1, written ? unitOf(written[1], written[2]) : undefined) : [];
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
  // The unit of a cell stands in the cell, above it, beside it or in the title.
  const cellAt = (r, c) => {
    const text = rows[r]?.[c] ?? '', m = text.matchAll(NUMBER_RE).next().value;
    const labels = [header && r > 0 ? rows[0]?.[c] ?? '' : '', c > 0 ? rows[r]?.[0] ?? '' : '', title];
    const written = m && WRITTEN_UNIT_RE.exec(text.slice(m.index + m[0].length));
    return {
      numbers: [...text.matchAll(NUMBER_RE)].flatMap((n) => readings(n[0]).map((read, i) => ({ ...read, sure: i === 0 }))),
      unit: written ? unitOf(written[1], written[2]) : labels.map(labelUnit).find(Boolean),
      scale: [text, ...labels].map(scaleOf).find(Boolean) ?? 1, percent: [text, ...labels].some((label) => PERCENT_LABEL_RE.test(label)),
    };
  };
  const grid = rows.map((row, r) => row.map((_, c) => cellAt(r, c)));
  const kinds = [...grid.slice(start), ...Array.from({ length: width }, (_, c) => grid.slice(start).flatMap((row) => row[c] ?? []))];
  return {
    cells: grid.flat().flatMap(({ numbers, ...about }) => numbers.map((n) => ({ ...n, ...about, tolerance: 0.5 * 10 ** -n.decimals }))),
    // Only values of the same unit are added: kilograms and centimetres of one row are not.
    amounts: kinds.flatMap((line) => {
      const groups = new Map();
      for (const { numbers: [n], unit, scale } of line) {
        if (!n) continue;
        const key = `${unit?.measures} ${unit?.size} ${scale}`;
        groups.set(key, { unit, scale, values: [...(groups.get(key)?.values ?? []), n.value] });
      }
      return [...groups.values()].flatMap(({ unit, scale, values }) => derived(values).map((value) => ({ value, unit, scale, tolerance: 0, sure: true })));
    }),
    shares: [...shareLines.flatMap((line) => [...derived(line), ...line.map((v) => 100 - v), ...shares(line)]), ...all.flatMap(shares)],
  };
}

const OUTSIDE = 0, UNSURE = 1, SAME = 2;

/** One value of the table against one reading of the claim. */
function compared(kind, { value, own, unit }, cell) {
  if (kind === 'count') {
    if (near(value, cell.value * cell.scale, 0)) return SAME;
    // A table in thousands that does not say so.
    return [1, 1e3, 1e6].some((times) => near(value, cell.value * times, 0)) ? UNSURE : OUTSIDE;
  }
  const alike = (times) => near(value, cell.value * times, times === 1 ? Math.max(own, cell.tolerance) : own);
  if (unit && cell.unit && unit.measures === cell.unit.measures) {
    const times = cell.unit.size / unit.size;
    return alike(times * cell.scale) ? SAME : alike(times) ? UNSURE : OUTSIDE;
  }
  if (!cell.unit && alike(cell.scale)) return SAME;
  // The table names no unit, or another one: the number can be neither confirmed nor denied.
  return [0, 1, 2, 3, 6, -1, -2, -3, -6].some((power) => alike(10 ** power)) ? UNSURE : OUTSIDE;
}

function standsIn(claim, table) {
  return Math.max(OUTSIDE, ...claim.read.map(({ value, decimals }, i) => {
    const own = 0.5 * 10 ** -decimals;
    if (claim.kind === 'share') {
      return table.cells.some((n) => near(value, n.value, Math.max(own, n.tolerance)) || (!n.percent && n.value <= 1 && near(value, n.value * 100, own)))
        || table.shares.some((v) => near(value, v, own)) ? SAME : OUTSIDE;
    }
    let best = OUTSIDE;
    for (const cell of [...table.cells, ...table.amounts]) {
      const verdict = compared(claim.kind, { value, own, unit: claim.unit }, cell);
      // "3.900" is 3900 first; read as 3,9 it confirms nothing.
      best = Math.max(best, i === 0 && cell.sure ? verdict : Math.min(verdict, UNSURE));
      if (best === SAME) break;
    }
    return best;
  }));
}

/**
 * The numbers of the sentence that none of the tables holds or gives. `elsewhere` are the values of the rest of the
 * work: a count or a measure told there ("120 ispitanika" in the methodology) is not looked for in the table.
 * `checked` counts only the numbers that were really compared: with none of them the table confirms nothing. A number
 * that fits only in another unit, which the table does not name, is in neither.
 * @param {string} sentence
 * @param {readonly { rows: readonly (readonly string[])[], header: boolean, title: string }[]} tables
 * @param {ReadonlySet<number>} elsewhere
 */
export function numbersOutsideTables(sentence, tables, elsewhere) {
  const read = tables.map(readTable);
  // A table of words, or with a single number, says nothing about a number in the text.
  if (read.length === 0 || read.some((table) => table.cells.length < 2)) return { checked: 0, outside: [] };
  const claims = claimsOf(sentence).map((claim) => ({ claim, stands: Math.max(...read.map((table) => standsIn(claim, table))) }))
    .filter(({ claim, stands }) => stands === SAME || stands === OUTSIDE && (claim.kind === 'share' || !claim.read.some((n) => elsewhere.has(n.value))));
  return { checked: claims.length, outside: claims.filter(({ stands }) => stands === OUTSIDE).map(({ claim: { raw, from, to } }) => ({ raw, from, to })) };
}
