export const quickReviewMessages = {
  title: "Brzi pregled",
  sample: "Ogledni podaci",
  captions: "Pregled s titlovima",
  captionHint: "Pri brzini 1× svaki odabrani trenutak traje četiri sekunde. Stanke produljuju pregled.",
  estimate: (seconds: number) => {
    const min = Math.floor(seconds / 60);
    const rest = seconds % 60;
    const time = [min && `${min} min`, rest && `${rest} s`].filter(Boolean).join(" ");
    return `Oko ${time} pri 1×, bez stanki.`;
  },
  citation: "Promjena broja navoda u dijelu rada",
  references: "Promjena popisa izvora",
  structure: "Promjena strukture",
  resolution: "Riješen sukob verzija",
  beforeFirst: "Zapis smješta komentar prije prve verzije rada na poslužitelju.",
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
