"use client";

// Daniel 18. 12. (the sample's show(): every "more" opens one window in the sample's style): what the Comments card used to
// spread in the panel (the state of the work, "Riješi redom", "Više", "Uz tekst", the scope and the filters) is one window
// opened by the Mentor tab's "⋯". Its parts are the sample's select(), checkbox(), entry(), infoBox() and note().
import { Dialog } from "@ductura/ui";
import { useId } from "react";

import { requestPanelSettings } from "@/components/editor/layout-prefs/panel-settings-request";
import { OglEntry, OglInfoBox, OglNote, OglScope, oglStyles as o } from "@/components/editor/ogl-dialog/parts";

import { commentsHr as t } from "./messages.hr";
import { KINDS, type Kind, type TurnFilter } from "./model";

type Option<T extends string> = { value: T; label: string };

function Choice<T extends string>({ legend, options, chosen, onPick, hint, hintMark }: {
  legend: string; options: readonly Option<T>[]; chosen: T; onPick: (value: T) => void; hint?: string; hintMark?: boolean;
}) {
  const id = useId();
  return (
    <label className={o.field}>
      <span id={`${id}-l`}>{legend}</span>
      <select aria-labelledby={`${id}-l`} aria-describedby={hint ? `${id}-h` : undefined} value={chosen}
        onChange={(event) => { const next = options.find((x) => x.value === event.currentTarget.value); if (next) onPick(next.value); }}>
        {options.map((x) => <option key={x.value} value={x.value}>{x.label}</option>)}
      </select>
      {hint && <small id={`${id}-h`} data-more-where={hintMark ? "" : undefined}>{hint}</small>}
    </label>
  );
}

export type MoreWindowProps = {
  open: boolean; onClose: () => void;
  role: "student" | "teacher" | "collaborator"; submitted: boolean;
  workLine: string; stale: boolean;
  /** Absent, the card has no "Ovo poglavlje / Cijeli rad" (a view without the text). */
  scope?: { wholeWork: boolean; where: string; onWhole: (whole: boolean) => void };
  filters?: {
    requiredOpen: number | null;
    turn: TurnFilter; onTurn: (turn: TurnFilter) => void; kind: Kind | null; onKind: (kind: Kind | null) => void;
    mine: number; other: number; fresh: number; unanswered: number; resolved: number; sinceSubmission?: number | null; mentorWord: "mentora" | "studenta";
  };
  alongside: { on: boolean; available: boolean; onChange: (on: boolean) => void };
  walk: number; onWalk: () => void;
  onNew?: () => void; onGeneral?: () => void; onRefresh: () => void; onRounds: () => void; onPrint: () => void;
  onChanges?: () => void; onTemplates?: () => void;
};

export function MoreWindow(p: MoreWindowProps) {
  const w = t.moreWindow;
  // One window at a time (the sample's #modal): an entry closes this window before it opens its own.
  const then = (go: () => void) => () => { p.onClose(); go(); };
  const turnOptions: Option<string>[] = p.filters ? [
    { value: "", label: w.all },
    { value: "mine", label: t.filters.mine(p.filters.mine) },
    { value: "other", label: t.filters.waitingFor(p.filters.mentorWord, p.filters.other) },
    { value: "unanswered", label: t.filters.unanswered(p.filters.unanswered) },
    { value: "resolved", label: t.filters.resolved(p.filters.resolved) },
    ...(p.filters.fresh > 0 || p.filters.turn === "new" ? [{ value: "new", label: t.filters.fresh(p.filters.fresh) }] : []),
    ...(p.filters.sinceSubmission == null ? [] : [{ value: "submission", label: t.filters.sinceSubmission(p.filters.sinceSubmission) }]),
  ] : [];
  const kindOptions: Option<string>[] = [{ value: "", label: w.all }, ...KINDS.map((k) => ({ value: k, label: t.kinds[k] }))];
  return (
    <Dialog open={p.open} sheet title={w.title} onClose={p.onClose}>
      <OglScope />
      <OglInfoBox title={p.workLine}>{p.stale ? t.stale : null}</OglInfoBox>
      {p.scope && (
        <Choice legend={t.scope} chosen={p.scope.wholeWork ? "work" : "chapter"}
          options={[{ value: "chapter", label: t.scopeChapter }, { value: "work", label: t.scopeWork }] as const}
          onPick={(v) => p.scope!.onWhole(v === "work")} hint={p.scope.wholeWork ? undefined : p.scope.where} hintMark />
      )}
      {p.filters && (
        <div className={o.grid2}>
          <Choice legend={w.turn} options={turnOptions} chosen={p.filters.turn ?? ""}
            onPick={(v) => p.filters!.onTurn(v === "" ? null : (v as Exclude<TurnFilter, null>))} />
          <Choice legend={w.kind} options={kindOptions} chosen={p.filters.kind ?? ""}
            hint={p.filters.requiredOpen === null ? undefined : t.filters.requiredOpen(p.filters.requiredOpen)}
            onPick={(v) => p.filters!.onKind(v === "" ? null : (v as Kind))} />
        </div>
      )}
      <label className={o.check}>
        <input type="checkbox" checked={p.alongside.on} disabled={!p.alongside.available}
          onChange={(event) => p.alongside.onChange(event.currentTarget.checked)} />
        <span>{t.alongside}<small>{p.alongside.available ? t.alongsideHint : t.alongsideOff}</small></span>
      </label>
      <h3 className={o.group}>{w.actions}</h3>
      {p.walk > 0 && <OglEntry icon="ListChecks" title={t.walk.start(p.walk)} onClick={then(p.onWalk)} />}
      {!p.submitted && p.onNew && <OglEntry icon="PenLine" title={t.newTitle} onClick={then(p.onNew)} />}
      {!p.submitted && p.onGeneral && <OglEntry icon="FileText" title={t.generalTitle} small={t.generalHint} onClick={then(p.onGeneral)} />}
      <OglEntry icon="CloudCheck" title={t.refresh} onClick={then(p.onRefresh)} />
      <OglEntry icon="History" title={t.rounds} small={t.roundsNote} onClick={then(p.onRounds)} />
      <OglEntry icon="Printer" title={t.print} onClick={then(p.onPrint)} />
      {p.role === "student" && p.onChanges && <OglEntry icon="GitCompare" title={t.myChangesMenu} onClick={then(p.onChanges)} />}
      {p.role === "teacher" && p.onTemplates && <OglEntry icon="Copy" title={t.templatesTitle} onClick={then(p.onTemplates)} />}
      {/* ED-CIJELI D51: "Dnevnik" of the rework has no route yet, so it is shown disabled with the reason. */}
      {p.role === "student" && <OglEntry icon="FileClock" title={t.journal} small={t.journalWaiting} disabled />}
      <OglEntry icon="SlidersHorizontal" title={w.panel} small={w.panelHint} onClick={then(() => { requestPanelSettings("right"); })} />
      <OglNote>{t.noteScope}</OglNote>
    </Dialog>
  );
}
