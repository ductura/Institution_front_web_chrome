"use client";

// WEB-V21-STEM-FORMULA-UREDNIK: the formula in the student's editor. `useFormulaHost` draws the formula
// atoms (KaTeX), opens the dialog of WEB-V21-STEM-FORMULA-DIJALOG for "Formula…" and on a double click, and
// applies the result to the document through formula-commands. Document only: nothing is written to the
// server here beyond what the editor's own syncing already does.
import { Dialog, useUiLocale } from "@ductura/ui";
import type { Editor } from "@tiptap/core";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { flushSync } from "react-dom";

import { readStudentProfileTools } from "../../../../../../src/client/profile-tools.ts";
import { setupOf } from "../rules/rules-model.ts";
import { DEFAULT_PROFILE_ID, profileById, type RuleProfile, type ToolKey } from "../rules/profiles.ts";
import type { FormulaDialogProps, FormulaDialogResult } from "./FormulaDialog.tsx";
import { formulaDialogEn } from "./messages.en.ts";
import { formulaDialogHr } from "./messages.hr.ts";
import { insertFormula, updateFormula } from "./formula-commands.ts";
import { offerFormula } from "../paste-images/formula-offer";
import { FormulaPopover } from "./FormulaPopover.tsx";
import {
  CHEM_EXAMPLE, chemAvailability, formulaAvailability, formulaAt, formulaViewPlugin, formulaViewKey, supportsFormulas,
  type FormulaAvailability, type FormulaTarget,
} from "./formula-view.ts";
import { checkFormulaLimit, type FormulaKind } from "./limits.ts";
import { drawable } from "./FormulaMath.tsx";
import { loadKatex, useKatex, useKatexWarmup } from "./katex.ts";
import { macrosOf, type Macros } from "./macros.ts";
import { renderTex } from "./render.ts";
import { countHoles } from "./templates.ts";

// Keep the small field immediate. Only the full window needs the gallery and shape editor.
// Cache successful loads, never a rejected promise: a failed chunk can be requested again.
type WindowModule = typeof import("./FormulaDialog.tsx");

