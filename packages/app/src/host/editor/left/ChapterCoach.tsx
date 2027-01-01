"use client";

// Panel uređivača (docs/design/uredjivac-paneli): the help that opens under the chapter's own row. "Kako pisati" says what
// belongs here and how, "Plan" holds the purpose, the student's deadline and tasks, "Izvori" the sources cited here and, E08, those
// of the paragraph at the caret with a private note. The notes
// are the chapter sheet's (same device keys, same deadline on the server); nothing here enters the text or a submission.
import { useId, useRef, useState, type ComponentType, type KeyboardEvent, type ReactNode } from "react";

import { headingPosition, moveChapterInEditor } from "../../../../../editor-core/src/outline/index.ts";
import { useLocalDocumentId, useLocalEditor } from "../../../../../../src/components/editor/LocalDocument.tsx";
import { REVIEW_MARK } from "../../../../../../src/components/editor/citations/review-mark.ts";
import { requestPanel } from "../../../../../../src/components/editor/layout-prefs/open-panel.ts";
import { askedInIntro, isRole, observationsOf, ROLE_KEYS, roleOf } from "../assist/advice";
import { ownAndSub } from "../assist/blocks";
import { coachHr as t, coachPoints } from "../assist/coach.hr";
import { assistHr } from "../assist/messages.hr";
import {
  loadNotes, notesKey, noteStorage, saveNotes, withCovered, withQuestionAdded, withQuestionRemoved, withRole, withTodoAdded, withTodoDone, withTodoRemoved,
  type Todo, type WorkNotes,
} from "../assist/work-notes";
import { useChapterTargets } from "../chapter-length/use-chapter-targets";
import { DUE_DAY_MAX, DUE_DAY_MIN, validDueDay } from "../draft-panel/draft-model";
import { Icon, type GlyphName } from "../shell/sample-icons";
import { addSubheading, askAboutChapter } from "./chapter-actions";
import { EMPTY_HELP, helpDocumentOf } from "./chapter-help";
import styles from "./ChapterCoach.module.css";
import { EMPTY_THREAD, parseTextMap, parseThread, withText } from "./left-model";
import { leftHr } from "./messages.hr";
import { ParagraphNotes } from "./ParagraphNotes";
import { smallStepHr } from "./small-step.hr";
import type { SmallStepInput } from "./small-step";
import { useChapterDues } from "./use-chapter-dues";
import { announceDeviceChange, useDeviceChange, useDeviceValue, useEditorRead } from "./use-left";

type Tab = keyof typeof t.tabs;
const TABS: readonly Tab[] = ["how", "plan", "sources"];
const newId = () => `t${Date.now().toString(36)}`;

