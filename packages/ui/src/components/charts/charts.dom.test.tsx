// @vitest-environment jsdom
import axe from "axe-core";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";

import { BarChart } from "./BarChart";
import { Gauge } from "./Gauge";
import { StatTile } from "./StatTile";
import { StatusMark } from "./StatusMark";
import { TimeChart } from "./TimeChart";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
let host: HTMLElement | null = null;

afterEach(() => {
  act(() => root?.unmount());
  root = null;
  host?.remove();
  host = null;
  document.body.replaceChildren();
});

function mount(ui: React.ReactElement) {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  act(() => root!.render(ui));
  return host;
}

const timeLabels = { series: "Mjera", min: "Najmanje", max: "Najviše", average: "Prosjek", last: "Zadnje", none: "nema podatka", empty: "Nema podataka" };
const barLabels = { item: "Vrijeme", value: "Zauzetost", none: "nema podatka", empty: "Nema podataka", show: "Prikaži podatke" };
const percent = (value: number) => `${Math.round(value)} %`;
const clock = (time: number) => `t${time}`;
const cells = (row: Element) => [...row.querySelectorAll("th, td")].map((cell) => cell.textContent);

describe("StatusMark", () => {
  it("draws a ring with one sign per status and stays out of the way of a screen reader", async () => {
    for (const status of ["ok", "down", "unknown"] as const) {
      const view = mount(<p><StatusMark status={status} /> Stanje</p>);
      const svg = view.querySelector("svg")!;
      expect(svg.getAttribute("data-status")).toBe(status);
      expect(svg.getAttribute("aria-hidden")).toBe("true");
      expect(svg.querySelectorAll("circle, path")).toHaveLength(2);
      expect((await axe.run(view)).violations).toEqual([]);
      act(() => root?.unmount());
      host?.remove();
    }
  });
});

describe("TimeChart", () => {
  const chart = (
    <TimeChart title="Zauzetost procesora" times={[1, 2, 3, 4]} format={percent} formatTime={clock} labels={timeLabels} ceiling={100}
      series={[{ id: "cpu", label: "Procesor", values: [10, null, 30, 20] }, { id: "mem", label: "Memorija", values: [null, null, null, null] }]} />
  );

  it("says every series in the table: lowest, highest, average and last", () => {
    const rows = mount(chart).querySelectorAll("tbody tr");
    expect(cells(rows[0]!)).toEqual(["Procesor", "10 %", "30 %", "20 %", "20 %"]);
    expect(cells(rows[1]!)).toEqual(["Memorija", "nema podatka", "nema podatka", "nema podatka", "nema podatka"]);
  });

  it("names the table by the chart's title and hides the drawing from a screen reader", () => {
    const view = mount(chart);
    const table = view.querySelector("table")!;
    expect(document.getElementById(table.getAttribute("aria-labelledby")!)?.textContent).toBe("Zauzetost procesora");
    expect(view.querySelector("svg")!.getAttribute("aria-hidden")).toBe("true");
  });

  it("draws at most two series and breaks a line at a gap", () => {
    const view = mount(
      <TimeChart title="Tri" times={[1, 2, 3]} format={percent} formatTime={clock} labels={timeLabels}
        series={[{ id: "a", label: "A", values: [1, null, 3] }, { id: "b", label: "B", values: [1, 2, 3] }, { id: "c", label: "C", values: [3, 2, 1] }]} />,
    );
    expect(view.querySelectorAll("tbody tr")).toHaveLength(2);
    expect(view.querySelector("svg path")!.getAttribute("d")!.match(/M/g)).toHaveLength(2);
  });

  it("keeps a hidden final reading hidden in the last cell when asked to", () => {
    const series = [{ id: "a", label: "A", values: [10, null] }];
    const props = { title: "Skrivena", times: [1, 2], series, format: percent, formatTime: clock, labels: timeLabels };
    const lastCell = (view: HTMLElement) => view.querySelector("tbody tr td:last-child")!.textContent;
    expect(lastCell(mount(<TimeChart {...props} />))).toBe(percent(10));
    expect(lastCell(mount(<TimeChart {...props} lastIsFinalReading />))).toBe("nema podatka");
  });

  it("says in the plot that there is nothing to show", () => {
    const view = mount(<TimeChart title="Prazno" times={[]} series={[{ id: "a", label: "A", values: [] }]} format={percent} formatTime={clock} labels={timeLabels} />);
    expect(view.querySelector("svg")!.textContent).toContain("Nema podataka");
  });

  it("has no axe violation", async () => {
    const result = await axe.run(mount(chart), { rules: { "color-contrast": { enabled: false }, region: { enabled: false } } });
    expect(result.violations).toEqual([]);
  });
});

