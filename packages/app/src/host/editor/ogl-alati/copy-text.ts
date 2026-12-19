// ED-OGL-7: "Stavi tekst rada u međuspremnik". The selection wins over the whole text. If the clipboard is missing or refuses, the caller
// shows a dialog with the text selected (`manual`), as the sample does. Copying is not typing and never touches the
// input trace.
export type CopyResult = { readonly kind: "copied"; readonly text: string } | { readonly kind: "manual"; readonly text: string } | { readonly kind: "empty" };

export const textToCopy = (selection: string, whole: string): string => (selection.trim() !== "" ? selection : whole);

export async function copyText(
  selection: string,
  whole: string,
  clipboard: Pick<Clipboard, "writeText"> | undefined = typeof navigator === "undefined" ? undefined : navigator.clipboard,
): Promise<CopyResult> {
  const text = textToCopy(selection, whole);
  if (text.trim() === "") return { kind: "empty" };
  if (clipboard === undefined) return { kind: "manual", text };
  try {
    await clipboard.writeText(text);
    return { kind: "copied", text };
  } catch {
    return { kind: "manual", text };
  }
}