export function ChapterCoach({ workId, chapterId }: { workId: string; chapterId: string }) {
  const base = useId();
  const editor = useLocalEditor();
  const help = useEditorRead(editor, (i) => helpDocumentOf(i.getJSON()), EMPTY_HELP);
  const live = useEditorRead(editor, (i) => i.isEditable, false);
  const [notes, setNotes] = useState<WorkNotes>(() => loadNotes(noteStorage(), workId));
  useDeviceChange(notesKey(workId), () => setNotes(loadNotes(noteStorage(), workId)));
  const [purposes, setPurposes] = useDeviceValue("purpose", workId, parseTextMap, {});
  const [thread] = useDeviceValue("thread", workId, parseThread, EMPTY_THREAD);
  const dues = useChapterDues(useLocalDocumentId());
  const targets = useChapterTargets(editor !== null);
  const [tab, setTab] = useState<Tab>("how");
  const [open, setOpen] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const [message, setMessage] = useState("");
  const [stuck, setStuck] = useState(false);
  const [StepCard, setStepCard] = useState<ComponentType<{ editor: NonNullable<typeof editor>; input: SmallStepInput }> | null>(null);
  const tabs = useRef<HTMLDivElement>(null);

  const chapter = help.chapters.find((c) => c.id === chapterId);
  if (!chapter || !editor || editor.isDestroyed) return null;

  // Always from the stored notes: the chapter sheet and another tab write the same record.
  const change = (apply: (n: WorkNotes) => WorkNotes): boolean => {
    const before = loadNotes(noteStorage(), workId);
    const next = apply(before);
    if (next === before) { setMessage(t.full); return false; }
    if (!saveNotes(noteStorage(), workId, next)) { setMessage(t.notSaved); return false; }
    setNotes(next);
    announceDeviceChange(notesKey(workId));
    return true;
  };
  const input = { chapters: help.chapters, thesis: thread.question, roles: notes.roles };
  const role = roleOf(help.chapters, chapterId, notes.roles);
  const whole = ownAndSub(help.chapters, chapterId);
  const goal = targets.get(chapterId);
  const covered = notes.covered[chapterId] ?? [];
  const tasks = notes.todos[chapterId] ?? [];
  const questions = notes.questions[chapterId] ?? [];
  const asked = role === "zakljucak" || role === "rasprava" ? askedInIntro(input) : null;
  const look = observationsOf(input, chapterId).items;
  const sources = help.sourceLabels[chapterId] ?? [];
  const due = dues.dues[chapterId] ?? "";
  const position = () => headingPosition(editor.state, chapterId);

  // A half-typed date reads as "", so an empty field gives the old deadline back; only "Ukloni rok" removes it.
  const typedDue = (field: HTMLInputElement) => { if (field.value === "") field.value = due; else void saveDue(field.value); };
  const saveDue = async (day: string) => {
    if (day === due) return;
    if (day !== "" && !validDueDay(day)) { setMessage(leftHr.chapter.dueInvalid); return; }
    const done = await dues.set(chapterId, day === "" ? null : day);
    const m = leftHr.chapter;
    setMessage(done === "saved" ? (day === "" ? m.dueCleared : m.dueSaved) : done === "conflict" ? m.dueConflict
      : done === "uncertain" ? m.dueUncertain : done === "signedOut" ? m.dueSignedOut : m.dueFailed);
  };
  const move = (direction: "up" | "down") => {
    const m = leftHr.chapter;
    setMessage(moveChapterInEditor(editor, direction, chapterId) ? m.moved : direction === "up" ? m.alreadyFirst : m.alreadyLast);
  };
  const addSub = () => {
    const pos = position();
    if (pos !== null) addSubheading(editor, pos, 2);
  };
  const ask = () => { if (!askAboutChapter(editor, position())) setMessage(leftHr.chapter.askMentorUntitled); };
  const onTabKey = (event: KeyboardEvent) => {
    const at = TABS.indexOf(tab);
    const to = { ArrowRight: at + 1, ArrowLeft: at - 1, Home: 0, End: -1 }[event.key];
    if (to === undefined) return;
    event.preventDefault();
    const next = TABS.at(to % TABS.length)!;
    setTab(next);
    tabs.current?.querySelector<HTMLButtonElement>(`[data-tab="${next}"]`)?.focus();
  };

  const stepInput = () => ({
    chapterId, words: whole.words, holes: chapter.text.match(REVIEW_MARK)?.length ?? 0,
    task: tasks.find((item) => !item.done)?.text, questions: coachPoints[role].filter((point) => !covered.includes(point.id)).map((point) => point.ask),
  });

  // V22: loaded only when the student asks, so it adds nothing to the start of the editor. Not `lazy`: without a network that would
  // take the whole editor down and stay broken until a reload; here the next click simply tries again.
  const toggleStep = () => {
    if (stuck) { setStuck(false); return; }
    void import("./SmallStepCard").then(
      (loaded) => { setStepCard(() => loaded.default); setStuck(true); setMessage(""); },
      () => setMessage(smallStepHr.failed),
    );
  };

  const how = <>
    {live && <button type="button" data-bare="" className={styles.link} aria-expanded={stuck} onClick={toggleStep}>{smallStepHr.open}</button>}
    {live && stuck && StepCard && <StepCard editor={editor} input={stepInput()} />}
    {asked && <p className={styles.asked} data-coach-asked=""><small>{t.asked}</small>{asked}</p>}
    <ul className={styles.points}>
      {coachPoints[role].map((point) => {
        const shown = open === point.id;
        return <li key={point.id} data-open={shown || undefined}>
          <input type="checkbox" className={styles.tick} aria-label={t.covered(point.title)} disabled={!live} checked={covered.includes(point.id)}
            onChange={(e) => change((n) => withCovered(n, chapterId, point.id, e.currentTarget.checked))} />
          <button type="button" data-bare="" className={styles.point} aria-expanded={shown} onClick={() => setOpen(shown ? null : point.id)}>{point.title}</button>
          {shown && <div className={styles.how}>
            <p>{point.how}</p>
            <p className={styles.question}>{point.ask}</p>
            {live && <button type="button" data-bare="" className={styles.link}
              onClick={() => { if (change((n) => withTodoAdded(n, chapterId, point.title, newId()))) setMessage(t.added); }}>{t.toTask}</button>}
          </div>}
        </li>;
      })}
    </ul>
    {look.length > 0 && <div className={styles.look} data-coach-look=""><b>{t.look}</b><ul>{look.map((item) => <li key={item}>{item}</li>)}</ul></div>}
    <Items list={questions} title={t.consultList} live={live} onRemove={(id) => change((n) => withQuestionRemoved(n, chapterId, id))} />
    {live && (asking
      ? <NewItem label={t.consultLabel} placeholder={t.consultPlaceholder} focus onAdd={(text) => {
        if (!change((n) => withQuestionAdded(n, chapterId, text, newId()))) return false;
        setMessage(t.consultAdded);
        return true;
      }} />
      : <button type="button" data-bare="" className={styles.link} onClick={() => setAsking(true)}>{t.consult}</button>)}
    <label className={styles.role}><span>{assistHr.roleLabel}</span>
      <select value={role} disabled={!live} onChange={(e) => { const next = e.currentTarget.value; if (isRole(next)) change((n) => withRole(n, chapterId, next)); }}>
        {ROLE_KEYS.map((key) => <option key={key} value={key}>{assistHr.roles[key]}</option>)}
      </select></label>
    <small className={styles.note}>{t.advice}</small>
  </>;

  const plan = <>
    <label className={styles.field}>{t.purpose}
      <textarea rows={2} maxLength={2000} readOnly={!live} placeholder={t.purposePlaceholder} value={purposes[chapterId] ?? ""}
        onChange={(e) => setPurposes(withText(purposes, chapterId, e.currentTarget.value))} /></label>
    <label className={styles.field}>{t.due}
      <input type="date" key={due} defaultValue={due} min={DUE_DAY_MIN} max={DUE_DAY_MAX} disabled={dues.state !== "ready" || dues.busy}
        onBlur={(e) => typedDue(e.currentTarget)}
        onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); typedDue(e.currentTarget); } }} /></label>
    {due !== "" && dues.state === "ready" && <button type="button" data-bare="" className={styles.link} disabled={dues.busy} onClick={() => void saveDue("")}>{leftHr.chapter.dueClear}</button>}
    <Items list={tasks} title={t.tasks} live={live} onDone={(id, done) => change((n) => withTodoDone(n, chapterId, id, done))}
      onRemove={(id) => change((n) => withTodoRemoved(n, chapterId, id))} />
    {live && <NewItem label={t.newTask} placeholder={t.newTaskPlaceholder} onAdd={(text) => change((n) => withTodoAdded(n, chapterId, text, newId()))} />}
  </>;

  const cited = <>
    {sources.length === 0 ? <p className={styles.note}>{live ? `${t.noSources} ${t.noSourcesNext}` : t.noSources}</p>
      : <><b className={styles.head}>{t.cited}</b><ul className={styles.sources}>{sources.map((label) => <li key={label}>{label}</li>)}</ul></>}
    <button type="button" data-bare="" className={styles.link} onClick={() => requestPanel("sources")}>{t.openSources}</button>
    <ParagraphNotes editor={editor} workId={workId} chapterId={chapterId} live={live} />
  </>;

  return (
    <div className={styles.coach} role="group" aria-label={t.label(chapter.title || leftHr.chapter.untitled)} data-chapter-coach={chapterId}>
      <div className={styles.inner}>
        <p className={styles.facts}>{t.facts(whole.words, goal?.min ?? goal?.max ?? null, whole.cites)}</p>
        <div ref={tabs} role="tablist" aria-label={t.tabsLabel} className={styles.tabs} onKeyDown={onTabKey}>
          {TABS.map((key) => <button key={key} type="button" data-bare="" role="tab" id={`${base}-${key}`} data-tab={key} aria-selected={tab === key} aria-controls={`${base}-body`}
            tabIndex={tab === key ? 0 : -1} onClick={() => setTab(key)}>{t.tabs[key]}</button>)}
        </div>
        <div key={tab} role="tabpanel" tabIndex={-1} id={`${base}-body`} aria-labelledby={`${base}-${tab}`} className={styles.body}>
          {tab === "how" ? how : tab === "plan" ? plan : cited}
        </div>
        {live && <div className={styles.actions}>
          <Action icon="ArrowUp" label={t.up} onClick={() => move("up")} />
          <Action icon="ArrowDown" label={t.down} onClick={() => move("down")} />
          <Action icon="Plus" label={t.sub} onClick={addSub} />
          <Action icon="MessageSquareText" label={t.ask} onClick={ask} />
        </div>}
        <p role="status" className={styles.status}>{message}</p>
      </div>
    </div>
  );
}

