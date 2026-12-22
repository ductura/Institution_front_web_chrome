// Types of the generated copy (student.js); the source and every change are in student.opis.mjs.
export type Place = { readonly block: string; readonly version: number; readonly start: number; readonly end: number; readonly quote: string };
export type Chapter = { readonly title: string; readonly literature: boolean; readonly heading: string | null; readonly blocks: readonly [string][] };
export type Look = { theme: "dark" | "light"; paper: "light" | "dark"; size: number; sans: boolean };

export type Rad = {
  readonly version: number;
  readonly state: "ceka" | "osvrt" | "dorada";
  readonly title: string;
  readonly kind: string;
  readonly student: string;
  readonly initials: string;
  readonly institution: string;
  readonly teacher: string;
  readonly at: string;
  readonly about: string;
  readonly words: number | null;
  readonly chapters: readonly Chapter[];
  readonly versions: readonly { readonly v: number; readonly at: string; readonly short: string }[];
  /** The text of each version that was read, by passage. */
  readonly texts: ReadonlyMap<number, ReadonlyMap<string, string>>;
  readonly failed: ReadonlySet<number>;
  readonly comments: readonly (Omit<Place, "block"> & {
    readonly block: string | null; readonly id: string; readonly resolved: boolean; readonly body: string;
    readonly links: readonly Place[]; readonly replies: readonly { readonly role: "student" | "teacher"; readonly text: string }[];
  })[];
  readonly tasks: readonly { readonly id: string; readonly text: string; readonly block: string | null; readonly anchor: Place | null }[];
  readonly conclusion: { readonly body: string; readonly at: string; readonly items: readonly [] } | null;
  readonly details: readonly (readonly [string, string])[];
  readonly replay: string | null;
  readonly unread: ReadonlySet<string>;
};

export type Ports = {
  /** The app's mark, as fixed markup of ours (never data). */
  readonly mark: string;
  /** Filled by the app: the submitted text and what stands under the receipt. */
  readonly sheet: HTMLElement;
  readonly extra: HTMLElement;
  readonly highlight: (place: Place | null) => void;
  readonly loadVersion: (version: number) => void;
  /** Null when the reply was sent, otherwise why not. */
  readonly reply: (id: string, text: string) => Promise<string | null>;
  readonly refresh: () => void;
  /** Null when the file was saved, otherwise why not. */
  readonly download: (what: "proof" | "text" | "review") => Promise<string | null>;
  readonly print: () => void;
  readonly openEditor: () => void;
  readonly look: () => Look;
  readonly applyLook: (look: Look) => void;
  readonly saveLook: (look: Look) => void;
};

export function mountSubmitted(root: HTMLElement, rad: Rad, ports: Ports): { update: (next: Rad) => void; destroy: () => void };
