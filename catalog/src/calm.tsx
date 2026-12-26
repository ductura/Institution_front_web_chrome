import { Button, CalmFilters, CalmGroup, CalmRow, CalmRows, Highlight, RowAction, type CalmFilter } from "@ductura/ui";
import { useState, type ReactNode } from "react";

import type { CatalogState } from "./coverage";

type Entry = Record<CatalogState, () => ReactNode>;

// DIZ-MIRNO-0: the calm page parts. All titles, courses and dates below are invented.
const none = () => undefined;

const FILTERS: readonly CalmFilter[] = [
  { value: "all", label: "Sve", count: 6 },
  { value: "week", label: "Idućih 7 dana", count: 3 },
  { value: "late", label: "Rok prošao", count: 1 },
  { value: "submitted", label: "Predano", count: 2 },
];

function Filters({ filters = FILTERS, start = "all" }: { filters?: readonly CalmFilter[]; start?: string }) {
  const [value, setValue] = useState(start);
  return <CalmFilters label="Prikaz zadataka" filters={filters} value={value} onChange={setValue} end="Po roku" />;
}

const tasks = (n: number) => `${n} ${n % 10 === 1 && n % 100 !== 11 ? "zadatak" : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? "zadatka" : "zadataka"}`;

function Time({ time, day }: { time: string; day: string }) {
  return <><b>{time}</b><span>{day}</span></>;
}

const act = (label: string, disabled = false) => <Button tone="secondary" onClick={none} disabled={disabled}>{label}</Button>;

/** Look A: a row of 56 px with one datum and one action at the right, on a phone too. */
function LineRows({ disabled = false }: { disabled?: boolean }) {
  const openWork = (name: string) => <RowAction href="#otvori" disabled={disabled} label={`Otvori rad ${name}`}>Otvori</RowAction>;
  return (
    <CalmRows line label="Radovi">
      <CalmRow title="Esej o Marulu" meta="Hrvatski jezik, nije započet" trail="18. 12. u 23:59" actions={openWork("Esej o Marulu")} />
      <CalmRow title="Seminar o ekologiji" meta="Biologija, u tijeku" trail="21. 12. u 12:00" actions={openWork("Seminar o ekologiji")} marks={{ "data-selected": "" }} />
      <CalmRow title="Bilješke s predavanja" meta="Povijest, predano 10. 12." actions={openWork("Bilješke s predavanja")} />
    </CalmRows>
  );
}

function Rows({ dense = false }: { dense?: boolean }) {
  return (
    <CalmRows dense={dense}>
      <CalmRow title="Esej o Marulu" meta={<><span>Hrvatski jezik</span><span>Nije započet</span></>} trail={<Time time="23:59" day="pet 18. 12." />} actions={act("Otvori zadatak")} />
      <CalmRow title="Seminar o ekologiji" meta={<><span>Biologija</span><span>U tijeku</span></>} trail={<Time time="12:00" day="pon 21. 12." />} actions={act("Nastavi")} />
      <CalmRow title="Bilješke s predavanja" meta={<><span>Povijest</span><span>Predano 10. 12.</span></>} actions={act("Potvrda")} />
    </CalmRows>
  );
}