function FormulaWindow({ loaded, onLoad, ...props }: FormulaDialogProps & {
  loaded: WindowModule | undefined;
  onLoad: (module: WindowModule) => void;
}) {
  const [attempt, setAttempt] = useState(0);
  const [failed, setFailed] = useState(false);
  const [refused, setRefused] = useState(false);
  const [draft, setDraft] = useState<string>();
  const input = useRef<HTMLTextAreaElement>(null);
  const english = useUiLocale() === "en";
  const t = english ? formulaDialogEn : formulaDialogHr;
  useEffect(() => {
    if (loaded) return;
    let active = true;
    // The window draws as it opens, so it waits for the drawing library too.
    void Promise.all([import("./FormulaDialog.tsx"), loadKatex()]).then(([module, drawn]) => {
      if (!active) return;
      // The full window replaces this one. Both must happen in one task: React otherwise opens the new
      // `<dialog>` a task later, and an Escape pressed in between reaches nothing.
      if (drawn) flushSync(() => onLoad(module));
      else setFailed(true);
    }, () => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [attempt, loaded, onLoad]);

  const drawing = useKatex();
  if (loaded) return <loaded.FormulaDialog {...props} initialTex={draft ?? props.initialTex ?? ""} />;
  // The renderer is fetched after the editor is in use (katex.ts), so TeX can be validated offline
  // even when the gallery chunk has never been cached.
  const tex = draft ?? props.initialTex ?? "";
  const limit = checkFormulaLimit(tex, props.kind);
  const holes = countHoles(tex);
  const valid = failed && limit.ok && !holes && renderTex(drawable(tex), props.kind === "block", undefined, props.macros).ok;
  const message = refused ? t.refused : limit.reason === "too-long" ? t.tooLong(limit.length, limit.max)
    : holes ? t.blanks(holes) : drawing === "failed" ? t.drawingFailed
    : limit.ok && !valid ? t.broken : "";
  return (
    <Dialog open sheet title={props.kind === "inline" ? t.inlineTitle : t.title} initialFocus={input}
      onClose={props.onClose} closeLabel={t.close}
      actions={failed && <>
        <button type="button" onClick={() => { setFailed(false); setAttempt((n) => n + 1); input.current?.focus(); }}>
          {english ? "Try again" : "Pokušaj ponovno"}
        </button>
        <button type="button" disabled={!valid} onClick={() => {
          if (valid && props.onConfirm({ kind: props.kind, tex: tex.trim() }) === false) setRefused(true);
        }}>{t.confirm}</button>
      </>}>
      <label>{t.field}<textarea ref={input} data-work-text="" spellCheck={false} value={tex}
        aria-invalid={failed && message ? true : undefined}
        onChange={(e) => { setRefused(false); setDraft(e.target.value); }} /></label>
      {failed && message && <p role="alert">{message}</p>}
      {failed
        ? <p role="alert">{english ? "The gallery is unavailable. You can still enter TeX." : "Galerija se nije učitala. Formulu i dalje možete unijeti zapisom TeX."}</p>
        : <p role="status">{english ? "Loading…" : "Učitavanje…"}</p>}
    </Dialog>
  );
}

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
/** A pasted picture is offered as a formula in its own block, as the picture stood. */
const PASTED_KIND: FormulaKind = "block";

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
  useKatexWarmup();
  const live = !!editor && !editor.isDestroyed;
  const availability: FormulaAvailability = live
    ? formulaAvailability(editor.schema, schemaVersion, editor.isEditable)
    : { enabled: false, reason: "" };
  const chem: FormulaAvailability = live
    ? chemAvailability(editor.schema, schemaVersion, tools, editor.isEditable)
    : { enabled: false, reason: "" };
  const [windowModule, setWindowModule] = useState<WindowModule>();
  const [session, setSession] = useState<Session | null>(null);
  // ED-POB-95: the formula whose small field is open; its place follows what is typed elsewhere in the meantime.
  const [quick, setQuick] = useState<(FormulaTarget & { readonly id: number }) | null>(null);
  const quickId = useRef(0);
  const quickPos = useRef(0);
  const available = useRef(availability.enabled);
  available.current = availability.enabled;
  const chemOn = useRef(chem.enabled);
  chemOn.current = chem.enabled;
  const supported = live && supportsFormulas(editor.schema, schemaVersion);

  useEffect(() => {
    if (!editor || editor.isDestroyed || !supported) return;
    editor.registerPlugin(formulaViewPlugin(
      (target: FormulaTarget) => { setQuick(null); setSession({ kind: target.kind, pos: target.pos, tex: target.tex }); },
      // A chemistry formula opens again in a field that has only the chem tool.
      () => available.current || chemOn.current,
      (target: FormulaTarget) => { quickPos.current = target.pos; setQuick({ ...target, id: ++quickId.current }); },
    ));
    const follow = ({ transaction }: { transaction: { mapping: { map: (pos: number) => number } } }) => {
      quickPos.current = transaction.mapping.map(quickPos.current);
    };
    editor.on("transaction", follow);
    return () => { editor.off("transaction", follow); if (!editor.isDestroyed) editor.unregisterPlugin(formulaViewKey); };
  }, [editor, supported]);

  const open = useCallback((kind: FormulaKind) => {
    if (!available.current) return false;
    setSession({ kind, pos: null, tex: "" });
    return true;
  }, []);
  // TEH-8: the offer under a pasted picture opens this window.
  useEffect(() => (availability.enabled ? offerFormula(() => open(PASTED_KIND)) : undefined), [availability.enabled, open]);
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

  // ED-POB-44: the work's own macros; only a document that has the attribute (v5) can keep them.
  const macros = live ? macrosOf(editor.state.doc.attrs) : undefined;
  const [, setSaved] = useState(0);
  const saveMacros = live && editor.isEditable && editor.schema.topNodeType.spec.attrs?.formulaMacros
    ? (next: Macros) => {
        if (editor.isDestroyed || !editor.isEditable) return false;
        editor.view.dispatch(editor.state.tr.setDocAttribute("formulaMacros", next.length > 0 ? next : null));
        setSaved((n) => n + 1);
        return true;
      }
    : undefined;

  const closeQuick = () => { setQuick(null); editor?.commands.focus(); };
  // The formula may be gone or changed by someone else since the field opened; then nothing is written over it.
  const unchanged = () => !!quick && !!editor && !editor.isDestroyed && formulaAt(editor.state.doc, quickPos.current)?.tex === quick.tex;
  const field = quick && editor && !editor.isDestroyed
    ? <FormulaPopover key={quick.id} kind={quick.kind} initialTex={quick.tex}
        anchor={() => {
          const node = editor.isDestroyed ? null : editor.view.nodeDOM(quickPos.current);
          return node instanceof HTMLElement ? node.getBoundingClientRect() : null;
        }}
        onApply={(tex) => {
          const applied = unchanged() && updateFormula(editor, quickPos.current, quick.kind, tex);
          if (applied) closeQuick();
          return applied;
        }}
        onWindow={(tex) => { if (unchanged()) setSession({ kind: quick.kind, pos: quickPos.current, tex }); setQuick(null); }}
        onClose={closeQuick} {...(macros ? { macros } : {})} />
    : null;
  const dialog = <>
    {field}
    {session
      ? <FormulaWindow loaded={windowModule} onLoad={setWindowModule}
          open kind={session.kind} initialTex={session.tex} canChoosePlace={session.pos === null} onConfirm={confirm} onMacros={saveMacros} {...(macros ? { macros } : {})}
          onClose={() => { setSession(null); editor?.commands.focus(); }} />
      : null}
  </>;
  return { availability, open, chem, openChem, dialog };
}
