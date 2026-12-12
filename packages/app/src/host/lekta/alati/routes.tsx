"use client";

import { useHost } from "../../context";
import AlatiPage from "./AlatiPage";

/** The host owns the session and role check; the page draws the route's h1. */
export default function AlatiRoute() {
  const { page, role } = useHost();
  return (
    <section className="page" data-role={role ?? undefined}>
      <AlatiPage title={page.label} />
    </section>
  );
}
