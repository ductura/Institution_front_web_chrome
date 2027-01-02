// Code that must be loaded before a stored document is shown registers itself here; LocalDocumentProvider
// waits for it, so such content is drawn at once and the text does not jump.
type Preparer = (document: unknown) => Promise<unknown> | null;

const preparers = new Set<Preparer>();
/** A dead connection must not keep the work closed: the sheet then opens and the content draws itself later. */
export const PREPARE_LIMIT_MS = 8_000;

export const registerDocumentPreparer = (preparer: Preparer): void => { preparers.add(preparer); };

/** Null when the document needs nothing, so the caller adds no wait. */
export function prepareDocument(document: unknown): Promise<void> | null {
  const waits = [...preparers].map((preparer) => preparer(document)).filter((wait) => wait !== null);
  if (waits.length === 0) return null;
  return new Promise<void>((resolve) => {
    const timer = setTimeout(resolve, PREPARE_LIMIT_MS);
    const done = () => { clearTimeout(timer); resolve(); };
    void Promise.all(waits).then(done, done);
  });
}
