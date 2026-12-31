"use client";

import { FocusList } from "../../shared/Grouped";
import { useEffect, useRef, useState } from "react";
import { Button, Card, PageState, TaskCard, TaskCardLink, TaskCardList } from "@ductura/ui";

import type {
  SubmittedRow, TeacherSubmissionsPort, VersionRead,
} from "../../../../../../src/client/teacher-submissions.ts";
import {
  answeredPanel, canOpen, canRetry, documentBlocks, failureMessage, forAssignment, isOpening, lateTag, openLabel, submittedAt,
  type ListState, type VersionPanel,
} from "./model";
import { submissionsMessages as text } from "./messages.hr";
import type { HistoryCall } from "./history/contract";
import { historyMountText } from "./history/messages.hr";
import { Icon } from "../n06/StudioIcons";
import styles from "./submissions.module.css";
import replay from "../../submitted/replay.module.css";
import SubmittedReplay from "./SubmittedReplay";
import SubmissionHistory from "./history/SubmissionHistory";
import WithdrawalSwitch from "./history/WithdrawalSwitch";
import type { ReferenceStyle, WorkStylePort, WorkStyleRead } from "./work-style";
import DocumentText from "./DocumentText";
import { EMPTY, pruneTo, toggle, type Selection, type Subject } from "./skupno/model";
import type { SkupnoPort } from "./skupno/port";
import SkupnoBar, { SelectOne } from "./skupno/SkupnoBar";
import ObjavaBar from "./objava/ObjavaBar";
import { objavaMessages } from "./objava/messages.hr";
import { stateOf } from "./objava/model";
import type { ObjavaPort } from "./objava/port";
import { useRegion } from "../../settings/region/use-region";

/**
 * The submissions of one assignment in its detail (WEB-1502; M7.2): student, revision, time and the
 * server's "after the deadline" tag, and the submitted version read only. A version is read only
 * when the teacher opens it, because the server records each opening.
 * The contract names no student here, so the caller passes the names it already holds (SubmissionsPage reads them
 * from teacher.assignment-overview.get). ED-PREDAJE-PRIKAZ: a row whose work the server names (`documentId`) also
 * links to the work page (`workHref`: comments and revision), as the card's first link.
 * PIL-D3-NASTAVNIK: with `history` the screen also holds the withdrawal switch (kept on the server)
 * and, per student, the history of submissions and withdrawals; a withdrawn submission stays in it.
 * NF-N-SKUPNO-WEB: with `skupno` each student also has a checkbox and a bar offers "Produlji rok", "Vrati na doradu"
 * and "Objavi komentare" over the selection, after a dialog and with the outcome per student.
 */
type TeacherSubmissionsProps = {
  port: TeacherSubmissionsPort; assignmentId: string; names?: Readonly<Record<string, string>>;
  history?: HistoryCall; workHref?: (documentId: string) => string; onSignedOut?: () => void;
  skupno?: SkupnoPort;
  /** NF-N-OBRAZ-WEB: the publication state of each work and "Objavi pripremljeno" over the selection. */
  objava?: ObjavaPort;
  /** DOD-E5: reads the citation style kept at the submission of a work; without it the default style is used. */
  workStyle?: WorkStylePort;
  /** false: the page shows the withdrawal switch itself, in its side column. */
  withdrawalSwitch?: boolean;
  /** Where each work stands in grading, by documentId; a work without a grade or of an unread course has none. */
  gradeStates?: ReadonlyMap<string, string>;
};

export default function TeacherSubmissions(props: TeacherSubmissionsProps) {
  // A → B → A must not revive the first A's rows, pending reads or opened version.
  return <SubmissionsForAssignment key={props.assignmentId} {...props} />;
}

