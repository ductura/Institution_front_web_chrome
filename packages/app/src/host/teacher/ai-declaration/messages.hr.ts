export const aiDeclarationMessages = {
  heading: "Izjava o korištenju generativne umjetne inteligencije",
  recordedNote: "Zabilježeno u Ducturi i izjava studenta.",
  review: "Pregledaj razgovor",
  conversationsHeading: "Razgovori uz izjavu",
  /** „Razgovor 1, 28. 10. 2026.” */
  dialogTitle: (n: number, date: string) => `Razgovor ${n}, ${date}`,
  dialogNote: "Točno kako je zabilježen; isti razgovor vidi i student.",
  close: "Zatvori",
  unavailable: "Izjava o korištenju AI-ja trenutačno nije dostupna.",
  unavailableNote: "Predaja i potvrda predaje time se ne mijenjaju.",
  student: "Student",
  // nacrt (ARH-S8c): the declaration while the assignment does not show its students' names.
  withheldUsed: "Student je izjavio da je koristio alate umjetne inteligencije.",
  withheldNotUsed: "Student je izjavio da nije koristio alate umjetne inteligencije.",
  withheldLater: (conversations: number, files: number) => {
    const later = [...(conversations > 0 ? [`razgovori (${conversations})`] : []), ...(files > 0 ? [`priložene datoteke (${files})`] : [])];
    return later.length === 0 ? "Vrijeme potvrde izjave vidi se kad se prikažu imena studenata."
      : `${["Vrijeme potvrde izjave", ...later].join(", ").replace(/, ([^,]*)$/, " i $1")} vide se kad se prikažu imena studenata.`;
  },
  withheldText: "Tekst je napisao student i može sadržavati ime.",
  // NF-5 PG-6: the teacher's question and the student's answer beside the declaration.
  questionHeading: "Pitanje nastavnika i odgovor studenta",
  studentAnswer: "Odgovor studenta",
  noAnswer: "Student nije odgovorio na pitanje. Odgovor nije obavezan.",
  answerPending: "Student još nije predao izjavu; odgovor će se vidjeti uz izjavu.",
  /** Q-10: the assistant is never named by provider or model, only „Asistent”. */
  assistant: "Asistent",
} as const;
