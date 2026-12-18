"use client";

// WEB-2135 (paritet E): "Zahtjevi rada" with the faculty profile, and the "Fakultet i profil" dialog.
// The profile comes from sign-in and the assignment in the real app; until the server gives it, invented
// profiles are shown and the Lekta package is "nedostupno" (Q-11). A collaborator only reads.
import { useEffect, useMemo, useState } from "react";
import { Button, Checkbox, Details, Dialog, SearchField, Tag } from "@ductura/ui";

import { useDialogRequest } from "../../../../../../src/components/editor/commands/dialog-request.ts";
import { fill, rulesHr as t } from "./messages.hr";
import { readRealRules, type RealRules } from "../rules-real/assignment-rules-read";
import { readFormatRules, type RulesRead } from "../format-check/format-rules-port";
import { RequirementsCheck } from "../requirements-check/RequirementsCheck";
import { facultyViewOf, valueText, type FacultyView } from "./faculty-rules-model";
import { setActiveProfile } from "../areas/skeleton/active-profile";
import { readStudentProfileTools } from "../../../../../../src/client/profile-tools.ts";
import { AREA_ORDER, DEFAULT_PROFILE_ID, UNITS, profileById, profilesOf, unitById, type RuleProfile, type ToolKey } from "./profiles";
import {
  GROUP_ORDER, cardLine, itemsOf, kindText, scopeText, setupOf, tableRow, toggleTick, toolsText, unitsByArea,
  type RuleItem, type Ticks, type WorkStats,
} from "./rules-model";

export type RulesRole = "student" | "teacher" | "collaborator";
type View = "rules" | "faculty" | "table";

export const TOAST_MS = 3200;

type Props = {
  role?: RulesRole;
  /** Submitted or read-only works cannot be changed. */
  readOnly?: boolean;
  stats?: WorkStats | null;
  /** Profile named by the assignment; the general academic work when absent. */
  profileId?: string | null;
  /** ED-CIJELI: when given, the dialog reads the assignment's real word range and Lekta profile id. */
  assignmentId?: string | null;
  /** Test seam for the real-rules read. */
  readReal?: typeof readRealRules;
  /** Test seam for the faculty rules (extended format-rules route). */
  readFormat?: typeof readFormatRules;
  /** Test seam for the read of the assignment's tools. */
  readTools?: typeof readStudentProfileTools;
};

