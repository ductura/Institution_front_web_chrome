// ED-POB-44: a formula taken elsewhere, as LaTeX or as MathML (Word turns pasted MathML into its own equation).
// A picture is not offered: the page policy allows no picture from a blob or data address to draw one from.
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

/** TEH-8: the clipboard holds a picture and no text, so it is a picture of a formula, not its notation. */
export const isPicturePaste = (data: DataTransfer | null): boolean =>
  !!data && data.getData("text/plain") === "" && Array.from(data.files).some((file) => file.type.startsWith("image/"));
