"use client";

import { DeskParts } from "../settings/display/DeskSettings";
import { PageFrame } from "@ductura/ui";

import { appHref } from "@/components/index";

import { useHost } from "../context";
import ConfigPage from "./institution-config/ConfigPage";
import RulesPage from "./institution-config/RulesPage";
import PendingSection from "./pending/PendingSection";
import { PeopleReports } from "./reports/People";
import { AppointmentsPanel } from "./appointments/AppointmentsPanel";
import { SubstitutionRequests } from "./mentor-transfer/SubstitutionRequests";
import { CoursesPanel, OverviewPanel, SettingsLinks, UsersPanel } from "./InstitutionPanels";
import type { messagesHr as t } from "./messages.hr";

/** The host owns the session and role check. The three screens read the contract through ./reads (LOK-WEB-8). */
export default function InstitutionPage({ view }: { view: keyof typeof t }) {
  const { base, page, role } = useHost();

  return (
    <section className="page" data-role={role ?? undefined}>
      <PageFrame title={page.label} align={view === "users" || view === "courses" ? "start" : "center"}>
        {view === "overview" && <DeskParts board="admin" header={<OverviewPanel />}
          timeline={<PendingSection base={base} />} tasks={<SettingsLinks base={base} />} />}
        {view === "users" && <UsersPanel />}
        {view === "users" && <PeopleReports />}
        {view === "users" && <AppointmentsPanel />}
        {view === "users" && <SubstitutionRequests />}
        {view === "rules" && <RulesPage />}
        {view === "rules" && <ConfigPage />}
        {view === "courses" && <CoursesPanel here={appHref(base, page.path)} />}
      </PageFrame>
    </section>
  );
}
