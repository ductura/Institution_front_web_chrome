// Take an isolated copy of the ZIP surface. Never change either live workflow.
export function snapshot() {
  const root = document.querySelector("section.d30");
  const elements = [...root.querySelectorAll("*")];
  const state = [];
  elements.forEach((el, index) => {
    const field = el.matches("input:not([type=file]), textarea, select");
    const focus = el === document.activeElement;
    if (field || focus || el.scrollTop || el.scrollLeft) {
      state.push({ index, focus, top: el.scrollTop, left: el.scrollLeft,
        value: field ? el.value : undefined, checked: el.checked });
    }
  });
  return { html: root.outerHTML, state };
}
