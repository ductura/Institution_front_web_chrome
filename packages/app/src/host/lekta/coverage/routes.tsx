"use client";

import { useHost } from "../../context";
import CoveragePage from "./CoveragePage";

/** The host owns the session and role check (only the administrator reaches the route); the page draws the route's h1. */
export default function CoverageRoute() {
  const { page, role } = useHost();
  return (
    <section className="page" data-role={role ?? undefined}>
      <CoveragePage title={page.label} />
    </section>
  );
}
