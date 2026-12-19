/** A hidden cursor starts at the first (or last) visible comment, just like a fresh list. */
export function stepTarget<T extends { id: string; resolved: boolean }>(
  shown: readonly T[], cursor: string | null, by: 1 | -1, filter?: string | null,
): T | undefined {
  const visible = filter === "open" || filter === "solved" ? shown.filter((comment) => comment.resolved === (filter === "solved")) : shown;
  if (!visible.length) return undefined;
  const at = visible.findIndex((comment) => comment.id === cursor);
  if (at < 0) return by === 1 ? visible[0] : visible[visible.length - 1];
  return visible[(at + by + visible.length) % visible.length];
}
