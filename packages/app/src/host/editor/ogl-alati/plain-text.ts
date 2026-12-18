// ED-OGL-7: "Običan tekst" and "Kopiraj tekst". The work as plain text: headings as lines, paragraphs separated by an
// empty line, tables as tab separated rows, footnotes numbered at the end. Comments, personal notes, snippets and
// history are not part of the document and never enter here.
import { textOf, type CountNode } from "./word-count";

function blockText(node: CountNode): string {
  switch (node.type) {
    case "table":
      return (node.content ?? []).map((row) => (row.content ?? []).map((cell) => textOf(cell).replace(/\s*\n\s*/g, " ").trim()).join("\t")).join("\n");
    case "bulletList":
    case "orderedList": {
      const ordered = node.type === "orderedList";
      return (node.content ?? []).map((item, i) => `${ordered ? `${i + 1}. ` : "- "}${textOf(item).replace(/\n+/g, " ").trim()}`).join("\n");
    }
    default:
      return textOf(node).trim();
  }
}

/** The work as text: blocks separated by an empty line, then the numbered footnotes. */
export function workToPlainText(blocks: readonly CountNode[], footnotes: readonly CountNode[] = []): string {
  const body = blocks.map(blockText).filter((s) => s !== "").join("\n\n");
  const notes = footnotes.map((f, i) => `${i + 1}. ${textOf(f).replace(/\s*\n\s*/g, " ").trim()}`);
  return notes.length === 0 ? body : `${body}\n\n${notes.join("\n")}`;
}

/** A file name from the work's title: no characters a system refuses, never empty. */
export function plainTextFileName(title: string): string {
  const clean = title.replace(/[\\/:*?"<>|\u0000-\u001f]/g, " ").replace(/\s+/g, " ").trim().slice(0, 80);
  return `${clean === "" ? "rad" : clean}.txt`;
}

/** Saves the text as a UTF-8 file in the browser. */
export function downloadPlainText(text: string, fileName: string, doc: Document = document): void {
  const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = doc.createElement("a");
  a.href = url;
  a.download = fileName;
  doc.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}
