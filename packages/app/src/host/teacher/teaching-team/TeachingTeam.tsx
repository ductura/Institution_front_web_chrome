"use client";

import { Button, Dialog, Checkbox, LinkArrow, DataTable, Select, TextField, type DataTableColumn } from "@ductura/ui";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";

import { goToSignIn } from "../../../../../../src/client/api";
import { createTeachingTeam, groupName, MAX_GROUP_NAME, type TeachingTeamPort, type TeachingTeamView } from "../../../../../../src/client/teaching-team";
import { appHref } from "../../../../../../src/components/shell/nav";
import { useHost } from "../../context";
import { NO_GROUP, personLabels } from "../../shared/person-labels";
import AutoSplit from "./AutoSplit";
import { teachingTeamHr as text } from "./messages.hr";
import styles from "./TeachingTeam.module.css";
import desk from "../../student/home/TasksDesk.module.css";

type HolderView = Extract<TeachingTeamView, { role: "holder" }>;
type Person = HolderView["assistants"][number];
type Action = () => ReturnType<TeachingTeamPort["saveAssistants"]>;
type Save = (action: Action, success: string) => Promise<void>;

const studentColumn: DataTableColumn<Person> = { id: "name", header: text.student, rowHeader: true, cell: (row) => row.name };
const rowKey = (row: Person) => row.id;

function MembershipList({ caption, rows, selected, onChange, empty, busy, hint }: {
  caption: string; rows: Person[]; selected: string[]; hint?: (id: string) => string | undefined;
  onChange: (next: string[]) => void; empty: string; busy: boolean;
}) {
  return (
    <fieldset className={styles.members}>
      <legend>{caption}</legend>
      {rows.length === 0 && <p>{empty}</p>}
      {rows.map((row) => (
        <Checkbox key={row.id} label={row.name} hint={hint?.(row.id)} checked={selected.includes(row.id)} disabled={busy}
          onChange={(event) => onChange(event.currentTarget.checked ? [...selected, row.id] : selected.filter((id) => id !== row.id))} />
      ))}
    </fieldset>
  );
}

/** The same people, a repeated name with what sets the person apart (their groups). */
function labelled(people: Person[], detail: (id: string) => string): Person[] {
  const labels = personLabels(people.map(({ id, name }) => ({ key: id, name, detail: detail(id) })));
  return people.map((row) => ({ ...row, name: labels.get(row.id)! }));
}

function sameMembers(a: string[], b: string[]) {
  return a.length === b.length && a.every((id) => b.includes(id));
}

/** institution.course-groups.post: the holder and a collaborator may add a seminar group. */
function NewGroup({ port, save, busy }: { port: TeachingTeamPort; save: Save; busy: boolean }) {
  const [name, setName] = useState("");
  return (
    <div className={styles.actions}>
      <TextField label={text.newGroupName} hint={text.newGroupHint} maxLength={MAX_GROUP_NAME} value={name} disabled={busy}
        onChange={(event) => setName(event.currentTarget.value)} />
      <Button type="button" disabled={busy || groupName(name) === null}
        onClick={() => void save(async () => { const result = await port.createGroup(name); if (result.kind === "saved") setName(""); return result; }, text.groupCreated)}>{text.createGroup}</Button>
    </div>
  );
}

/** institution.course-group-teachers.post: the holder puts a teacher who is not yet in the group into it. */
function GroupTeacher({ port, save, busy, groupId, taken, teachers }: {
  port: TeachingTeamPort; save: Save; busy: boolean; groupId: string; taken: string[]; teachers: Person[];
}) {
  const options = teachers.filter(({ id }) => !taken.includes(id));
  const [teacherId, setTeacherId] = useState("");
  const chosen = options.some(({ id }) => id === teacherId) ? teacherId : (options[0]?.id ?? "");
  if (options.length === 0) return <p>{text.noTeacherToAdd}</p>;
  return (
    <div className={styles.actions}>
      <Select label={text.groupTeacher} value={chosen} disabled={busy}
        options={options.map(({ id, name }) => ({ value: id, label: name }))}
        onChange={(event) => setTeacherId(event.currentTarget.value)} />
      <Button type="button" disabled={busy || chosen === ""}
        onClick={() => void save(() => port.assignGroupTeacher(groupId, chosen), text.groupTeacherAdded)}>{text.addGroupTeacher}</Button>
    </div>
  );
}

