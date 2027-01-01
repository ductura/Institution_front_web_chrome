/**
 * ED-POB-168: the added sources and the last comparison of one open work. It lives beside the card, because going to a
 * place in the text closes the window the card is in. Everything is in memory: it ends with the editor or a sign-out.
 */
import type { Node as PmNode } from "@tiptap/pm/model";
import { LEKTA, MAX_SOURCES, type Door } from "../../lekta/izvori/model";
import { splitAtStopPhrases } from "../../../../../lekta/ductura/izvori.mjs";
import { findMatches, missingNumbers, type Match, type MissingNumber } from "./places";
import { readSource, sourceKey, type OwnSource, type ReadResult, type SourceFailure } from "./read-source";
import { withoutReferences, workTexts, type WorkText } from "./work-text";

export type Outcome =
  | { readonly kind: "done"; readonly doc: PmNode; readonly texts: readonly WorkText[]; readonly sources: readonly { readonly name: string; readonly unit: OwnSource["unit"] }[];
      readonly matches: readonly Match[]; readonly numbers: readonly MissingNumber[];
      /** How many paragraphs and numbers were compared at all: with none there is nothing to confirm. */
      readonly paragraphs: number; readonly checked: number }
  | { readonly kind: "noWork" | "tooLong" | "failed" | "stopped" };
export type State = {
  readonly sources: readonly OwnSource[];
  readonly failures: readonly { readonly name: string; readonly reason: SourceFailure | "tooMany" }[];
  readonly reading: string | null;
  readonly comparing: boolean;
  readonly outcome: Outcome | null;
};
export type Deps = { readonly read: (file: File, stopped: () => boolean) => Promise<ReadResult | null>; readonly door: Pick<Door, "analyze" | "cancel"> };
const DEPS: Deps = { read: readSource, door: LEKTA };
const EMPTY: State = { sources: [], failures: [], reading: null, comparing: false, outcome: null };

/** Looked up again as whole written numbers; a norm or a project mark is only what Lekta read. */
const NUMERIC: ReadonlySet<string> = new Set(["number-unit", "bare-number"]);

/** Lekta reads files, so each source goes in as plain text under a name of its own: two files may share a name. */
const asFile = (source: OwnSource, i: number) => new File([source.parts.map((p) => p.text.replace(/\s+/gu, " ")).join("\n\n")], `izvor-${i + 1}.txt`, { type: "text/plain" });

export function createOwnSources(deps: Deps = DEPS) {
  let state = EMPTY;
  const listeners = new Set<() => void>();
  const set = (change: Partial<State>) => { state = { ...state, ...change }; for (const tell of [...listeners]) tell(); };
  // A sign-out starts a new life: whatever was still running belongs to the old one and changes nothing.
  let life = 0;
  let run = 0;
  let queue: Promise<void> = Promise.resolve();

  async function addOne(file: File, mine: number): Promise<void> {
    if (mine !== life || state.sources.some((s) => s.key === sourceKey(file))) return;
    const fail = (reason: SourceFailure | "tooMany") => set({ failures: [...state.failures, { name: file.name, reason }] });
    if (state.sources.length >= MAX_SOURCES) { fail("tooMany"); return; }
    set({ reading: file.name });
    const result = await deps.read(file, () => mine !== life);
    if (mine !== life || result === null) return;
    if (result.ok) set({ sources: [...state.sources, result.source] }); else fail(result.reason);
  }

  return {
    get: () => state,
    subscribe(tell: () => void) { listeners.add(tell); return () => { listeners.delete(tell); }; },
    /** One file at a time, also across two picks: pdf.js runs on the page's own thread. */
    add(files: readonly File[]): Promise<void> {
      const mine = life;
      set({ failures: [] });
      queue = queue.then(async () => {
        for (const file of files) await addOne(file, mine);
        if (mine === life) set({ reading: null });
      });
      return queue;
    },
    remove(key: string) { set({ sources: state.sources.filter((s) => s.key !== key) }); },
    async compare(doc: PmNode): Promise<void> {
      if (state.comparing || state.reading !== null || state.sources.length === 0) return;
      const mine = ++run;
      const sources = state.sources;
      const texts = workTexts(doc);
      if (texts.length === 0) { set({ outcome: { kind: "noWork" } }); return; }
      set({ comparing: true, outcome: null });
      let outcome: Outcome;
      try {
        const result = await deps.door.analyze(texts.map((t, i) => ({ index: i + 1, text: withoutReferences(t.text) })), sources.map(asFile));
        // Lekta's mark for a quotation looks at the whole paragraph; findMatches leaves out only what is inside the quotation marks.
        const blocks = new Set(result.overlap.findings.map((f) => f.paragraphIndex - 1));
        const matches = await findMatches(texts, blocks, sources, splitAtStopPhrases, () => mine !== run);
        if (matches === null) return;
        const numbers = missingNumbers(result.claims.filter((c) => !c.foundInAnySource || NUMERIC.has(c.claim.kind)).map((c) => c.claim), texts, sources);
        outcome = { kind: "done", doc, texts, sources: sources.map(({ name, unit }) => ({ name, unit })), matches, numbers, paragraphs: result.overlap.paragraphsScanned, checked: result.claims.length };
      } catch (error) {
        // Lekta's own time limit has no name of its own (source-cross-check-client.ts).
        outcome = { kind: error instanceof Error && error.message.includes("predugo") ? "tooLong" : "failed" };
      }
      if (mine === run) set({ comparing: false, outcome });
    },
    stop() {
      if (!state.comparing) return;
      run += 1;
      deps.door.cancel();
      set({ comparing: false, outcome: { kind: "stopped" } });
    },
    clear() {
      if (state === EMPTY) return;
      life += 1;
      run += 1;
      if (state.comparing) deps.door.cancel();
      state = EMPTY;
      for (const tell of [...listeners]) tell();
    },
  };
}
export type OwnSources = ReturnType<typeof createOwnSources>;

const stores = new WeakMap<object, OwnSources>();
export function ownSourcesOf(editor: object): OwnSources {
  let store = stores.get(editor);
  if (!store) { store = createOwnSources(); stores.set(editor, store); }
  return store;
}
