import { breakAsText } from "@/domain/document";
import type { CanonicalDocumentV4Plus } from "@/domain/document";

type Block = CanonicalDocumentV4Plus["nodes"][number];
type Field = "align" | "indent" | "width" | "alt" | "spacing";

export type ConflictDetail = {
  block: number;
  field: Field;
  local: string;
  server: string;
};

// Pair blocks by identity. A paragraph inserted above a picture must not
// cause the picture to be compared with the next one.
function blocks(doc: CanonicalDocumentV4Plus): Block[] {
  return doc.nodes.flatMap<Block>((node) => node.type === "box" ? node.children : [node]);
}

function visibleSpaces(value: string) {
  return value.replaceAll(" ", "·").replaceAll("\t", "⇥").replaceAll("\n", "↵").replaceAll("\u00a0", "⍽");
}

export function conflictDetails(local: CanonicalDocumentV4Plus, server: CanonicalDocumentV4Plus): ConflictDetail[] {
  const others = new Map(blocks(server).map((node) => [node.id, node]));
  const details: ConflictDetail[] = [];
  blocks(local).forEach((node, index) => {
    const other = others.get(node.id);
    if (!other) return;
    const add = (field: Field, a: string, b: string) => {
      if (a !== b) details.push({ block: index + 1, field, local: a, server: b });
    };
    if (node.type === "image" && other.type === "image") {
      add("width", node.widthPercent + "%", other.widthPercent + "%");
      add("alt", node.alt ?? "", other.alt ?? "");
      add("align", node.align, other.align);
    }
    if (node.type === "paragraph" && other.type === "paragraph") {
      add("align", node.align ?? "left", other.align ?? "left");
      add("indent", String(node.indent ?? 0), String(other.indent ?? 0));
    }
    if (node.type !== other.type || !("children" in node) || !("children" in other)) return;
    const a = node.children.map((c) => breakAsText(c)).map((n) => n.type === "text" ? n.text : "\uFFFC").join("");
    const b = other.children.map((c) => breakAsText(c)).map((n) => n.type === "text" ? n.text : "\uFFFC").join("");
    // The word diff folds whitespace. Keep the two original runs visible.
    const normalized = (s: string) => s.trim().replace(/\s+/gu, " ");
    if (a !== b && normalized(a) === normalized(b)) add("spacing", visibleSpaces(a), visibleSpaces(b));
  });
  return details;
}