export function TeachingTeamContent({ view, port, save, busy, groupId, setGroupId, roles, onDirty }: {
  roles?: ReactNode; onDirty?: (value: boolean) => void;
  view: TeachingTeamView; port: TeachingTeamPort; save: Save; busy: boolean;
  groupId: string; setGroupId: (id: string) => void;
}) {
  if (view.role === "assistant") {
    return <div className={styles.editor}>
      <h3>{text.groups} <span>{view.groups.length}</span></h3>
      {view.groups.length === 0 ? <p>{text.noAssignedGroups}</p> : view.groups.map((group) => (
        <DataTable key={group.id} caption={text.groupStudents(group.name)} columns={[studentColumn]}
          rows={group.students} rowKey={rowKey} empty={text.noStudents} />
      ))}
      <details className={styles.create}>
        <summary>{text.newGroup}</summary>
        <NewGroup port={port} save={save} busy={busy} />
      </details>
      {roles}
    </div>;
  }
  return <HolderEditor view={view} port={port} save={save} busy={busy} groupId={groupId} setGroupId={setGroupId} roles={roles} onDirty={onDirty} />;
}

function HolderEditor({ view, port, save, busy, groupId, setGroupId, roles, onDirty }: {
  roles?: ReactNode; onDirty?: (value: boolean) => void;
  view: HolderView; port: TeachingTeamPort; save: Save; busy: boolean;
  groupId: string; setGroupId: (id: string) => void;
}) {
  const [assistants, setAssistants] = useState(view.assistantIds);
  const group = view.groups.find((item) => item.id === groupId) ?? view.groups[0];
  const currentMembers = {
    assistants: group?.assistantIds ?? [],
    students: view.students.filter((row) => row.groupId === group?.id).map(rowKey),
  };
  const [groupDraft, setGroupDraft] = useState<typeof currentMembers | null>(null);
  const members = groupDraft ?? currentMembers;
  const teamChanged = !sameMembers(assistants, view.assistantIds);
  const groupChanged = !sameMembers(members.assistants, currentMembers.assistants) ||
    !sameMembers(members.students, currentMembers.students);
  const [editing, setEditing] = useState(false);
  const [editingTeam, setEditingTeam] = useState(false);
  const teamEditorId = useId();
  const editorId = useId();
  const changed = teamChanged || groupChanged;
  useEffect(() => {
    onDirty?.(changed);
    return () => onDirty?.(false);
  }, [changed, onDirty]);
  const free = view.students.filter((row) => row.groupId === null);
  const locked = busy || teamChanged || groupChanged;
  const counts = new Map<string, number>();
  for (const { groupId: id } of view.students) if (id !== null) counts.set(id, (counts.get(id) ?? 0) + 1);
  const groupNames = new Map(view.groups.map(({ id, name }) => [id, name]));
  const studentGroups = new Map(view.students.map((row) => [row.id, row.groupId]));
  const students = labelled(view.students, (id) => groupNames.get(studentGroups.get(id) ?? "") ?? NO_GROUP);
  const teachers = labelled(view.assistants, (id) =>
    view.groups.filter((item) => item.assistantIds.includes(id)).map((item) => item.name).join(", ") || NO_GROUP);
  const team = view.assistants.filter((row) => view.assistantIds.includes(row.id));
  const names = new Map(team.map(({ id, name }) => [id, name]));
  const groupsOf = (id: string) => names.has(id)
    ? view.groups.filter((item) => item.assistantIds.includes(id)).map((item) => item.name).join(", ") || text.noGroup
    : undefined;
  return (
    <div className={editing || editingTeam ? styles.editor : styles.columns}>
      <div className={styles.editor} hidden={editingTeam}>
        <div className={styles.heading}>
          <h3>{text.groups} <span>{view.groups.length}</span></h3>
          <details className={styles.create} hidden={editing}>
            <summary>{text.newGroup}</summary>
            <NewGroup port={port} save={save} busy={locked} />
          </details>
        </div>
        {group ? <div>
          {view.groups.map((item) => {
            const active = editing && group.id === item.id;
            return <div key={item.id} hidden={editing && !active}>
              <button type="button" className={styles.row} disabled={locked} aria-expanded={active}
                aria-controls={active ? editorId : undefined} onClick={() => {
                  setGroupDraft(null);
                  setGroupId(item.id);
                  setEditing(!active);
                }}>
                <span><strong>{item.name}</strong><small>{item.assistantIds.map((id) => names.get(id)).join(", ") || text.noStaff}</small></span>
                <span className={styles.count}>{counts.get(item.id) ?? 0}</span>
                <span>{active ? text.close : text.edit}</span><LinkArrow />
              </button>
              {item.id === group.id && <div hidden={!editing} id={editorId}>
                <div className={styles.editor}>
                  <GroupTeacher key={group.id} port={port} save={save} busy={locked} groupId={group.id}
                    taken={group.assistantIds} teachers={teachers} />
                  <MembershipList caption={text.groupAssistants(group.name)} rows={teachers.filter(({ id }) => names.has(id))}
                    selected={members.assistants} onChange={(next) => setGroupDraft({ ...members, assistants: next })}
                    empty={text.noAssistants} busy={busy || teamChanged} />
                  <MembershipList caption={text.groupStudents(group.name)}
                    rows={students.filter(({ id }) => [null, group.id].includes(studentGroups.get(id) ?? null))}
                    selected={members.students} onChange={(next) => setGroupDraft({ ...members, students: next })}
                    empty={text.noStudents} busy={busy || teamChanged} />
                  <p>{text.groupHint}</p>
                  <div className={styles.actions}>
                    <Button type="button" disabled={busy || !groupChanged}
                      onClick={() => void save(() => port.saveGroup(group.id, members.assistants, members.students), text.groupSaved)}>{text.saveGroup}</Button>
                    {groupChanged && <Button type="button" tone="quiet" disabled={busy}
                      onClick={() => setGroupDraft(null)}>{text.discard}</Button>}
                  </div>
                </div>
              </div>}
            </div>;
          })}
        </div> : <p>{text.noGroups}</p>}
        <div className={styles.editor} hidden={editing}>
          <h3>{text.unassigned} <span>{free.length}</span></h3>
          <AutoSplit view={view} port={port} save={save} busy={locked} />
          {free.length > 0 && <ul className={styles.free}>{free.map((row) => <li key={row.id}>{row.name}</li>)}</ul>}
        </div>
      </div>
      <div className={styles.editor} hidden={editing}>
        <div className={styles.heading}>
          <h3>{text.collaborators} <span>{team.length}</span></h3>
          <button type="button" className={styles.change} disabled={locked} aria-expanded={editingTeam}
            aria-controls={teamEditorId} onClick={() => setEditingTeam(!editingTeam)}>
            {editingTeam ? text.close : text.editTeam}
          </button>
        </div>
        {!editingTeam && (team.length ? <ul className={styles.free}>{team.map(row =>
          <li key={row.id}>{row.name}<small>{groupsOf(row.id)}</small></li>)}</ul> : <p>{text.noStaff}</p>)}
        <div id={teamEditorId} className={styles.editor} hidden={!editingTeam}>
          <MembershipList caption={text.inTeam} rows={view.assistants} hint={groupsOf}
            selected={assistants} onChange={setAssistants} empty={text.noAssistants} busy={busy || groupChanged} />
          <div className={styles.actions}>
            <Button type="button" disabled={busy || !teamChanged}
              onClick={() => void save(() => port.saveAssistants(assistants), text.teamSaved)}>{text.saveTeam}</Button>
            {teamChanged && <Button type="button" tone="quiet" disabled={busy}
              onClick={() => setAssistants(view.assistantIds)}>{text.discard}</Button>}
          </div>
        </div>
        {roles}
      </div>
    </div>
  );
}