describe("Gauge", () => {
  it("is a meter with the shown number as its value text", () => {
    const meter = mount(<Gauge title="Memorija" percent={41.6} display="42 %" detail="6,7 GB od 16 GB" none="nema podatka" />).querySelector('[role="meter"]')!;
    expect(meter.getAttribute("aria-valuenow")).toBe("42");
    expect(meter.getAttribute("aria-valuetext")).toBe("42 %, 6,7 GB od 16 GB");
    expect(document.getElementById(meter.getAttribute("aria-labelledby")!)?.textContent).toBe("Memorija");
  });

  it("says that the value is missing instead of showing zero", () => {
    const view = mount(<Gauge title="Memorija" percent={null} display="0 %" none="nema podatka" />);
    expect(view.querySelector('[role="meter"]')).toBeNull();
    const group = view.querySelector('[role="group"]')!;
    expect(document.getElementById(group.getAttribute("aria-labelledby")!)?.textContent).toBe("Memorija");
    expect(group.querySelector('svg[role="img"]')!.getAttribute("aria-label")).toBe("nema podatka");
    expect(view.querySelectorAll("svg path")).toHaveLength(1);
  });

  it("has no axe violation without a value", async () => {
    const view = mount(<Gauge title="Memorija" percent={null} display="0 %" detail="Čeka se prvo očitanje" none="nema podatka" />);
    const result = await axe.run(view, { rules: { "color-contrast": { enabled: false }, region: { enabled: false } } });
    expect(result.violations).toEqual([]);
  });

  it("has no axe violation", async () => {
    const view = mount(<Gauge title="Procesor" percent={12} display="12 %" none="nema podatka" />);
    const result = await axe.run(view, { rules: { "color-contrast": { enabled: false }, region: { enabled: false } } });
    expect(result.violations).toEqual([]);
  });
});

describe("BarChart", () => {
  const chart = (
    <BarChart title="Opterećenje" format={(value) => value.toFixed(1)} labels={barLabels} values
      bars={[{ id: "1", label: "1 min", value: 0.4 }, { id: "5", label: "5 min", value: 1.25 }, { id: "15", label: "15 min", value: null }]} />
  );

  it("repeats every bar in the table, a missing one in words", () => {
    const rows = [...mount(chart).querySelectorAll("tbody tr")].map(cells);
    expect(rows).toEqual([["1 min", "0.4"], ["5 min", "1.3"], ["15 min", "nema podatka"]]);
  });

  it("draws no bar for a missing value and opens the data under a named control", () => {
    const view = mount(chart);
    expect(view.querySelectorAll("svg path")).toHaveLength(2);
    expect(view.querySelector("summary")!.textContent).toBe("Prikaži podatke");
  });

  it("has no axe violation", async () => {
    const result = await axe.run(mount(chart), { rules: { "color-contrast": { enabled: false }, region: { enabled: false } } });
    expect(result.violations).toEqual([]);
  });
});

describe("StatTile", () => {
  it("is a named group with the number and its detail as text", () => {
    const view = mount(<StatTile title="Poslužitelji" value="3" detail="javljaju se" trend={[1, 2, null, 3]} />);
    const group = view.querySelector('[role="group"]')!;
    expect(document.getElementById(group.getAttribute("aria-labelledby")!)?.textContent).toBe("Poslužitelji");
    expect(group.textContent).toBe("3javljaju se");
    expect(view.querySelector("svg")!.getAttribute("aria-hidden")).toBe("true");
  });

  it("leads to the page that explains the number, with a link that reads alone", () => {
    const view = mount(<StatTile title="Aktivne sesije" value="3" link={{ href: "/aplikacija/operater/aktivne-sesije", label: "Otvori aktivne sesije" }} />);
    const link = view.querySelector("a")!;
    expect(link.textContent).toBe("Otvori aktivne sesije");
    expect(link.getAttribute("href")).toBe("/aplikacija/operater/aktivne-sesije");
    expect(view.querySelector('[role="group"]')!.contains(link)).toBe(false);
  });

  it("is the number alone without a trend", async () => {
    const view = mount(<StatTile title="Rad bez prekida" value="3 d 4 h" />);
    expect(view.querySelector("svg")).toBeNull();
    const result = await axe.run(view, { rules: { "color-contrast": { enabled: false }, region: { enabled: false } } });
    expect(result.violations).toEqual([]);
  });
});

describe("boja po stanju", () => {
  it("mjerač nosi stanje kao oznaku i kao riječ, i u tekstu za čitač zaslona", () => {
    const view = mount(<Gauge title="Memorija" percent={95} display="95 %" detail="15,2 GB od 16 GB" none="nema podatka" tone="critical" state="Kritično" />);
    expect(view.querySelector("figure")!.getAttribute("data-tone")).toBe("critical");
    expect(view.textContent).toContain("Kritično");
    expect(view.querySelector('[role="meter"]')!.getAttribute("aria-valuetext")).toBe("95 %, Kritično, 15,2 GB od 16 GB");
  });

  it("mjerač bez podatka nema ni boju ni riječ stanja", () => {
    const view = mount(<Gauge title="Memorija" percent={null} display="0 %" none="nema podatka" tone="ok" state="U redu" />);
    expect(view.querySelector("figure")!.hasAttribute("data-tone")).toBe(false);
    expect(view.textContent).not.toContain("U redu");
  });

  it("svaki stupac nosi svoje stanje, a pločica riječ stanja", () => {
    const labels = { item: "Vrijeme", value: "Vrijednost", none: "nema podatka", empty: "Nema mjerenja", show: "Prikaži podatke" };
    const bars = mount(<BarChart title="Procesor" format={String} labels={labels}
      bars={[{ id: "a", label: "a", value: 20, tone: "ok" }, { id: "b", label: "b", value: 96, tone: "critical" }]} />);
    expect([...bars.querySelectorAll("path[data-tone]")].map((bar) => bar.getAttribute("data-tone"))).toEqual(["ok", "critical"]);
    const tile = mount(<StatTile title="Poslužitelji" value="2" tone="ok" state="U redu" />);
    expect(tile.textContent).toContain("U redu");
  });
});