import { LinkArrow } from "@ductura/ui";
import type { ReactNode } from "react";

import type { CatalogState } from "./coverage";

// The arrow has no states of its own: it is the last mark inside a link.
// Each state shows the link it would sit in, beside a short note.
const internal = (note: string) => (
  <p><a href="#strelica">Otvori zadatak<LinkArrow /></a> <small>{note}</small></p>
);
const external = (note: string) => (
  <p><a href="https://example.invalid/" target="_blank" rel="noopener noreferrer">Merlin<LinkArrow external /></a> <small>{note}</small></p>
);

export const linkArrowEntries = {
  LinkArrow: {
    prazno: () => internal("Poveznica na drugu stranicu u Ducturi."),
    učitavanje: () => internal("Strelica ostaje i dok se stranica učitava."),
    greška: () => external("Vanjska poveznica: otvara se u novoj kartici."),
    puno: () => <>{internal("Unutarnja poveznica.")}{external("Vanjska poveznica.")}</>,
    onemogućeno: () => <p><span>Gumb nema strelicu</span> <small>Strelica stoji samo na poveznicama.</small></p>,
  } satisfies Record<CatalogState, () => ReactNode>,
};
