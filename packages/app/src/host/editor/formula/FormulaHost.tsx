"use client";

// WEB-V21-STEM-FORMULA-UREDNIK: the formula in the student's editor. `useFormulaHost` draws the formula
// atoms (KaTeX), opens the dialog of WEB-V21-STEM-FORMULA-DIJALOG for "Formula…" and on a double click, and
// applies the result to the document through formula-commands. Document only: nothing is written to the
// server here beyond what the editor's own syncing already does.
import type { Editor } from "@tiptap/core";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";

import { readStudentProfileTools } from "../../../../../../src/client/profile-tools.ts";
import { setupOf } from "../rules/rules-model.ts";
import { DEFAULT_PROFILE_ID, profileById, type RuleProfile, type ToolKey } from "../rules/profiles.ts";
import { FormulaDialog, type FormulaDialogResult } from "./FormulaDialog.tsx";
import { insertFormula, updateFormula } from "./formula-commands.ts";
import {
  CHEM_EXAMPLE, chemAvailability, formulaAvailability, formulaViewPlugin, formulaViewKey, supportsFormulas,
  type FormulaAvailability, type FormulaTarget,
} from "./formula-view.ts";
import type { FormulaKind } from "./limits.ts";

/** The tools of the field the work is written for; the general academic profile (no tools) until the assignment names one. */
export function defaultFormulaTools(): readonly ToolKey[] {
  const profile = profileById(DEFAULT_PROFILE_ID);
  return profile ? setupOf(profile).tools : [];
}

/**
 * Tools of the work: the ones the assignment really allows (`real`, from student.assignment-profile-tools.get) when
 * they are known; otherwise those of the work's profile (the one the toolbar already gets for "Kostur rada"), and
 * the general profile, with none, when that is absent too.
 */
export function formulaToolsOf(profile: RuleProfile | null | undefined, real?: readonly ToolKey[] | null): readonly ToolKey[] {
  if (real) return real;
  return profile ? setupOf(profile).tools : defaultFormulaTools();
}

/**
 * The tools the assignment allows, read once from the server; null while loading or when they cannot be read
 * (then the profile's tools stay in force, see `formulaToolsOf`).
 */
export function useAssignmentTools(
  assignmentId: string | null | undefined, read: typeof readStudentProfileTools = readStudentProfileTools,
): readonly ToolKey[] | null {
  const [tools, setTools] = useState<readonly ToolKey[] | null>(null);
  useEffect(() => {
    if (!assignmentId) { setTools(null); return; }
    let live = true;
    void read(assignmentId).then((res) => { if (live) setTools(res.ok ? res.tools : null); }, () => { if (live) setTools(null); });
    return () => { live = false; };
  }, [assignmentId, read]);
  return tools;
}

type Session = { kind: FormulaKind; pos: number | null; tex: string };

export type FormulaHostApi = {
  availability: FormulaAvailability;
  /** Opens the dialog for a new formula; false when the menu item is off. */
  open: (kind: FormulaKind) => boolean;
  /** ED-128: "Kemijska formula", the field's `chem` tool. */
  chem: FormulaAvailability;
  /** Opens the inline formula dialog with \ce{H2SO4}; false when the item is off. */
  openChem: () => boolean;
  dialog: ReactNode;
};

export function useFormulaHost(
  editor: Editor | null, schemaVersion: number | undefined, tools: readonly ToolKey[] = defaultFormulaTools(),
): FormulaHostApi {
  const live = !!editor && !editor.isDestroyed;
  const availability: FormulaAvailability = live
    ? formulaAvailability(editor.schema, schemaVersion, tools, editor.isEditable)
    : { enabled: false, reason: "" };
  const chem: FormulaAvailability = live
    ? chemAvailability(editor.schema, schemaVersion, tools, editor.isEditable)
    : { enabled: false, reason: "" };
  const [session, setSession] = useState<Session | null>(null);
  const available = useRef(availability.enabled);
  available.current = availability.enabled;
  const chemOn = useRef(chem.enabled);
  chemOn.current = chem.enabled;
  const supported = live && supportsFormulas(editor.schema, schemaVersion);

  useEffect(() => {
    if (!editor || editor.isDestroyed || !supported) return;
    editor.registerPlugin(formulaViewPlugin(
      (target: FormulaTarget) => setSession({ kind: target.kind, pos: target.pos, tex: target.tex }),
      // A chemistry formula opens again in a field that has only the chem tool.
      () => available.current || chemOn.current,
    ));
    return () => { if (!editor.isDestroyed) editor.unregisterPlugin(formulaViewKey); };
  }, [editor, supported]);

  const open = useCallback((kind: FormulaKind) => {
    if (!available.current) return false;
    setSession({ kind, pos: null, tex: "" });
    return true;
  }, []);
  const openChem = useCallback(() => {
    if (!chemOn.current) return false;
    setSession({ kind: "inline", pos: null, tex: CHEM_EXAMPLE });
    return true;
  }, []);

  const confirm = (result: FormulaDialogResult): boolean => {
    if (!session) return false;
    const applied = session.pos === null
      ? insertFormula(editor, result.kind, result.tex)
      : updateFormula(editor, session.pos, result.kind, result.tex);
    if (applied) { setSession(null); editor?.commands.focus(); }
    return applied;
  };

  const dialog = session
    ? <FormulaDialog open kind={session.kind} initialTex={session.tex} canChoosePlace={session.pos === null} onConfirm={confirm}
        onClose={() => { setSession(null); editor?.commands.focus(); }} />
    : null;
  return { availability, open, chem, openChem, dialog };
}
