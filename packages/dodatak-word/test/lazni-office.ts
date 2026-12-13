// PROC-DODATAK-WORD: a fake Office.js and Word with exactly the part of the API the pane uses. It counts what the
// pane reads, so a test can prove the pane reads only the body of its own document. Invented text only.
import type { OfficeLike, WordContext, WordLike } from "../src/office";

export type FakeWord = {
  readonly office: OfficeLike;
  readonly word: WordLike;
  /** The body text of the document the pane is open in. */
  text: string;
  /** Times the body was read. */
  reads: number;
  /** Fires a paragraph change of the document. */
  change(): void;
  /** Registered paragraph handlers (removed ones leave). */
  readonly handlers: Set<() => void>;
};

export function fakeWord(options: { text?: string; url?: string; language?: string; events?: boolean; host?: string } = {}): FakeWord {
  const handlers = new Set<() => void>();
  const fake: FakeWord = {
    text: options.text ?? "",
    reads: 0,
    handlers,
    change() { for (const handler of [...handlers]) handler(); },
    office: {
      onReady: async () => ({ host: options.host ?? "Word" }),
      HostType: { Word: "Word" },
      context: {
        displayLanguage: options.language ?? "hr-HR",
        document: { url: options.url ?? "https://izmisljeno.example/Seminar.docx" },
        requirements: { isSetSupported: (name, version) => name === "WordApi" && version === "1.6" && options.events !== false },
      },
    },
    word: {
      async run<T>(...args: unknown[]): Promise<T> {
        const batch = args[args.length - 1] as (context: WordContext) => Promise<T>;
        const event = {
          add(handler: () => void) {
            handlers.add(handler);
            return { context: {}, remove: () => { handlers.delete(handler); } };
          },
        };
        const body = { text: "", load: () => { fake.reads++; body.text = fake.text; } };
        const context: WordContext = {
          document: { body, onParagraphAdded: event, onParagraphChanged: event, onParagraphDeleted: event },
          sync: async () => undefined,
        };
        return batch(context);
      },
    } as WordLike,
  };
  return fake;
}
