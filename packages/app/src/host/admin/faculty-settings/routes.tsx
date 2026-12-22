"use client";

import { PageFrame } from "@ductura/ui";

import { useHost } from "../../context";
import AssistantSettingsPage from "./AssistantSettingsPage";
import WorkTemplatePage from "../work-template/WorkTemplatePage";
import DefaultsPage from "../institution-config/DefaultsPage";
import FacultySettingsPage from "./FacultySettingsPage";

/** The host owns the session and role check (only the administrator reaches these routes); the page is the route's own h1. */
export default function FacultySettingsRoute({ view }: { view: "settings" | "assistant" | "work-template" | "defaults" }) {
  const { page, role } = useHost();
  return (
    <section className="page" data-role={role ?? undefined}>
      <PageFrame title={page.label}>
        {view === "settings" ? <FacultySettingsPage /> : view === "assistant" ? <AssistantSettingsPage /> : view === "defaults" ? <DefaultsPage /> : <WorkTemplatePage />}
      </PageFrame>
    </section>
  );
}
