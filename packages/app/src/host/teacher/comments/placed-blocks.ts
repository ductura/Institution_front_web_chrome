import type { LiveTextDocument } from "@/components/teacher/comment-place";
import { teacherCommentsMessages as t } from "./messages.hr";

/** A top-level block a teacher can comment on as a whole. `quote` is what the server compares with the block. */
export type PlacedBlock = { readonly nodeId: string; readonly quote: string; readonly label: string };

type Node = { id?: string; type: string; title?: string; tex?: string; caption?: string; source?: string; text?: string; children?: readonly Node[] };

// Mirrors textOf in the server's collaboration-comments/placed.ts.
function textOf(node: Node): string | undefined {
  switch (node.type) {
    case "pageBreak": case "horizontalRule": return undefined;
    case "box": return (node.children ?? []).map((child) => textOf(child) ?? "").join("\n");
    case "formula": return node.tex;
    case "music": return node.caption ?? node.source?.replace(/\r\n?/gu, "\n");
    case "table": case "image": return node.title ?? "";
    default: return (node.children ?? []).filter((child) => child.type === "text").map((child) => child.text ?? "").join("");
  }
}

const KINDS = ["image", "table", "formula", "box", "music"] as const;

/** Untitled pictures and tables have no quote, which the server does not accept, so they are left out. */
export function placedBlocks(document: LiveTextDocument): PlacedBlock[] {
  const count = new Map<string, number>();
  const found: PlacedBlock[] = [];
  for (const node of ((document as { nodes?: readonly Node[] }).nodes ?? [])) {
    const kind = KINDS.find((known) => known === node.type);
    if (!kind) continue;
    const number = (count.get(kind) ?? 0) + 1;
    count.set(kind, number);
    const quote = [...(textOf(node) ?? "")].slice(0, 500).join("");
    if (!node.id || quote.trim() === "") continue;
    found.push({ nodeId: node.id, quote, label: t.blockLabel(t.blockKind[kind], number, node.title ?? node.caption) });
  }
  return found;
}
