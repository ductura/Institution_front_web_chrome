"use client";

// N-18 "Izvoz za Merlin" in the host (WEB-2163): reads only through src/client (merlin-export.ts, teacher
// reads). A failed read is said as such with "Pokušaj ponovno", never shown as an empty list.
import { useEffect, useState } from "react";
import { PageState } from "@ductura/ui";
import { messagesHr as t } from "../../../../../../src/lib/i18n/messages.hr.ts";
import { hostText } from "../../../text";
import { createApi, goToSignIn, leaveFor } from "../../../../../../src/client/api.ts";
import {
  merlinCsvPath, readMerlinPackage, readMerlinRoster, requestMerlinPackage,
} from "../../../../../../src/client/merlin-export.ts";
import { readTeacherCourses, type TeacherCoursesCall } from "../../../../../../src/components/index.ts";
import { appHref } from "../../../../../../src/components/shell/nav";
import { useHost } from "../../context";
import { useTeacherRead, type TeacherRead } from "../../pages";
import { TeacherFrame } from "../shell/TeacherPage";
import Merlin from "./Merlin";
import { merlinMessages as text } from "./messages.hr";
import { merlinHref, wantsChooserFocus, CHOOSER_PARAM, type AssignmentChoice, type MerlinData, type MerlinPort } from "./model";

/** The port over the client: a session that ended goes to sign-in and the screen says nothing more. */
export function clientPort(returnTo: string): MerlinPort {
  const client = () => createApi();
  const guard = <T extends { kind: string }>(answer: T): T => {
    if (answer.kind === "session-expired") goToSignIn(returnTo);
    return answer;
  };
  return {
    requestPackage: async (assignmentId, key) => guard(await requestMerlinPackage(client(), assignmentId, key)),
    readPackage: async (assignmentId, packageId) => guard(await readMerlinPackage(client(), assignmentId, packageId)),
    leaveFor,
    csvPath: merlinCsvPath,
  };
}

export function MerlinExportPage({ assignmentId }: { assignmentId: string }) {
  const { base } = useHost();
  const [read, retry] = useTeacherRead<MerlinData>(base, async (): Promise<TeacherRead<MerlinData>> => {
    const [roster, courses] = await Promise.all([
      readMerlinRoster(createApi(), assignmentId),
      readTeacherCourses(createApi() as unknown as TeacherCoursesCall),
    ]);
    if (roster.kind === "session-expired") return { kind: "signedOut" };
    if (roster.kind !== "ready") return { kind: "unavailable" };
    const assignments: AssignmentChoice[] | null = courses.kind === "ready"
      ? courses.courses.flatMap((c) => c.assignments.map((a) => ({ id: a.id, title: a.title, workType: a.workType, dueAt: a.dueAt })))
      : null;
    return { kind: "ready", value: { rows: roster.rows, extensionReasons: roster.extensionReasons, assignments } };
  });
  const here = appHref(base, merlinHref(assignmentId));
  // NZ-16: read `?izbor=1` once and drop it from the address, so a reload does not take the focus again.
  const [focusChooser, setFocusChooser] = useState(false);
  useEffect(() => {
    const { pathname, search, hash } = globalThis.location;
    if (!wantsChooserFocus(search)) return;
    setFocusChooser(true);
    const params = new URLSearchParams(search);
    params.delete(CHOOSER_PARAM);
    const rest = params.toString();
    globalThis.history.replaceState(globalThis.history.state, "", `${pathname}${rest ? `?${rest}` : ""}${hash}`);
  }, []);
  return (
    <TeacherFrame title={text.title} lead={text.lead}>
      {read === null || read.kind === "signedOut" ? (
        <PageState kind="loading" label={read === null ? text.loading : hostText.signingIn} />
      ) : read.kind === "notTeacher" ? (
        <PageState kind="empty" text={t.teacher.signedOut} />
      ) : read.kind === "unavailable" ? (
        <PageState kind="error" text={text.unavailable} retryLabel={text.retry} onRetry={retry} />
      ) : <Merlin assignmentId={assignmentId} data={read.value} port={clientPort(here)}
        focusChooser={focusChooser} onChoose={(id) => leaveFor(appHref(base, merlinHref(id, true)))} />}
    </TeacherFrame>
  );
}