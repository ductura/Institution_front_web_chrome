import type { DocumentNodeV3 } from "@/domain/document";
import { atomLabel } from "@/components/replay/replay-view";

/**
 * The replayed text as plain text for the practice field. Citations, footnotes
 * and cross references read as they do on the sheet; the dialog's note names
 * what plain text cannot carry.
 */
export const practiceText = (nodes: readonly DocumentNodeV3[], sources: readonly unknown[]): string =>
  nodes.map(node => node.children.map(child => child.type === "text" ? child.text : atomLabel(child, sources) ?? "").join("")).join("\n");
