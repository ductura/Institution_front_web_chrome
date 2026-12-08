import { TaskCard, TaskCardLink, TaskCardList, TaskGroupHead } from "@ductura/ui";
import type { ReactNode } from "react";

import type { CatalogState } from "./coverage";

// Daniel 8. 12.: the task card of the whole app ("Moji zadaci"). It has no loading or error of its own: the page
// around it says those, so "učitavanje" and "greška" show the card as the page draws it then (no leaf, a passed deadline).
const time = { share: 0.4, text: "Još 5 dana", near: false };
const card = (props: Partial<Parameters<typeof TaskCard>[0]>) => (
  <TaskCard slot={1} title="Izmišljeni seminarski rad" meta="Rok 14. 12. u 23:59" {...props} />
);
const link = (tone?: "secondary") => <TaskCardLink href="#" tone={tone}>Nastavi pisati</TaskCardLink>;

export const taskCardEntries = {
  TaskCard: {
    prazno: () => card({ meta: "Bez roka" }),
    učitavanje: () => card({ meta: "Učitavanje roka…" }),
    greška: () => card({ leaf: { day: "1", month: "pro", tone: "late" }, meta: "Rok je prošao" }),
    puno: () => card({ leaf: { day: "14", month: "pro" }, action: link(), time, details: <p>Upute zadatka.</p>, detailsLabel: "Pojedinosti zadatka", detailsId: "katalog-kartica" }),
    onemogućeno: () => card({ leaf: { day: "14", month: "pro" }, meta: "Predano", action: link("secondary") }),
  } satisfies Record<CatalogState, () => ReactNode>,
  TaskCardLink: {
    prazno: () => link("secondary"),
    učitavanje: () => link("secondary"),
    greška: () => <TaskCardLink href="#">Pokušaj ponovno</TaskCardLink>,
    puno: () => link(),
    onemogućeno: () => <TaskCardLink href="#" tone="secondary">Otvori predaju</TaskCardLink>,
  } satisfies Record<CatalogState, () => ReactNode>,
  TaskCardList: {
    prazno: () => <TaskCardList label="Zadaci">{card({ as: "li", meta: "Bez roka" })}</TaskCardList>,
    učitavanje: () => <TaskCardList label="Zadaci">{card({ as: "li", meta: "Učitavanje roka…" })}</TaskCardList>,
    greška: () => <TaskCardList label="Zadaci">{card({ as: "li", meta: "Rok je prošao" })}</TaskCardList>,
    puno: () => <TaskCardList label="Zadaci">{card({ as: "li", action: link(), time })}{card({ as: "li", slot: 2, title: "Izmišljeni esej" })}</TaskCardList>,
    onemogućeno: () => <TaskCardList label="Zadaci">{card({ as: "li", meta: "Predano" })}</TaskCardList>,
  } satisfies Record<CatalogState, () => ReactNode>,
  TaskGroupHead: {
    prazno: () => <TaskGroupHead slot={1} name="Izmišljeni kolegij" count={0} />,
    učitavanje: () => <TaskGroupHead slot={1} name="Izmišljeni kolegij" />,
    greška: () => <TaskGroupHead slot={2} name="Ostalo" />,
    puno: () => <TaskGroupHead slot={1} name="Izmišljeni kolegij" count={3} />,
    onemogućeno: () => <TaskGroupHead slot={3} name="Izmišljeni kolegij" count={1} level={3} />,
  } satisfies Record<CatalogState, () => ReactNode>,
};
