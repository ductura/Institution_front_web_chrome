// Panel uređivača (docs/design/uredjivac-paneli): "Kako pisati" for every role of a chapter. Ductura's advice, not a
// faculty rule; the help never writes the text. Each point: what goes here, how, and a question the student answers.
import { plural } from "../toolbar/counters";
import type { RoleKey } from "./messages.hr";

export type CoachPoint = { readonly id: string; readonly title: string; readonly how: string; readonly ask: string };

const p = (id: string, title: string, how: string, ask: string): CoachPoint => ({ id, title, how, ask });

export const coachPoints: Readonly<Record<RoleKey, readonly CoachPoint[]>> = {
  uvod: [
    p("kontekst", "Kontekst i dosadašnja istraživanja", "U dvije ili tri rečenice recite o čemu se radi i što se o tome već zna. Krenite od pojave, ne od definicije.", "Što Vas je navelo na ovu temu?"),
    p("pitanje", "Praznina i pitanje rada", "Recite što još nije istraženo, pa odmah postavite pitanje na koje rad odgovara.", "Koju jednu stvar želite saznati?"),
    p("ocekivanje", "Očekivanje, ako ga imate", "Napišite što očekujete i zašto. Ako rad nema hipotezu, ovaj korak preskočite.", "Što biste odgovorili prije nego što pogledate podatke?"),
    p("metoda", "Kratko o metodi i izvorima", "Jedna rečenica: što ste pregledali, koliko i iz kojeg razdoblja.", "Odakle dolaze Vaši podaci?"),
    p("najava", "Najava strukture rada", "Na kraju recite što donosi svako poglavlje, istim redom kao u radu.", "Kako biste rad prepričali u jednoj rečenici po poglavlju?"),
  ],
  teorija: [
    p("pojmovi", "Glavni pojmovi, svaki s izvorom", "Definirajte samo pojmove koje dalje koristite. Uz svaku definiciju ide navod.", "Bez kojih pojmova čitatelj ne može pratiti rad?"),
    p("autori", "Što kažu dosadašnji autori", "Složite autore po stajalištu, a ne jednog za drugim. Pokažite gdje se razilaze.", "Tko se s kim ne bi složio i oko čega?"),
    p("pristup", "Koji pristup preuzimate i zašto", "Recite na koga se oslanjate i što time dobivate.", "Zašto baš taj autor, a ne drugi?"),
    p("veza", "Veza s očekivanjima", "Zadnji odlomak vodi prema podacima: što iz teorije slijedi za Vaš slučaj.", "Što bi se trebalo vidjeti ako teorija vrijedi?"),
  ],
  metodologija: [
    p("vrsta", "Vrsta istraživanja", "Recite kako istražujete i zašto taj način odgovara na pitanje rada.", "Bi li drugi način dao bolji odgovor?"),
    p("podaci", "Izvori podataka i odabir", "Navedite što ste uključili, iz kojeg razdoblja i po kojem kriteriju.", "Što ste izostavili i zašto?"),
    p("postupak", "Postupak analize", "Opišite korake redom, tako da ih netko drugi može ponoviti.", "Bi li kolega po ovom opisu došao do istih podataka?"),
    p("doseg", "Ograničenja i doseg", "Recite što se iz ovih podataka ne može zaključiti.", "Za koga ili za što Vaši nalazi ne vrijede?"),
  ],
  empirija: [
    p("nalaz", "Što poglavlje pokazuje", "Prva rečenica kaže glavni nalaz i veže ga na pitanje rada.", "Koja je brojka ili primjer najvažniji?"),
    p("odlomak", "Tvrdnja, dokaz, objašnjenje", "Svaki odlomak ima jednu tvrdnju, dokaz s navodom i rečenicu koja kaže što to znači.", "Što čitatelj treba zaključiti iz ovog podatka?"),
    p("slijedi", "Što iz toga slijedi", "Zadnji odlomak sažima nalaze i vodi u sljedeće poglavlje.", "Slaže li se nalaz s onim što ste očekivali?"),
  ],
  rasprava: [
    p("nalazi", "Nalazi prema očekivanjima", "Za svako očekivanje recite slažu li se nalazi s njim i na čemu to temeljite.", "Što Vas je iznenadilo?"),
    p("literatura", "Usporedba s literaturom", "Vratite se autorima iz teorijskog dijela i recite slažu li se Vaši nalazi s njima.", "Koji bi se autor složio s Vama?"),
    p("znacenje", "Što to znači za pitanje rada", "Odgovorite na pitanje iz uvoda, oprezno i samo onoliko koliko podaci dopuštaju.", "Koji bi drugi uzrok mogao objasniti isto?"),
  ],
  zakljucak: [
    p("sinteza", "Sinteza novim riječima", "Ne prepisujte rečenice iz rada. Spojite nalaze u jednu misao.", "Što biste rekli prijatelju da ste saznali?"),
    p("odgovor", "Odgovor na pitanje rada", "Ponovite pitanje drugim riječima i odmah na njega odgovorite.", "Koji je odgovor u jednoj rečenici?"),
    p("ogranicenja", "Ograničenja", "Recite što Vaši podaci ne mogu pokazati.", "Što biste provjerili da imate više vremena?"),
    p("otvoreno", "Otvorena pitanja", "Jedna ili dvije teme za dalje, bez novih podataka.", "Što bi netko drugi mogao istražiti?"),
  ],
  drugo: [
    p("pocetak", "Što poglavlje donosi", "Prva rečenica kaže zašto je poglavlje u radu.", "Što bi radu nedostajalo bez ovog poglavlja?"),
    p("odlomak", "Tvrdnja, dokaz, objašnjenje", "Svaki odlomak ima jednu tvrdnju, dokaz s navodom i objašnjenje.", "Što čitatelj treba zapamtiti iz odlomka?"),
    p("veza", "Veza sa sljedećim poglavljem", "Zadnja rečenica vodi u ono što slijedi.", "Zašto baš to poglavlje dolazi iduće?"),
  ],
};

