import type { TextCall, TextRead } from "./text-read";

/** One read of the marked text for every part of a page that draws it. An answer without a text is not kept, so a retry asks again. */
export function readOnce(call: TextCall): TextCall {
  const kept = new Map<string, Promise<TextRead>>();
  return (documentId) => {
    const known = kept.get(documentId);
    if (known !== undefined) return known;
    const read = call(documentId);
    kept.set(documentId, read);
    const drop = () => { kept.delete(documentId); };
    void read.then((answer) => { if (answer.kind !== "text") drop(); }, drop);
    return read;
  };
}
