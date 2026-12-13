/**
 * Interface text of "Dopuštenje „infrastruktura”" (OPER-INFRA-DODJELA): ops.infrastructure-permissions.get, .post and
 * ops.infrastructure-revocations.post, for the platform's operator only. The grant is a permission, not a role.
 */
export const infrastructurePermissionMessages = {
  title: "Dopuštenje „infrastruktura”",
  lead: "Dopuštenje otvara prikaz infrastrukture: opterećenje poslužitelja i stanje veza. Nije nova uloga. Može ga dobiti račun mrežnog inženjera ili potvrđenog administratora fakulteta, a dodjeljuje ga i oduzima samo operater platforme. Svaka promjena upisuje se u dnevnik s vašim računom i vremenom.",
  grantTitle: "Dodjela dopuštenja",
  grantLead: "Računi su označeni samo internim identifikatorom, bez imena i e-pošte.",
  userLabel: "Interni identifikator računa",
  userHint: "Oblik 0a000000-0000-4000-8000-000000000000.",
  grantsTitle: "Dodijeljena dopuštenja",
  grantsTable: "Računi s dopuštenjem „infrastruktura”, najstariji prvi",
  grantsEmpty: "Dopuštenje još nije dodijeljeno nijednom računu.",
  eventsTitle: "Dnevnik dodjela i oduzimanja",
  eventsTable: "Dodjele i oduzimanja dopuštenja „infrastruktura”, najnovije prve",
  eventsEmpty: "Dopuštenje još nije ni dodijeljeno ni oduzeto.",
  truncated: "Prikazano je najviše 1000 zapisa, a postoji ih više.",
  inForce: { yes: "Djeluje", no: "Ne djeluje: račun više nema ulogu za koju vrijedi" },
  actions: { grant: "Dodijeli dopuštenje", revoke: "Oduzmi dopuštenje" },
  columns: {
    user: "Račun", institution: "Ustanova", grantedAt: "Dodijeljeno", inForce: "Stanje", action: "Radnja",
    at: "Vrijeme", event: "Promjena", operator: "Operater",
  },
  events: { granted: "Dodijeljeno", revoked: "Oduzeto" },
  dialog: {
    grantTitle: "Dodijeliti dopuštenje „infrastruktura”?",
    revokeTitle: "Oduzeti dopuštenje „infrastruktura”?",
    account: "Račun: {user}",
    grantBody: "Račun će moći otvoriti prikaz infrastrukture dok ima ulogu mrežnog inženjera ili potvrđenog administratora fakulteta.",
    revokeBody: "Račun odmah gubi pristup prikazu infrastrukture.",
    log: "Promjena se upisuje u dnevnik s vašim računom i vremenom.",
    cancel: "Odustani",
    saving: "Spremanje…",
  },
  invalidUser: "Upišite interni identifikator računa u obliku 0a000000-0000-4000-8000-000000000000.",
  saved: {
    granted: "Dopuštenje je dodijeljeno računu {user}.",
    alreadyGranted: "Račun {user} već ima dopuštenje. Ništa nije promijenjeno.",
    revoked: "Dopuštenje je oduzeto računu {user}.",
    noneInForce: "Račun {user} nije imao dodijeljeno dopuštenje. Ništa nije promijenjeno.",
  },
  refused: {
    forbidden: "Nemate ovlast za dodjelu dopuštenja „infrastruktura”.",
    notFound: "Račun s tim identifikatorom ne postoji.",
    notEligible: "Dopuštenje može dobiti samo račun mrežnog inženjera ili potvrđenog administratora fakulteta, i nikad vaš vlastiti račun.",
    invalid: "Poslužitelj nije prihvatio identifikator računa. Provjerite ga.",
    unavailable: "Poslužitelj trenutačno ne može spremiti promjenu. Pokušajte ponovno.",
  },
  unconfirmed: "Promjena nije potvrđena. Popis je pročitan ponovno, provjerite je li se promijenio.",
  forbidden: "Dodjelu dopuštenja „infrastruktura” otvara samo operater platforme.",
  unavailable: "Popis dopuštenja trenutačno se ne može pročitati.",
  retry: "Pokušaj ponovno",
  stale: "Popis se nakon promjene nije mogao ponovno pročitati, pa prikaz možda nije najnoviji.",
  reread: "Pročitaj popis ponovno",
  infrastructureLink: "Dodjela dopuštenja „infrastruktura”",
} as const;

/** A text with the account put in place of {user}. */
export function withUser(text: string, user: string): string {
  return text.replace("{user}", user);
}
