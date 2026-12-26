"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { hrCount, PageState } from "@ductura/ui";

import { assignmentIdOf } from "../../../../../../src/components/editor/EditorPage.read.ts";
import { appHref } from "../../../../../../src/components/index.ts";
import { createApi, goToSignIn } from "../../../../../../src/client/api.ts";
import { hostText } from "../../../text";
import { nextPath } from "../../../bases";
import { useHost } from "../../context";
import { readSubmitted } from "../courses/read";
import { readReturnsByAssignment } from "../submission/revision/contract";
import { rowRoute, type TaskRow } from "../home/model";
import { homeText } from "../home/messages.hr";
import { courseSlots } from "../home/desk";
import { protoDateTime } from "../home/format";
import { daysTo } from "../home/groups";
import { TaskSheet } from "../home/Sheet";
import { ICONS, LookPage } from "../look/Look";
import { paperReader } from "../read/paper";
import { workText as t } from "./messages.hr";
import { indexRead, type IndexRead, type WorkItem } from "./model";
import { deltaText, resumeDelta, resumePath } from "./resume/model";
import { readPlace } from "./resume/store";
import look from "../look/look.module.css";
import styles from "./WorkIndex.module.css";

// The place the editor left on this device (STE-NAS-1); none when the editor has not written one.
const placeOf = (id: string) => readPlace(typeof window === "undefined" ? undefined : safeStorage(), id);
function safeStorage(): Storage | undefined {
  try { return window.localStorage; } catch { return undefined; }
}

/** The sheet is drawn from the row of "Moji zadaci"; a returned work shows its text from the start, as there. */
const rowOf = ({ id, title, course, dueAt, revision }: WorkItem): TaskRow => ({
  id, title, course, kind: "rad", dueAt, extended: false, originalDueAt: dueAt, typeLabel: "", practice: false,
  ...(revision ? { revision: { dueAt, createdAt: "" } } : {}),
});

function lead(dueAt: string, now: number): string | null {
  const days = daysTo(dueAt, now);
  return days === null ? null : Date.parse(dueAt) < now ? homeText.mz.passed : days === 0 ? homeText.mz.today : homeText.mz.left.replace("{n}", hrCount(days, homeText.dayForms));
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
  const [reader] = useState(() => paperReader());
  useEffect(() => {
    let live = true;
    setRead(null);
    void (async () => {
      const client = createApi();
      const [assignments, work, returns] = await Promise.all([
        client("student.assignments.get", NONE).catch(() => UNREACHED),
        client("student.assignment-work.get", NONE).catch(() => UNREACHED),
        zadatak ? null : readReturnsByAssignment(client),
      ]);
      if (!live) return;
      // Only a previously submitted return needs a timestamp check. One read for the whole list.
      const candidates = work.ok && returns?.size ? work.body.assignments.filter(row =>
        row.workState === "submitted" && returns.has(row.assignmentId.toLowerCase())) : [];
      const submitted = candidates.length ? await readSubmitted(client,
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
  const frame = (content: ReactNode, sub?: string) => <LookPage title={t.indexTitle} sub={sub}>{content}</LookPage>;
  // signedOut and go leave the page in the effect; until then the page keeps loading.
  if (read === null || read.kind === "signedOut" || read.kind === "go") return frame(<div className={look.state}><PageState kind="loading" label={hostText.loading} /></div>);
  if (read.kind === "unavailable") {
    return frame(
      <div className={look.state}>
        <p role="alert">{t.unavailable}</p>
        <div className={styles.gap}><button type="button" className={look.btn} onClick={() => setAttempt((n) => n + 1)}>{t.retry}</button></div>
      </div>,
    );
  }
  if (read.kind === "empty") {
    return frame(
      <div className={look.state}>
        <p>{t.none}</p>
        <div className={styles.gap}><a className={`${look.btn} ${look.main}`} href={appHref(base, "/student/moji-zadaci")}>{t.toTasks}{ICONS.arrow}</a></div>
      </div>,
    );
  }
  const slots = courseSlots(read.items.map((item) => item.course));
  const due = (item: WorkItem) => { const at = Date.parse(item.dueAt); return Number.isNaN(at) ? Number.MAX_VALUE : at; };
  const items = [...read.items].sort((a, b) => due(a) - due(b));
  return frame(
    // Each work in progress as its own sheet, open where the writing stopped; the nearest deadline leads.
    <ul className={styles.sheets} aria-label={t.inProgress}>
      {items.map((item, i) => {
        const place = placeOf(item.id);
        const delta = place === null ? null : resumeDelta(place);
        const due = protoDateTime(item.dueAt);
        const href = appHref(base, resumePath(item.id, place));
        const days = lead(item.dueAt, now);
        return (
          <li key={item.id} className={look.panel} data-slot={slots.get(item.course)}>
            <div className={look.top}>
              <div><h2>{item.title}</h2><p className={look.course}>{item.course}</p></div>
              {days === null ? null : <p className={look.when}><b>{days}</b></p>}
            </div>
            <TaskSheet row={rowOf(item)} reader={reader} href={href} />
            <div className={look.act}>
              <div id={`rad-${item.id}`} className={styles.meta}>
                <span className={look.sr}>{item.course}. </span>
                {item.revision && <p><b>{homeText.revisionState}</b></p>}
                {due && <p>{item.revision ? homeText.revisionDue.replace("{due}", due) : `${t.due} ${due}`}</p>}
                {delta && <small>{`${t.sinceLast} ${deltaText(delta)}`}</small>}
                {item.previousReceipt && <a className={look.link} href={appHref(base, rowRoute({ id: item.id, kind: "predano" }))}
                  aria-label={`${homeText.previousReceipt}: ${item.title}`}>{homeText.previousReceipt}</a>}
              </div>
              <a className={i === 0 ? `${look.btn} ${look.main}` : look.btn} href={href} aria-label={item.revision ? `${homeText.revise}: ${item.title}` : t.openFor.replace("{title}", item.title)}
                aria-describedby={`rad-${item.id}`}>{item.revision ? homeText.revise : t.open}{ICONS.arrow}</a>
            </div>
          </li>
        );
      })}
    </ul>,
    t.indexIntro,
  );
}