function SubmissionsForAssignment(
  { port, assignmentId, names = {}, history, workHref, onSignedOut, skupno, objava, workStyle, withdrawalSwitch = true, gradeStates }: TeacherSubmissionsProps,
) {
  const region = useRegion("hr");
  const [list, setList] = useState<(NonNullable<ListState> & { refresh?: "pending" | "failed" }) | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [openPanel, setPanel] = useState<VersionPanel>(null);
  const read = forAssignment(list, assignmentId)?.read ?? null;
  const panel = forAssignment(openPanel, assignmentId);
  // A student's id is never shown to a person: without a name the row gets a neutral label by its order in the list.
  const nameOf = (row: SubmittedRow) => names[row.studentId]
    ?? text.unnamedStudent((read?.kind === "ready" ? read.rows.findIndex((r) => r.studentId === row.studentId) : 0) + 1);
  const [shown, setShown] = useState<{ assignmentId: string; row: SubmittedRow } | null>(null);
  const historyOf = shown?.assignmentId === assignmentId ? shown.row : null;
  const [selected, setSelected] = useState<{ assignmentId: string; keys: Selection }>({ assignmentId, keys: EMPTY });
  const selection = selected.assignmentId === assignmentId ? selected.keys : EMPTY;
  // List reads enforce one row per student. The work and revision must come from the same row.
  const subjects: readonly Subject[] = read?.kind === "ready" ? [...new Map(read.rows.map((row) => [row.studentId, {
    key: row.studentId, studentId: row.studentId, name: nameOf(row),
    documentId: row.documentId, submissionRevision: row.revision,
  } satisfies Subject])).values()] : [];
  // Dates the server confirmed on this page (there is no read route for the state of a publication yet).
  const [published, setPublished] = useState<{ assignmentId: string; dates: ReadonlyMap<string, string> }>({ assignmentId, dates: new Map() });
  const dates = published.assignmentId === assignmentId ? published.dates : new Map<string, string>();
  // Works whose publication got no answer. The list carries no publication state, so only a confirmed answer clears them.
  const [lost, setLost] = useState<ReadonlySet<string>>(new Set());
  const choose = (keys: Selection) => setSelected({ assignmentId, keys: pruneTo(keys, subjects) });

  const refreshList = () => {
    setPanel(null);
    setShown(null);
    setList(previous => previous && { ...previous, refresh: "pending" });
    setAttempt(n => n + 1);
  };

  useEffect(() => {
    let active = true;
    void port.list(assignmentId).catch(() => ({ kind: "nepoznato" as const })).then(next => {
      if (!active) return;
      // A transient error must not unmount the dialog's draft. Access failures still clear the list.
      setList(previous => next.kind === "nepoznato" && previous?.refresh === "pending"
        ? { ...previous, refresh: "failed" } : { assignmentId, read: next });
      if (next.kind === "ready") {
        const listed = new Set(next.rows.map(row => row.studentId));
        setSelected(previous => ({ assignmentId, keys: new Set([...previous.keys].filter(key => listed.has(key))) }));
      }
    });
    return () => { active = false; };
  }, [port, assignmentId, attempt]);

  const opening = isOpening(panel);
  const open = async (row: SubmittedRow) => {
    if (opening) return;
    const pending = { assignmentId, row, read: "loading" } as const;
    setPanel(pending);
    const next = await port.open(assignmentId, row.studentId).catch((): VersionRead => ({ kind: "nepoznato" }));
    setPanel((current) => current === pending ? answeredPanel(current, assignmentId, row, next) : current);
  };

  // Only a publication the server confirmed on this page is a row's state; for the rest the list says once why it is silent.
  const publishedOf = (row: SubmittedRow) => stateOf(dates, subjects.find((s) => s.key === row.studentId)?.documentId ?? row.documentId, region);
  const publishBar = list?.refresh !== undefined || objava === undefined ? null
    : <ObjavaBar people={subjects.filter((s) => selection.has(s.key))} assignmentId={assignmentId} port={objava} workHref={workHref} onRefreshList={refreshList}
      lost={lost} onLost={setLost} onPublished={(next) => setPublished((now) => ({ assignmentId, dates: new Map([...(now.assignmentId === assignmentId ? now.dates : []), ...next]) }))} />;

  if (read !== null && read.kind !== "ready") {
    return canRetry(read)
      ? <PageState kind="error" text={failureMessage(read, "list")} retryLabel={text.retry} onRetry={() => { setList(null); setAttempt((n) => n + 1); }} />
      : <PageState kind="empty" text={failureMessage(read, "list")} />;
  }

  return (
    <>
    <Card level={2} title={text.title}>
      {history !== undefined && withdrawalSwitch && <WithdrawalSwitch call={history} assignmentId={assignmentId} onSignedOut={onSignedOut} />}
      {read === null ? <p role="status">{text.loading}</p>
        : read.rows.length === 0 ? <p className="meta">{text.empty}</p>
          : (
            <>
            {list?.refresh === "pending" && <p role="status">{text.loading}</p>}
            {list?.refresh === "failed" && <p role="alert">{text.unavailable} <Button tone="secondary" size="small" onClick={refreshList}>{text.retry}</Button></p>}
            <div className={styles.bars}>
            {skupno !== undefined && <SkupnoBar subjects={subjects} selection={selection} onSelection={choose} assignmentId={assignmentId} port={skupno} workHref={workHref}
              onRefreshList={refreshList} listBlocked={list?.refresh !== undefined}>{publishBar}</SkupnoBar>}
            {skupno === undefined && publishBar}
            </div>
            {publishBar !== null && (selection.size > 0 || dates.size > 0) && read.rows.some((row) => publishedOf(row) === null) && <p className="meta" data-testid="objava-napomena">{objavaMessages.stateNote}</p>}
            {list?.refresh === undefined && <FocusList key={assignmentId} items={read.rows}>{visible=>
            <div className={styles.list}><TaskCardList label={text.caption}>
              {visible.map((row) => (
                <SubmissionCard key={`${row.studentId}:${row.revision}`} row={row} student={nameOf(row)} opening={opening}
                  state={publishedOf(row)} gradeState={row.documentId === null ? undefined : gradeStates?.get(row.documentId)}
                  select={skupno === undefined ? undefined : <SelectOne subject={subjects.find((s) => s.key === row.studentId)!} selection={selection} onChange={(key) => choose(toggle(selection, key))} />}
                  workHref={row.documentId === null || workHref === undefined ? undefined : workHref(row.documentId)}
                  onOpen={() => void open(row)} onHistory={history === undefined ? undefined : () => setShown({ assignmentId, row })} />
              ))}
            </TaskCardList></div>}
            </FocusList>}
            </>
          )}
    </Card>
    {history !== undefined && historyOf !== null && (
      <>
        <SubmissionHistory call={history} assignmentId={assignmentId} studentId={historyOf.studentId} />
        <div className="acts" style={{ justifyContent: "center" }}>
          <Button tone="quiet" onClick={() => setShown(null)}>{historyMountText.close}</Button>
        </div>
      </>
    )}
    {panel !== null && <SubmittedVersionView panel={panel} student={nameOf(panel.row)} workStyle={workStyle} onClose={() => setPanel(null)}
      onRefresh={refreshList} />}
    </>
  );
}