export function RulesHost({ role = "student", readOnly = false, stats = null, profileId = null, assignmentId = null, readReal = readRealRules, readFormat = readFormatRules, readTools = readStudentProfileTools }: Props) {
  const [real, setReal] = useState<RealRules | null>(null);
  const [format, setFormat] = useState<RulesRead | null>(null);
  const [realTools, setRealTools] = useState<readonly ToolKey[] | null>(null);
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<View>("rules");
  const [chosen, setChosen] = useState<string>(profileById(profileId)?.id ?? DEFAULT_PROFILE_ID);
  const [ticks, setTicks] = useState<Ticks>({});
  const [unitId, setUnitId] = useState<string>(profileById(chosen)?.unitId ?? "");
  const [query, setQuery] = useState("");
  const [toast, setToast] = useState("");
  const locked = readOnly || role === "collaborator";
  const profile = profileById(chosen);
  const items = useMemo(() => (profile ? itemsOf(profile, stats) : []), [profile, stats]);

  // WEB-DIZ-B-V21: the toolbar (formula, code, "Kostur rada") follows the profile chosen here.
  useEffect(() => {
    if (role !== "student") return;
    setActiveProfile(chosen);
    return () => setActiveProfile(null);
  }, [chosen, role]);

  useEffect(() => {
    if (!open || !assignmentId) return;
    let live = true;
    void readReal(assignmentId).then((rules) => { if (live) setReal(rules); });
    return () => { live = false; };
  }, [open, assignmentId, readReal]);

  useEffect(() => {
    if (!open || !assignmentId) return;
    let live = true;
    void readFormat(assignmentId).then((read) => { if (live) setFormat(read); });
    return () => { live = false; };
  }, [open, assignmentId, readFormat]);

  useEffect(() => {
    if (!open || !assignmentId || role !== "student") return;
    let live = true;
    void readTools(assignmentId).then((res) => { if (live) setRealTools(res.ok ? res.tools : null); }, () => { if (live) setRealTools(null); });
    return () => { live = false; };
  }, [open, assignmentId, role, readTools]);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(""), TOAST_MS);
    return () => clearTimeout(timer);
  }, [toast]);

  const ticked = ticks[chosen] ?? {};
  const close = () => { setOpen(false); setView("rules"); };
  const pick = (next: RuleProfile) => {
    setChosen(next.id);
    setToast(fill(t.faculty.changed, { label: next.label }));
  };

  // ED-60: opened from the view menu (dialog-request), as in the prototype; nothing is drawn under the shell.
  useDialogRequest("rules", () => setOpen(true));

  return (
    <>
      <Dialog
        open={open}
        title={view === "rules" ? t.card.title : view === "faculty" ? t.faculty.title : t.faculty.tableTitle}
        onClose={close}
        actions={<Button tone="quiet" onClick={close}>{view === "rules" ? t.faculty.close : t.faculty.done}</Button>}
      >
        {view === "rules" && profile ? (
          <RulesList real={real} format={format} asked={!!assignmentId} realTools={realTools} profile={profile} items={items} ticked={ticked} locked={locked} role={role} readOnly={readOnly}
            onTick={(key) => setTicks((current) => toggleTick(current, chosen, key))}
            onChange={() => { setUnitId(profile.unitId); setView("faculty"); }} />
        ) : null}
        {view === "faculty" ? (
          <FacultyPicker chosen={chosen} unitId={unitId} query={query} locked={locked} role={role} readOnly={readOnly}
            onQuery={setQuery} onUnit={setUnitId} onPick={pick} onTable={() => setView("table")} />
        ) : null}
        {view === "table" ? (
          <UnitTable onGo={(id) => { setUnitId(id); setView("faculty"); }} onBack={() => setView("faculty")} />
        ) : null}
        <p role="status">{toast}</p>
      </Dialog>
    </>
  );
}

function RulesList({ real, format, asked, realTools, profile, items, ticked, locked, role, readOnly, onTick, onChange }: {
  real: RealRules | null; format: RulesRead | null; asked: boolean; realTools: readonly ToolKey[] | null; profile: RuleProfile; items: readonly RuleItem[]; ticked: Readonly<Record<string, boolean>>;
  locked: boolean; role: RulesRole; readOnly: boolean; onTick: (key: string) => void; onChange: () => void;
}) {
  const facultyView = facultyViewOf(format);
  const done = items.filter((i) => i.state === "ok" || (i.state === "tick" && ticked[i.key]));
  const rest = items.filter((i) => !done.includes(i));
  return (
    <div data-rules="">
      <p>
        <Tag tone={profile.status === "verified" ? "accent" : "neutral"}>{t.list.status[profile.status]}</Tag>{" "}
        {profile.verifiedAt ? fill(t.list.verifiedOn, { date: profile.verifiedAt }) : null}
      </p>
      <p><strong>{profile.label}</strong>, {kindText(profile)}</p>
      <p>{cardLine(items, ticked)}</p>
      <p data-lekta="">
        {t.lekta.title}: {real?.lektaProfileId ? `${t.lekta.assigned} ${real.lektaProfileId}` : real ? t.lekta.none : t.lekta.unavailable}.
        {" "}{real ? (facultyView?.kind === "ready" ? t.real.profileNoteGiven : t.real.profileNote) : t.lekta.note}
      </p>
      {asked ? <FacultyRulesSection view={facultyView} /> : null}
      {/* WEB-LEKTA-JEZGRA: Lekta's check of the text against these rules, in the browser. */}
      <RequirementsCheck format={format} />
      {real ? (
        <section aria-label={t.real.title} data-real-rules="">
          <h3>{t.real.title}</h3>
          <p>{real.wordRange ? t.real.words(real.wordRange.min, real.wordRange.max) : t.real.wordsNone}</p>
          <p>{real.enabledChecks === null ? t.real.checksNone : t.real.checks(real.enabledChecks)}</p>
          <p>{realTools ? `${t.real.tools}: ${toolsText(realTools)}.` : t.real.toolsNone}</p>
        </section>
      ) : null}
      {role === "collaborator" ? <p>{t.role.collaborator}</p> : readOnly ? <p>{t.list.readOnly}</p> : null}
      {GROUP_ORDER.map((group) => {
        const shown = rest.filter((i) => i.group === group);
        if (shown.length === 0) return null;
        const g = t.list.groups[group];
        return (
          <section key={group} aria-label={g.title}>
            <h3>{g.title}</h3>
            {g.note ? <p>{g.note}</p> : null}
            <ul>{shown.map((i) => <RuleRow key={i.key} item={i} ticked={!!ticked[i.key]} locked={locked} onTick={onTick} />)}</ul>
          </section>
        );
      })}
      {done.length > 0 ? (
        <Details summary={fill(t.list.doneGroup, { n: done.length })}>
          <ul>{done.map((i) => <RuleRow key={i.key} item={i} ticked={!!ticked[i.key]} locked={locked} onTick={onTick} />)}</ul>
        </Details>
      ) : null}
      {profile.sources.length > 0 ? (
        <Details summary={fill(t.list.sources, { n: profile.sources.length })}>
          <ul>{profile.sources.map((s) => <li key={s.u}><a href={s.u} target="_blank" rel="noreferrer noopener">{s.t}</a></li>)}</ul>
          <p>{t.list.sourcesNote}</p>
        </Details>
      ) : null}
      <Button tone="quiet" disabled={locked} onClick={onChange}>{t.list.change}</Button>
    </div>
  );
}

