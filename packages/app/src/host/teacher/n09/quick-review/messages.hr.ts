export const quickReviewMessages = {
  title: "Brzi pregled",
  hint: "Izbor promjena od početka do kraja. Kratki radovi mogu završiti ranije.",
  durations: [[30, "30 sekundi"], [60, "1 minuta"], [180, "3 minute"]],
  duration: (seconds: number) => seconds === 30 ? "30 s" : `${seconds / 60} min`,
  selection: (count: number, total: number) => count === total ? "Sve promjene" : `${count} od ${total} promjena`,
  full: "Nastavi cijeli rad",
} as const;
