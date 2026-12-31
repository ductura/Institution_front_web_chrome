// Which source files make up a built chunk, read from its source map. Bytes are bytes of the shipped (minified) code.
const DIGITS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

/** One line of "mappings": the segments as [column, source index or null]; the source index runs across lines. */
function segments(line, state) {
  let column = 0;
  return line.split(",").filter(Boolean).map((segment) => {
    const fields = [];
    let value = 0, shift = 0;
    for (const char of segment) {
      const digit = DIGITS.indexOf(char);
      value += (digit & 31) * 2 ** shift;
      if (digit & 32) { shift += 5; continue; }
      fields.push(value % 2 ? -Math.floor(value / 2) : Math.floor(value / 2));
      value = 0;
      shift = 0;
    }
    column += fields[0];
    if (fields.length === 1) return [column, null];
    state.source += fields[1];
    return [column, state.source];
  });
}

/** A source map, plain or in sections, as flat maps with the line and column where each begins. */
const parts = (map) => map.sections
  ? map.sections.map(({ offset, map: inner }) => ({ line: offset.line, column: offset.column, map: inner }))
  : [{ line: 0, column: 0, map }];

/** Source name → bytes of the code; what no source claims is under "(bez izvora)". */
export function sourceBytes(code, map) {
  // Minified code puts many sections on one line: a segment ends where the next one begins, whosever it is.
  const starts = [];
  for (const part of parts(map)) {
    const state = { source: 0 };
    part.map.mappings.split(";").forEach((mapping, at) => {
      const shift = at === 0 ? part.column : 0;
      const list = starts[part.line + at] ??= [];
      for (const [column, source] of segments(mapping, state))
        list.push([column + shift, source === null ? null : moduleName(part.map.sources[source] ?? "(bez izvora)")]);
    });
  }
  const taken = new Map();
  let claimed = 0;
  code.split("\n").forEach((line, at) => {
    const list = (starts[at] ?? []).sort((a, b) => a[0] - b[0]);
    list.forEach(([column, name], index) => {
      if (name === null) return;
      const bytes = Buffer.byteLength(line.slice(column, list[index + 1]?.[0] ?? line.length));
      taken.set(name, (taken.get(name) ?? 0) + bytes);
      claimed += bytes;
    });
  });
  const rest = Buffer.byteLength(code) - claimed;
  if (rest > 0) taken.set("(bez izvora)", (taken.get("(bez izvora)") ?? 0) + rest);
  return taken;
}

/** A package by its name, one of ours by its path from the repository root. */
export function moduleName(source) {
  const path = decodeURIComponent(source).replace(/^turbopack:\/\/\/(\[project\]\/)?/, "");
  const at = path.lastIndexOf("node_modules/");
  if (at < 0) return path.replace(/^(\.\.?\/)+/, "");
  const [first, second] = path.slice(at + "node_modules/".length).split("/");
  return first.startsWith("@") ? `${first}/${second}` : first;
}

/** The largest first; with a base, also every module that changed by `floor` bytes or more. */
export function report(now, base, top = 25, floor = 1000) {
  const largest = Object.entries(now).sort((a, b) => b[1] - a[1]).slice(0, top);
  const changed = base
    ? [...new Set([...Object.keys(now), ...Object.keys(base)])]
      .map((name) => [name, (now[name] ?? 0) - (base[name] ?? 0)])
      .filter(([, by]) => Math.abs(by) >= floor)
      .sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))
    : [];
  const total = (map) => Object.values(map).reduce((sum, bytes) => sum + bytes, 0);
  return { largest, changed, total: total(now), difference: base ? total(now) - total(base) : null };
}
