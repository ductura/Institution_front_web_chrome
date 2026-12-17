/** Only a chapter heading can start the body. Ignore numbers added by hand or by an import. */
export function isIntro(text: string): boolean {
  return /^(?:(?:\d+(?:\.\d+)*|[ivxlcdm]+)[.)]?\s+)?(?:uvod(?: i svrha rada)?|introduction)\s*[:.]?$/iu.test(text.trim());
}

/** One-based page within the numbered section. Infinity means the introduction has not been written yet. */
export function pageLabel(page: number, introPage: number, romanFront = false): number | string | null {
  if (page >= introPage) return page - introPage + 1;
  if (!romanFront || page < 1) return null;
  let label = "";
  for (const [amount, digit] of [[1000,"M"],[900,"CM"],[500,"D"],[400,"CD"],[100,"C"],[90,"XC"],
    [50,"L"],[40,"XL"],[10,"X"],[9,"IX"],[5,"V"],[4,"IV"],[1,"I"]] as const) {
    label += digit.repeat(Math.floor(page / amount));
    page %= amount;
  }
  return label;
}
