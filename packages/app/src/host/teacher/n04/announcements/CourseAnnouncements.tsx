"use client";

// NF-N-OBJAVA-WEB: "Nova objava" on the teacher's course page and group page, and the list of earlier announcements.
// One form: the target (the whole course, or one group; on a group's page that group), title, text, then a preview
// before sending. The list changes only after the server confirmed the post (B-6). A signed-out answer keeps the
// text and offers AAI@EduHr sign-in; an answer that does not prove the post says so and does not resend by itself.
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { Button, Dialog, RowAction, Select, TextArea, TextField } from "@ductura/ui";

import { goToSignIn } from "../../../../../../../src/client/api";
import { AnnouncementList, type AnnouncementsReader } from "../../../student/courses/AnnouncementList";
import { MAX_BODY, MAX_TITLE, type Announcement } from "../../../student/courses/announcements";
import { EMPTY_DRAFT, problemOf, releasePosted, saysOneOf, serverPort, sortedGroups, type AnnouncementsPort, type Draft, type Group, type Problem } from "./model";
import { newAnnouncementText as t } from "./messages.hr";
import { useUnsentSource } from "../../../shared/unsent/unsent-source";
import ui from "./CourseAnnouncements.module.css";

type Note = { readonly tone: "status" | "alert"; readonly bold: string; readonly rest: string | null };

export type CourseAnnouncementsProps = {
  readonly courseId: string;
  readonly courseName?: string | undefined;
  readonly closeComposer?: () => void;
  readonly onBusyChange?: (busy: boolean) => void;
  /** The group's page: the announcement is for this group, found by name among the course's groups. */
  readonly groupName?: string;
  readonly groupOverview?: boolean;
  /** The page's title row carries "Nova objava" (a link to this section), so the section offers no second one. */
  readonly openerElsewhere?: boolean;
  readonly port?: AnnouncementsPort;
  readonly read?: AnnouncementsReader;
  /** Where the browser goes to sign in; the page's own address by default. */
  readonly signIn?: () => void;
};

// Keep unsent text only while this page is mounted. A filter change must not transfer
// a draft or an open confirmation to another recipient.
/** `from`: the page alone does not say the recipient, so a text kept from here is named after the course and not put back by itself. */
export function useAnnouncementDraft(courseId: string | undefined, groupName?: string, from?: { courseName: string | undefined }) {
  const [drafts, setDrafts] = useState<ReadonlyMap<string, Draft>>(() => new Map());
  const key = JSON.stringify([courseId, groupName]);
  const setDraft = useCallback((draft: Draft) => {
    setDrafts(previous => {
      const next = new Map(previous);
      if (draft === EMPTY_DRAFT) next.delete(key);
      else next.set(key, draft);
      return next;
    });
  }, [key]);
  useUnsentSource((text) => [...drafts.values()].some(({ title, body }) => title === text || body === text)
    ? { fill: from === undefined, about: from?.courseName } : null);
  return { draftKey: key, draft: drafts.get(key) ?? EMPTY_DRAFT, setDraft };
}

export default function CourseAnnouncements(props: CourseAnnouncementsProps) {
  const { draftKey, draft, setDraft } = useAnnouncementDraft(props.courseId, props.groupName);
  return <AnnouncementComposer key={draftKey} {...props} draft={draft} setDraft={setDraft} />;
}

