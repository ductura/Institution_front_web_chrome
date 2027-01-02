// ED-POB-44: a formula taken elsewhere, as LaTeX or as MathML (Word turns pasted MathML into its own equation).
// A picture is drawn by picture.ts, loaded when it is first asked for.
import type { Macros } from "./macros.ts";
import { renderTex } from "./render.ts";

export function mathmlOf(tex: string, display: boolean, macros?: Macros): string | null {
  const shown = renderTex(tex, display, undefined, macros);
  return shown.ok ? /<math[\s\S]*<\/math>/u.exec(shown.html)?.[0] ?? null : null;
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

export async function copyPicture(tex: string, display: boolean, macros?: Macros): Promise<boolean> {
  try {
    // The item takes the picture as a promise, so the click is not spent while it is being drawn.
    const png = import("./picture.ts").then(async ({ formulaPng }) => {
      const blob = await formulaPng(tex, display, macros);
      if (!blob) throw new Error("no picture");
      return blob;
    });
    await navigator.clipboard.write([new ClipboardItem({ "image/png": png })]);
    return true;
  } catch {
    return false;
  }
}

/** TEH-8: the clipboard holds a picture and no text, so it is a picture of a formula, not its notation. */
export const isPicturePaste = (data: DataTransfer | null): boolean =>
  !!data && data.getData("text/plain") === "" && Array.from(data.files).some((file) => file.type.startsWith("image/"));
