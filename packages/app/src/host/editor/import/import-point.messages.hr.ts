// R-139: the state of the work kept before an import. The name says what was kept, never that the import was done.
export const importPointHr = {
  name: "Prije uvoza",
  note: "Prije uvoza rad se sprema pod imenom „Prije uvoza”. To stanje ostaje u povijesti rada.",
  offline: "Uvoz traži vezu s mrežom. Rad je ostao kakav je bio.",
  unsent: "Zadnje izmjene još nisu na poslužitelju, pa tekst nije uvezen. Pričekajte da se spreme i pokušajte ponovno.",
  signedOut: "Sesija je istekla, pa tekst nije uvezen. Prijavite se ponovno.",
  unavailable: "Nismo uspjeli sačuvati stanje prije uvoza, pa tekst nije uvezen. Pokušajte ponovno.",
} as const;
