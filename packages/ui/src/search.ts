/** Compare local list text without changing its spelling on screen. */
export function foldSearch(text: string, locale = "hr"): string {
  return text.normalize("NFKD").replace(/\p{M}/gu, "").toLocaleLowerCase(locale).replace(/đ/g, "d");
}

/** Compile once per query. All fragments must occur within the same result. */
export function searchMatcher(query: string, locale = "hr") {
  const words = foldSearch(query, locale).split(/\s+/).filter(Boolean);
  return (value: string) => {
    if (!words.length) return true;
    const text = foldSearch(value, locale);
    return words.every(word => text.includes(word));
  };
}