/**
 * DIZ-KARTICE-PREDAJE: one submission as the app's task card: the student as the title, the revision, the time and
 * the server's "after the deadline" tag on the line under it, opening the version as its one action, and the
 * student's history beside it when the screen has it.
 */
function SubmissionCard({ row, student, opening, workHref, onOpen, onHistory, select, state, gradeState }: {
  row: SubmittedRow; student: string; opening: boolean; state: string | null; gradeState?: string; workHref?: string; onOpen: () => void; onHistory?: () => void; select?: React.ReactNode;
}) {
  const id = `predaja-${row.studentId}-${row.revision}`;
  const late = lateTag(row);
  // One action stands in the row: the work, or the version when the server names no work. The rest is under "⋯".
  const version = canOpen(row)
    ? <Button tone="secondary" busy={opening} aria-label={openLabel(student)} aria-describedby={id} onClick={onOpen}>{text.open}</Button>
    : null;
  const history = onHistory === undefined ? null
    : <Button tone="quiet" aria-label={historyMountText.openFor(student)} onClick={onHistory}>{historyMountText.open}</Button>;
  return (
    <TaskCard as="li" marks={{ "data-submission-row": "" }} title={student} metaId={id}
      meta={<>
        {row.revision > 1 ? <span>{`${text.revision} ${row.revision}`}</span> : null}
        <span>{row.requestedMinute === null ? text.timeHidden : submittedAt(row.requestedMinute)}</span>
        {late === null ? null : <span data-tone="late">{late}</span>}
        {gradeState === undefined ? null : <span data-testid="ocjena-stanje">{gradeState}</span>}
        {state === null ? null : <span data-testid="objava-state">{`${objavaMessages.stateLabel}: ${state}`}</span>}
        {canOpen(row) ? null : <span>{text.pending}</span>}
      </>}
      action={workHref === undefined && version === null && history === null ? undefined : (
        <>
          {workHref === undefined ? version
            : <TaskCardLink href={workHref} aria-label={`${text.openWork}: ${student}`} aria-describedby={id}>{text.openShort}</TaskCardLink>}
          {history === null && (workHref === undefined || version === null) ? null : (
            <RowMenu label={text.more(student)}>
              {history}
              {workHref === undefined ? null : version}
            </RowMenu>
          )}
        </>
      )}
      tools={select} />
  );
}

