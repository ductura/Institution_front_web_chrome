// WEB-TEMPO-PISANJA: tekstovi kartice „Tempo pisanja”. Samo opis stanja, bez ocjene i usporedbe s drugima.
export const writingPaceHr = {
  title: "Tempo pisanja",
  loading: "Učitavanje tempa…",
  unavailable: "Tempo trenutačno nije dostupan.",
  retry: "Pokušaj ponovno",
  gone: "Tempo za ovaj zadatak nije dostupan.",
  forbidden: "Tempo za ovaj zadatak ne možete vidjeti.",
  noScope: "Za ovaj zadatak nije zadan opseg riječi, pa tempo nema cilj.",
  planned: (perDay: number, remaining: number, days: number) =>
    `Na putu za rok: oko ${thousands(perDay)} ${words(perDay)} dnevno. Do cilja je ostalo ${thousands(remaining)} ${words(remaining)} u ${thousands(days)} ${days === 1 ? "dan" : "dana"}.`,
  reached: "Najmanji broj riječi je dosegnut.",
  late: (remaining: number) => `Rok je prošao. Do cilja nedostaje ${thousands(remaining)} ${words(remaining)}.`,
  wordsNow: (n: number) => `Sada: ${thousands(n)} ${words(n)}`,
  goal: (min: number | null, max: number | null) =>
    min !== null && max !== null ? `Cilj: ${thousands(min)} do ${thousands(max)} riječi`
      : min !== null ? `Cilj: najmanje ${thousands(min)} riječi`
      : max !== null ? `Cilj: najviše ${thousands(max)} riječi` : "",
  due: (day: string) => `Rok: ${day}`,
  history: "Zadnjih dana",
  historyRow: (day: string, count: number, change: number) =>
    `${day}: ${thousands(count)} ${words(count)} (${change > 0 ? "+" : change < 0 ? "−" : ""}${thousands(change)})`,
  // Who sees the figures (D-334, D-342). The teacher has no pace card, but reads the same saved versions.
  own: "Računa se iz verzija rada spremljenih na poslužitelju. Te verzije vidi i nastavnik.",
  shared: "Brojke pripadaju zajedničkom radu, a ne Vama osobno. Vide ih svi sadašnji članovi tima, a nastavnik vidi verzije spremljene na poslužitelju iz kojih se računaju.",
  // The team could not be read: the sentence holds for both kinds of work.
  either: "Računa se iz verzija rada spremljenih na poslužitelju. Te verzije vidi i nastavnik. Kod zajedničkog rada brojke pripadaju radu, a ne Vama osobno, i vide ih svi sadašnji članovi tima.",
} as const;

function words(n: number): string {
  const a = Math.abs(n) % 10, b = Math.abs(n) % 100;
  return a === 1 && b !== 11 ? "riječ" : "riječi";
}
function thousands(n: number): string {
  return String(Math.abs(n)).replace(/\B(?=(\d{3})+(?!\d))/g, " ");
}
