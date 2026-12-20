"use client";

import { appHref } from "../../../../../../src/components/shell/nav";
import { useHost } from "../../context";
import IzvjestajPage from "./IzvjestajPage";

/** The host owns the session and role check; the page draws the route's h1. */
export default function IzvjestajRoute() {
  const { base, page, role } = useHost();
  return (
    <section className="page" data-role={role ?? undefined}>
      <IzvjestajPage title={page.label} toolsHref={appHref(base, "/student/lektini-alati")} continueInDuctura />
    </section>
  );
}
