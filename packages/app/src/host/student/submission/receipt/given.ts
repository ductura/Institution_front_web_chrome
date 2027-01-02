// NF-3 PR-11 (E-11d): "Što je predano", the short list under the receipt. Each line says what the
// server gave or that it could not be read; nothing is guessed and nothing is a percentage (Ustav v1.6).
import type { ProcessSummaryV1 } from "../../../../../../../src/client/process-summary.ts";
import type { GateState } from "../summary/declaration-gate";
import { gapLines } from "../summary/panel-model";
import type { NotesRead } from "../../../../../../../src/components/predaja/BeforeSubmit.tsx";
import type { ReceiptWords } from "../receipt-words";
import { thousands } from "../submit/model";
import { receiptText } from "./messages.hr";
import { when } from "./model";

export type GivenInput = {
  /** The revision the signed receipt names. */
  readonly revision: number;
  /** Words in the server's text of that revision; null when that text could not be read. */
  readonly words: number | null | "loading";
  readonly declaration: GateState;
  readonly notes: NotesRead;
};

const fill = (text: string, n: number | string) => text.replace("{n}", String(n));

type Words = Pick<ReceiptWords, "receipt" | "at" | "count">;
const HR: Words = { receipt: receiptText, at: when, count: thousands };

function declarationLine(gate: GateState, { receipt: t, at }: Words): string {
  switch (gate.kind) {
    case "loading": return t.givenDeclarationChecking;
    case "not_required": return t.givenDeclarationNotRequired;
    case "confirmed": {
      return gate.confirmedAt ? t.givenDeclarationAt.replace("{at}", at(gate.confirmedAt)) : t.givenDeclaration;
    }
    // A submitted work went with a confirmed declaration (submit-fourth checks it); a read that does not
    // match the submitted revision says it could not be read, never that the declaration was missing.
    default: return t.givenDeclarationUnknown;
  }
}

/** The four lines of E-11d, in the prototype's order. */
export function givenLines(input: GivenInput, language: Words = HR): readonly string[] {
  const { words, notes } = input;
  const t = language.receipt;
  return [
    fill(t.givenVersion, input.revision),
    words === "loading" ? t.givenWordsLoading : words === null ? t.givenWordsUnknown : fill(t.givenWords, language.count(words)),
    declarationLine(input.declaration, language),
    notes.kind === "loading" ? t.givenNotesLoading : notes.kind === "ready" ? fill(t.givenNotes, notes.notes.length) : t.givenNotesUnknown,
  ];
}

/** OS-2: the gaps the summary of the submitted work lists, with the same times, in the words of the receipt. */
export function receiptGaps(summary: ProcessSummaryV1, { receipt: t, at }: Pick<Words, "receipt" | "at"> = HR): readonly string[] {
  const { observed, declared } = gapLines(summary, at, {
    item: t.gapObserved, itemBefore: t.gapObservedBefore,
    steps: { at: t.gapDeclaredAt, before: t.gapDeclaredBefore, between: t.gapDeclaredBetween },
  });
  return [...observed.map((line) => `${line} ${t.gapObservedKind}`), ...declared.map((line) => `${line} ${t.gapDeclaredKind}`)];
}
