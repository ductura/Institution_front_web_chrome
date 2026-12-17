"use client";

import { appHref } from "../../../../../../src/components/shell/nav";
import { useHost } from "../../context";
import AlatiPage from "./AlatiPage";

/** The host owns the session and role check; the page draws the route's h1. */
export default function AlatiRoute() {
  const { base, page, role } = useHost();
  return (
    <section className="page" data-role={role ?? undefined}>
      <AlatiPage title={page.label} sourcesHref={appHref(base, "/student/lektini-alati/izvori")} reportHref={appHref(base, "/student/lektini-alati/izvjestaj")} repairHref={appHref(base, "/student/lektini-alati/popravak")} historyHref={appHref(base, "/student/lektini-alati/povijest")} />
    </section>
  );
}
