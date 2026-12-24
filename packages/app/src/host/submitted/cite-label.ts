/** The engine draws a citation's text by CSS, in the editor only. In the copy it is real text, so the reader, the print and the file all have it. */
export function writeLabel(part: HTMLElement) {
  const label = part.dataset.citeLabel;
  if (label === undefined) return;
  const text = document.createElement(part.classList.contains("cite-fn") ? "sup" : "span");
  text.textContent = label;
  part.replaceChildren(text);
  part.dataset.atom = "";
  delete part.dataset.citeLabel;
}