/** NZ-14: the three roles with what each may do, the caller's own, and the way to the mentored works. */
export function TeamRoles({ role, mentorHref }: { role: TeachingTeamView["role"]; mentorHref: string }) {
  const id = useId();
  return (
    <section aria-labelledby={id}>
      <h3 id={id}>{text.rolesTitle}</h3>
      <p>{text.yourRole(role === "holder" ? text.roleHolder : text.roleCollaborator)}</p>
      <ul>
        {text.roles.map((item) => (
          <li key={item.id}><strong>{item.name}</strong>: {item.can}{item.id === "mentor" && <> <a href={mentorHref}>{text.mentorLink}<LinkArrow /></a></>}</li>
        ))}
      </ul>
      {role === "holder" && <p>{text.adminNote}</p>}
    </section>
  );
}

type TeamEvents = { onTeamChange?: (view: TeachingTeamView | null) => void };

function Panel({ courseId, busy, setBusy, onTeamChange, onDirty }: TeamEvents & {
  onDirty: (value: boolean) => void;
  courseId: string; busy: boolean; setBusy: (busy: boolean) => void;
}) {
  const { base } = useHost();
  const [port] = useState(() => createTeachingTeam(courseId));
  const [read, setRead] = useState<Awaited<ReturnType<TeachingTeamPort["read"]>> | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [revision, setRevision] = useState(0);
  const [groupId, setGroupId] = useState("");
  const [feedback, setFeedback] = useState<{ error: boolean; label: string } | null>(null);
  const pending = useRef(false);
  const notify = useRef(onTeamChange);
  useEffect(() => { notify.current = onTeamChange; }, [onTeamChange]);
  useEffect(() => {
    if (read !== null) notify.current?.(read.kind === "ready" ? read.view : null);
  }, [read]);

  useEffect(() => {
    let active = true;
    void port.read().then((result) => { if (active) setRead(result); });
    return () => { active = false; };
  }, [port, attempt]);

  useEffect(() => {
    if (read?.kind === "signedOut") goToSignIn(appHref(base, "/nastavnik/moji-kolegiji"));
  }, [base, read]);

  async function save(action: Action, success: string) {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setFeedback(null);
    try {
      const result = await action();
      if (result.kind === "invalid") {
        setFeedback({ error: true, label: text.error.invalid });
        return;
      }
      const refreshed = result.kind === "signedOut" || result.kind === "forbidden" ? result : await port.read();
      setRead(refreshed);
      setRevision((value) => value + 1);
      if (result.kind === "saved") {
        setFeedback({ error: refreshed.kind !== "ready", label: refreshed.kind === "ready" ? success : text.savedUnreadable });
      } else if (result.kind !== "signedOut" && result.kind !== "forbidden") {
        setFeedback({ error: true, label: result.kind === "unavailable" ? text.saveUnavailable : text.error[result.kind] });
      }
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  return (
    <div className={styles.panel}>
      {busy && <p role="status">{text.saving}</p>}
      {feedback && <p role={feedback.error ? "alert" : "status"}>{feedback.label}</p>}
      {read === null ? <p role="status">{text.loading}</p>
        : read.kind === "ready" ? <TeachingTeamContent key={revision} view={read.view} port={port} save={save}
          busy={busy} groupId={groupId} setGroupId={setGroupId} onDirty={onDirty} roles={
            <details className={styles.roles}>
              <summary>{text.rolesTitle}</summary>
              <TeamRoles role={read.view.role} mentorHref={appHref(base, "/nastavnik/radovi-uz-mentora")} />
            </details>
          } />
        : <>
          <p role="alert">{text.error[read.kind]}</p>
          {read.kind !== "signedOut" && <div><Button type="button" onClick={() => {
            setRead(null);
            setFeedback(null);
            setAttempt((value) => value + 1);
          }}>{text.retry}</Button></div>}
        </>}
    </div>
  );
}

export function CourseTeachingTeam({ courseId, courseName, onTeamChange }: TeamEvents & { courseId: string; courseName: string }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [dirty, setDirty] = useState(false);
  return (
    <div>
      <button type="button" className={desk.more} disabled={busy} aria-label={`${text.title}, ${courseName}`}
        aria-expanded={open} aria-haspopup="dialog" onClick={() => setOpen(true)}>{text.title}<svg className={desk.chev} viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="m9 6 6 6-6 6" /></svg></button>
      <Dialog open={open} title={text.title} wide dismissible={!busy && !dirty} onClose={() => setOpen(false)}>
        <div className={styles.screen}>
          <button type="button" className={styles.back} disabled={busy || dirty} onClick={() => setOpen(false)}>
            <span aria-hidden="true">←</span> {text.back}
          </button>
          <span>{courseName}</span>
        </div>
        <Panel courseId={courseId} busy={busy} setBusy={setBusy} onTeamChange={onTeamChange} onDirty={setDirty} />
      </Dialog>
    </div>
  );
}
