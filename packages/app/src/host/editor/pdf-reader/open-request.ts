/** N6: the search of the sources asks the PDF reader (both in the left panel) to show a page of a file it holds. */
export type PdfOpenRequest = { readonly file: File; readonly key: string; readonly page: number };

const EVENT = "ductura:pdf-open";

export function requestPdfOpen(request: PdfOpenRequest): void {
  window.dispatchEvent(new CustomEvent<PdfOpenRequest>(EVENT, { detail: request }));
}

export function onPdfOpenRequest(handler: (request: PdfOpenRequest) => void): () => void {
  const listen = (event: Event) => handler((event as CustomEvent<PdfOpenRequest>).detail);
  window.addEventListener(EVENT, listen);
  return () => window.removeEventListener(EVENT, listen);
}