export function AnnouncementComposer({ openerElsewhere, closeComposer, onBusyChange, courseId, courseName, groupName, groupOverview, port = serverPort, read, signIn, draft, setDraft }:
  CourseAnnouncementsProps & { draft: Draft; setDraft: (draft: Draft) => void }) {
  const [groups, setGroups] = useState<readonly Group[] | null | undefined>(undefined);
  const [open, setOpen] = useState(Boolean(closeComposer));
  const [previewing, setPreviewing] = useState(false);
  const groupWarning = useRef<HTMLParagraphElement>(null);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<Note | null>(null);
  const [signedOut, setSignedOut] = useState(false);
  const [version, setVersion] = useState(0);
  const live = useRef(true);
  // Which announcements the list has shown; undefined while nothing was read, so nothing is claimed about repeats.
  const shownIds = useRef<ReadonlySet<string> | undefined>(undefined);
  const listed = useRef<readonly Announcement[]>([]);
  /** What the composer now offers for sending; `ready` once a group's page knows its group. */
  const offered = useRef({ draft, ready: false });
  /** The announcement the warning is about: it is not known whether it was posted. */
  const lost = useRef<Draft | null>(null);
  const closePosted = useCallback(() => {
    setNote({ tone: "status", bold: t.posted, rest: t.postedRest });
    setOpen(false); setPreviewing(false); setDraft(EMPTY_DRAFT); setProblem(null);
  }, [setDraft]);
  // The list shows an announcement whose answer was lost: it is posted, so the composer must not offer it again. A draft changed since stays.
  const settleLost = useCallback(() => {
    if (!offered.current.ready) return;
    const posted = releasePosted(courseId, listed.current);
    if (posted.length === 0) return;
    const known = lost.current !== null && saysOneOf(lost.current, posted);
    if (known) { lost.current = null; setSignedOut(false); }
    if (saysOneOf(offered.current.draft, posted)) closePosted();
    else if (known) setNote({ tone: "status", bold: t.posted, rest: t.postedRest });
  }, [closePosted, courseId]);
  const noteShown = useCallback((announcements: readonly Announcement[]) => {
    listed.current = announcements;
    shownIds.current = new Set([...(shownIds.current ?? []), ...announcements.map((a) => a.announcementId)]);
    settleLost();
  }, [settleLost]);
  const opener = useRef<HTMLSpanElement>(null);
  const id = useId();
  const surface = useRef<HTMLElement>(null);
  const previewTitle = useRef<HTMLHeadingElement>(null);
  const titleField = useRef<HTMLInputElement>(null);
  const lastView = useRef("closed");
  const fixed = groupName === undefined ? undefined : groups?.find((g) => g.name === groupName);
  // The roster shortcut must wait for the filtered group to resolve.
  useEffect(() => {
    if (closeComposer) return;
    const enter = () => {
      if (window.location.hash !== (groupName === undefined ? "#nova-objava" : "#objava-grupi")) return;
      if (groupName !== undefined && groups === undefined) return;
      if (groupName === undefined || fixed) setOpen(true);
      else {
        groupWarning.current?.focus({ preventScroll: true });
        groupWarning.current?.scrollIntoView?.({ block: "center" });
      }
      window.history.replaceState(window.history.state, "", window.location.pathname + window.location.search);
    };
    enter();
    window.addEventListener("hashchange", enter);
    return () => window.removeEventListener("hashchange", enter);
  }, [courseId, groupName, closeComposer, fixed, groups]);
  useEffect(() => {
    const view = !open ? "closed" : previewing ? "preview" : "edit";
    if (lastView.current === view) return;
    lastView.current = view;
    // With the opener elsewhere, focus returns to the page's own link to this composer.
    if (view === "closed") (opener.current?.querySelector("button")
      ?? document.querySelector<HTMLElement>(`a[href="${groupName === undefined ? "#nova-objava" : "#objava-grupi"}"]`))?.focus();
    else if (previewing) previewTitle.current?.focus();
    else titleField.current?.focus();
  }, [groupName, open, previewing]);
  useEffect(() => { live.current = true; return () => { live.current = false; }; }, []);

  useEffect(() => {
    let current = true;
    void port.groups(courseId).then((found) => { if (current) setGroups(found === null ? null : sortedGroups(found)); });
    return () => { current = false; };
  }, [courseId, port]);

  // On a group's page the target is that group; if its id cannot be found nothing is sent to "the whole course" by mistake.
  const groupPageBlocked = groupName !== undefined && fixed === undefined;
  const missingTarget = groupName === undefined && draft.groupId !== "" && !groups?.some(g => g.id === draft.groupId);
  const effective: Draft = fixed === undefined ? draft : { ...draft, groupId: fixed.id };
  const targetName = effective.groupId === "" ? t.wholeCourse : t.groupOption(groups?.find((g) => g.id === effective.groupId)?.name ?? groupName ?? "");

  const ready = groupName === undefined || groups !== undefined;
  useLayoutEffect(() => { offered.current = { draft: effective, ready }; });
  useEffect(() => { if (ready) settleLost(); }, [ready, settleLost]);

  const goSignIn = () => (signIn ?? (() => goToSignIn(typeof window === "undefined" ? "/" : `${window.location.pathname}${window.location.search}`)))();

  const titleInvalid = problem === "needTitle" || problem === "titleTooLong";
  const bodyInvalid = problem === "needBody" || problem === "bodyTooLong";
  useEffect(() => {
    if (problem) surface.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [problem]);
  const dismiss = () => {
    if (busy) return;
    setOpen(false);
    setPreviewing(false);
    setProblem(null);
    closeComposer?.();
  };

  const openComposer = () => { setOpen(true); setNote(null); };

  const toPreview = () => {
    const found = groupPageBlocked || missingTarget ? "needGroup" : problemOf(effective, groupName !== undefined);
    setProblem(found);
    if (found === null) { setPreviewing(true); setNote(null); }
  };

  const send = useCallback(async () => {
    if (busy || groupPageBlocked || missingTarget) return;
    setBusy(true);
    onBusyChange?.(true);
    lost.current = null;
    const outcome = await port.post(courseId, effective, shownIds.current).catch(() => ({ kind: "unknown" } as const));
    if (!live.current) return;
    setBusy(false);
    onBusyChange?.(false);
    if (outcome.kind === "unknown" || ("unconfirmed" in outcome && outcome.unconfirmed)) lost.current = effective;
    if (outcome.kind === "posted") {
      closePosted();
      setVersion((n) => n + 1);
    } else if (outcome.kind === "signedOut") {
      setSignedOut(true);
      setNote({ tone: "alert", bold: t.signedOut, rest: outcome.unconfirmed ? t.signedOutUnknownRest : null });
    } else if (outcome.kind === "forbidden") setNote({ tone: "alert", bold: t.forbidden, rest: outcome.unconfirmed ? t.forbiddenUnknownRest : null });
    else if (outcome.kind === "notFound") setNote({ tone: "alert", bold: t.notFound, rest: outcome.unconfirmed ? t.forbiddenUnknownRest : null });
    else if (outcome.kind === "invalid") { setNote({ tone: "alert", bold: t.invalid, rest: outcome.unconfirmed ? t.forbiddenUnknownRest : null }); setPreviewing(false); }
    else { setNote({ tone: "alert", bold: t.unknown, rest: t.unknownRest }); setVersion((n) => n + 1); }
  }, [busy, closePosted, courseId, effective, groupPageBlocked, missingTarget, port, onBusyChange]);

  const groupNames = new Map((groups ?? []).map((g) => [g.id, g.name] as const));
  const options = [{ value: "", label: t.wholeCourse }, ...(groups ?? []).map((g) => ({ value: g.id, label: t.groupOption(g.name) }))];

  if (missingTarget) options.unshift({ value: draft.groupId, label: groups === undefined ? t.groupsLoading : t.missingTarget });
  const feedback = (
    <>
      {note !== null && (
        <p className="note" role={note.tone === "alert" ? "alert" : "status"} data-testid="objava-poruka"><b>{note.bold}</b>{note.rest === null ? null : <> {note.rest}</>}</p>
      )}
      {signedOut && <Button tone="secondary" onClick={goSignIn}>{t.signIn}</Button>}
    </>
  );
  const composer = (
    <div className={ui.composer}>
      {feedback}
      {open && !previewing && (
        <form noValidate aria-label={t.heading} data-testid="objava-obrazac" onSubmit={(e) => { e.preventDefault(); toPreview(); }}>
          {groupName === undefined && (
            <>
              {groups === undefined && <p className="note" role="status">{t.groupsLoading}</p>}
              {groups === null && <p className="note" role="status">{t.groupsUnavailable}</p>}
              <Select label={t.targetLabel} options={options} value={draft.groupId}
                disabled={groups === undefined}
                onChange={(e) => { setProblem(null); setDraft({ ...draft, groupId: e.target.value }); }} />
            </>
          )}
          {groupName !== undefined && <p className={ui.target}>{t.targetLabel} – <strong data-testid="objava-cilj">{t.groupOption(groupName)}</strong></p>}
          <TextField className={ui.entry} ref={titleField} required label={t.titleLabel} hint={t.titleHint} value={draft.title} maxLength={MAX_TITLE * 2}
            invalid={titleInvalid} aria-describedby={titleInvalid ? `${id}-problem` : undefined}
            onChange={(e) => { setProblem(null); setDraft({ ...draft, title: e.target.value }); }} />
          <TextArea className={ui.entry} required label={t.bodyLabel} hint={t.bodyHint} value={draft.body} rows={2} maxLength={MAX_BODY * 2}
            invalid={bodyInvalid} aria-describedby={bodyInvalid ? `${id}-problem` : undefined}
            onChange={(e) => { setProblem(null); setDraft({ ...draft, body: e.target.value }); }} />
          {problem !== null && <p className="note" role="alert" id={`${id}-problem`}>{t.problem[problem]}</p>}
          <div className={ui.actions}>
            <Button type="submit">{t.preview}</Button>
            <Button type="button" tone="secondary" onClick={dismiss}>{t.cancel}</Button>
          </div>
        </form>
      )}
      {open && previewing && (
        <section className={ui.preview} aria-label={t.previewHeading} data-testid="objava-pregled">
          <h3 ref={previewTitle} tabIndex={-1}>{t.previewHeading}</h3>
          <p className={ui.target} id={`${id}-recipient`}>{courseName && <span>{courseName} – </span>}<strong>{t.previewTarget(targetName)}</strong></p>
          <h4 data-testid="objava-pregled-naslov">{effective.title.trim()}</h4>
          <p className={ui.body} data-testid="objava-pregled-tekst">{effective.body.trim()}</p>
          <p className={ui.lead}>{t.lead}</p>
          <div className={ui.actions}>
            <Button disabled={groupPageBlocked} aria-describedby={`${id}-recipient`} busy={busy} onClick={() => void send()}>{busy ? t.sending : t.send}</Button>
            <Button tone="secondary" disabled={busy} onClick={() => setPreviewing(false)}>{t.edit}</Button>
          </div>
        </section>
      )}
    </div>
  );

  return (
    <section ref={surface} className={ui.surface} aria-label={t.heading} data-testid="nova-objava">
      {!open && <div className={ui.heading}>
        {!closeComposer && groupName === undefined && <h2>{t.communication}</h2>}
        {groupOverview && <h2>{t.groupHeading}</h2>}
        {/* One filled button on a screen: beside a page title the opener above it is the filled one. */}
        {!openerElsewhere && <span ref={opener}>
          {groupOverview || closeComposer
            ? <Button tone={groupName === undefined || groupOverview ? "primary" : "secondary"}
                aria-haspopup={closeComposer ? undefined : "dialog"} disabled={groupPageBlocked} onClick={openComposer}>{t.open}</Button>
            : <RowAction disabled={groupPageBlocked} onClick={openComposer}>{t.open}</RowAction>}
        </span>}
      </div>}
      {groupPageBlocked && <p ref={groupWarning} tabIndex={-1} className="note" role="status">{groups === undefined ? t.groupsLoading : t.groupUnavailable}</p>}
      {!open && feedback}
      {closeComposer ? (open && composer) : (
        <Dialog sheet title={t.heading} open={open} onClose={dismiss} dismissible={!busy} initialFocus={titleField}>
          {composer}
        </Dialog>
      )}
      {!closeComposer && !groupPageBlocked && <AnnouncementList role="teacher" courseId={courseId} groupNames={groupNames} onlyGroupId={fixed?.id ?? null}
        version={version} {...(read === undefined ? {} : { read })} onSignedOut={() => setSignedOut(true)} onShown={noteShown} />}
    </section>
  );
}
