// PROC-DODATAK-WORD: the pane's state, without React or Office.js (both are handed in). One document, one link:
// pairing by code, then a snapshot right after pairing and every two minutes while the text keeps changing, never
// two inside 10 s. Ending the link here forgets the token at once; a 401 from the server (the student ended the
// link in Ductura) does the same. Nothing is sent but snapshots: Office.js tells the pane neither of a paste nor
// of a save, and the pane does not guess either (see README, "Poznate granice").
import { normaliseCode } from "./kod";
import type { LinkedDocument } from "./office";
import { readKept, writeKept, type KeyValue, type SentEntry, type StoredLink } from "./pohrana";
import { pair, sendSnapshot, type Call } from "./posluzitelj";
import { INTERVAL_MS, MIN_GAP_MS, snapshotText } from "./snimka";

/** After a broken connection the pane tries again this much later. */
export const RETRY_MS = 30_000;

export type CodeError = "invalid" | "wrong" | "unavailable";
/** How the recording of a paired document stands. */
export type Recording = "recording" | "waiting" | "tooLong" | "unsendable" | "refused";

export type PaneState = {
  readonly phase: "unpaired" | "pairing" | "paired";
  readonly language: "hr" | "en";
  /** Never saved: the link lives only while the pane is open. */
  readonly unsaved: boolean;
  readonly codeError: CodeError | null;
  readonly recording: Recording;
  /** Why the pane is unpaired again: ended here, or ended in Ductura. */
  readonly ended: "here" | "revoked" | null;
  readonly sent: readonly SentEntry[];
};

export type Clock = {
  now(): number;
  later(run: () => void, ms: number): () => void;
};

export type Deps = {
  readonly document: LinkedDocument;
  readonly storage: KeyValue | null;
  readonly pairingCall: () => Call;
  readonly linkCall: (token: string) => Call;
  readonly clock?: Clock;
};

const realClock: Clock = {
  now: () => Date.now(),
  later(run, ms) {
    const id = setTimeout(run, ms);
    return () => clearTimeout(id);
  },
};

export class Pane {
  private state: PaneState;
  private readonly listeners = new Set<(state: PaneState) => void>();
  private readonly clock: Clock;
  private link: StoredLink | null = null;
  private cancelTimer: (() => void) | null = null;
  private stopWatching: (() => Promise<void>) | null = null;
  /** With paragraph events: whether the text changed since the last snapshot. Without them the text is compared. */
  private watched = false;
  private dirty = true;
  private lastText: string | null = null;
  private lastSentAt = Number.NEGATIVE_INFINITY;
  /** The generation whose snapshot is on its way; an answer of an ended link never blocks the next one. */
  private sending: number | null = null;
  /** Bumped on every pairing and ending, so an answer of an older link changes nothing. */
  private generation = 0;

  constructor(private readonly deps: Deps) {
    this.clock = deps.clock ?? realClock;
    const kept = readKept(deps.storage, deps.document.url);
    this.state = {
      phase: "unpaired", language: deps.document.language, unsaved: deps.document.url === "",
      codeError: null, recording: "recording", ended: null, sent: kept.sent,
    };
    if (kept.link !== null) {
      this.state = { ...this.state, phase: "paired" };
      void this.begin(kept.link);
    }
  }

  getState(): PaneState {
    return this.state;
  }

  subscribe(listener: (state: PaneState) => void): () => void {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  }

  private set(change: Partial<PaneState>): void {
    this.state = { ...this.state, ...change };
    for (const listener of this.listeners) listener(this.state);
  }

  private keep(): void {
    writeKept(this.deps.storage, this.deps.document.url, { link: this.link, sent: this.state.sent });
  }

  /** The code the student typed; checked here first, so a mistyped one is never sent. */
  async submitCode(input: string): Promise<void> {
    if (this.state.phase !== "unpaired") return;
    const code = normaliseCode(input);
    if (code === null) { this.set({ codeError: "invalid" }); return; }
    this.set({ phase: "pairing", codeError: null, ended: null });
    const outcome = await pair(this.deps.pairingCall(), code);
    if (outcome.kind !== "paired") {
      this.set({ phase: "unpaired", codeError: outcome.kind === "wrongCode" ? "wrong" : "unavailable" });
      return;
    }
    this.set({ phase: "paired", recording: "recording" });
    await this.begin({ token: outcome.token, linkId: outcome.linkId, assignmentId: outcome.assignmentId });
  }

