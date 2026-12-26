// R-139: the state of the work kept before an import. The name says what was kept, never that the import was done.
export const importPointHr = {
  name: "Prije uvoza",
  note: "Ako rad već ima spremljenu verziju, u povijesti dobiva naziv „Prije uvoza”. Ako verzija već ima naziv, on ostaje.",
  readOnly: "Rad više nije moguće uređivati. Uvoz nije potvrđen.",
  notInserted: "Poslužitelj je potvrdio uvoz, ali tekst nije umetnut u rad.",
  changed: "Rad se promijenio tijekom spremanja. Tekst nije uvezen. Ponovno provjerite rad i pokušajte ponovno.",
  offline: "Uvoz traži vezu s mrežom. Rad je ostao kakav je bio.",
  unsent: "Zadnje izmjene još nisu na poslužitelju, pa tekst nije uvezen. Pričekajte da se spreme i pokušajte ponovno.",
  signedOut: "Sesija je istekla, pa tekst nije uvezen. Prijavite se ponovno.",
  unavailable: "Nismo uspjeli sačuvati stanje prije uvoza, pa tekst nije uvezen. Pokušajte ponovno.",
} as const;
