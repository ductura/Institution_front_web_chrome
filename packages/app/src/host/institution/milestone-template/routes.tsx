"use client";

import { PageFrame } from "@ductura/ui";

import { useHost } from "../../context";
import { milestoneTemplateMessages } from "./messages.hr";
import MilestoneTemplatePage from "./MilestoneTemplatePage";

/** The host owns the session and role check (only the administrator reaches the route); the page is the route's own h1. */
export default function MilestoneTemplateRoute() {
  const { page, role } = useHost();
  return (
    <section className="page" data-role={role ?? undefined}>
      <PageFrame title={page.label} lede={milestoneTemplateMessages.lead}>
        <MilestoneTemplatePage />
      </PageFrame>
    </section>
  );
}
