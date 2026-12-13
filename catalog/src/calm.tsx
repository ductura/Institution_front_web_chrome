import { Button, CalmFilters, CalmGroup, CalmRow, CalmRows, Highlight, type CalmFilter } from "@ductura/ui";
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
  return <CalmFilters label="Prikaz zadataka" filters={filters} value={value} onChange={setValue} />;
}

const tasks = (n: number) => `${n} ${n % 10 === 1 && n % 100 !== 11 ? "zadatak" : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? "zadatka" : "zadataka"}`;

function Time({ time, day }: { time: string; day: string }) {
  return <><b>{time}</b><span>{day}</span></>;
}

const open = (label: string, disabled = false) => <Button tone="secondary" onClick={none} disabled={disabled}>{label}</Button>;

function Rows({ dense = false }: { dense?: boolean }) {
  return (
    <CalmRows dense={dense}>
      <CalmRow title="Esej o Marulu" meta={<><span>Hrvatski jezik</span><span>Nije započet</span></>} trail={<Time time="23:59" day="pet 18. 12." />} actions={open("Otvori zadatak")} />
      <CalmRow title="Seminar o ekologiji" meta={<><span>Biologija</span><span>U tijeku</span></>} trail={<Time time="12:00" day="pon 21. 12." />} actions={open("Nastavi")} />
      <CalmRow title="Bilješke s predavanja" meta={<><span>Povijest</span><span>Predano 10. 12.</span></>} actions={open("Potvrda")} />
    </CalmRows>
  );
}

export const calmEntries = {
  CalmFilters: {
    prazno: () => <Filters filters={FILTERS.map((filter) => ({ ...filter, count: 0, disabled: filter.value !== "all" }))} />,
    učitavanje: () => <p role="status">Učitavam prikaze…</p>,
    greška: () => <p role="alert">Prikazi se nisu učitali. Pokušaj ponovno.</p>,
    puno: () => <Filters start="week" />,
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
    greška: () => <CalmRows label="Zadaci (greška)"><CalmRow title="Zadaci se nisu učitali" meta="Pokušaj ponovno za trenutak." actions={open("Pokušaj ponovno")} /></CalmRows>,
    puno: () => <Rows dense />,
    onemogućeno: () => <CalmRows label="Zadaci (samo za čitanje)"><CalmRow title="Esej o Marulu" meta="Hrvatski jezik, zaključano" actions={open("Otvori zadatak", true)} /></CalmRows>,
  } satisfies Entry,
  CalmRow: {
    prazno: () => <CalmRows label="Redak (prazno)"><CalmRow title="Nema bilješki" /></CalmRows>,
    učitavanje: () => <CalmRows label="Redak (učitavanje)"><CalmRow title="Učitavam…" meta="Za trenutak." /></CalmRows>,
    greška: () => <CalmRows label="Redak (greška)"><CalmRow title="Esej o Marulu" meta={<><span>Hrvatski jezik</span><span>Rok prošao 10. 12.</span></>} actions={open("Nastavi")} /></CalmRows>,
    puno: () => (
      <CalmRows label="Redak (puno)">
        <CalmRow lead={<b>18</b>} title="Esej o Marulu" meta={<><span>Hrvatski jezik</span><span>U tijeku</span></>} trail={<Time time="23:59" day="pet 18. 12." />}
          actions={open("Nastavi")} details={<p>Napiši esej od 800 do 1200 riječi o Marulićevoj Juditi.</p>} />
      </CalmRows>
    ),
    onemogućeno: () => <CalmRows label="Redak (samo za čitanje)"><CalmRow title="Esej o Marulu" meta="Zaključano" actions={open("Otvori", true)} /></CalmRows>,
  } satisfies Entry,
  Highlight: {
    prazno: () => <p>Stranica bez jedne najvažnije stvari nema istaknutu plohu.</p>,
    učitavanje: () => <p role="status">Učitavam sljedeći rok…</p>,
    greška: () => <p role="alert">Sljedeći rok se nije učitao.</p>,
    puno: () => (
      <Highlight label="Sljedeći rok" title="Esej o Marulu" meta={<><span>Hrvatski jezik</span><span>U tijeku</span></>}
        aside={<><span>Petak, 18. 12.</span><b>23:59</b><span>još 5 dana</span></>}
        actions={<><Button tone="primary" onClick={none}>Nastavi</Button>{open("Upute")}</>} />
    ),
    onemogućeno: () => (
      <Highlight label="Sljedeći rok" title="Esej o Marulu" meta="Predaja zaključana"
        actions={<Button tone="primary" disabled>Nastavi</Button>} />
    ),
  } satisfies Entry,
};
