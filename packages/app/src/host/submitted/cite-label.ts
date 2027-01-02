/** The engine draws a citation's text by CSS, in the editor only. In the copy it is real text, so the reader, the print and the file all have it. */
export function writeLabel(part: HTMLElement) {
  const label = part.dataset.citeLabel;
  if (label === undefined) return;
  delete part.dataset.citeLabel;
  // R-79: a table's cell has text of its own, and its citation stands after it.
  if (part.matches("td, th")) return part.append(`${part.textContent ? " " : ""}${label}`);
  const text = document.createElement(part.classList.contains("cite-fn") ? "sup" : "span");
  text.textContent = label;
  part.replaceChildren(text);
  part.dataset.atom = "";
}
