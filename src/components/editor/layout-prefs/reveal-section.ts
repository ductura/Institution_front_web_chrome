// A part of the editor asks the left panel to show one of its sections (the enclosing Details in layouts a and c,
// the tab in layout b), so what lives inside it (e.g. the source notebook in "stash") is not opened out of sight.
export const REVEAL_SECTION_EVENT = "ductura:left-reveal-section";

export type RevealSectionDetail = { readonly id: string };

/** Asks the left panel to reveal the section `id`; false when no panel took it. */
export function requestRevealSection(id: string, target: EventTarget = document): boolean {
  return !target.dispatchEvent(new CustomEvent<RevealSectionDetail>(REVEAL_SECTION_EVENT, { detail: { id }, cancelable: true }));
}

/** The panel's side: calls `handler` with the section id for every request; returns the stop function. */
export function onRevealSection(handler: (id: string) => void, target: EventTarget = document): () => void {
  const listener = (event: Event) => {
    const detail = (event as CustomEvent<RevealSectionDetail>).detail;
    if (!detail || typeof detail.id !== "string") return;
    event.preventDefault();
    handler(detail.id);
  };
  target.addEventListener(REVEAL_SECTION_EVENT, listener);
  return () => target.removeEventListener(REVEAL_SECTION_EVENT, listener);
}
