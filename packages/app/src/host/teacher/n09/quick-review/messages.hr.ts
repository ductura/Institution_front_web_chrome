export const quickReviewMessages = {
  title: "Brzi pregled",
  captions: "Pregled s titlovima (3 min)",
  captionHint: "Izbor zabilježenih promjena. Kratki radovi završavaju ranije. Stanke i dodatne oznake mogu produljiti pregled.",
  citation: "Promjena broja navoda u dijelu rada",
  references: "Promjena popisa izvora",
  structure: "Promjena strukture",
  resolution: "Riješen sukob verzija",
  submitted: "Ova je verzija rada predana.",
  cited: (n: number) => n === 1 ? "U ovoj promjeni dodan je navod." : "U ovoj promjeni dodani su navodi.",
  commented: (roles: readonly ("teacher" | "student")[]) => roles.length === 1
    ? `Uz ovu verziju rada ${roles[0] === "teacher" ? "nastavnik" : "student"} je otvorio komentar.`
    : "Uz ovu verziju rada otvoreni su komentari.",
  declared: "Uz ovu verziju rada potvrđena je izjava o uporabi umjetne inteligencije.",
  compactTitle: "Ukratko",
  hint: "Izbor promjena od početka do kraja. Kratki radovi mogu završiti ranije.",
  durations: [[30, "30 sekundi"], [120, "2 minute"], [600, "10 minuta"]],
  duration: (seconds: number) => seconds === 30 ? "30 s" : `${seconds / 60} min`,
  selection: (count: number, total: number) => count === total ? "Sve promjene" : `${count} od ${total} promjena`,
  full: "Nastavi cijeli rad",
} as const;