/** The row's other actions under "⋯"; a press outside or Escape closes it. */
function RowMenu({ label, children }: { label: string; children: React.ReactNode }) {
  const ref = useRef<HTMLDetailsElement>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const close = () => { if (ref.current) ref.current.open = false; };
    const press = (event: PointerEvent) => { if (!ref.current?.contains(event.target as Node)) close(); };
    const key = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      ref.current?.querySelector("summary")?.focus();
      close();
    };
    document.addEventListener("pointerdown", press);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("pointerdown", press);
      document.removeEventListener("keydown", key);
    };
  }, [open]);
  return (
    <details ref={ref} className={styles.more} onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary aria-label={label}>⋯</summary>
      <div>{children}</div>
    </details>
  );
}

const SubmittedSheet = ({ document, style }: { document: string; style?: ReferenceStyle }) =>
  <div className={replay.sheet}><DocumentText view={documentBlocks(document, style)} style={style} /></div>;

/** The style of the opened work, read once per work; null when there is no work or no port to read it. */
function useWorkStyle(read: WorkStylePort | undefined, documentId: string | null): WorkStyleRead | "loading" | null {
  const [state, setState] = useState<{ of: string; style: WorkStyleRead } | null>(null);
  useEffect(() => {
    if (read === undefined || documentId === null) return;
    let live = true;
    void read(documentId).then((style) => { if (live) setState({ of: documentId, style }); });
    return () => { live = false; };
  }, [read, documentId]);
  if (read === undefined || documentId === null) return null;
  return state?.of === documentId ? state.style : "loading";
}

function SubmittedVersionView(
  { panel: { assignmentId, row, read: version }, student, workStyle, onClose, onRefresh }: {
    panel: NonNullable<VersionPanel>; student: string; workStyle?: WorkStylePort; onClose: () => void; onRefresh: () => void;
  },
) {
  const style = useWorkStyle(workStyle, typeof version !== "string" && version.kind === "ready" ? row.documentId : null);
  const body = version === "loading" || style === "loading"
    ? <p role="status">{text.versionLoading}</p>
    : version === "changed"
      ? <><p role="alert">{text.versionChanged}</p><Button tone="secondary" onClick={onRefresh}>{text.refresh}</Button></>
      : version.kind !== "ready"
        ? <p role="alert">{failureMessage(version)}</p>
        : <>
            {style?.kind === "failed" ? <p role="status">{text.styleFailed}</p> : null}
            <SubmittedSheet document={version.version.document} style={style?.kind === "ready" ? style.style : undefined} />
          </>;
  return (
    <Card level={2} title={`${text.versionTitle}: ${student}`}>
      <div data-readonly="true">
        <div className={replay.strip}>
          <div>
            <strong className={replay.version}>{typeof version !== "string" && version.kind === "ready" && <Icon name="check" size={16} />}{text.revision} {row.revision}</strong>
            {row.requestedMinute !== null && <time dateTime={row.requestedMinute}>{submittedAt(row.requestedMinute)}</time>}
          </div>
          {row.documentId !== null && typeof version !== "string" && version.kind === "ready" && (
            <SubmittedReplay key={JSON.stringify([assignmentId, row.studentId, row.documentId, row.revision])}
              target={{ assignmentId, studentId: row.studentId, documentId: row.documentId,
                revision: row.revision, document: version.version.document }}
              work={`${text.versionTitle}: ${student}, ${text.revision} ${row.revision}`} />
          )}
        </div>
        <p>{text.versionNote}</p>
        {body}
        <Button tone="quiet" onClick={onClose}>{text.close}</Button>
      </div>
    </Card>
  );
}
