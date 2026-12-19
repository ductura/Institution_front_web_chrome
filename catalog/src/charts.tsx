import { BarChart, Gauge, StatTile, StatusMark, TimeChart } from "@ductura/ui";
import type { ReactNode } from "react";

import type { CatalogState } from "./coverage";

// DIZ-INFRA: the charts of the infrastructure board. A chart has no loading or error of its own: the page around it
// says those, so "učitavanje" shows it before the first reading, "greška" in the critical state with its word, and
// "onemogućeno" as the plain drawing with no state. Every number here is invented.
const percent = (value: number) => `${Math.round(value)} %`;
const clock = (time: number) => `10:0${time}`;
const times = [1, 2, 3, 4, 5, 6];
const timeLabels = { series: "Mjera", min: "Najmanje", max: "Najviše", average: "Prosjek", last: "Zadnje", none: "nema podatka", empty: "Nema podataka" };
const barLabels = { item: "Vrijeme", value: "Zauzetost", none: "nema podatka", empty: "Nema podataka", show: "Prikaži podatke", state: "Stanje" };
const line = (values: readonly (number | null)[]) => [{ id: "cpu", label: "Procesor", values }];
const bars = (values: readonly (number | null)[]) => values.map((value, index) => ({ id: `b${index}`, label: clock(index + 1), value }));

const time = (props: Partial<Parameters<typeof TimeChart>[0]>) => (
  <TimeChart title="Zauzetost procesora" times={times} series={line([22, 31, 28, 40, 36, 33])} format={percent} formatTime={clock}
    labels={timeLabels} ceiling={100} {...props} />
);
const bar = (props: Partial<Parameters<typeof BarChart>[0]>) => (
  <BarChart title="Zauzetost po minutama" bars={bars([22, 31, 28, 40, 36, 33])} format={percent} labels={barLabels} ceiling={100} {...props} />
);

// The sign is decoration, so every state shows it beside its word, as a board does.
const mark = (status: Parameters<typeof StatusMark>[0]["status"], word: string) => (
  <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}><StatusMark status={status} />{word}</span>
);

export const chartEntries = {
  StatusMark: {
    prazno: () => mark("unknown", "Nije postavljeno"),
    učitavanje: () => mark("unknown", "Nije provjereno"),
    greška: () => mark("down", "Nedostupno"),
    puno: () => mark("ok", "Radi"),
    onemogućeno: () => mark("unknown", "Nije provjereno"),
  } satisfies Record<CatalogState, () => ReactNode>,
  StatTile: {
    prazno: () => <StatTile title="Vrijeme rada" value="nema podatka" />,
    učitavanje: () => <StatTile title="Vrijeme rada" value="…" detail="Čeka se prvo očitanje" />,
    greška: () => <StatTile title="Opterećenje" value="7,8" detail="Kretanje u zadnjih 15 minuta" trend={[2, 3, 5, 6, 7.8]} tone="critical" state="Kritično" />,
    puno: () => <StatTile title="Opterećenje" value="1,2" detail="Kretanje u zadnjih 15 minuta" trend={[0.8, 1.1, 0.9, 1.4, 1.2]} tone="ok" state="U redu" />,
    onemogućeno: () => <StatTile title="Vrijeme rada" value="3 d 4 h" detail="Od zadnjeg pokretanja" />,
  } satisfies Record<CatalogState, () => ReactNode>,
  Gauge: {
    prazno: () => <Gauge title="Memorija" percent={null} display="nema podatka" none="nema podatka" />,
    učitavanje: () => <Gauge title="Memorija" percent={null} display="…" detail="Čeka se prvo očitanje" none="nema podatka" />,
    greška: () => <Gauge title="Memorija" percent={96} display="96 %" detail="15,4 GB od 16 GB" none="nema podatka" tone="critical" state="Kritično" />,
    puno: () => <Gauge title="Memorija" percent={42} display="42 %" detail="6,7 GB od 16 GB" none="nema podatka" tone="ok" state="U redu" />,
    onemogućeno: () => <Gauge title="Memorija" percent={42} display="42 %" none="nema podatka" />,
  } satisfies Record<CatalogState, () => ReactNode>,
  TimeChart: {
    prazno: () => time({ series: line([null, null, null, null, null, null]) }),
    učitavanje: () => time({ series: line([null, null, null, null, null, 33]) }),
    greška: () => time({ series: line([70, 82, 88, 91, 95, 97]), tone: "critical", state: "Kritično" }),
    puno: () => time({ area: true, tone: "ok", state: "U redu", reference: { value: 80, label: "Granica" },
      series: [...line([22, 31, 28, 40, 36, 33]), { id: "mem", label: "Memorija", values: [41, 42, 42, 44, 43, 42] }] }),
    onemogućeno: () => time({}),
  } satisfies Record<CatalogState, () => ReactNode>,
  BarChart: {
    prazno: () => bar({ bars: [] }),
    učitavanje: () => bar({ bars: bars([null, null, null, null, null, 33]) }),
    greška: () => bar({ values: true, bars: bars([70, 82, 88, 91, 95, 97]).map((item) => ({ ...item, tone: "critical" as const, state: "Kritično" })) }),
    puno: () => bar({ values: true, wide: true }),
    onemogućeno: () => bar({ names: "ends" }),
  } satisfies Record<CatalogState, () => ReactNode>,
};
