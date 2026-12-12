// WEB-CSP-INLINE-STIL: the work page runs under style-src 'self', so a <style> element (and a style attribute in
// markup) is refused. Rules known only at run time go through the CSSOM instead: a constructed stylesheet adopted by
// the document, which the policy allows.

export type AdoptedStyle = {
  /** Replaces the sheet's rules. */
  readonly set: (css: string) => void;
  /** Takes the sheet off the document. */
  readonly remove: () => void;
};

const NONE: AdoptedStyle = { set: () => undefined, remove: () => undefined };

/** A stylesheet of the document with these rules; a no-op where there is no document or no constructed sheets. */
export function adoptStyle(css: string, doc: Document | undefined = globalThis.document): AdoptedStyle {
  const Sheet = doc?.defaultView?.CSSStyleSheet;
  if (!doc || !Sheet || !("adoptedStyleSheets" in doc)) return NONE;
  const sheet = new Sheet();
  sheet.replaceSync(css);
  doc.adoptedStyleSheets = [...doc.adoptedStyleSheets, sheet];
  return {
    set: (next) => sheet.replaceSync(next),
    remove: () => {
      doc.adoptedStyleSheets = doc.adoptedStyleSheets.filter((s) => s !== sheet);
    },
  };
}
