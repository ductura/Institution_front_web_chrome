/** G82. Use the same fraction as the visible count. An unknown target has no completion colour. */
export function completionColor(done: number, total: number): string | undefined {
  if (!Number.isFinite(done) || !Number.isFinite(total) || total <= 0) return undefined;
  const percent = Math.min(1, Math.max(0, done / total)) * 100;
  const from = Math.floor(percent / 25) * 25;
  if (percent === from) return `var(--completion-${from})`;
  return `color-mix(in srgb, var(--completion-${from}), var(--completion-${from + 25}) ${(percent - from) * 4}%)`;
}
