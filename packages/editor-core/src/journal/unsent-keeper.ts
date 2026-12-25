// Keeps the unsent changes of a sheet several people write in the journal (IP-5), one write at a time. What a write holds
// is read off the sheet in one go when it begins, so nothing typed meanwhile is ever kept against a base that is gone.
import type { Node as PmNode } from "@tiptap/pm/model";

import type { VersionedDocument } from "../document/document";
import type { DocumentDigest } from "../editor/evidence-compute";
import type { KeptChanges, ReturnedText, UnsentChanges } from "../editor/unsent-changes";
import type { AtomicDexieJournal } from "./atomic-dexie-journal";
import type { UnsentBase, UnsentOpened, UnsentWork } from "./unsent-rows";

/** How far the text an older app would show may stand behind the sheet while its author types. */
export const COVER_TEXT_MS = 1_000;

export const keptOf = ({ work, changes, shipment }: UnsentOpened): KeptChanges => ({ changes, frozen: shipment, returned: [], refused: work.refused, stale: work.stale, part: work.part });

export type UnsentKeeperParts = {
  readonly journal: Pick<AtomicDexieJournal, "writeUnsent">;
  readonly changes: UnsentChanges;
  /** The sheet as it now stands, in the form the work is stored in. */
  readonly text: () => VersionedDocument;
  /** The stored form of a confirmed document, and its hash. */
  readonly digest: (document: PmNode) => Promise<DocumentDigest | null>;
  readonly now?: () => number;
};

export class UnsentKeeper {
  private work: UnsentWork;
  private base: PmNode;
  private moved: number;
  private shipment: string | null;
  /** Text that left the sheet and is in no journal yet. */
  private owed: ReturnedText[] = [];
  private textAt = -Infinity;
  private textBehind = false;
  private wantText = false;
  private next: Promise<boolean> | null = null;
  private last: Promise<unknown> = Promise.resolve();
  private timer: ReturnType<typeof setTimeout> | undefined;
  private failure: unknown = null;

  /** Made right after the sheet was opened with the base of `opened`, before its changes are put back. */
  constructor(private readonly parts: UnsentKeeperParts, opened: UnsentOpened) {
    this.work = opened.work;
    this.base = parts.changes.base.document;
    this.moved = parts.changes.moved;
    this.shipment = opened.shipment?.clientTransactionId ?? null;
  }

  /** Why the last write failed; null once one has gone through. The sheet keeps the text, and the next write holds all of it. */
  get failed(): unknown {
    return this.failure;
  }

  /**
   * Resolves true once everything on the sheet at this moment is kept. Only then may the state say so, and only then may
   * the shipment leave. `text`: with the text for an older app, before a send, an orderly leave and a sign-out.
   */
  save(text = false): Promise<boolean> {
    this.wantText ||= text;
    if (this.next) return this.next;
    const run = () => {
      this.next = null;
      return this.write();
    };
    const next = this.last.then(run, run);
    this.next = next;
    this.last = next;
    return next;
  }

  /** The page goes: no text is written after this by itself. */
  close(): void {
    clearTimeout(this.timer);
  }

  private async write(): Promise<boolean> {
    const { changes, journal, now = Date.now } = this.parts;
    const { work } = this;
    // Everything from here to the first await is one moment of the sheet.
    this.owed.push(...changes.takeReturned());
    const returned = [...this.owed];
    const { moved, base } = changes;
    const from = moved === this.moved ? work.count : 0;
    const kept = changes.kept(from);
    const shipment = kept.frozen?.clientTransactionId ?? null;
    const at = now();
    const fresh = kept.changes.length > 0 || moved !== this.moved;
    const moving = base.document !== this.base;
    this.textBehind ||= fresh;
    const holds = from + kept.changes.length > 0 || returned.length > 0 || shipment !== null;
    // Covered with nothing waiting: a returned text the author has not taken still holds the record.
    const withText = work.cover === null ? holds : this.textBehind && (this.wantText || at - this.textAt >= COVER_TEXT_MS);
    const asked = this.wantText;
    this.wantText = false;
    if (!fresh && !withText && !moving && returned.length === 0 && shipment === this.shipment && kept.refused === work.refused && kept.stale === work.stale && kept.part === work.part) return true;
    try {
      const text = withText ? this.parts.text() : undefined;
      let next: UnsentBase | undefined;
      if (moving) {
        const digest = await this.parts.digest(base.document);
        if (!digest) throw new Error("The confirmed document has no stored form");
        const head = { segmentHash: base.head.predecessorSegmentHash, lastSequenceTo: base.head.sequenceFrom - 1 };
        next = { revision: base.revision, head, document: new TextEncoder().encode(digest.canonical), sha256: digest.sha256 };
      }
      this.work = await journal.writeUnsent(work.documentId, {
        stamp: work.stamp, from, changes: kept.changes, shipment: kept.frozen, part: kept.part, refused: kept.refused, stale: kept.stale, returned,
        ...(next ? { base: next } : {}), ...(text ? { text } : {}),
      }, new Date(at).toISOString());
      this.failure = null;
    } catch (error) {
      this.failure = error;
      this.wantText ||= asked;
      return false;
    }
    this.moved = moved;
    this.base = base.document;
    this.shipment = shipment;
    this.owed.splice(0, returned.length);
    if (withText || !this.work.cover) {
      this.textAt = at;
      this.textBehind = false;
    }
    clearTimeout(this.timer);
    if (this.textBehind) this.timer = setTimeout(() => void this.save(true), Math.max(0, this.textAt + COVER_TEXT_MS - at));
    return true;
  }
}