  private async begin(link: StoredLink): Promise<void> {
    const generation = ++this.generation;
    this.link = link;
    this.keep();
    this.dirty = true;
    this.lastText = null;
    let stop: (() => Promise<void>) | null = null;
    try {
      stop = await this.deps.document.watchChanges(() => { this.dirty = true; });
    } catch {
      stop = null;
    }
    if (generation !== this.generation) { if (stop !== null) await stop().catch(() => undefined); return; }
    this.stopWatching = stop;
    this.watched = stop !== null;
    this.schedule(0);
  }

  private schedule(ms: number): void {
    this.cancelTimer?.();
    const generation = this.generation;
    this.cancelTimer = this.clock.later(() => { if (generation === this.generation) void this.tick(); }, ms);
  }

  /** One turn: read the body when it may have changed, and send it when it did. */
  async tick(): Promise<void> {
    if (this.link === null || this.sending === this.generation) return;
    if (this.watched && !this.dirty) { this.schedule(INTERVAL_MS); return; }
    const gap = this.lastSentAt + MIN_GAP_MS - this.clock.now();
    if (gap > 0) { this.schedule(gap); return; }
    const generation = this.generation;
    const link = this.link;
    this.sending = generation;
    try {
      this.dirty = false;
      let body: string;
      try {
        body = await this.deps.document.readBody();
      } catch {
        this.dirty = true;
        this.set({ recording: "waiting" });
        this.schedule(RETRY_MS);
        return;
      }
      if (generation !== this.generation) return;
      if (!this.watched && body === this.lastText) { this.schedule(INTERVAL_MS); return; }
      const snapshot = snapshotText(body);
      if (snapshot.kind !== "ok") {
        // Not sent and not cut: it waits for the next change of the text.
        this.lastText = body;
        this.set({ recording: snapshot.kind });
        this.schedule(INTERVAL_MS);
        return;
      }
      const outcome = await sendSnapshot(this.deps.linkCall(link.token), snapshot.text, "interval");
      if (generation !== this.generation) return;
      if (outcome.kind === "sent") {
        this.lastText = body;
        this.lastSentAt = this.clock.now();
        const entry: SentEntry = { recordId: outcome.recordId, receivedAt: outcome.receivedAt, characters: snapshot.characters, trigger: "interval" };
        this.set({ recording: "recording", sent: [entry, ...this.state.sent] });
        this.keep();
        this.schedule(INTERVAL_MS);
      } else if (outcome.kind === "revoked") {
        await this.forget("revoked");
      } else if (outcome.kind === "tooSoon") {
        this.dirty = true;
        this.lastSentAt = this.clock.now();
        this.schedule(MIN_GAP_MS);
      } else if (outcome.kind === "refused") {
        this.lastText = body;
        this.set({ recording: "refused" });
        this.schedule(INTERVAL_MS);
      } else {
        this.dirty = true;
        this.set({ recording: "waiting" });
        this.schedule(RETRY_MS);
      }
    } finally {
      if (this.sending === generation) this.sending = null;
    }
  }

  /** The student ends the link here: the token is forgotten at once and nothing more is sent. */
  async disconnect(): Promise<void> {
    if (this.state.phase !== "paired") return;
    await this.forget("here");
  }

  private async forget(why: "here" | "revoked"): Promise<void> {
    this.generation++;
    this.cancelTimer?.();
    this.cancelTimer = null;
    this.link = null;
    this.keep();
    this.set({ phase: "unpaired", ended: why, codeError: null, recording: "recording" });
    const stop = this.stopWatching;
    this.stopWatching = null;
    this.watched = false;
    if (stop !== null) await stop().catch(() => undefined);
  }

  /** The pane is closing: timers and listeners stop; the link stays kept for this document. */
  async close(): Promise<void> {
    this.generation++;
    this.cancelTimer?.();
    this.cancelTimer = null;
    const stop = this.stopWatching;
    this.stopWatching = null;
    if (stop !== null) await stop().catch(() => undefined);
  }
}