function FacultyRulesSection({ view }: { view: FacultyView | null }) {
  const f = t.facultyRules;
  if (view === null) return <p data-faculty-rules="loading" role="status">{f.loading}</p>;
  if (view.kind === "unavailable") return <p data-faculty-rules="unavailable">{f.title}: {f.unavailable} {f.unavailableNote}</p>;
  const line = (label: string, value: string | null) => <li>{label}: {value ?? f.notSet}</li>;
  return (
    <section aria-label={f.title} data-faculty-rules="ready">
      <h3>{f.title}</h3>
      <p>{fill(f.package, { profile: view.profileId, version: view.packageVersion })}</p>
      <h4>{f.format}</h4>
      <ul>
        {line(f.font, view.font)}
        {line(f.size, view.size === null ? null : fill(f.sizeValue, { n: view.size }))}
        {line(f.spacing, view.spacing === null ? null : String(view.spacing))}
        {line(f.citation, view.citationStyle)}
      </ul>
      {view.verified.length === 0 && view.recommended.length === 0 ? <p>{f.none}</p> : null}
      {view.verified.length > 0 ? (
        <Details summary={fill(f.verified, { n: view.verified.length })} open>
          <ul>{view.verified.map((r) => <FacultyRuleRow key={r.ruleId} rule={r} />)}</ul>
        </Details>
      ) : null}
      {view.recommended.length > 0 ? (
        <section aria-label={fill(f.recommended, { n: view.recommended.length })} data-recommended="">
          <h4>{fill(f.recommended, { n: view.recommended.length })}</h4>
          <p>{f.recommendedNote}</p>
          <ul>{view.recommended.map((r) => <FacultyRuleRow key={r.ruleId} rule={r} />)}</ul>
        </section>
      ) : null}
    </section>
  );
}

function FacultyRuleRow({ rule }: { rule: { ruleId: string; label: string; value: unknown; status: "verified" | "unverified" } }) {
  const value = valueText(rule.value);
  return (
    <li data-rule-status={rule.status}>
      <Tag tone={rule.status === "verified" ? "accent" : "neutral"}>{t.facultyRules.tag[rule.status]}</Tag>{" "}
      <span>{rule.label}</span>{value ? <span>: {value}</span> : null}
    </li>
  );
}

function RuleRow({ item, ticked, locked, onTick }: { item: RuleItem; ticked: boolean; locked: boolean; onTick: (key: string) => void }) {
  if (item.state === "tick") {
    return (
      <li>
        <Checkbox label={item.title} hint={item.detail} checked={ticked} disabled={locked} onChange={() => onTick(item.key)} />
      </li>
    );
  }
  return <li><span>{item.title}</span>{item.detail ? <span>, {item.detail}</span> : null}</li>;
}

