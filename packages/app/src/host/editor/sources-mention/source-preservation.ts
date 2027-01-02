import type { EditorState } from "@tiptap/pm/state";
import { citationsInFootnote } from "./footnote-citations";
import { citedOn } from "@/domain/citation/cited-on";

type Raw = Record<string, unknown>;

// Fields the original edit form cannot write. Carry them from the live
// document, not from the draft captured when the dialog opened.
export function extraSourceFields(source: Raw) {
  const keys = ["doi", "isbn", "edition", "translator", "series"];
  if (source.type !== "web") keys.push("accessed");
  if (source.type !== "article" && source.type !== "chapter") keys.push("pages");
  return Object.fromEntries(keys.filter(key => Object.hasOwn(source, key)).map(key => [key, source[key]]));
}

// A grouped citation is one atom, including inside a footnote. Replacing
// it as if it were a single source would also discard the other locations.
export function groupedSource(doc: EditorState["doc"], id: string): boolean {
  const uses = (attrs: Raw) => Array.isArray(attrs.also) &&
    (attrs.sourceId === id || attrs.also.some(item => item?.sourceId === id));
  let found = false;
  doc.descendants(node => {
    if (found) return false;
    found = citedOn(node).some(uses) || citationsInFootnote(node).some(uses);
    return !found;
  });
  return found;
}

// Pasted text may name its source in its mark, which no transaction can rewrite (createProvenanceGuard).
function pastedFrom(doc: EditorState["doc"], id: string): boolean {
  let found = false;
  doc.descendants(node => {
    found ||= node.marks.some(mark => mark.type.name === "paste" && mark.attrs.sourceId === id);
    return !found;
  });
  return found;
}

export function protectedSource(doc: EditorState["doc"], source: Raw, keep: Raw) {
  const keys = [...Object.keys(extraSourceFields(source)), "editors", "accessed"];
  return keys.some(key => Object.hasOwn(source, key) && JSON.stringify(source[key]) !== JSON.stringify(keep[key])) ||
    groupedSource(doc, String(source.id)) || pastedFrom(doc, String(source.id));
}
