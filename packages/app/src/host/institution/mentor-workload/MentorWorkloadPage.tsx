"use client";

import { useTableVisit } from "../../shared/useTableVisit";
import { useReturnScroll } from "../../shared/return-state";
import { Card, DataTable, PageFrame, type DataTableColumn } from "@ductura/ui";
import { useEffect, useRef, useState } from "react";

import { appHref, homeHref } from "@/components/index";
import { goToSignIn } from "@/client/api";

import { messagesHr as app } from "../../../../../../locales/hr.ts";
import { useHost } from "../../context";
import { useRegion } from "../../settings/region/use-region";
import { DeniedState, LoadAlert } from "../../states/States";
import { mentorWorkloadMessages as t } from "./messages.hr";
import { nameText, type MentorLoad, type Workload } from "./model";
import { readWorkload } from "./read";

type Status = "loading" | "ready" | "signedOut" | "denied" | "unavailable";

/**
 * WEB-MENTOR-OPTEREC: the administrator's read-only list of how many mentees and reviews waiting each mentor has, over
 * institution.mentor-workload.get. No grade, no rank. Mentor transfer and replacement have no operation in the
 * contract yet, so the page says so instead of offering a button.
 */
export default function MentorWorkloadPage({ title = t.title }: { title?: string }) {
  const { base, role } = useHost();
  const region = useRegion("hr");
  const [workload, setWorkload] = useState<Workload | null>(null);
  const [status, setStatus] = useState<Status>("loading");
  const [attempt, setAttempt] = useState(0);
  const ticket = useRef(0);
  useReturnScroll(status === "ready");
  const tableVisit = useTableVisit("mentor-workload");

  useEffect(() => {
    const mine = ++ticket.current;
    setStatus("loading");
    void readWorkload().then((r) => {
      if (mine !== ticket.current) return;
      if (r.kind === "ready") { setWorkload(r.workload); setStatus("ready"); } else setStatus(r.kind);
    });
  }, [attempt]);
  useEffect(() => {
    if (status === "signedOut") goToSignIn(appHref(base, "/ustanova/opterecenje-mentora"));
  }, [status, base]);

  const columns: DataTableColumn<MentorLoad>[] = [
    { id: "mentor", sortValue: (r) => nameText(r.name, t.unnamed), header: t.colMentor, cell: (r) => nameText(r.name, t.unnamed), rowHeader: true },
    { id: "mentees", header: t.colMentees, cell: (r) => String(r.mentees) },
    { id: "awaiting", header: t.colAwaiting, mobileSummaryLabel: t.awaitingShort, cell: (r) => String(r.awaitingReview) },
  ];

  // 401 goes to sign-in without text on the page; 403 is the shared "no access" state.
  if (status === "signedOut") return null;
  if (status === "denied") {
    return <DeniedState title={app.access.deniedTitle} backLabel={app.access.backToOwn} backHref={appHref(base, homeHref(role))} />;
  }

  return (
    <PageFrame title={title} lede={t.lead}>
      <Card level={2} title={t.caption}>
        {status === "loading" && <p role="status">{t.loading}</p>}
        {status === "unavailable" && <LoadAlert body={t.unavailable} retry={{ label: t.retry, onRetry: () => setAttempt((n) => n + 1) }} />}
        {status === "ready" && workload !== null && (
          <>
            <p>{t.asOf.replace("{when}", region.dateTime(workload.asOf))}</p>
            <DataTable {...tableVisit} summaryColumn="awaiting"
              searchText={(r) => nameText(r.name, t.unnamed)}
              columnPicker={{ scope: "mentor-workload", optional: ["mentees"] }}
              caption={t.caption} columns={columns} rows={workload.mentors} rowKey={(r) => r.mentorId} empty={t.empty} />
          </>
        )}
      </Card>
      <Card level={2} title={t.transferTitle}>
        <p>{t.transferUnavailable}</p>
      </Card>
    </PageFrame>
  );
}
