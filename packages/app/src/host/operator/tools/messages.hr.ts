import type { CacheName, CheckComponent, CheckState, ToolId } from "./contract";
import type { RefusedReason } from "./read";

/** Interface text of "Alati za dijagnostiku i popravak" (MI-ALATI-WEB). No person is named; only IDs and numbers. */
export const toolsMessages = {
  title: "Alati za dijagnostiku i popravak",
  lead: "Provjereni postupci za dijagnostiku i popravak. Prije svake radnje tražimo potvrdu, a svaka se radnja upisuje u trag ispod. Prikazuju se samo oznake i tehnički podaci.",
  listTitle: "Alati",
  unavailable: "Alate trenutačno nije moguće učitati. Pokušajte ponovno.",
  notOffered: "Poslužitelj još ne nudi alate za dijagnostiku i popravak. Kad ih ponudi, pojavit će se ovdje.",
  forbidden: "Ovaj račun nema pravo pokretati alate za dijagnostiku i popravak.",
  retry: "Pokušajte ponovno",
  kinds: { diagnostic: "Samo provjerava, ništa ne mijenja", repair: "Mijenja stanje poslužitelja" },
  notRunnable: "Poslužitelj ovaj alat još ne može sigurno pokrenuti.",
  tools: {
    connection_check: {
      name: "Provjera veze",
      what: "Pita svaku bazu poslužitelja (glavnu, zapise i pravne tekstove) odgovara li te mjeri koliko dugo traje provjera.",
      run: "Provjeri vezu",
    },
    cache_clear: {
      name: "Čišćenje predmemorije",
      what: "Prazni privremenu memoriju ograničenja neaktivnosti sesija na poslužitelju koji odgovori. Sljedeći zahtjev svake sesije ponovno čita postavku.",
      run: "Očisti predmemoriju",
    },
    stuck_job_restart: {
      name: "Ponovno pokretanje zaglavljenog posla",
      what: "Ponovno stavlja u red posao koji ne napreduje.",
      run: "Ponovno pokreni posao",
    },
  } satisfies Record<ToolId, { name: string; what: string; run: string }>,
  confirmTitle: (name: string) => `Pokrenuti alat „${name}”?`,
  confirmLog: "Radnja se prije pokretanja upisuje u trag s oznakom vašeg računa i vremenom.",
  confirmChanges: "Ova radnja mijenja stanje poslužitelja.",
  cancel: "Odustani",
  running: "Radnja je u tijeku…",
  refused: {
    forbidden: "Ovaj račun nema pravo pokrenuti taj alat.",
    not_found: "Alat s tom oznakom ne postoji.",
    not_runnable: "Poslužitelj ovaj alat još ne može sigurno pokrenuti. Ništa nije upisano.",
    too_many: "Previše pokretanja u kratkom vremenu. Pričekajte minutu pa pokušajte ponovno.",
    failed: "Alat nije uspio. Neuspjelo pokretanje je upisano u trag.",
    not_offered: "Poslužitelj još ne nudi taj alat.",
  } satisfies Record<RefusedReason, string>,
  unconfirmed: "Poslužitelj nije potvrdio radnju, pa je ne prikazujemo kao izvršenu. Provjerite trag ili pokušajte ponovno.",
  resultTitle: "Zadnji rezultat",
  components: { main_database: "Glavna baza", logs_database: "Baza zapisa", legal_database: "Baza pravnih tekstova" } satisfies Record<CheckComponent, string>,
  states: { ok: "odgovara", unreachable: "ne odgovara", not_configured: "nije podešena" } satisfies Record<CheckState, string>,
  latency: "Trajanje provjere",
  milliseconds: (ms: number) => `${ms} ms`,
  cacheLabels: { session_idle_limits: "Ograničenja neaktivnosti sesija" } satisfies Record<CacheName, string>,
  entries: (n: number) => `ispražnjeno unosa: ${n}`,
  trailTitle: "Trag pokretanja",
  trailTable: "Pokretanja alata u vašoj ustanovi, najnovija prva",
  trailEmpty: "Još nijedan alat nije pokrenut.",
  trailTruncated: "Prikazano je zadnjih 100 pokretanja; starija su u tragu na poslužitelju.",
  columns: { started: "Početak", tool: "Alat", actor: "Oznaka računa", outcome: "Ishod", count: "Broj", runId: "Oznaka pokretanja" },
  outcomes: { completed: "završeno", failed: "nije uspjelo", open: "nije završeno" },
  countOf: {
    connection_check: (n: number) => `baza koje ne odgovaraju: ${n}`,
    cache_clear: (n: number) => `ispražnjeno unosa: ${n}`,
  },
  noCount: "—",
} as const;
