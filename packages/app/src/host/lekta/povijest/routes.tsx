"use client";

import { appHref } from "../../../../../../src/components/shell/nav";
import { useHost } from "../../context";
import PovijestPage from "./PovijestPage";

/** The host owns the session and role check; the page draws the route's h1. */
export default function PovijestRoute() {
  const { base, page, role } = useHost();
  return (
    <section className="page" data-role={role ?? undefined}>
      <PovijestPage title={page.label} toolsHref={appHref(base, "/student/lektini-alati")} />
    </section>
  );
}
