/** Interface text of "Lektin popravak u editoru" (LM-POPRAVI-ADMIN-WEB-LOGIKA): app-admin.lekta-editor-repair.get and .put, for the application's administrator only. */
export const editorRepairMessages = {
  title: "Lektin popravak u editoru",
  lead: "Za svaki fakultet odredite smiju li studenti u editoru koristiti Lektin popravak. Zadano je isključeno. Uključivanje je dio plana ili ugovora s fakultetom.",
  tableCaption: "Fakulteti i Lektin popravak u editoru",
  columns: { faculty: "Fakultet", state: "Stanje", changedAt: "Zadnja promjena", action: "Radnja" },
  states: { on: "Uključeno", off: "Isključeno" },
  never: "Nije mijenjano",
  actions: { enable: "Uključi", disable: "Isključi" },
  actionFor: "{action}: {name}",
  empty: "Nema fakulteta za prikaz.",
  loading: "Učitavam popis fakulteta.",
  saved: { on: "Lektin popravak je uključen: {name}.", off: "Lektin popravak je isključen: {name}." },
  refused: {
    forbidden: "Promjena nije dopuštena ovom računu ili traži drugu razinu prijave (sigurnosni ključ).",
    invalid: "Poslužitelj nije prihvatio promjenu. Fakultet možda više ne postoji; popis je pročitan ponovno.",
  },
  unconfirmed: "Promjena nije potvrđena. Popis je pročitan ponovno, provjerite stanje.",
  forbidden: "Ovu postavku otvara samo administrator aplikacije.",
  unavailable: "Popis fakulteta trenutačno se ne može pročitati.",
  retry: "Pokušaj ponovno",
  stale: "Stanje se nakon promjene nije moglo ponovno pročitati, pa prikaz možda nije najnoviji.",
  reread: "Pročitaj stanje ponovno",
} as const;
