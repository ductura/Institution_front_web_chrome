const LONGEST = 200;

export const helpRequestHr = {
  title: "Zapelo mi je",
  preview: "Mentoru će stići poruka:",
  text: (chapter: string | null): string => {
    if (chapter === null) return "Zapelo mi je u radu i treba mi pomoć.";
    const points = [...chapter];
    return `Zapelo mi je u poglavlju „${points.length > LONGEST ? `${points.slice(0, LONGEST).join("")}…` : chapter}” i treba mi pomoć.`;
  },
  send: "Javi mentoru",
  sent: "Poslano mentoru. Odgovor stiže u Poruke.",
  failed: "Poruka nije potvrđena. Pokušajte ponovno; ista poruka neće stići dvaput.",
  signedOut: "Prijava je istekla. Prijavite se ponovno.",
} as const;
