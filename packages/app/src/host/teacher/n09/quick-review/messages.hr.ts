export const quickReviewMessages = {
  title: "Brzi pregled",
  sample: "Ogledni podaci",
  captions: "Pregled s titlovima (3 min)",
  captionHint: "Izbor zabilježenih promjena. Kratki radovi završavaju ranije. Stanke i dodatne oznake mogu produljiti pregled.",
  citation: "Promjena broja navoda u dijelu rada",
  references: "Promjena popisa izvora",
  structure: "Promjena strukture",
  resolution: "Riješen sukob verzija",
  beforeFirst: "Zapis smješta komentar prije prve spremljene verzije rada.",
  submitted: "Ova je verzija rada predana.",
  cited: (n: number) => n === 1 ? "U ovoj promjeni dodan je navod." : "U ovoj promjeni dodani su navodi.",
  commented: (comments: readonly { role: "teacher" | "student"; reply?: boolean }[]) => {
    const [first] = comments;
    if (comments.length === 1) return `Uz ovu verziju rada ${first!.role === "teacher" ? "nastavnik" : "student"} je ${first!.reply ? "odgovorio na" : "otvorio"} komentar.`;
    return comments.some(c => c.reply) ? "Uz ovu verziju rada dodani su komentari." : "Uz ovu verziju rada otvoreni su komentari.";
  },
  declared: "Uz ovu verziju rada potvrđena je izjava o uporabi umjetne inteligencije.",
  compactTitle: "Ukratko",
  hint: "Izbor promjena od početka do kraja. Kratki radovi mogu završiti ranije.",
  durations: [[30, "30 sekundi"], [120, "2 minute"], [600, "10 minuta"]],
  duration: (seconds: number) => seconds === 30 ? "30 s" : `${seconds / 60} min`,
  selection: (count: number, total: number) => count === total ? "Sve promjene" : `${count} od ${total} promjena`,
  full: "Nastavi cijeli rad",
} as const;
