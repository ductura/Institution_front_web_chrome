export const restoreMessages = {
  action: "Vrati ovu verziju",
  cancel: "Odustani",
  note: "Vraćanje stvara novu verziju, ništa se ne briše.",
  diffUnavailable: "Razliku trenutačno nije moguće prikazati. Vraćanje je i dalje moguće.",
  offline: "Vraćanje traži vezu s mrežom.",
  restoring: "Vraćam verziju…",
  done: (from: number): string => `Verzija ${from} vraćena je kao nova verzija rada. Poslužitelj je potvrdio spremanje.`,
  pending: "Tekst je vraćen. Potvrda vraćanja u povijesti još se čeka.",
  // RESTORE-ODBIJENO-PORUKA-WEB: the server answered it will never take this restore label.
  refused: "Tekst je vraćen i spremljen na poslužitelju, ali vraćanje nije moguće označiti u povijesti.",
  confirmedLater: (from: number): string => `Poslužitelj je potvrdio spremanje. Verzija ${from} vraćena je kao nova verzija rada.`,
  /** On the list, when the answer came after the version was left. */
  notRestored: (name: string, why: string): string => `${name} nije vraćena. ${why}`,
  /** Why no new version was made. */
  refusal: {
    stale: "Rad je u međuvremenu promijenjen. Pokušajte ponovno.",
    unavailable: "Verziju trenutačno nije moguće vratiti. Ništa nije promijenjeno.",
    signedOut: "Sesija je istekla. Prijavite se ponovno. Tekst ostaje spremljen na uređaju.",
    unchanged: "Tekst ove verzije već je u radu.",
  },
  restoredFrom: (from: number): string => `vraćeno iz verzije ${from}`,
  restoredVersion: (from: number): string => `Nova verzija, vraćeno iz verzije ${from}`,
  restoredPending: (from: number): string => `Nova verzija, vraćeno iz verzije ${from}, čeka potvrdu poslužitelja`,
  restoredRefused: (from: number): string => `Nova verzija, vraćeno iz verzije ${from}, nije označeno u povijesti`,
  restoredList: "Vraćene verzije",
  retry: "Pokušaj ponovno",
} as const;
