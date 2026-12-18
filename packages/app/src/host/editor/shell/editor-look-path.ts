// ED-OGL-OSNOVA: which pages open the editor shell, so the first HTML can carry the editor look.
// No imports: the page middleware (src/middleware.ts, edge runtime) and the root layout both use it.

/** The request header the middleware sets for an editor page; the root layout reads it. */
export const EDITOR_LOOK_HEADER = "x-editor-look";

// The student's work and its teacher view (the only two pages that render ShellView). The path comes
// with or without the basePath, with or without a closing slash.
const EDITOR_PATH = /^(?:\/aplikacija)?\/student\/radni-prostor\/[^/]+(?:\/kako-vidi-nastavnik)?\/?$/;

export function isEditorLookPath(pathname: string): boolean {
  return EDITOR_PATH.test(pathname);
}
