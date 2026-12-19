"use client";

// NF-N-OBJAVA-WEB: "Nova objava" on the teacher's course page and group page, and the list of earlier announcements.
// One form: the target (the whole course, or one group; on a group's page that group), title, text, then a preview
// before sending. The list changes only after the server confirmed the post (B-6). A signed-out answer keeps the
// text and offers AAI@EduHr sign-in; an answer that does not prove the post says so and does not resend by itself.
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { Button, Select, TextArea, TextField } from "@ductura/ui";

import { goToSignIn } from "../../../../../../../src/client/api";
import { AnnouncementList, type AnnouncementsReader } from "../../../student/courses/AnnouncementList";
import { MAX_BODY, MAX_TITLE } from "../../../student/courses/announcements";
import { EMPTY_DRAFT, problemOf, serverPort, sortedGroups, type AnnouncementsPort, type Draft, type Group, type Problem } from "./model";
import { newAnnouncementText as t } from "./messages.hr";

type Note = { readonly tone: "status" | "alert"; readonly bold: string; readonly rest: string | null };

export type CourseAnnouncementsProps = {
  readonly courseId: string;
  readonly closeComposer?: () => void;
  /** The group's page: the announcement is for this group, found by name among the course's groups. */
  readonly groupName?: string;
  readonly port?: AnnouncementsPort;
  readonly read?: AnnouncementsReader;
  /** Where the browser goes to sign in; the page's own address by default. */
  readonly signIn?: () => void;
};

