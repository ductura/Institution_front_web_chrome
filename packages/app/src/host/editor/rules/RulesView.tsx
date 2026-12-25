"use client";

// The first view of "Zahtjevi rada": the faculty and the student's choice (`head`), formatting rows, scope and sources,
// the check of the live text and what to do before submitting. Everything comes from the server; while a read is on its
// way the window says so, and a read that failed is named, with a button to ask again.
import type { ReactNode } from "react";

import { requestDialog, useDialogOffered } from "../../../../../../src/components/editor/commands/dialog-request.ts";
import { requestOglView } from "../../../../../../src/components/editor/commands/ogl-view-request.ts";
import { OglButton, OglFoot } from "../../../../../../src/components/editor/ogl-modal/OglModal";
import type { RulesRead } from "../format-check/format-rules-port";
import { OglGlyph } from "../ogl-naredbe-b/OglRow";
import type { RealRules } from "../rules-real/assignment-rules-read";
import { facultyViewOf, formatLinesOf, type FacultyView } from "./faculty-rules-model";
import { fill, rulesHr as t } from "./messages.hr";
import type { ToolKey } from "./profiles";
import { RequirementsCheck } from "./requirements-check/RequirementsCheck";
import { valueText } from "./rule-values";
import { More, Muted, Rows, ValueRow } from "./RuleRows";
import styles from "./Rules.module.css";
import { toolsText } from "./rules-model";
import type { WorkRulesRead } from "./work-rules/port";

export function RulesView({ head, work, real, format, tools, onAgain, onLeave }: {
  /** The faculty, why its rules hold and the choice, with the notice that the rules did not come; null until the server names them. */
  head: ((notice: ReactNode, recorded: string | null) => ReactNode) | null; work: WorkRulesRead | null; real: RealRules | null; format: RulesRead | null; tools: readonly ToolKey[] | null;
  onAgain: () => void; onLeave: () => void;
}) {
  const outline = useDialogOffered("oglViews"), page = useDialogOffered("pageFormat");
  if (work === null || format === null) return <p data-rules="loading" role="status">{t.facultyRules.loading}</p>;
  const facultyView = facultyViewOf(format);
  // Rules that hold without their values are as unavailable as an answer that did not come; general rules have no package.
  const inForce = work.kind === "ready" ? work.rules.inForce : null;
  // A submitted work has the rules its submission recorded, whatever holds today; one that recorded none waits for none.
  const submitted = work.kind === "ready" ? work.rules.submitted : null;
  const named = submitted ? submitted.source !== null && submitted.source !== "none" : inForce !== null && inForce.profileId !== null;
  const missing = format.kind !== "ready" || !inForce || (named && facultyView?.kind !== "ready");
  // Values without the rules they belong to are not shown as the rules of this work.
  const ready = !missing && facultyView?.kind === "ready" ? facultyView : null;
  const notice = missing ? (
    <div className={styles.notice} data-rules-unavailable="">
      <p role="alert">{t.facultyRules.unavailable}</p>
      <OglButton kind="soft" onClick={onAgain}>{t.facultyRules.again}</OglButton>
    </div>
  ) : null;
  return (
    <div data-rules="ready">
      {head ? head(notice, ready?.profileId ?? null) : notice}
      {ready ? <FacultyRulesSection view={ready} /> : null}
      {real || format.kind === "ready" ? <ScopeSection real={real} format={format} tools={tools} onlyKnown={missing} /> : null}
      {ready ? <RequirementsCheck format={format} /> : null}
      <section aria-label={t.before.title}>
        <h3>{t.before.title}</h3>
        <Muted>{t.before.note}</Muted>
        <Rows>{t.before.items.map((i) => <ValueRow key={i.t} label={i.t} small={i.d} />)}</Rows>
      </section>
      {ready ? <More summary={t.lines.sources}><Muted>{fill(t.facultyRules.package, { profile: ready.profileId, version: ready.packageVersion })}</Muted></More> : null}
      {outline || page ? (
        <OglFoot>
          {outline ? <OglButton kind="soft" onClick={() => { onLeave(); requestOglView("outline"); }}><OglGlyph name="ListTree" />{t.lines.structure}</OglButton> : null}
          {page ? <OglButton kind="primary" icon="FileText" onClick={() => { onLeave(); requestDialog("pageFormat"); }}>{t.lines.pageFormat}</OglButton> : null}
        </OglFoot>
      ) : null}
    </div>
  );
}

function ScopeSection({ real, format, tools, onlyKnown }: {
  real: RealRules | null; format: RulesRead | null; tools: readonly ToolKey[] | null;
  /** While the rules are not available, a field no read gave is left out: the window has said so once. */
  onlyKnown: boolean;
}) {
  const l = t.lines;
  const rules = format?.kind === "ready" ? format.rules : null;
  const range = real?.wordRange ?? (rules && (rules.wordMin !== null || rules.wordMax !== null) ? { min: rules.wordMin, max: rules.wordMax } : null);
  // A field no read gave is "nedostupno"; a field that was read and holds nothing is "nije zadano".
  const missing = rules ? l.notSet : l.unavailable;
  const rows = [
    { label: l.words, value: range ? valueText(range, "word-count") : missing },
    { label: l.references, value: rules?.minSources ? valueText(rules.minSources, "reference-count") : missing },
    { label: l.parts, value: rules && rules.requiredSections.length > 0 ? rules.requiredSections.join(", ") : missing },
    { label: l.checks, value: real && real.enabledChecks !== null ? String(real.enabledChecks) : l.unavailable },
    { label: l.tools, value: tools ? toolsText(tools) : l.unavailable },
  ].filter((row) => !onlyKnown || row.value !== l.unavailable);
  if (rows.length === 0) return null;
  return (
    <section aria-label={l.scope} data-real-rules="">
      <h3>{l.scope}</h3>
      <Rows>{rows.map((row) => <ValueRow key={row.label} {...row} />)}</Rows>
    </section>
  );
}

function FacultyRulesSection({ view }: { view: Extract<FacultyView, { kind: "ready" }> }) {
  const f = t.facultyRules;
  const { lines, verified, recommended } = formatLinesOf(view);
  const small = { verified: t.lines.confirmed, unverified: t.lines.checkIt, none: "" };
  const own = (r: (typeof verified)[number]) => (
    <ValueRow key={r.ruleId} label={r.label} small={f.tag[r.status]} value={valueText(r.value, r.ruleId)} data-rule-status={r.status} />
  );
  return (
    <section aria-label={f.title} data-faculty-rules="ready">
      <h3>{t.lines.format}</h3>
      <Rows>
        {lines.map((line) => (
          <ValueRow key={line.check} label={line.label} small={small[line.status]} value={line.value ?? t.lines.notSet}
            data-rule-line={line.check} data-rule-status={line.status} />
        ))}
      </Rows>
      {view.verified.length === 0 && view.recommended.length === 0 ? <Muted>{f.none}</Muted> : null}
      {verified.length > 0 ? <More summary={fill(f.verified, { n: verified.length })}><Rows>{verified.map(own)}</Rows></More> : null}
      {recommended.length > 0 ? (
        <section aria-label={fill(f.recommended, { n: recommended.length })} data-recommended="">
          <h3>{fill(f.recommended, { n: recommended.length })}</h3>
          <Muted>{f.recommendedNote}</Muted>
          <Rows>{recommended.map(own)}</Rows>
        </section>
      ) : null}
    </section>
  );
}
