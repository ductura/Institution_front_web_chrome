// Strings of the replay rail (REP-2): the session labels, the three kinds of mark, the packs, the preview and the legend.
// Kept apart from messages.hr.ts so the two writers do not meet in one file.
import { n09Messages as base } from "./messages.hr";

export const railMessages = {
  /** The label of a session over the track, and its short form where the segment is narrower than 56 px. */
  sessionLabel: (n: number): string => `Sesija ${n}`,
  sessionShort: (n: number): string => `S${n}`,
  jumpToSession: (n: number): string => `Skoči na sesiju ${n}`,
  markReplace: (n: number, chars: string): string => `Zamjena, promjena ${n}, ${chars}`,
  pack: (count: number, from: number, to: number): string => `${count} bliske promjene, od ${from} do ${to}`,
  packPicker: "Bliske promjene",
  legendLabel: "Vrste oznaka",
  legendPaste: "Lijepljenje",
  legendDelete: "Brisanje",
  legendReplace: "Zamjena",
  legendRestore: "Vraćanje verzije",
  legendStudio: "Iz Studija",
  legendSuggestion: "Prihvaćen prijedlog",
  legendEmpty: "Nema takvih oznaka u ovom radu.",
  note: "Ritam pisanja ne govori ništa o autorstvu ni o trudu.",
  previewStart: "Stanje prije prve promjene",
  previewChange: (n: number): string => `Promjena ${n}`,
  previewNear: (count: number): string => `Bliske promjene, ${count}`,
  kindPaste: "Lijepljenje",
  kindDelete: "Brisanje",
  kindReplace: "Zamjena",
  chars: base.chars,
} as const;
