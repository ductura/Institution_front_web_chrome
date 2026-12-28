/** The part of `before` replaced by the part of `after`, by common prefix and suffix. */
export function difference(before: string, after: string): { removed: string; inserted: string } {
  const a = [...before];
  const b = [...after];
  let start = 0;
  while (start < a.length && start < b.length && a[start] === b[start]) start++;
  let end = 0;
  while (end < a.length - start && end < b.length - start && a[a.length - 1 - end] === b[b.length - 1 - end]) end++;
  return { removed: a.slice(start, a.length - end).join(""), inserted: b.slice(start, b.length - end).join("") };
}
