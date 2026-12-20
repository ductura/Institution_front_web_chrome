"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { Button, Card, LinkArrow, PageFrame, PageState, TaskCard, TaskCardLink, TaskCardList, timeLeftOf } from "@ductura/ui";

import { assignmentIdOf } from "../../../../../../src/components/editor/EditorPage.read.ts";
import { appHref } from "../../../../../../src/components/index.ts";
import { createApi, goToSignIn } from "../../../../../../src/client/api.ts";
import { hostText } from "../../../text";
import { nextPath } from "../../../bases";
import { useHost } from "../../context";
import { readSubmitted, type CoursesCall } from "../courses/read";
import { readReturnsByAssignment, type RevisionCall } from "../submission/revision/contract";
import { rowRoute } from "../home/model";
import { homeText } from "../home/messages.hr";
import { courseSlot } from "../home/desk";
import { protoDateTime } from "../home/format";
import { leafOf, timeLabels } from "../home/taskCard";
import { workText as t } from "./messages.hr";
import { indexRead, type IndexRead } from "./model";
import { deltaText, resumeDelta, resumePath } from "./resume/model";
import { readPlace } from "./resume/store";

// The place the editor left on this device (STE-NAS-1); none when the editor has not written one.
const placeOf = (id: string) => readPlace(typeof window === "undefined" ? undefined : safeStorage(), id);
function safeStorage(): Storage | undefined {
  try { return window.localStorage; } catch { return undefined; }
}

const NONE = { params: undefined, query: undefined, body: undefined } as const;
const UNREACHED = { ok: false, status: 0 } as const;

/**
 * "/student/nastavi-pisati" (nav "Radni prostor", E-7; WEB-2105) instead of the pending page:
 * it opens the editor of the one work in progress (or the work the notice's
 * link names), lists several, or says there is none. Reads only through src/client.
 */
export function WorkIndex() {
  const { base } = useHost();
  const router = useRouter();
  const zadatak = assignmentIdOf(useSearchParams().get("zadatak") ?? "");
  const [read, setRead] = useState<IndexRead | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let live = true;
    setRead(null);
    void (async () => {
      const client = createApi();
      const [assignments, work, returns] = await Promise.all([
        client("student.assignments.get", NONE).catch(() => UNREACHED),
        client("student.assignment-work.get", NONE).catch(() => UNREACHED),
        zadatak ? null : readReturnsByAssignment(client as unknown as RevisionCall),
      ]);
      if (!live) return;
      // Only a previously submitted return needs a timestamp check. One read for the whole list.
      const candidates = work.ok && returns?.size ? work.body.assignments.filter(row =>
        row.workState === "submitted" && returns.has(row.assignmentId.toLowerCase())) : [];
      const submitted = candidates.length ? await readSubmitted(client as unknown as CoursesCall,
        new Map(candidates.map(row => [row.assignmentId, row.workState]))) : undefined;
      if (!live) return;
      const next = indexRead(assignments as never, work as never, zadatak, returns, submitted);
      if (next.kind === "signedOut") return goToSignIn(appHref(base, "/student/nastavi-pisati"));
      if (next.kind === "go") return router.replace(nextPath(base, resumePath(next.assignmentId, placeOf(next.assignmentId))));
      setRead(next);
    })();
    return () => { live = false; };
  }, [base, zadatak, attempt]);

  const now = Date.now();
  // Same frame as the other student pages: centred title, the content in cards.
  const frame = (content: ReactNode, lede?: string) => (
    <section className="page" data-role="student">
      <PageFrame title={t.indexTitle} lede={lede}>{content}</PageFrame>
    </section>
  );
  if (read === null) return frame(<PageState kind="loading" label={hostText.loading} />);
  if (read.kind === "unavailable") {
    return frame(
      <Card level={2} title={t.inProgress}>
        <p role="alert">{t.unavailable}</p>
        <p><Button onClick={() => setAttempt((n) => n + 1)}>{t.retry}</Button></p>
      </Card>,
    );
  }
  if (read.kind === "empty") {
    return frame(
      <Card level={2} title={t.inProgress}>
        <p>{t.none}</p>
        <p><a href={appHref(base, "/student/moji-zadaci")}>{t.toTasks}<LinkArrow /></a></p>
      </Card>,
    );
  }
  // signedOut and go leave the page in the effect; until then the page keeps loading.
  if (read.kind !== "list") return frame(<PageState kind="loading" label={hostText.loading} />);
  return frame(
    // DIZ-KARTICE-RADOVI (Daniel 8. 12.): each work in progress is the "Moji zadaci" card in its course's hue.
    <TaskCardList label={t.inProgress}>
      {read.items.map((item) => {
        const place = placeOf(item.id);
        const delta = place === null ? null : resumeDelta(place);
        const due = protoDateTime(item.dueAt);
        return (
        <TaskCard key={item.id} as="li" slot={courseSlot(item.course)} leaf={leafOf(item.dueAt)} title={item.title}
          metaId={`rad-${item.id}`} meta={<>
            <span>{item.course}</span>
            {item.revision && <span>{homeText.revisionState}</span>}
            {due && <span>{item.revision ? homeText.revisionDue.replace("{due}", due) : `${t.due} ${due}`}</span>}
            {delta && <span>{`${t.sinceLast} ${deltaText(delta)}`}</span>}
            {item.previousReceipt && <a href={appHref(base, rowRoute({ id: item.id, kind: "predano" }))}
              aria-label={`${homeText.previousReceipt}: ${item.title}`}>{homeText.previousReceipt}</a>}
          </>}
          action={<TaskCardLink href={appHref(base, resumePath(item.id, place))} aria-label={item.revision ? `${homeText.next.revise}: ${item.title}` : t.openFor.replace("{title}", item.title)}
            aria-describedby={`rad-${item.id}`}>{item.revision ? homeText.next.revise : t.open}</TaskCardLink>}
          time={timeLeftOf(item.dueAt, now, timeLabels)} />
        );
      })}
    </TaskCardList>,
    t.indexIntro,
  );
}
