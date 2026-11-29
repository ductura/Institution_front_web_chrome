// F4-PM2-R05: tekstovi umetanja i prikaza slike u studentskom editoru. Poruke o odbijanju su postojeće (tableImageMessages.failed).
export const imageHostHr = {
  insert: "Slika…",
  pickerLabel: "Odaberi sliku (PNG ili JPEG, do 5 MB)",
  disabledSchema: "Slike traže rad u novom obliku dokumenta.",
  disabledReadOnly: "Rad se ne može uređivati.",
  disabledNoWork: "Slika se može umetnuti tek kad je rad otvoren.",
  uploading: "Slika se učitava…",
  uploaded: "Slika je umetnuta.",
  insertRefused: "Slika je učitana, ali je nije moguće umetnuti na ovo mjesto.",
  loading: "Slika se učitava…",
  notAttached: "Slika još nije priložena.",
  signedOut: "Slika se ne može prikazati jer je prijava istekla.",
  notFound: "Slika nije pronađena.",
  unavailable: "Slika se trenutno ne može prikazati.",
  figureTitle: (title: string) => `Slika: ${title}`,
  source: (text: string) => `Izvor: ${text}`,
  altFallback: "Slika u radu",
} as const;