export const coachHr = {
  label: (title: string) => `Pomoć za poglavlje „${title}”`,
  tabs: { how: "Kako pisati", plan: "Plan", sources: "Izvori" },
  tabsLabel: "Pomoć za poglavlje",
  facts: (words: number, goal: number | null, cites: number) =>
    `${words}${goal === null ? "" : ` od ${goal}`} ${plural(goal ?? words, ["riječ", "riječi", "riječi"])}, ${cites} ${plural(cites, ["navod", "navoda", "navoda"])}`,
  covered: (title: string) => `Riješeno: ${title}`,
  toTask: "Dodaj u zadatke",
  added: "Dodano u zadatke poglavlja.",
  full: "Popis je pun. Prvo uklonite nešto s njega.",
  notSaved: "Promjena nije spremljena jer na uređaju nema mjesta ili pohrana nije dostupna.",
  asked: "U uvodu ste pitali",
  look: "Za pogledati",
  advice: "Preporuka Ducture, nije pravilo fakulteta.",
  purpose: "Svrha poglavlja",
  purposePlaceholder: "Zašto ovo poglavlje postoji u radu?",
  due: "Vaš rok",
  tasks: "Zadaci",
  newTask: "Novi zadatak",
  newTaskPlaceholder: "Novi zadatak, pa Enter",
  remove: (text: string) => `Ukloni: ${text}`,
  consult: "Dodaj pitanje za konzultacije",
  consultLabel: "Pitanje za konzultacije",
  consultPlaceholder: "Pitanje, pa Enter",
  consultList: "Za konzultacije",
  consultAdded: "Pitanje će biti u pripremi za konzultacije.",
  cited: "Navedeno u ovom poglavlju",
  noSources: "U ovom poglavlju još nema navoda.",
  noSourcesNext: "Otvorite Izvore i umetnite navod u tekst.",
  openSources: "Otvori Izvore",
  up: "Pomakni gore",
  down: "Pomakni dolje",
  sub: "Dodaj podnaslov",
  ask: "Pitaj mentora",
} as const;
