// OC-34: a criterion of the self-check can point at a passage of the text. The link is the id of the paragraph (or
// heading, cell...) under the cursor, kept in this browser beside the marks and never sent anywhere; a paragraph that
// is no longer in the text makes the link "gone". Pure apart from the storage that is passed in.
import type { Editor } from "@tiptap/core";

type Doc = Editor["state"]["doc"];
type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;

/** criterion id → node id of the linked passage. */
export type PassageLinks = ReadonlyMap<string, string>;

export const passageLinksKey = (scope: string, workId: string, version: number) =>
  `ductura.rubric-link.v1:${scope}:${workId.toLowerCase()}:${version}`;

const MAX_ID = 300;
const EXCERPT = 60;

export function readPassageLinks(store: Pick<Store, "getItem"> | null, key: string): PassageLinks {
  try {
    const value: unknown = JSON.parse(store?.getItem(key) ?? "{}");
    if (typeof value !== "object" || value === null || Array.isArray(value)) return new Map();
    return new Map(Object.entries(value).filter((e): e is [string, string] =>
      e[0].length <= MAX_ID && typeof e[1] === "string" && e[1].length > 0 && e[1].length <= MAX_ID));
  } catch {
    return new Map();
  }
}

/** False when this browser keeps nothing: the links then live on the page only. */
export function writePassageLinks(store: Store | null, key: string, links: PassageLinks): boolean {
  if (store === null) return false;
  try {
    if (links.size === 0) store.removeItem(key);
    else store.setItem(key, JSON.stringify(Object.fromEntries(links)));
    return true;
  } catch {
    return false;
  }
}

/** The id of the block of text the cursor is in; null outside one (a selected picture, an empty editor). */
export function passageAtCursor(editor: Editor): string | null {
  const { $from } = editor.state.selection;
  const id: unknown = $from.parent.isTextblock ? $from.parent.attrs.nodeId : null;
  return typeof id === "string" && id !== "" && $from.parent.textContent.trim() !== "" ? id : null;
}

/** Where the linked passage is now and how it begins; null when it is no longer in the text. */
export function findPassage(doc: Doc, nodeId: string): { readonly pos: number; readonly excerpt: string } | null {
  let found: { pos: number; excerpt: string } | null = null;
  doc.descendants((node, pos) => {
    if (found !== null) return false;
    if (node.attrs.nodeId !== nodeId) return true;
    const text = node.textContent.trim();
    found = { pos, excerpt: text.length > EXCERPT ? `${text.slice(0, EXCERPT).trimEnd()}…` : text };
    return false;
  });
  return found;
}
