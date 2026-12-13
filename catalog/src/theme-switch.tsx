import { ThemeSwitch } from "@ductura/ui";
import type { ReactNode } from "react";

import type { CatalogState } from "./coverage";

// The switch has no loading, error or disabled mode of its own: it only shows and sets the page's `data-theme`.
// Each state is therefore a short invented line beside the switch, in its compact or labelled form.
const row = (note: string, compact = false) => (
  <div>
    <ThemeSwitch showLabel={!compact} compact={compact} />
    <p><small>{note}</small></p>
  </div>
);

export const themeSwitchEntries = {
  ThemeSwitch: {
    prazno: () => row("Nijedan izbor nije spremljen: prikazuje se zadani tamni okvir."),
    učitavanje: () => row("Stranica se učitava: prikazuje se zadani tamni okvir.", true),
    greška: () => row("Spremanje izbora nije dostupno: okvir se mijenja samo na ovoj stranici."),
    puno: () => row("Biraju se tamni ili svijetli okvir."),
    onemogućeno: () => <div aria-disabled="true">{row("Izbor okvira zaključan je za ovaj prikaz.", true)}</div>,
  } satisfies Record<CatalogState, () => ReactNode>,
};
