// ED-OGL-3a: the doors for the sample palette entries Rad (Novi rad, Moji radovi, Podaci o radu, Proba predaje,
// Što vidi mentor?), Pisanje (Stil i poravnanje, Redoslijed poglavlja, Označi mjesto) and Pogled (Pisanje, Promijeni
// ulogu). palette.ts merges them in `sampleActions`; an entry with no door there stays listed disabled with its reason.
import type { Editor } from "@tiptap/react";

import { leaveFor } from "../../../client/api";
import { requestRevisionAction } from "../review/revision-action";
import { requestSelectionAction } from "../../../../packages/app/src/host/editor/selection-bubble/selection-action-event";
import { requestSampleA, sampleAOffered } from "./sample-a-request";
import { dialogOffered, requestDialog } from "./dialog-request";
import { sampleAHr as text } from "./sample-a.messages.hr";

export type SampleDoor = { run?: () => void; hint?: string; disabled?: boolean };

const link = (suffix: string): HTMLAnchorElement | null =>
  typeof document === "undefined" ? null : document.querySelector<HTMLAnchorElement>(`a[href$="${suffix}"]`);

/** The part of the address in front of `/student/`, so a path of the student's space keeps the app's base. */
export function appBaseOf(pathname: string): string {
  const at = pathname.indexOf("/student/");
  return at < 0 ? "" : pathname.slice(0, at);
}

/** Goes to a page of the student's space: the page's own link when it has one (no reload), else the address. */
export function goToStudentPage(path: string, suffix: string = path): void {
  const own = link(suffix);
  if (own) { own.click(); return; }
  leaveFor(`${appBaseOf(window.location.pathname)}${path}`);
}

/** "Označi mjesto": the selected text, or the whole paragraph the cursor stands in, goes to the stash (Isječci). */
export function bookmarkPlace(editor: Editor): boolean {
  if (editor.isDestroyed || !editor.isEditable) return false;
  const { selection } = editor.state;
  if (selection.empty) {
    const { $from } = selection;
    if ($from.parent.textContent.trim() === "") return false;
    editor.chain().focus().setTextSelection({ from: $from.start(), to: $from.end() }).run();
  }
  return requestSelectionAction("stash");
}

/** A button of the header's "Način rada" switch (Pisanje, Čitanje, Provjera), or null when the shell has none. */
export function modeButton(name: string): HTMLButtonElement | null {
  if (typeof document === "undefined") return null;
  const nav = document.querySelector('nav[aria-label="Način rada"]');
  if (!nav) return null;
  return [...nav.querySelectorAll<HTMLButtonElement>("button")].find((b) => b.textContent?.trim() === name) ?? null;
}

export function sampleDoorsA(editor: Editor, later: (fn?: () => void) => (() => void) | undefined): Record<string, SampleDoor> {
  const editable = editor.isEditable;
  const dialog = (name: Parameters<typeof requestSampleA>[0]): SampleDoor =>
    sampleAOffered() ? { run: later(() => { requestSampleA(name); }) } : { hint: text.hint.noHost, disabled: true };
  const teacher = link("/kako-vidi-nastavnik");
  return {
    newWork: { run: later(() => { goToStudentPage("/student/moji-zadaci"); }) },
    works: { run: later(() => { goToStudentPage("/student/moji-radovi"); }) },
    facts: dialog("facts"),
    visibility: dialog("visibility"),
    rehearsal: { run: later(() => { requestRevisionAction("rehearsal"); }) },
    style: { ...dialog("style"), disabled: !sampleAOffered() || !editable },
    order: { ...dialog("order"), disabled: !sampleAOffered() || !editable },
    bookmark: { run: later(() => { bookmarkPlace(editor); }), hint: text.hint.cursor, disabled: !editable },
    "mode:write": { run: later(() => { modeButton("Pisanje")?.click(); if (!editor.isDestroyed) editor.commands.focus(); }) },
    // Creating a copy and changing the title or profile after the start need a server write that does not exist yet.
    duplicate: { hint: text.hint.needsServer, disabled: true },
    editWork: { hint: text.hint.needsServer, disabled: true },
    // The shell's reading view and the panel layout belong to the steps ED-OGL-1 (ljuska) and ED-OGL-7 (alati).
    "mode:read": modeButton("Čitanje") ? { run: later(() => { modeButton("Čitanje")?.click(); }) } : { hint: text.hint.modeRead, disabled: true },
    // "Prilagodi panele" (ed/ogl-alati PanelsDialog) is opened from the reading dialog, which has no id of its own: go there.
    panels: dialogOffered("reading") ? { run: later(() => { requestDialog("reading"); }), hint: text.hint.panels } : { hint: text.hint.panels, disabled: true },
    role: teacher ? { run: later(() => { teacher.click(); }) } : { hint: text.hint.noLink, disabled: true },
  };
}
