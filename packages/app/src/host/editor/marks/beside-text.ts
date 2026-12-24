// ED-POB-96: whether a small window with fields may stand beside its place in the text. On a phone the keyboard would
// cover it (it does not scroll with the page), so there the same fields open as a sheet.
export const fitsBesideText = (): boolean =>
  typeof window === "undefined" || !(window.matchMedia?.("(max-width: 640px)").matches ?? false);
