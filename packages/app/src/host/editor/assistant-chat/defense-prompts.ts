// The sample's `promptFor` (public/ogledni-rad/faculties.js): the question a chapter heading calls for, by words in its name.
// Used by the "Priprema za obranu" and "Smjernice za pisanje" lists and the box of the chapter under the cursor.
const plain = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/g, "d");

export const DEFENSE_INTRO = { title: "Objasni vlastitim riječima", body: "Koji je glavni doprinos rada? Što bi promijenio/la da ponavljaš istraživanje?" } as const;

export function promptFor(name: string | null | undefined): string {
  const s = plain(name ?? "");
  if (s.includes("sadrzaj")) return "Popis naslova automatski se sastavlja pri izvozu. Redoslijed prilagodi u strukturi rada.";
  if (s.includes("ogranicenja")) return "Što se na temelju tvojeg uzorka i metode može zaključiti, a što ostaje nepoznato?";
  if (s.includes("odabir slucajeva") || s.includes("uspored")) return "Zašto su slučajevi usporedivi? Po kojim ćeš ih obilježjima usporediti?";
  if (s.includes("rjesenja")) return "Koji zahtjev rješava ovaj dio projekta? Kako pokazuješ da ga zadovoljava?";
  if (s.includes("sazetak")) return "Sažmi istraživačko pitanje, postupak i glavni rezultat. Provjeri traži li se i prijevod.";
  if (s.includes("uvod")) return "Koji problem istražuješ, zašto je važan i na koje pitanje želiš odgovoriti?";
  if (/metod|uzorak|slucaj/.test(s)) return "Kako su odabrani slučajevi, podaci ili ispitanici? Koje su granice odabrane metode?";
  if (/rezultat|nalaz/.test(s)) return "Prikaži nalaz uz mjeru, jedinicu i izvor. Može li ga čitatelj provjeriti?";
  if (/teorij|pojm/.test(s)) return "Kako definiraš središnji pojam? Gdje se autori slažu, a gdje razilaze?";
  if (/zakljuc/.test(s)) return "Vrati se na početno pitanje. Koji nalaz podupire odgovor, a što ostaje otvoreno?";
  if (/rasprav/.test(s)) return "Kako se tvoj nalaz uklapa u ranija istraživanja? Postoji li drugo objašnjenje?";
  if (/literatur/.test(s)) return "Usporedi navode s popisom izvora i provjeri nedostaju li stranice.";
  if (/izjav/.test(s)) return "Provjeri važeći obrazac svoje ustanove. Izjavu o autorstvu ispunjavaš osobno.";
  return "Što želiš dokazati u ovom dijelu? Poveži svaku važnu tvrdnju s odgovarajućim izvorom.";
}
