"use client";

import { Grouped } from "../../shared/Grouped";
import { PageFrame, StudentDataExportList, StudentDataExportRequest, type StudentDataExportListState } from "@ductura/ui";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import {
  approveStudentDataExport, listStudentDataExports, requestStudentDataExport, studentDataExportCall,
  type ApproveOutcome, type RequestInput, type RequestOutcome, type StudentDataExportCall,
} from "@/client/student-data-export";

import { useHost } from "../../context";
import { useRegion } from "../../settings/region/use-region";
import { openRequests, type OpenRequests } from "./duplicate";
import { studentDataExportMessages as t } from "./messages.hr";

type Refused = Exclude<RequestOutcome["kind"] | ApproveOutcome["kind"], "ok">;

/** The catalogue text for an answer: the page never shows a raw server code. */
export const say = (kind: Refused): string => ({
  signedOut: t.errors.unauthorized, denied: t.errors.forbidden, unavailable: t.errors.unavailable, invalid: t.errors.invalid,
  notFound: t.errors.notFound, exists: t.errors.exists, stale: t.errors.stale,
})[kind];

function AdminList({ call }: { call: StudentDataExportCall }) {
  const region = useRegion("hr");
  const [raw, setState] = useState<StudentDataExportListState>({ kind: "loading" });
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | undefined>();
  const [note, setNote] = useState("");

  const read = useCallback(async () => {
    const out = await listStudentDataExports(call);
    setState(out.kind === "ok"
      ? {
        kind: "ready",
        exports: out.exports.map((e) => ({
          exportId: e.exportId, state: e.state,
          requestedAt: e.requestedAt,
          expiresAt: e.expiresAt,
        })),
      }
      : { kind: "error", message: say(out.kind) });
  }, [call]);
  const load = useCallback(() => {
    setState({ kind: "loading" });
    void read();
  }, [read]);
  useEffect(load, [load]);

  const approve = async (exportId: string, reference: string) => {
    setBusy(true);
    setActionError(undefined);
    setNote("");
    const out = await approveStudentDataExport(exportId, reference, call);
    if (out.kind === "ok") setNote(t.approved);
    else setActionError(out.kind === "unavailable" ? t.approveUnconfirmed : say(out.kind));
    // An ok answer changed the list, a stale one means it is out of date and an unknown one may have changed it: read it again.
    if (out.kind === "ok" || out.kind === "stale" || out.kind === "unavailable") await read();
    setBusy(false);
  };

  // The read keeps the instants; they are written in the person's region only here.
  const state = useMemo<StudentDataExportListState>(
    () => (raw.kind === "ready"
      ? { ...raw, exports: raw.exports.map((e) => ({ ...e, requestedAt: region.dateTime(e.requestedAt), expiresAt: e.expiresAt === null ? null : region.dateTime(e.expiresAt) })) }
      : raw),
    [raw, region],
  );

  const renderList = (value: StudentDataExportListState) => (
    <StudentDataExportList
      labels={t.labels} state={value} busy={busy}
      onApprove={(id, reference) => { void approve(id, reference); }} onRetry={load}
    />
  );
  return (
    <>
      {actionError === undefined ? null : <p role="alert">{actionError}</p>}
      {state.kind === "ready" ? (
        <Grouped scope="admin-data-exports" label="Po statusu" items={state.exports} by={item => t.labels.states[item.state]}>
          {items => renderList({ kind: "ready", exports: items })}
        </Grouped>
      ) : renderList(state)}
      <p>{t.statesNote}</p>
      <p role="status">{note}</p>
    </>
  );
}

function RequestForm({ call, open }: { call: StudentDataExportCall; open: OpenRequests }) {
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | undefined>();
  const [note, setNote] = useState("");

  const request = async (input: RequestInput) => {
    setBusy(true);
    setActionError(undefined);
    setNote("");
    // NF-7 OA-6: a student this page already sent a request for is refused before anything is sent.
    if (open.has(input.studentId)) {
      setActionError(say("exists"));
      setBusy(false);
      return;
    }
    const out = await requestStudentDataExport(input, call);
    if (out.kind === "ok" || out.kind === "exists") open.add(input.studentId);
    if (out.kind === "ok") setNote(t.requested);
    else setActionError(out.kind === "unavailable" ? t.requestUnconfirmed : say(out.kind));
    setBusy(false);
  };

  return (
    <>
      <StudentDataExportRequest
        labels={t.labels} busy={busy} actionError={actionError}
        onRequest={(input) => { void request(input); }}
      />
      <p role="status">{note}</p>
    </>
  );
}

/**
 * The registry office records requests (SRV-1308: only a clerk may, an administrator gets 403), so
 * the administrator who approves never records: one person records, another approves.
 */
function RegistryView({ call }: { call: StudentDataExportCall }) {
  const open = useRef(openRequests()).current;
  return <RequestForm call={call} open={open} />;
}

/**
 * /ustanova/izvoz-podataka (WEB-1302; SRV-1308; NF-7 OA-6): the institution administrator sees the
 * requests with their state and starts an export with a reference; everyone else signed in sees the
 * registry office's request form. A second request for the same student is
 * refused on the page before sending, and the server's 409 says the same. The server decides who
 * may do what (403 is shown as the catalogue text). Reads and writes go only through src/client.
 */
export default function StudentDataExportPage({ call = studentDataExportCall() }: { call?: StudentDataExportCall }) {
  const { page, role } = useHost();
  return (
    <section className="page" data-role={role ?? undefined} data-nf7="OA-6">
      <PageFrame title={page.label}>
        {role === "admin" ? <AdminList call={call} /> : <RegistryView call={call} />}
      </PageFrame>
    </section>
  );
}
