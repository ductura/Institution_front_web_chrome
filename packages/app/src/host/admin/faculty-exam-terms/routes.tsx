"use client";

import { PageFrame } from "@ductura/ui";

import { useHost } from "../../context";
import ExamTermsPage from "./ExamTermsPage";

/** The host owns the session and role check (only the administrator reaches the route); the page is the route's own h1. */
export default function ExamTermsRoute() {
  const { page, role } = useHost();
  return (
    <section className="page" data-role={role ?? undefined}>
      <PageFrame title={page.label}>
        <ExamTermsPage />
      </PageFrame>
    </section>
  );
}
