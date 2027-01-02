import { AtomicDexieJournal } from "../../../../../../editor-core/src/journal/atomic-dexie-journal";
import { withinHoldLimit } from "../../../../../../../src/client/logout-hold";
import { readJournalScope } from "../../../../../../../src/components/editor/EditorPage.scope";
import type { Answer } from "./model";

export type DraftMark = {
  readonly scope: string | null;
  readonly session: string | null;
  readonly held: boolean;
  readonly sequence: number | null;
};

/** Snapshot ownership and the local write sequence without removing or sending the text. */
export async function readReceiptDraft(documentId: string): Promise<DraftMark | null> {
  if (typeof indexedDB === "undefined") {
    return { scope: null, session: null, held: false, sequence: null };
  }
  return withinHoldLimit(async () => {
    const owner = await readJournalScope();
    if (owner.kind !== "scope") return null;
    const { scope } = owner;
    const { held } = await AtomicDexieJournal.peekDocumentText(scope, documentId);
    const mark = { scope, session: owner.session.tag, held };
    if (!held) return { ...mark, sequence: null };
    const journal = new AtomicDexieJournal(scope);
    try {
      const work = await journal.readVerifiedWork(documentId);
      const { meta } = work ? await journal.readEvidence(documentId, work) : await journal.read(documentId);
      return { ...mark, sequence: meta?.localSeq ?? null };
    } finally {
      journal.close();
    }
  }, null).catch(() => null);
}

/** An earlier, explicitly chosen local version may remain, but the choice covers no later edit. */
export function receiptDraftChange(before: DraftMark | null, after: DraftMark | null) {
  if (before === null || after === null) return "unknown";
  if (before.scope !== after.scope || before.session !== after.session) return "session";
  if (!after.held) return "unchanged";
  if (before.held && before.sequence !== null && before.sequence === after.sequence) return "unchanged";
  return "newer";
}

export function receiptIdentity(answer: Answer) {
  if (answer.kind === "predano") return answer.receipt.payload;
  if (answer.kind === "check" && answer.unconfirmed) return answer.unconfirmed;
  if ((answer.kind === "check" || answer.kind === "stanje") && answer.state.kind === "potvrdeno") {
    return answer.state.receipt.payload;
  }
  return null;
}
