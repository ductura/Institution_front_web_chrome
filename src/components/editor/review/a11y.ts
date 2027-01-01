/**
 * ED-NOV-01: the accessibility checks of Pregled, on plain values (no editor, so the checks worker can read
 * them; the fifth, a skipped heading level, reads the chapters and lives in checks.ts): a picture without a text alternative, a table without a heading row, a passage in
 * English that is not marked as English, and a formula that cannot be shown or read as mathematics.
 */

const filled = (value: unknown): boolean => typeof value === "string" && value.trim() !== "";

/** "altFromTitle" when the title can stand in at once, "alt" when the student has to write one. */
export function imageIssue(attrs: Readonly<Record<string, unknown>>): "alt" | "altFromTitle" | null {
  if (filled(attrs["alt"])) return null;
  return filled(attrs["title"]) ? "altFromTitle" : "alt";
}

export function tableIssue(attrs: Readonly<Record<string, unknown>>): "header" | null {
  return attrs["header"] === false && Array.isArray(attrs["rows"]) && attrs["rows"].length > 1 ? "header" : null;
}

// A formula pasted with its $ … $ or \[ … \] marks does not compile, so no MathML is made from it.
const DELIMITED = /^\s*(?:\$\$([^$]+)\$\$|\$([^$]+)\$|\\\(([\s\S]+)\\\)|\\\[([\s\S]+)\\\])\s*$/u;

/** The formula without the marks round it, or null when there are none. */
export function undelimited(tex: string): string | null {
  const inner = DELIMITED.exec(tex)?.slice(1).find((part) => part !== undefined)?.trim();
  return inner ? inner : null;
}

// Words Croatian does not have; "a", "i", "to", "on" and "in" are left out because it does.
const ENGLISH = /(?<!\p{L})(the|of|and|is|are|was|were|that|with|for|this|which|from|have|has|not|be|by|it|as)(?!\p{L})/giu;
const MIN_WORDS = 8;

/** A passage long enough to tell, without Croatian letters, where every fifth word or more is an English one. */
export function looksEnglish(text: string): boolean {
  const words = text.split(/\s+/u).filter((w) => /\p{L}/u.test(w));
  if (words.length < MIN_WORDS || /[čćžšđ]/iu.test(text)) return false;
  const hits = [...text.matchAll(ENGLISH)].map((m) => m[1]!.toLowerCase());
  return hits.length / words.length >= 0.2 && new Set(hits).size >= 3;
}
