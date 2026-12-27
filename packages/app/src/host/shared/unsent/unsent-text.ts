// What a teacher or a student typed and did not send, kept when the session of the page ends. The copy stays in this browser under
// the person's opaque scope, like the editor's exit copies, and is read only under that scope.
import { TEACHER_COPY_KEY_PREFIX } from "@/client/device-forget";

export const UNSENT_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export type UnsentField = {
  readonly label: string;
  readonly text: string;
  /** What the text is about when the page alone does not say it (a course, the comments). */
  readonly about?: string;
  /** Whether the text may go back into the one field of this label; otherwise it is only shown and copied. */
  readonly fill: boolean;
};
export type UnsentCopy = { readonly path: string; readonly title: string; readonly at: number; readonly fields: readonly UnsentField[] };
export type KeptCopy = { readonly key: string; readonly copy: UnsentCopy };

/** What a page says of a text it holds outside its fields; null: it does not hold it. */
export type Held = { readonly fill: boolean; readonly about?: string | undefined };
export type UnsentSource = (text: string) => Held | null;

type Store = Pick<Storage, "getItem" | "setItem" | "removeItem" | "key" | "length">;
type Field = HTMLTextAreaElement | HTMLInputElement;

const scopePrefix = (scope: string) => `${TEACHER_COPY_KEY_PREFIX}${scope}:`;

export function keepUnsent(store: Store | null, scope: string, copy: UnsentCopy): boolean {
  if (store === null) return false;
  try {
    store.setItem(scopePrefix(scope) + crypto.randomUUID(), JSON.stringify(copy));
    return true;
  } catch {
    return false;
  }
}

function parse(raw: string | null): UnsentCopy | null {
  try {
    const copy = JSON.parse(raw ?? "null") as Partial<UnsentCopy> | null;
    if (copy === null || typeof copy.path !== "string" || !/^\/(?![/\\])/.test(copy.path) || typeof copy.title !== "string"
      || typeof copy.at !== "number" || !(copy.at > 0 && copy.at <= 8.64e15) || !Array.isArray(copy.fields)) return null;
    const fields = copy.fields.filter((field: Partial<UnsentField> | null): field is UnsentField =>
      typeof field?.label === "string" && typeof field.text === "string" && typeof field.fill === "boolean"
      && (field.about === undefined || typeof field.about === "string"));
    return fields.length === 0 ? null : { path: copy.path, title: copy.title, at: copy.at, fields };
  } catch {
    return null;
  }
}

/** This person's copies, newest first. Anyone's copy past its seven days goes first. */
export function readUnsent(store: Store | null, scope: string, now = Date.now()): KeptCopy[] {
  if (store === null) return [];
  try {
    const keys = Array.from({ length: store.length }, (_, i) => store.key(i)).filter((key) => key?.startsWith(TEACHER_COPY_KEY_PREFIX));
    return keys.flatMap((key) => {
      const copy = parse(store.getItem(key!));
      if (copy !== null && now - copy.at > UNSENT_TTL_MS) { store.removeItem(key!); return []; }
      return copy !== null && key!.startsWith(scopePrefix(scope)) ? [{ key: key!, copy }] : [];
    }).sort((a, b) => b.copy.at - a.copy.at);
  } catch {
    return [];
  }
}

/** Writes what is left of a copy; nothing left removes it. */
export function replaceUnsent(store: Store | null, { key, copy }: KeptCopy): void {
  try {
    if (copy.fields.length === 0) store?.removeItem(key);
    else store?.setItem(key, JSON.stringify(copy));
  } catch {
    // The copy stays as it was and is offered again.
  }
}

/** The fields of the second factor (host/auth/CodeEntry.tsx). */
const CODES = new Set(["totp", "recovery"]);

/** A field a person writes in. Passwords, codes and searches are never kept. */
function writable(target: unknown): target is Field {
  if (target instanceof HTMLTextAreaElement) return true;
  return target instanceof HTMLInputElement && target.type === "text" && !CODES.has(target.name) && target.getAttribute("role") !== "combobox";
}

function labelOf(field: Field): string {
  const label = field.labels?.[0]?.textContent ?? field.getAttribute("aria-label");
  return label?.replace(/\s+/g, " ").trim() ?? "";
}

const alike = (label: string) => [...document.querySelectorAll<Field>("textarea, input")].filter((field) => writable(field) && labelOf(field) === label);

/** Remembers what is typed on the page until `take` reads it. */
export function watchTyping() {
  const typed = new Map<Field, { label: string; text: string; only: boolean }>();
  const barred = new Set<Field>();
  const note = ({ target }: Event) => {
    if (!writable(target)) return;
    if (target.closest("[data-not-kept]") !== null) { barred.add(target); return; }
    const label = labelOf(target);
    typed.set(target, { label, text: target.value, only: label !== "" && alike(label).length === 1 });
  };
  document.addEventListener("input", note, true);
  return {
    /** A field that left the page counts only while the page still holds its text: otherwise it was sent or given up. */
    take(sources: Iterable<UnsentSource>): UnsentField[] {
      const all = [...sources];
      const fields = [...typed].flatMap(([field, { label, text, only }]): UnsentField[] => {
        const value = field.isConnected ? field.value : text;
        if (value.trim() === "") return [];
        const held = all.map((source) => source(value)).find((answer) => answer !== null) ?? (field.isConnected ? { fill: true } : null);
        return held === null ? [] : [{ label, text: value, fill: held.fill && only, ...(held.about === undefined ? {} : { about: held.about }) }];
      });
      // A form that closed and opened again is one text, not two.
      return fields.filter((one, i) => fields.findIndex((other) => other.label === one.label && other.text === one.text) === i);
    },
    /** Whether the page still shows a typed text it promised never to store (`data-not-kept`). */
    barred: () => [...barred].some((field) => field.isConnected && field.value.trim() !== ""),
    close: () => { document.removeEventListener("input", note, true); typed.clear(); barred.clear(); },
  };
}

/** Puts each text into its one empty field, as if it were typed. Gives back what found no field. */
export async function fillUnsent(fields: readonly UnsentField[]): Promise<{ left: UnsentField[]; first: HTMLElement | null }> {
  const left: UnsentField[] = [];
  let first: HTMLElement | null = null;
  for (const one of fields) {
    const [field, ...more] = one.fill ? alike(one.label) : [];
    if (field === undefined || more.length > 0 || field.disabled || field.readOnly || (field.value !== "" && field.value !== one.text)) { left.push(one); continue; }
    first ??= field;
    if (field.value === one.text) continue;
    // Not through `value`: React would take an assignment as its own and leave the form's state empty.
    field.setRangeText(one.text, 0, field.value.length, "end");
    field.dispatchEvent(new Event("input", { bubbles: true }));
    // The form draws this text before the next one, so neither is written over the other.
    await new Promise((done) => setTimeout(done, 0));
  }
  return { left, first };
}