function Action({ icon, label, onClick }: { icon: GlyphName; label: string; onClick: () => void }) {
  return <button type="button" data-bare="" aria-label={label} title={label} onClick={onClick}><Icon name={icon} size={17} /></button>;
}

/** Tasks (with a tick) or consultation questions (without one). */
function Items({ list, title, live, onDone, onRemove }: {
  list: readonly Todo[]; title: string; live: boolean; onDone?: (id: string, done: boolean) => void; onRemove: (id: string) => void;
}): ReactNode {
  if (list.length === 0) return null;
  return <><b className={styles.head}>{title}</b><ul className={styles.items}>
    {list.map((item) => <li key={item.id}>
      {onDone ? <label><input type="checkbox" className={styles.tick} disabled={!live} checked={item.done} onChange={(e) => onDone(item.id, e.currentTarget.checked)} />
        <span data-done={item.done || undefined}>{item.text}</span></label> : <span>{item.text}</span>}
      {live && <button type="button" data-bare="" aria-label={t.remove(item.text)} title={t.remove(item.text)} onClick={(e) => {
        // The button goes with its row, so the focus stays on the open part.
        const panel = e.currentTarget.closest<HTMLElement>('[role="tabpanel"]');
        onRemove(item.id);
        panel?.focus();
      }}><Icon name="X" size={15} /></button>}
    </li>)}
  </ul></>;
}

function NewItem({ label, placeholder, focus, onAdd }: { label: string; placeholder: string; focus?: boolean; onAdd: (text: string) => boolean }) {
  return <input type="text" className={styles.add} aria-label={label} placeholder={placeholder} maxLength={160} autoFocus={focus}
    onKeyDown={(e) => {
      if (e.key !== "Enter" || e.nativeEvent.isComposing) return;
      e.preventDefault();
      if (e.currentTarget.value.trim() !== "" && onAdd(e.currentTarget.value)) e.currentTarget.value = "";
    }} />;
}
