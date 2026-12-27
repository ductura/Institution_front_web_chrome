/**
 * TEH-62: whether both sides of a chemical equation written with `\ce{...}` hold the same atoms and charge. A help
 * to the student, never a grade, and it says nothing about whether the reaction can happen. Anything it cannot
 * read for certain (isotopes, unknown symbols, variables, more than one arrow) gives null, so nothing is said.
 */
const ELEMENTS = new Set((
  "H He Li Be B C N O F Ne Na Mg Al Si P S Cl Ar K Ca Sc Ti V Cr Mn Fe Co Ni Cu Zn Ga Ge As Se Br Kr Rb Sr Y Zr Nb Mo Tc Ru Rh Pd Ag Cd " +
  "In Sn Sb Te I Xe Cs Ba La Ce Pr Nd Pm Sm Eu Gd Tb Dy Ho Er Tm Yb Lu Hf Ta W Re Os Ir Pt Au Hg Tl Pb Bi Po At Rn Fr Ra Ac Th Pa U Np Pu " +
  "Am Cm Bk Cf Es Fm Md No Lr Rf Db Sg Bh Hs Mt Ds Rg Cn Nh Fl Mc Lv Ts Og"
).split(" "));

/** Atoms by symbol; the charge is counted under `""`. */
type Count = Map<string, number>;
const add = (into: Count, from: Count, times: number) => {
  for (const [key, value] of from) into.set(key, (into.get(key) ?? 0) + value * times);
};

/** A run of symbols and bracketed groups from `at`; stops at the closing bracket or where it cannot read on. */
function group(text: string, at: number): { count: Count; end: number } | null {
  const count: Count = new Map();
  let i = at;
  while (i < text.length) {
    let part: Count;
    if (text[i] === "(" || text[i] === "[") {
      const inner = group(text, i + 1);
      if (!inner || text[inner.end] !== (text[i] === "(" ? ")" : "]")) return null;
      part = inner.count;
      i = inner.end + 1;
    } else {
      const symbol = /^[A-Z][a-z]?/.exec(text.slice(i))?.[0];
      if (!symbol) break;
      if (!ELEMENTS.has(symbol)) return null;
      part = new Map([[symbol, 1]]);
      i += symbol.length;
    }
    const times = /^_?\{?(\d+)\}?/.exec(text.slice(i));
    add(count, part, times ? Number(times[1]) : 1);
    if (times) i += times[0].length;
  }
  return i === at ? null : { count, end: i };
}

/** One substance with its coefficient, state and charge: `2 SO4^2-`, `CuSO4*5H2O`, `NaCl(aq)`, `e-`. */
function substance(written: string): { count: Count; times: number } | null {
  // The signs for a gas that leaves and a precipitate, and the state in brackets, count nothing.
  let text = written.trim().replace(/\s+(?:\^|v|\(\^\)|\(v\))$/u, "").replace(/\s*\((?:s|l|g|aq)\)$/u, "");
  const lead = /^(\d+\/\d+|\d+(?:[.,]\d+)?)\s*/.exec(text);
  let times = 1;
  if (lead) {
    const [over, under] = lead[1]!.replace(",", ".").split("/");
    times = Number(over) / Number(under ?? 1);
    text = text.slice(lead[0].length);
  }
  let charge = 0;
  const sign = /(?:\^\{?(\d*)([+-])\}?|([+-]))$/u.exec(text);
  if (sign) {
    charge = ((sign[2] ?? sign[3]) === "-" ? -1 : 1) * Number(sign[1] || 1);
    text = text.slice(0, sign.index);
  }
  const count: Count = new Map([["", charge]]);
  if (text === "e") return charge === -1 ? { count, times } : null;
  // A hydrate: each part after the dot has its own number in front.
  for (const [index, part] of text.split(/\s*[*.]\s*/u).entries()) {
    const own = index === 0 ? null : /^\d+/.exec(part);
    const body = own ? part.slice(own[0].length) : part;
    const read = group(body, 0);
    if (!read || read.end !== body.length) return null;
    add(count, read.count, own ? Number(own[0]) : 1);
  }
  return { count, times };
}

function side(written: string): Count | null {
  const total: Count = new Map();
  for (const one of written.trim().split(/\s+\+\s+/u)) {
    const read = substance(one);
    if (!read) return null;
    add(total, read.count, read.times);
  }
  return total;
}

export type Difference = { readonly what: string; readonly left: number; readonly right: number };

/** The differences between the two sides (`what` is a symbol, or "" for the charge); [] when equal; null when unread. */
export function balanceOf(tex: string): Difference[] | null {
  const whole = /^\s*\\ce\s*\{(.*)\}\s*$/su.exec(tex);
  if (!whole) return null;
  const sides = whole[1]!.split(/\s*(?:<=>>|<<=>|<=>|<-->|<->|-->|->|<-)(?:\s*\[[^\]]*\]){0,2}\s*/u);
  if (sides.length !== 2) return null;
  const left = side(sides[0]!);
  const right = side(sides[1]!);
  if (!left || !right) return null;
  return [...new Set([...left.keys(), ...right.keys()])]
    .map((what) => ({ what, left: left.get(what) ?? 0, right: right.get(what) ?? 0 }))
    .filter((d) => Math.abs(d.left - d.right) > 1e-9)
    .sort((a, b) => Number(a.what === "") - Number(b.what === ""));
}
