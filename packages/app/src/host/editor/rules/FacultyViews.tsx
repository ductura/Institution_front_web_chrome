"use client";

// "Fakultet i profil": the faculty and work type to choose from, and the table of all units. Rows, no cards.
import { OglButton, OglField, OglFoot, OglIcon, oglStyles } from "../../../../../../src/components/editor/ogl-modal/OglModal";
import { fill, rulesHr as t } from "./messages.hr";
import { AREA_ORDER, UNITS, profileById, profilesOf, unitById, type RuleProfile } from "./profiles";
import { Muted } from "./RuleRows";
import type { RulesRole } from "./RulesHost";
import styles from "./Rules.module.css";
import { kindText, scopeText, setupOf, tableRow, toolsText, unitsByArea } from "./rules-model";

function ChoiceRow({ title, small, chosen, disabled, onClick }: { title: string; small?: string; chosen: boolean; disabled?: boolean; onClick: () => void }) {
  return (
    <button type="button" className={`${oglStyles.entry} ${chosen ? styles.chosen : ""}`} aria-pressed={chosen} disabled={disabled} onClick={onClick}>
      <span><b>{title}</b>{small ? <small>{small}</small> : null}</span>
      {chosen ? <OglIcon name="Check" /> : null}
    </button>
  );
}

export function FacultyPicker({ chosen, unitId, query, locked, role, readOnly, onQuery, onUnit, onPick, onTable, onDone }: {
  chosen: string; unitId: string; query: string; locked: boolean; role: RulesRole; readOnly: boolean;
  onQuery: (q: string) => void; onUnit: (id: string) => void; onPick: (p: RuleProfile) => void; onTable: () => void; onDone: () => void;
}) {
  const f = t.faculty;
  const groups = unitsByArea(query, AREA_ORDER);
  const unit = unitById(unitId);
  const profiles = unit ? profilesOf(unit.id) : [];
  const current = profileById(chosen);
  const sample = current?.unitId === unitId ? current : profiles[0];
  const setup = sample ? setupOf(sample) : null;
  return (
    <div data-faculty="">
      <p>{f.intro}</p>
      <Muted>{f.prototypeNote}</Muted>
      {role === "collaborator" ? <p>{t.role.collaborator}</p> : readOnly ? <p>{f.readOnly}</p> : null}
      {!unit || !setup ? <p>{f.choose}</p> : (
        <section aria-label={unit.name}>
          <h3>{unit.name}</h3>
          <Muted>
            {fill(f.area, { name: t.areas[setup.area] })}. {f.tools}: {toolsText(setup.tools)}. {f.style}: {t.styles[setup.style]} ({f.styleSource[setup.source]}).
            {" "}{f.format}. {fill(f.abbr, { state: setup.abbr ? f.abbrOn : f.abbrOff })}.
          </Muted>
          <h3>{f.workType}</h3>
          {profiles.map((p) => (
            <ChoiceRow key={p.id} title={kindText(p)} small={fill(f.profileLine, { status: t.list.status[p.status], scope: scopeText(p) })}
              chosen={p.id === chosen} disabled={locked} onClick={() => onPick(p)} />
          ))}
        </section>
      )}
      <OglField name={f.search}><input type="search" value={query} onChange={(e) => onQuery(e.target.value)} /></OglField>
      {groups.length === 0 ? <p>{f.none}</p> : groups.map((g) => (
        <section key={g.area} aria-label={t.areas[g.area]}>
          <h3>{t.areas[g.area]}</h3>
          {g.units.map((u) => <ChoiceRow key={u.id} title={u.name} chosen={u.id === unitId} onClick={() => onUnit(u.id)} />)}
        </section>
      ))}
      <OglFoot>
        <OglButton kind="soft" onClick={onTable}>{f.all}</OglButton>
        <OglButton kind="primary" icon="Check" onClick={onDone}>{f.done}</OglButton>
      </OglFoot>
    </div>
  );
}

export function UnitTable({ onGo, onBack }: { onGo: (id: string) => void; onBack: () => void }) {
  const f = t.faculty;
  return (
    <div data-faculty-table="">
      <Muted>{fill(f.tableIntro, { n: UNITS.length })}</Muted>
      {AREA_ORDER.map((area) => (
        <div key={area} className={styles.scroll} role="region" aria-label={t.areas[area]} tabIndex={0}>
          <table className={styles.table}>
            <caption>{t.areas[area]}</caption>
            <thead>
              <tr><th scope="col">{f.colUnit}</th><th scope="col">{f.colTools}</th><th scope="col">{f.colStyle}</th><th scope="col">{f.colProfiles}</th></tr>
            </thead>
            <tbody>
              {UNITS.filter((u) => u.area === area).map((u) => {
                const row = tableRow(u);
                return (
                  <tr key={u.id}>
                    <td><button type="button" className={styles.link} onClick={() => onGo(u.id)}>{u.name}</button></td>
                    <td>{row.tools}</td>
                    <td>{row.style}{row.star ? " *" : ""}</td>
                    <td>{row.profiles}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ))}
      <OglFoot><OglButton kind="soft" onClick={onBack}>{f.back}</OglButton></OglFoot>
    </div>
  );
}
