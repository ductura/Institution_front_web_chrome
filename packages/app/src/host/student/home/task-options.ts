import { ofThisWeek } from "./desk-extras";
import type { TaskRow } from "./model";
import { addDays, zagrebDayOf } from "./week";
import { isLate } from "./desk";

export const modes = ["Popis", "Kompaktno", "Mreža", "Tablica", "Podijeljeno", "Kalendar"] as const;
type Mode = typeof modes[number];
export type TableSettings = { columns?: number[]; widths?: number[] };
export type ListSettings = {
  tasks?: string[]; drafts?: string[];
  phone?: TableSettings; full?: TableSettings; draftPhone?: TableSettings; draftFull?: TableSettings;
};
export type Options = {
  quick?: "left" | "right" | "off";
  paper?: "small" | "large" | "off";
  ratio?: number;
  layout?: ListSettings;
  mode: Mode;
  course: string;
  type: string;
  deadline: string;
  range?: string;
  date?: string;
  tie?: string;
  sort: string;
  reverse?: boolean;
  group?: string;
  size?: string;
  tile?: string;
  instructor?: string;
  strip?: string;
};
export const initial: Options = { mode: "Popis", course: "", type: "", deadline: "", sort: "" };

export function matches(row: TaskRow, options: Options, now: number, pinned?: (row: TaskRow) => boolean) {
  const due = Date.parse(row.dueAt);
  if (options.range) {
    const day = zagrebDayOf(due), today = zagrebDayOf(now);
    if (options.range === "Ovaj tjedan") { if (!ofThisWeek(row, now)) return false; }
    else if (options.range === "Rok je prošao") { if (!isLate(row, now)) return false; }
    else if (options.range === "Bez roka") { if (day) return false; }
    else {
    if (!day || !today) return false;
    if (options.range === "Odaberi datum" && day !== options.date) return false;
    if (options.range === "Danas" && day !== today) return false;
    if (options.range === "Ovaj mjesec" && day.slice(0, 7) !== today.slice(0, 7)) return false;
    if (options.range === "Idućih 7 dana" && (day < today || day >= addDays(today, 7))) return false;
    }
  }
  return (!options.course || options.course === row.course)
    && (!options.instructor || row.instructors?.split(", ").includes(options.instructor) === true)
    && (!options.type || options.type === row.typeLabel)
    && (!options.deadline || (options.deadline === "Rok je prošao" ? isLate(row, now)
      : options.deadline === "Bez roka" ? !Number.isFinite(due)
      : options.deadline === "Prikvačeni" ? !!pinned?.(row)
      : options.deadline === "Novi komentari" ? row.feedback === "new"
      : options.deadline === "Vraćeno na doradu" ? Boolean(row.revision)
      : options.deadline === "Započeto" ? row.kind === "rad"
      : options.deadline === "Nije započeto" ? row.kind === "zadatak" && !row.unknown
      : row.kind === "obavijest"));
}


export const orders = ["Po roku", "Po nazivu", "Po kolegiju", "Zadnja izmjena", "Po nastavniku", "Po stanju", "Broj riječi", "Po vrsti rada", "Napredak", "Dorade i prioriteti"];

type Ranking = (row: TaskRow) => number;
function compare(a: TaskRow, b: TaskRow, sort: string, priority: Ranking, progress: Ranking) {
  switch (sort) {
    case "Napredak": return progress(b)-progress(a);
    case "Dorade i prioriteti": return Number(!!b.revision)-Number(!!a.revision)
      || priority(b)-priority(a) || (Date.parse(a.dueAt)-Date.parse(b.dueAt) || 0);
    case "Po roku": return Date.parse(a.dueAt) - Date.parse(b.dueAt) || 0;
    case "Zadnja izmjena": return (Date.parse(b.editedAt ?? "") || 0) - (Date.parse(a.editedAt ?? "") || 0);
    case "Broj riječi": return (b.words ?? -1) - (a.words ?? -1);
    case "Po stanju": return Number(!!b.revision) - Number(!!a.revision) || a.kind.localeCompare(b.kind, "hr");
    case "Po nastavniku": return (a.instructors ?? "").localeCompare(b.instructors ?? "", "hr");
    case "Po vrsti rada": return a.typeLabel.localeCompare(b.typeLabel, "hr");
    case "Po kolegiju": return a.course.localeCompare(b.course, "hr");
    default: return a.title.localeCompare(b.title, "hr");
  }
}

export function compareTasks(a: TaskRow, b: TaskRow, options: Options, priority: Ranking, progress: Ranking) {
  if (options.sort === "Po roku") {
    const noDate = Number(!Number.isFinite(Date.parse(a.dueAt))) - Number(!Number.isFinite(Date.parse(b.dueAt)));
    if (noDate) return noDate;
  }
  const first = compare(a, b, options.sort, priority, progress);
  if (first === 0 && options.tie) return compare(a, b, options.tie, priority, progress);
  return options.reverse ? -first : first;
}
