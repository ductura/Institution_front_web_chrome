// IDE-2FA-WEB-LOGIKA: the words of the second factor at sign-in and before a sensitive action (hr only, like the other host sections).
import type { Failure } from "./second-factor";

export const secondFactorMessages = {
  checking: "Provjeravam dvostruku potvrdu…",
  gate: {
    title: "Dvostruka potvrda",
    lead: "Prijavljeni ste putem AAI@EduHr. Za nastavak upišite kod iz aplikacije za jednokratne kodove.",
    enrolLead: "Vaš račun traži dvostruku potvrdu. Uključite je jednom, a zatim nastavite na svoju stranicu.",
    lockedTitle: "Dvostruka potvrda privremeno je zaključana",
    locked: "Bilo je previše neuspjelih pokušaja. Pokušajte ponovno za nekoliko minuta ili se obratite administratoru ustanove.",
    checkAgain: "Provjeri ponovno",
    unavailable: "Stanje dvostruke potvrde trenutačno se ne može pročitati.",
  },
  code: {
    totpLabel: "Kod iz aplikacije",
    totpHint: "Šest znamenki koje aplikacija prikazuje upravo sada.",
    recoveryLabel: "Rezervni kod",
    recoveryHint: "Jedan od rezervnih kodova koje ste dobili pri uključivanju, npr. ABCD-EFGH-IJKL-MNOP. Svaki vrijedi jednom.",
    submit: "Provjeri kod",
    checking: "Provjeravam…",
    useRecovery: "Nemam aplikaciju pri ruci: upotrijebi rezervni kod",
    useTotp: "Upotrijebi kod iz aplikacije",
    totpFormat: "Upišite šest znamenki iz aplikacije.",
    recoveryFormat: "Rezervni kod ima 16 slova i brojki u četiri skupine, npr. ABCD-EFGH-IJKL-MNOP.",
  },
  failure: {
    refused: "Kod nije prihvaćen. Provjerite ga i upišite ponovno.",
    tooMany: "Previše pokušaja. Pričekajte nekoliko minuta pa pokušajte ponovno.",
    invalid: "Kod nije u očekivanom obliku.",
    signedOut: "Sesija je istekla. Prijavite se ponovno.",
    forbidden: "Za ovaj račun dvostruka potvrda nije dostupna.",
    unavailable: "Poslužitelj se trenutačno ne javlja. Pokušajte ponovno.",
  } satisfies Record<Failure, string>,
  stepUp: {
    title: "Potvrdite da ste to vi",
    lead: "Ova radnja traži svjež kod dvostruke potvrde.",
    cancel: "Odustani",
  },
} as const;