export const calmEntries = {
  CalmFilters: {
    prazno: () => <Filters filters={FILTERS.map((filter) => ({ ...filter, count: 0, disabled: filter.value !== "all" }))} />,
    učitavanje: () => <p role="status">Učitavam prikaze…</p>,
    greška: () => <p role="alert">Prikazi se nisu učitali. Pokušaj ponovno.</p>,
    // The second row: counts that are not known yet are left out.
    puno: () => <><Filters start="week" /><Filters filters={FILTERS.map(({ value, label }) => ({ value, label }))} /></>,
    onemogućeno: () => <Filters filters={FILTERS.map((filter) => ({ ...filter, disabled: filter.value === "submitted" }))} />,
  } satisfies Entry,
  CalmGroup: {
    prazno: () => <CalmGroup heading="Ovaj tjedan" count={0} countText={tasks}><p>Nema zadataka ovaj tjedan.</p></CalmGroup>,
    učitavanje: () => <CalmGroup heading="Ovaj tjedan" foldable={false}><p role="status">Učitavam zadatke…</p></CalmGroup>,
    greška: () => <CalmGroup heading="Ovaj tjedan" foldable={false}><p role="alert">Zadaci se nisu učitali.</p></CalmGroup>,
    puno: () => <CalmGroup heading="Hrvatski jezik" count={3} countText={tasks} note="1 od 3 predano"><Rows /></CalmGroup>,
    onemogućeno: () => <CalmGroup heading="Arhiva" count={3} countText={tasks} foldable={false} note="Samo za čitanje"><Rows /></CalmGroup>,
  } satisfies Entry,
  CalmRows: {
    prazno: () => <CalmRows label="Zadaci (prazno)"><CalmRow title="Nema zadataka" meta="Kad nastavnik objavi zadatak, pojavit će se ovdje." /></CalmRows>,
    učitavanje: () => <CalmRows label="Zadaci (učitavanje)"><CalmRow title="Učitavam zadatke…" /></CalmRows>,
    greška: () => <CalmRows label="Zadaci (greška)"><CalmRow title="Zadaci se nisu učitali" meta="Pokušaj ponovno za trenutak." actions={act("Pokušaj ponovno")} /></CalmRows>,
    puno: () => <><Rows dense /><LineRows /></>,
    onemogućeno: () => <CalmRows label="Zadaci (samo za čitanje)"><CalmRow title="Esej o Marulu" meta="Hrvatski jezik, zaključano" actions={act("Otvori zadatak", true)} /></CalmRows>,
  } satisfies Entry,
  CalmRow: {
    prazno: () => <CalmRows label="Redak (prazno)"><CalmRow title="Nema bilješki" /></CalmRows>,
    učitavanje: () => <CalmRows label="Redak (učitavanje)"><CalmRow title="Učitavam…" meta="Za trenutak." /></CalmRows>,
    greška: () => <CalmRows label="Redak (greška)"><CalmRow title="Esej o Marulu" meta={<><span>Hrvatski jezik</span><span>Rok prošao 10. 12.</span></>} actions={act("Nastavi")} /></CalmRows>,
    puno: () => (
      <CalmRows label="Redak (puno)">
        <CalmRow lead={<b>18</b>} title="Esej o Marulu" meta={<><span>Hrvatski jezik</span><span>U tijeku</span></>} trail={<Time time="23:59" day="pet 18. 12." />}
          actions={act("Nastavi")} details={<p>Napiši esej od 800 do 1200 riječi o Marulićevoj Juditi.</p>} />
      </CalmRows>
    ),
    onemogućeno: () => <CalmRows label="Redak (samo za čitanje)"><CalmRow title="Esej o Marulu" meta="Zaključano" actions={act("Otvori", true)} /></CalmRows>,
  } satisfies Entry,
  RowAction: {
    prazno: () => <RowAction href="#novi">Napiši prvi rad</RowAction>,
    učitavanje: () => <RowAction busy onClick={none}>Pokušaj ponovno</RowAction>,
    greška: () => <p role="alert">Popis se nije učitao. <RowAction onClick={none}>Pokušaj ponovno</RowAction></p>,
    puno: () => <LineRows />,
    onemogućeno: () => <LineRows disabled />,
  } satisfies Entry,
  Highlight: {
    prazno: () => <p>Stranica bez jedne najvažnije stvari nema istaknutu plohu.</p>,
    učitavanje: () => <p role="status">Učitavam sljedeći rok…</p>,
    greška: () => <p role="alert">Sljedeći rok se nije učitao.</p>,
    puno: () => (
      <Highlight label="Sljedeći rok" title="Esej o Marulu" meta={<><span>Hrvatski jezik</span><span>U tijeku</span></>}
        aside={<><span>Petak, 18. 12.</span><b>23:59</b><span>još 5 dana</span></>}
        actions={<><Button tone="primary" onClick={none}>Nastavi</Button>{act("Upute")}</>} />
    ),
    onemogućeno: () => (
      <Highlight label="Sljedeći rok" title="Esej o Marulu" meta="Predaja zaključana"
        actions={<Button tone="primary" disabled>Nastavi</Button>} />
    ),
  } satisfies Entry,
};
