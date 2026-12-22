/**
 * Marks how focus came to the paper (data-manuscript-entry), so the styles can show a cue in the margin only for the
 * keyboard. A click and a programmatic return from a dialog also match :focus-visible.
 * Reserve the margin cue for Tab and the keyboard skip link. Keep pointer handling
 * on the text itself so focus changes elsewhere never disturb a selection.
 * Returns the function that stops it.
 */
export function trackManuscriptEntry(dom: HTMLElement): () => void {
  const owner = dom.ownerDocument;
  let tabbing = false;
  const key = (event: KeyboardEvent) => { tabbing = event.key === "Tab"; };
  const reset = () => { tabbing = false; };
  const writing = () => { dom.dataset.manuscriptEntry = "writing"; };
  const typing = (event: KeyboardEvent) => { if (event.key !== "Tab" && event.key !== "Shift") writing(); };
  const enter = (event: FocusEvent) => {
    if (tabbing || (event.relatedTarget instanceof Element && event.relatedTarget.matches('a[href="#tekst-rada"]'))) {
      dom.dataset.manuscriptEntry = "keyboard";
    }
    reset();
  };
  const left = () => { delete dom.dataset.manuscriptEntry; };
  owner.addEventListener("keydown", key, true);
  owner.addEventListener("keyup", reset, true);
  owner.addEventListener("pointerdown", reset, true);
  dom.addEventListener("focus", enter);
  dom.addEventListener("pointerdown", writing);
  dom.addEventListener("keydown", typing);
  dom.addEventListener("beforeinput", writing);
  dom.addEventListener("focusout", left);
  return () => {
    owner.removeEventListener("keydown", key, true);
    owner.removeEventListener("keyup", reset, true);
    owner.removeEventListener("pointerdown", reset, true);
    dom.removeEventListener("focus", enter);
    dom.removeEventListener("pointerdown", writing);
    dom.removeEventListener("keydown", typing);
    dom.removeEventListener("beforeinput", writing);
    dom.removeEventListener("focusout", left);
    left();
  };
}
