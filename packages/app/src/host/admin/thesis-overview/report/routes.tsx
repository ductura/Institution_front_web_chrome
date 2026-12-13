"use client";

import { useHost } from "../../../context";
import ThesisReportPage from "./ThesisReportPage";

/** The host owns the session and role check (only the administrator reaches the route); the page draws the route's h1 itself. */
export default function ThesisReportRoute() {
  const { page, role } = useHost();
  return (
    <section className="page" data-role={role ?? undefined}>
      <ThesisReportPage title={page.label} />
    </section>
  );
}
