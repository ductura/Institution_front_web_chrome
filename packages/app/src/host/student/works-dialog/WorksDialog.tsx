"use client";

// ED-LIJEVO-ZAGLAVLJE (sample `faculties.js` listWorks, `.institution` "Moji radovi i novi rad"): the faculty card over the left
// panel opens this dialog. "Novi rad" first, then the student's works (the same read as the "Moji radovi" page); the open one is
// marked. Nothing new is asked of the server.
import { Dialog } from "@ductura/ui";
import { useEffect, useState } from "react";

import { createApi } from "../../../../../../src/client/api";
import { Icon } from "../../editor/shell/sample-icons";
import { Quiet } from "../../editor/shell/sample-parts";
import styles from "../../editor/shell/ogl-dialog.module.css";
import { readCourses, type CoursesCall, type CoursesRead } from "../courses/read";
import { worksOf, type WorkItem } from "../read/works-view";
import { worksDialogHr as t } from "./messages.hr";

type Read = { kind: "loading" } | { kind: "failed" } | { kind: "ready"; works: WorkItem[] };

/** What the dialog shows from a courses read: the works, or a quiet failure (never a guess). */
export function worksRead(read: CoursesRead): Read {
  return read.kind === "ready" ? { kind: "ready", works: worksOf(read.courses, read.states) } : { kind: "failed" };
}

/** The line under a work's name: its course, then "Predano" and "Otvoren" as the sample's "· Otvoren". */
export function workLine(work: WorkItem, currentId: string): string {
  return [work.courseName, work.state === "submitted" ? t.submitted : "", work.assignmentId === currentId ? t.open : ""].filter(Boolean).join(" · ");
}

const readOwnCourses = () => readCourses(createApi(), true);

export function WorksDialog({ currentId, hrefOf, newHref, enrolHref, onClose, load = readOwnCourses }: {
  currentId: string;
  hrefOf: (assignmentId: string) => string;
  /** A blank work kept on this device (/student/skica/nova). */
  newHref: string;
  enrolHref: string;
  onClose: () => void;
  load?: () => Promise<CoursesRead>;
}) {
  const [read, setRead] = useState<Read>({ kind: "loading" });
  useEffect(() => {
    let live = true;
    load().then((r) => { if (live) setRead(worksRead(r)); }, () => { if (live) setRead({ kind: "failed" }); });
    return () => { live = false; };
  }, [load]);

  return (
    <Dialog open sheet title={t.title} onClose={onClose}>
      <div className={styles.stack}>
        <a className={styles.primary} href={newHref}><Icon name="Plus" />{t.newWork}</a>
        <a className={styles.quiet} href={enrolHref}>{t.enrol}</a>
      </div>
      {read.kind === "loading" && <p className={styles.note} role="status">{t.loading}</p>}
      {read.kind === "failed" && <p className={styles.note} role="status">{t.failed}</p>}
      {read.kind === "ready" && read.works.length === 0 && <p className={styles.note}>{t.none}</p>}
      {read.kind === "ready" && read.works.length > 0 && <nav aria-label={t.title} data-works-list="">
        {read.works.map((work) => {
          const current = work.assignmentId === currentId;
          return (
            <a key={work.assignmentId} className={styles.entry} href={hrefOf(work.assignmentId)} aria-current={current ? "page" : undefined}>
              <Icon name={work.state === "submitted" ? "LockKeyhole" : "FileText"} />
              <span><b>{work.title}</b><small>{workLine(work, currentId)}</small></span>
              <Icon name="ChevronRight" size={15} />
            </a>
          );
        })}
      </nav>}
      <div className={styles.foot}><Quiet onClick={onClose}>{t.close}</Quiet></div>
    </Dialog>
  );
}
