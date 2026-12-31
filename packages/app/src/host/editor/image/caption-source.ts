/**
 * "Opis i izvor ispod slike" takes both in one line. What follows "Izvor:" is the picture's source, so the sheet,
 * the Word file and the submission check see it as one; without it the whole line stays the caption.
 */
export function captionAndSource(text: string): { title: string; source: string } {
  const found = /^([\s\S]*?)(?<![\p{L}\p{N}])izvor\s*:\s*(\S[\s\S]*)$/iu.exec(text.trim());
  if (!found) return { title: text.trim(), source: "" };
  const before = found[1]!.trim();
  const bracketed = before.endsWith("(") && found[2]!.endsWith(")");
  return {
    title: before.replace(/[\s.;,(–—-]+$/u, ""),
    source: (bracketed ? found[2]!.slice(0, -1) : found[2]!).trim(),
  };
}
