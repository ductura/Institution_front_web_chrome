import type { ReactNode } from "react";

import { CoverCard } from "../../src/components/index.ts";
import type { CatalogState } from "./coverage";

// F4-PM1-R12B: the cover card of the work panel. "greška" is a work in an older
// document form, which cannot keep a cover; "onemogućeno" a submitted work.
const kept = { study: "Izmišljeni diplomski studij", place: "Zagreb", date: "lipanj 2027." };
const none = () => undefined;

export const coverCardEntries = {
  CoverCard: {
    prazno: () => <CoverCard state="open" cover={null} onEdit={none} />,
    učitavanje: () => <CoverCard state="loading" cover={null} onEdit={none} />,
    greška: () => <CoverCard state="older" cover={null} onEdit={none} />,
    puno: () => <CoverCard state="open" cover={kept} onEdit={none} />,
    onemogućeno: () => <CoverCard state="readOnly" cover={kept} onEdit={none} />,
  } satisfies Record<CatalogState, () => ReactNode>,
};
