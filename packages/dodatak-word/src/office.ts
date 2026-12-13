// PROC-DODATAK-WORD: the only place the pane touches Office.js. It reads the body of the document the pane is
// open in and listens to that document's paragraph changes; nothing else (no selection, no clipboard, no other
// document, no file). The types are the small part of Office.js the pane uses, so a test can hand in a fake
// (test/lazni-office.ts) and no @types package is needed.

/** One paragraph event registration of Word (WordApi 1.6). */
export type WordEventResult = { readonly context: unknown; remove(): void };
type WordEvent = { add(handler: () => Promise<void> | void): WordEventResult };

export type WordContext = {
  readonly document: {
    readonly body: { text: string; load(property: "text"): void };
    readonly onParagraphAdded?: WordEvent;
    readonly onParagraphChanged?: WordEvent;
    readonly onParagraphDeleted?: WordEvent;
  };
  sync(): Promise<void>;
};

export type WordLike = {
  run<T>(batch: (context: WordContext) => Promise<T>): Promise<T>;
  run<T>(context: unknown, batch: (context: WordContext) => Promise<T>): Promise<T>;
};

export type OfficeLike = {
  onReady(): Promise<{ readonly host: string | null }>;
  readonly HostType: { readonly Word: string };
  readonly context: {
    readonly displayLanguage?: string;
    readonly document: { readonly url?: string | null };
    readonly requirements: { isSetSupported(name: string, version: string): boolean };
  };
};

declare global {
  var Office: OfficeLike | undefined;
  var Word: WordLike | undefined;
}

/** What the pane needs from the document it is open in. */
export type LinkedDocument = {
  /** The file's address, or "" while it was never saved. Only a key for this device's storage; never sent. */
  readonly url: string;
  /** "hr" when Word speaks Croatian, else "en". */
  readonly language: "hr" | "en";
  /** The whole text of the document's body. */
  readBody(): Promise<string>;
  /** Calls `onChange` on every paragraph change of this document; the returned function stops it. Null without WordApi 1.6. */
  watchChanges(onChange: () => void): Promise<(() => Promise<void>) | null>;
};

export type OfficeStart =
  | { readonly kind: "ready"; readonly document: LinkedDocument }
  /** Office.js did not load or the pane is not open in Word. */
  | { readonly kind: "notWord" };

const READY_WAIT_MS = 10_000;

/**
 * Microsoft's hosted Office.js (version 1), the only way Office supports loading it for an add-in. The pane page
 * loads it with the page's nonce; Office.js then talks to Word itself.
 */
export const OFFICE_JS = "https://appsforoffice.microsoft.com/lib/1/hosted/office.js";

/**
 * Office.js sets window.history.pushState and replaceState to null when it starts, and Next's router calls them.
 * The page runs SAVE_HISTORY just before Office.js and RESTORE_HISTORY just after it (both with the page's nonce).
 */
export const SAVE_HISTORY = "window.__ducturaHistory={pushState:window.history.pushState,replaceState:window.history.replaceState};";
export const RESTORE_HISTORY = "if(window.__ducturaHistory){window.history.pushState=window.__ducturaHistory.pushState;window.history.replaceState=window.__ducturaHistory.replaceState;}";

/** The nonce of a page policy (src/middleware.ts sets it on the request), or undefined without one. */
export function nonceOf(policy: string | null): string | undefined {
  return /'nonce-([A-Za-z0-9+/]{22}==)'/.exec(policy ?? "")?.[1];
}

export function languageOf(display: string | undefined): "hr" | "en" {
  return typeof display === "string" && display.toLowerCase().startsWith("hr") ? "hr" : "en";
}

/** The document of a ready Office and Word. */
export function documentOf(office: OfficeLike, word: WordLike): LinkedDocument {
  return {
    url: typeof office.context.document.url === "string" ? office.context.document.url : "",
    language: languageOf(office.context.displayLanguage),
    readBody: () => word.run(async (context) => {
      const body = context.document.body;
      body.load("text");
      await context.sync();
      return body.text;
    }),
    async watchChanges(onChange) {
      if (!office.context.requirements.isSetSupported("WordApi", "1.6")) return null;
      const handler = () => { onChange(); };
      const results = await word.run(async (context) => {
        const events = [context.document.onParagraphAdded, context.document.onParagraphChanged, context.document.onParagraphDeleted];
        const added = events.filter((e): e is WordEvent => e !== undefined).map((e) => e.add(handler));
        await context.sync();
        return added;
      });
      if (results.length === 0) return null;
      return async () => {
        for (const result of results) {
          await word.run(result.context, async (context) => {
            result.remove();
            await context.sync();
          });
        }
      };
    },
  };
}

/** Waits for Office.js (loaded by the page) and checks the pane is open in Word. */
export async function startOffice(wait: number = READY_WAIT_MS): Promise<OfficeStart> {
  const office = globalThis.Office;
  if (office === undefined) return { kind: "notWord" };
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<null>((resolve) => { timer = setTimeout(() => resolve(null), wait); });
  try {
    const info = await Promise.race([office.onReady(), late]);
    if (info === null || info.host !== office.HostType.Word) return { kind: "notWord" };
    // Office.js loads Word's own library on its own; it is there only once Office is ready.
    const word = globalThis.Word;
    if (word === undefined) return { kind: "notWord" };
    return { kind: "ready", document: documentOf(office, word) };
  } catch {
    return { kind: "notWord" };
  } finally {
    clearTimeout(timer);
  }
}
