/**
 * Interface text of "Sigurnosni ključ" (F4-PM2-R16, E2): any signed-in account confirms its session with
 * a security key (auth.webauthn-*). It is no way to sign in: students and staff sign in only through AAI@EduHr (D-09).
 */
export const securityKeyMessages = {
  title: "Sigurnosni ključ",
  lead: "Potvrdite svoju sesiju sigurnosnim ključem. Ovo nije prijava: u aplikaciju se i dalje ulazi samo preko AAI@EduHr.",
  registerTitle: "Dodaj ključ",
  registerBody: "Povežite sigurnosni ključ ili otisak prsta ovog uređaja s vašim računom.",
  register: "Dodaj ključ",
  /** The account's name in the browser's own dialog when a key is added. */
  accountName: "Vaš račun",
  confirmTitle: "Potvrdi ključem",
  confirmBody: "Potvrdite sesiju ključem koji ste već dodali.",
  confirm: "Potvrdi ključem",
  working: "Čekam ključ…",
  /** After the confirmation by code: the addition starts over, so the key is used a second time. */
  again: "Potvrđeno. Upotrijebite ključ još jednom.",
  registered: "Ključ je dodan.",
  confirmed: "Sesija je potvrđena ključem.",
  unsupported: "Ovaj preglednik ne podržava sigurnosne ključeve.",
  cancelled: "Postupak je prekinut ili je istekao. Pokušajte ponovno.",
  noKey: "Za ovaj račun još nije dodan nijedan ključ. Prvo dodajte ključ.",
  already: "Taj ključ je već dodan.",
  signedOut: "Za sigurnosni ključ morate biti prijavljeni.",
  /** 403 forbidden: the server does not say which reason it is, so neither does the text. */
  registerForbidden: "Ovom računu nije moguće dodati novi ključ. Ako ključ već imate, potvrdite sesiju njime.",
  confirmForbidden: "Taj ključ ne vrijedi za ovaj račun. Pokušajte ključem koji ste dodali ovom računu.",
  refused: "Poslužitelj nije prihvatio zahtjev. Osvježite stranicu i pokušajte ponovno.",
  rejected: "Poslužitelj nije prihvatio ključ. Pokušajte ponovno ili dodajte novi.",
  replay: "Poslužitelj je odbio potvrdu jer ključ nije valjan za ovaj pokušaj. Pokušajte ponovno.",
  registerUnconfirmed: "Nije potvrđeno je li ključ dodan. Provjerite tako da potvrdite sesiju ključem.",
  confirmUnconfirmed: "Nije potvrđeno je li sesija potvrđena ključem. Potvrdite je ponovno.",
  unavailable: "Sigurnosni ključ trenutačno nije moguće upotrijebiti. Pokušajte ponovno.",
} as const;
