import type { SaveLevel } from "../save-level";

/**
 * ED-OGL-6 §12: what the sample's "Spremanje" dialog (public/ogledni-rad/app.js `saveState`) says, for our save levels.
 * The sample's sessionStorage states are left out: our work is kept in this browser's storage and on the server once it
 * signs a receipt, so every text says that and nothing more. "Na poslužitelju" only for the level `server` (signed receipt).
 */
export const saveStateHr = {
  title: "Spremanje",
  open: "Stanje spremanja",
  rows: { history: "Povijest rada", export: "Izvoz rada", visibility: "Što vidi mentor?" },
  levels: {
    writing: { title: "Spremanje u tijeku", body: "Pričekaj da preglednik potvrdi spremanje zadnjih izmjena prije zatvaranja kartice." },
    server: { title: "Na poslužitelju", body: "Poslužitelj je potvrdio primitak zadnjih izmjena. Kopija ostaje i u pregledniku na ovom uređaju." },
    device: { title: "Na ovom uređaju", body: "Zadnje izmjene spremljene su u pregledniku na ovom uređaju i šalju se na poslužitelj. Oznaka se mijenja kad poslužitelj potvrdi primitak." },
    offline: { title: "Bez mreže", body: "Izmjene se spremaju u pregledniku na ovom uređaju i šalju se na poslužitelj kad se veza vrati. Ne briši podatke preglednika dok se ne pošalju." },
    error: { title: "Spremanje nije dostupno", body: "Zadnje izmjene nisu potvrđeno spremljene. Izvezi rad prije zatvaranja kartice." },
    conflict: { title: "Izmjene iz druge kartice ili uređaja", body: "Tekst na poslužitelju razlikuje se od teksta na ovom uređaju. Tekst s ovog uređaja ostaje spremljen u pregledniku dok ne odabereš koji zadržavaš." },
  },
  blocked: { title: "Otvoreno u drugoj kartici", body: "Ova kartica rad samo čita. Piši u kartici u kojoj je rad otvoren." },
} as const;

export type SaveDialogLevel = SaveLevel | "writing";
export type SaveStateBox = { readonly title: string; readonly body: string };

/** The infoBox for the level the status bar shows; null when there is nothing to say (no document yet). */
export function saveStateBox(level: SaveDialogLevel | null, blocked: boolean): SaveStateBox | null {
  if (blocked) return saveStateHr.blocked;
  if (level === null) return null;
  return saveStateHr.levels[level];
}

/** The rows of the sample's `rows('history export visibility')` that have a live target here; the rest are left out. */
export type SaveStateRow = "history" | "export" | "visibility";

export function saveStateRows(offered: Readonly<Record<SaveStateRow, boolean>>): SaveStateRow[] {
  return (["history", "export", "visibility"] as const).filter((row) => offered[row]);
}