function FacultyPicker({ chosen, unitId, query, locked, role, readOnly, onQuery, onUnit, onPick, onTable }: {
  chosen: string; unitId: string; query: string; locked: boolean; role: RulesRole; readOnly: boolean;
  onQuery: (q: string) => void; onUnit: (id: string) => void; onPick: (p: RuleProfile) => void; onTable: () => void;
}) {
  const groups = unitsByArea(query, AREA_ORDER);
  const unit = unitById(unitId);
  const profiles = unit ? profilesOf(unit.id) : [];
  const sample = profileById(chosen)?.unitId === unitId ? profileById(chosen) : profiles[0];
  const setup = sample ? setupOf(sample) : null;
  return (
    <div data-faculty="">
      <p>{t.faculty.intro}</p>
      <p>{t.faculty.prototypeNote}</p>
      {role === "collaborator" ? <p>{t.role.collaborator}</p> : readOnly ? <p>{t.faculty.readOnly}</p> : null}
      <SearchField fill label={t.faculty.search} value={query} onChange={onQuery} />
      {groups.length === 0 ? <p>{t.faculty.none}</p> : groups.map((g) => (
        <section key={g.area} aria-label={t.areas[g.area]}>
          <h3>{t.areas[g.area]}</h3>
          <ul>
            {g.units.map((u) => (
              <li key={u.id}>
                <Button tone="quiet" aria-pressed={u.id === unitId} onClick={() => onUnit(u.id)}>{u.name}</Button>
              </li>
            ))}
          </ul>
        </section>
      ))}
      {!unit || !setup ? <p>{t.faculty.choose}</p> : (
        <section aria-label={unit.name}>
          <h3>{unit.name}</h3>
          <p>{fill(t.faculty.area, { name: t.areas[setup.area] })}</p>
          <p>{t.faculty.tools}: {toolsText(setup.tools)}</p>
          <p>{t.faculty.style}: {t.styles[setup.style]} ({t.faculty.styleSource[setup.source === "rule" ? "rule" : setup.source]})</p>
          <p>{t.faculty.format}</p>
          <p>{fill(t.faculty.abbr, { state: setup.abbr ? t.faculty.abbrOn : t.faculty.abbrOff })}</p>
          <h4>{t.faculty.workType}</h4>
          <ul>
            {profiles.map((p) => (
              <li key={p.id}>
                <Button tone="quiet" disabled={locked} aria-pressed={p.id === chosen} onClick={() => onPick(p)}>
                  {kindText(p)}
                </Button>{" "}
                {fill(t.faculty.profileLine, { status: t.list.status[p.status], scope: scopeText(p) })}
              </li>
            ))}
          </ul>
        </section>
      )}
      <Button tone="quiet" onClick={onTable}>{t.faculty.all}</Button>
    </div>
  );
}

function UnitTable({ onGo, onBack }: { onGo: (id: string) => void; onBack: () => void }) {
  return (
    <div data-faculty-table="">
      <p>{fill(t.faculty.tableIntro, { n: UNITS.length })}</p>
      {AREA_ORDER.map((area) => (
        <section key={area} aria-label={t.areas[area]}>
          <table>
            <caption>{t.areas[area]}</caption>
            <thead>
              <tr><th scope="col">{t.faculty.colUnit}</th><th scope="col">{t.faculty.colTools}</th><th scope="col">{t.faculty.colStyle}</th><th scope="col">{t.faculty.colProfiles}</th></tr>
            </thead>
            <tbody>
              {UNITS.filter((u) => u.area === area).map((u) => {
                const row = tableRow(u);
                return (
                  <tr key={u.id}>
                    <td><Button tone="quiet" onClick={() => onGo(u.id)}>{u.name}</Button></td>
                    <td>{row.tools}</td>
                    <td>{row.style}{row.star ? " *" : ""}</td>
                    <td>{row.profiles}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>
      ))}
      <Button tone="quiet" onClick={onBack}>{t.faculty.back}</Button>
    </div>
  );
}
