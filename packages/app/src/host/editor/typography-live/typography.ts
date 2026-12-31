// LM-D6-WEB (DAN-1644): the logic of Croatian typography as the text is written. Every rule is Lekta's; this module
// only picks what the editor does not already have and says where it is. Nothing here draws or changes anything;
// Sitnice (src/components/editor/text-fixes) offers the edits and lists the notes.
//
// Faculties disagree about "7%": the Croatian orthography writes "50 %" (pravopis.hr, Bjelina, l), RITEH Rijeka writes
// the sign with the word before it (Upute 2025). So "7%" and "7 %" are both left as the student wrote them; only a
// space that is already there becomes a no-break one, so the sign does not fall to the next line.
//
// Already in the editor, so not repeated: „ ” and – … while typing (editor-core/src/typography) and, in Sitnice
// (src/components/editor/text-fixes), double spaces, a space before punctuation, a missing space after , ; :,
// straight quotes and doubled punctuation. Lekta's dash advice is left out: it contradicts the typed " – ".
import {
  categoryForSafe, profileOccurrences, riskyText, typoLint, KIND_DECIMALNI_SEPARATOR, KIND_HOMOGLIF_CIRILICA, KIND_RAZMAK_UZ_ZAGRADU,
} from "./lekta-typography.mjs";

export type TypographyBlock = { readonly kind: "heading" | "paragraph" | "quote" | "list" | "other"; readonly text: string };

/** One exact change: in `block`, the text from `from` to `to` becomes `replacement`. */
export type TypographyEdit = {
  readonly kind: "percent-space" | "unit-space" | "page-space" | "sentence-space";
  readonly block: number;
  readonly from: number;
  readonly to: number;
  readonly replacement: string;
};

export type TypographyNoteKind = "cyrillic" | "decimal" | "bracket";

/** A finding with no safe automatic change: its kind and Lekta's excerpt. The words shown are the editor's own. */
export type TypographyNote = { readonly block: number; readonly kind: TypographyNoteKind; readonly excerpt: string };

const NBSP = "\u00a0";
// EF-267. Only units that are not also words: "s", "a" and "u" after a number are too often Croatian words.
const UNIT_SPACE = /(?<=\d)( +)(?=(?:mm|cm|dm|km|m|mg|dag|kg|g|ml|dl|hl|l|ms|min|h|Hz|kHz|MHz|GHz|kB|MB|GB|TB|kW|MW|kWh|Pa|kPa|°C|€|EUR|kn)(?![\p{L}\p{N}_]))/gu;
// The page of a citation: "str. 12", "s. 12", "p. 12", "pp. 12".
const PAGE_SPACE = /(?<![\p{L}\p{N}])((?:str|s|pp|p)\.)( +)(?=\d)/gu;

const NOTE_KINDS: Readonly<Record<string, TypographyNoteKind>> = {
  [KIND_HOMOGLIF_CIRILICA]: "cyrillic", [KIND_DECIMALNI_SEPARATOR]: "decimal", [KIND_RAZMAK_UZ_ZAGRADU]: "bracket",
};

/** Quotations are the source's text, and `other` covers code and formulas. */
const readable = (block: TypographyBlock) => block.kind !== "quote" && block.kind !== "other";

/** The word around `at` is an address, a DOI or markup. */
function riskyAt(text: string, at: number): boolean {
  const start = text.slice(0, at).search(/\S*$/u);
  return riskyText(text.slice(start, at) + /^\S*/u.exec(text.slice(at))![0]);
}

/** The changes for one block of text, in order. */
export function blockEdits(text: string, block = 0): TypographyEdit[] {
  const out: TypographyEdit[] = [];
  // The space between a number and % becomes a no-break one; "10%" without a space stays (see the top).
  profileOccurrences(text, { percentSpacing: "nbsp" }, (_category, start, end) => {
    const from = start + 1;
    const to = end - 1;
    const gap = text.slice(from, to);
    if (!/^ +$/u.test(gap) || riskyAt(text, start)) return;
    out.push({ kind: "percent-space", block, from, to, replacement: NBSP });
  });
  // A number keeps its unit, and "str." keeps its page.
  for (const m of text.matchAll(UNIT_SPACE)) {
    if (!riskyAt(text, m.index - 1)) out.push({ kind: "unit-space", block, from: m.index, to: m.index + m[0].length, replacement: NBSP });
  }
  for (const m of text.matchAll(PAGE_SPACE)) {
    const from = m.index + m[1]!.length;
    if (!riskyAt(text, m.index)) out.push({ kind: "page-space", block, from, to: from + m[2]!.length, replacement: NBSP });
  }
  // A missing space after the end of a sentence.
  categoryForSafe(text, (category, start) => {
    if (category !== "missing-space-after-punctuation" || !".!?".includes(text[start]!) || riskyAt(text, start)) return;
    out.push({ kind: "sentence-space", block, from: start + 1, to: start + 1, replacement: " " });
  });
  return out.sort((a, b) => a.from - b.from);
}

/** The blocks before the reference list (`referencesStart`, -1 when there is none) that are the student's own text. */
const ownText = (blocks: readonly TypographyBlock[], referencesStart: number) =>
  blocks.map((_, i) => i).filter((i) => readable(blocks[i]!) && (referencesStart < 0 || i < referencesStart));

/** What to look at in the text before the reference list. */
export function typographyNotes(blocks: readonly TypographyBlock[], referencesStart = -1): TypographyNote[] {
  const body = ownText(blocks, referencesStart);
  return typoLint(body.map((i) => blocks[i]!.text)).flatMap((f) => {
    const kind = NOTE_KINDS[f.kind];
    return kind ? [{ block: body[f.paragraphIndex]!, kind, excerpt: f.excerpt }] : [];
  });
}

// EF-269: where the noted sign stands, so the sheet can mark it. A finding carries only its excerpt,
// cut as the engine cuts it (25 characters each side, at most 60).
const SIGN: Record<TypographyNoteKind, RegExp> = {
  cyrillic: /[A-Za-z\u00C0-\u024F\u0400-\u04FF]+/g,
  decimal: /\d+[.,]\d+/g,
  bracket: /\([ \u00A0]+|[ \u00A0]+\)/g,
};

/** The place in the block's own text that the note is about; `null` when it cannot be told. */
export function locateNote(text: string, note: Pick<TypographyNote, "kind" | "excerpt">): { from: number; to: number } | null {
  for (const m of text.matchAll(SIGN[note.kind])) {
    if (note.kind === "cyrillic" && !(/[\u0400-\u04FF]/.test(m[0]) && /[A-Za-z\u00C0-\u024F]/.test(m[0]))) continue;
    const cut = text.slice(Math.max(0, m.index - 25), m.index + m[0].length + 25).trim();
    if (cut.slice(0, 60).trimEnd() === note.excerpt) return { from: m.index, to: m.index + m[0].length };
  }
  return null;
}
