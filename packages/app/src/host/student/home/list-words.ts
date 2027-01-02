// IDN-16 step 3b: the words of the list on "Moji zadaci". Croatian is the default of the context.
import { createContext, useContext } from "react";
import { hrCount } from "@ductura/ui";

import { hiddenLine } from "./desk-extras";
import { todayLine, weekdayOf, wholeNumber } from "./format";
import { lookText } from "../look/messages.hr";
import { homeText as t } from "./messages.hr";

const m = t.mz;

const gridDate = new Intl.DateTimeFormat("hr-HR", {
  timeZone: "Europe/Zagreb", year: "2-digit", month: "2-digit", day: "2-digit",
  hour: "2-digit", minute: "2-digit", hourCycle: "h23",
});

export const listHr = {
  heading: t.heading, list: m.list, chosen: m.chosen, find: m.find, findClear: lookText.findClear, newWork: m.newWork,
  tabs: m.tabs, tabsLabel: m.tabsLabel,
  pips: m.pips, planToday: m.planToday, stamp: m.stamp, fresh: t.desk.fresh, draftCourse: m.draftCourse,
  endLate: m.endLate, endToday: m.endToday, endTomorrow: m.endTomorrow, endDays: m.endDays,
  unknown: m.unknown, onRevision: m.onRevision, noticeFirst: m.noticeFirst,
  noDue: m.noDue, passed: m.passed, comments: m.comments,
  // The extra fields and the card of the grid.
  due: "Rok {date}", dueWord: "Rok", dueToday: "Rok danas", dueLeft: "Rok, još {n}",
  inProgress: "U izradi", started: "Započeto", notStartedCard: "Nije započeto", notStartedField: m.notStarted, notice: "Obavijest",
  returned: "Vraćeno na doradu", edited: "Izmijenjeno {date}", feedback: "Komentari, {value}",
  expired: "Istekao rok", high: "Visok prioritet", medium: "Srednji prioritet", regular: "Redovni prioritet",
  steps: "Koraci", stepsDone: "Dovršeni koraci",
  // The headings of the groups.
  groups: {
    drafts: m.draftsGroup, submitted: m.submitted, winter: m.winter, summer: m.summer,
    late: m.late, earlier: m.earlier, week: m.week, noDue: m.noDue, all: "Svi zadaci", own: t.desk.ownOrder,
    months: m.months,
    year: (start: number) => `${start}./${start + 1}.`,
    monthYear: (month: string, year: number) => `${month} ${year}.`,
  },
  showGroup: "Prikaži grupu {name}, {count}", expandAll: "Proširi sve", collapseAll: "Sažmi sve",
  // Around the list.
  found: "{n} od {total} pronađenih", clearAll: "Očisti filtre i pretragu", removeQuery: "Ukloni upit",
  byDue: t.desk.byDue, hideDone: t.desk.hideDone, showDone: t.desk.showDone, arrangeHint: t.desk.arrangeHint, arranged: t.desk.arranged,
  noneFiltered: "Nema zadataka za odabrane filtre.", noneThisWeek: t.desk.noneThisWeek, showEvery: t.desk.showEvery,
  noneFound: m.noneFound, elsewhere: m.elsewhere, allSent: m.allSent, none: m.none, showMatches: t.desk.showMatches,
  unknownNotice: t.desk.unknownNotice, retry: t.retry,
  detailNav: "Kretanje po zadacima", toGridName: "Natrag u mrežu", toGrid: "← U mrežu",
  previousName: "Prethodni zadatak", previous: "‹ Prethodni", nextName: "Sljedeći zadatak", next: "Sljedeći ›",
  showList: "Vrati popis", widen: "Proširi detalje",
  // The table view, its sorting and the divider beside the list.
  toListName: "Natrag na popis", toList: "‹ Natrag",
  columns: ["Zadatak", "Kolegij", "Rok", "Status", "Nastavnik", "Napredak", "Riječi", "Zadnja izmjena"] as readonly string[],
  draftColumn: "Skica", sortColumn: "Poredaj po stupcu", sortBy: "Poredaj, {label}", ascending: ", uzlazno", descending: ", silazno",
  divider: "Širina popisa zadataka",
  deadlines: "Rokovi", schedule: "Raspored", appearance: "Izgled",
  /** "3 dana" */
  days: (n: number) => hrCount(n, t.dayForms),
  /** "1.240 riječi" */
  words: (n: number) => hrCount(n, t.wordForms).replace(String(n), wholeNumber(n)),
  /** The line that stands for the hidden submitted works; null when there are none. */
  hidden: hiddenLine,
  weekday: (iso: string): string | undefined => weekdayOf(iso)?.short,
  grid: (iso: string): string => gridDate.format(Date.parse(iso)),
  today: todayLine,
};

type Widen<T> = T extends string ? string
  : T extends (...args: infer A) => infer R ? (...args: A) => R
  : { readonly [K in keyof T]: Widen<T[K]> };

export type ListWords = Widen<typeof listHr>;

export const ListWordsContext = createContext<ListWords>(listHr);
export const useListWords = () => useContext(ListWordsContext);