export default function CourseAnnouncements({ closeComposer, courseId, groupName, port = serverPort, read, signIn }: CourseAnnouncementsProps) {
  const [groups, setGroups] = useState<readonly Group[] | null | undefined>(undefined);
  const [open, setOpen] = useState(Boolean(closeComposer));
  const [previewing, setPreviewing] = useState(false);
  const [draft, setDraft] = useState<Draft>(EMPTY_DRAFT);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<Note | null>(null);
  const [signedOut, setSignedOut] = useState(false);
  const [version, setVersion] = useState(0);
  const live = useRef(true);
  const opener = useRef<HTMLButtonElement>(null);
  const id = useId();
  const surface = useRef<HTMLElement>(null);
  const lastView = useRef("closed");
  // A dashboard shortcut opens this course's composer, never the group-specific one.
  useEffect(() => {
    if (groupName !== undefined) return;
    const enter = () => {
      if (window.location.hash !== "#nova-objava") return;
      setOpen(true);
      surface.current?.scrollIntoView?.({ block: "start" });
      window.history.replaceState(window.history.state, "", window.location.pathname + window.location.search);
    };
    enter();
    window.addEventListener("hashchange", enter);
    return () => window.removeEventListener("hashchange", enter);
  }, [courseId, groupName]);
  useEffect(() => {
    if (groupName !== undefined) return;
    const view = !open ? "closed" : previewing ? "preview" : "edit";
    if (lastView.current === view) return;
    lastView.current = view;
    if (view === "closed") opener.current?.focus();
    else surface.current?.querySelector<HTMLElement>(previewing ? "h3" : "form input")?.focus();
  }, [groupName, open, previewing]);
  useEffect(() => { live.current = true; return () => { live.current = false; }; }, []);

  useEffect(() => {
    let current = true;
    void port.groups(courseId).then((found) => { if (current) setGroups(found === null ? null : sortedGroups(found)); });
    return () => { current = false; };
  }, [courseId, port]);

  const fixed = groupName === undefined ? undefined : groups?.find((g) => g.name === groupName);
  // On a group's page the target is that group; if its id cannot be found nothing is sent to "the whole course" by mistake.
  const groupPageBlocked = groupName !== undefined && groups !== undefined && fixed === undefined;
  const effective: Draft = fixed === undefined ? draft : { ...draft, groupId: fixed.id };
  const targetName = effective.groupId === "" ? t.wholeCourse : t.groupOption(groups?.find((g) => g.id === effective.groupId)?.name ?? groupName ?? "");

  const goSignIn = () => (signIn ?? (() => goToSignIn(typeof window === "undefined" ? "/" : `${window.location.pathname}${window.location.search}`)))();

  const toPreview = () => {
    const found = problemOf(effective, groupName !== undefined);
    setProblem(found);
    if (found === null) { setPreviewing(true); setNote(null); }
  };

  const send = useCallback(async () => {
    if (busy) return;
    setBusy(true);
    const outcome = await port.post(courseId, effective);
    if (!live.current) return;
    setBusy(false);
    if (outcome.kind === "posted") {
      setNote({ tone: "status", bold: t.posted, rest: t.postedRest });
      setOpen(false); setPreviewing(false); setDraft(EMPTY_DRAFT); setProblem(null);
      setVersion((n) => n + 1);
      opener.current?.focus();
    } else if (outcome.kind === "signedOut") {
      setSignedOut(true);
      setNote({ tone: "alert", bold: t.signedOut, rest: null });
    } else if (outcome.kind === "forbidden") setNote({ tone: "alert", bold: t.forbidden, rest: null });
    else if (outcome.kind === "notFound") setNote({ tone: "alert", bold: t.notFound, rest: null });
    else if (outcome.kind === "invalid") { setNote({ tone: "alert", bold: t.invalid, rest: null }); setPreviewing(false); }
    else { setNote({ tone: "alert", bold: t.unknown, rest: t.unknownRest }); setVersion((n) => n + 1); }
  }, [busy, courseId, effective, port]);

  const groupNames = new Map((groups ?? []).map((g) => [g.id, g.name] as const));
  const options = [{ value: "", label: t.wholeCourse }, ...(groups ?? []).map((g) => ({ value: g.id, label: t.groupOption(g.name) }))];

  return (
    <section ref={surface} aria-label={t.heading} data-testid="nova-objava">
      <div>
        {!closeComposer && groupName === undefined && <h2>{open ? t.open : "Komunikacija"}</h2>}
        {!open && <Button ref={opener} tone={groupName === undefined ? "primary" : "secondary"} disabled={groupPageBlocked}
          onClick={() => { setOpen(true); setNote(null); }}>{t.open}</Button>}
      </div>
      {groupPageBlocked && <p className="note" role="status">{t.groupsUnavailable}</p>}
      {note !== null && (
        <p className="note" role={note.tone === "alert" ? "alert" : "status"} data-testid="objava-poruka"><b>{note.bold}</b>{note.rest === null ? null : <> {note.rest}</>}</p>
      )}
      {signedOut && <Button tone="secondary" onClick={goSignIn}>{t.signIn}</Button>}
      {open && !previewing && (
        <form noValidate aria-label={t.heading} data-testid="objava-obrazac" onSubmit={(e) => { e.preventDefault(); toPreview(); }}>
          {!closeComposer && <p className="meta">{t.lead}</p>}
          {groupName === undefined && (
            <>
              {groups === undefined && <p className="note" role="status">{t.groupsLoading}</p>}
              {groups === null && <p className="note" role="status">{t.groupsUnavailable}</p>}
              <Select label={t.targetLabel} options={options} value={draft.groupId} busy={groups === undefined}
                onChange={(e) => setDraft({ ...draft, groupId: e.target.value })} />
            </>
          )}
          {groupName !== undefined && <p className="meta" data-testid="objava-cilj">{t.groupOption(groupName)}</p>}
          <TextField label={t.titleLabel} hint={t.titleHint} value={draft.title} maxLength={MAX_TITLE * 2}
            invalid={problem === "needTitle" || problem === "titleTooLong"} onChange={(e) => setDraft({ ...draft, title: e.target.value })} />
          <TextArea label={t.bodyLabel} hint={t.bodyHint} value={draft.body} rows={6} maxLength={MAX_BODY * 2}
            invalid={problem === "needBody" || problem === "bodyTooLong"} onChange={(e) => setDraft({ ...draft, body: e.target.value })} />
          {problem !== null && <p className="note" role="alert" id={`${id}-problem`}>{t.problem[problem]}</p>}
          <div className="sb-acts">
            <Button type="submit">{t.preview}</Button>
            <Button type="button" tone="secondary" onClick={() => { closeComposer?.(); setOpen(false); setProblem(null); opener.current?.focus(); }}>{t.cancel}</Button>
          </div>
        </form>
      )}
      {open && previewing && (
        <section aria-label={t.previewHeading} data-testid="objava-pregled">
          <h3 tabIndex={-1}>{t.previewHeading}</h3>
          <p className="meta">{t.previewTarget(targetName)}</p>
          <h4 data-testid="objava-pregled-naslov">{effective.title.trim()}</h4>
          <p style={{ whiteSpace: "pre-line" }} data-testid="objava-pregled-tekst">{effective.body.trim()}</p>
          <div className="sb-acts">
            <Button busy={busy} onClick={() => void send()}>{busy ? t.sending : t.send}</Button>
            <Button tone="secondary" disabled={busy} onClick={() => setPreviewing(false)}>{t.edit}</Button>
          </div>
        </section>
      )}
      {!closeComposer && <AnnouncementList role="teacher" courseId={courseId} groupNames={groupNames} onlyGroupId={fixed?.id ?? null}
        version={version} {...(read === undefined ? {} : { read })} onSignedOut={() => setSignedOut(true)} />}
    </section>
  );
}
