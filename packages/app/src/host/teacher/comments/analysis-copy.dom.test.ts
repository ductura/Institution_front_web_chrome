// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { join } from "node:path";
import vm from "node:vm";
import { expect, it } from "vitest";

const privateOrigin = "Privatna analitička kopija";

function review(kind: "current" | "legacy" | "evidence" = "current") {
  const page = document.implementation.createHTMLDocument();
  page.body.innerHTML = '<div id="app"><div id="head"></div></div>';
  const env = vm.createContext({ GLYPHS: {}, document: page, structuredClone, MutationObserver });
  env.window = env;
  for (const name of ["core.js", "evidence.js", "science.js"]) {
    vm.runInContext(readFileSync(join(import.meta.dirname, "../../../../public/studio60/studio", name), "utf8"), env);
  }
  const table = {
    id: "data", name: "Mjerenja", origin: kind === "evidence" ? "Laboratorij" : privateOrigin,
    rows: [["A", "20"], ["B", "8"]], headers: ["Naziv", "Broj"], blocks: [], imported: true,
    ...(kind === "current" ? { analytical: true } : {}),
  };
  const writes: string[] = [];
  const studio = env.D30;
  studio.host = {
    nativeTools() {}, prepare: () => ({}), status() {}, scope: () => "live",
    read: () => ({ key: "live", host: "mentor", teacher: true, frozen: true, blocks: [] }),
    save: (json: string) => writes.push(json),
  };
  studio.boot();
  const data = studio.memory("live");
  data.research = { sets: [table], links: [], log: [], terms: { teacher: [], student: [] } };
  const root = page.querySelector<HTMLElement>(".d-content")!;
  const click = (key: string) => root.querySelector<HTMLElement>(`[data-do="${key}"]`)!.click();
  const open = (name: string) => studio.open(name);
  open("calculations");
  return { table, root, data, click, open, lastWrite: () => JSON.parse(writes.at(-1)!) };
}

it.each(["current", "legacy", "evidence"] as const)(
  "saves the displayed inputs from %s tables even if the source changes before Save",
  (kind) => {
    const { table, root, data, click, open, lastWrite } = review(kind);
    expect(root.querySelector(".sc-answer")?.textContent).toContain("12,0");
    if (kind === "current") {
      expect(root.querySelector(".sc-storage summary")?.getAttribute("aria-description")).toContain("na poslužitelju");
    } else {
      expect(root.querySelector(".sc-storage")).toBeNull();
      expect(root.textContent).toContain(table.origin);
    }
    table.rows[0]![1] = "30";
    data.research.sets[0] = structuredClone(table);
    click("sc-save");
    const persisted = lastWrite();
    expect(persisted.science.saved[0]).toMatchObject({ inputs: ["20", "8"], value: "12,0", origin: table.origin });
    expect(persisted.research.sets[0]).toEqual(table);
    expect(JSON.stringify(persisted)).not.toContain("analysisCopies");
    expect(root.querySelector(".sc-answer")?.textContent).toContain("22,0");
    expect(root.textContent).toContain("Ulazi su promijenjeni");
    open("reproduce");
    if (kind === "current") expect(root.querySelector(".sc-storage")?.textContent).toContain("privatnim bilješkama");
    else expect(root.textContent).toContain(table.origin);
    open("charts");
    if (kind === "current") {
      expect(root.querySelector(".sc-storage summary")?.textContent).toBe("Mjerenja · Lokalna analitička kopija");
    } else expect(root.textContent).toContain("Mjerenja · " + table.origin);
  },
);

it("uses the updated cell on returning to calculations and preserves the earlier result", () => {
  const { root, click, lastWrite } = review();
  click("sc-save");
  click("sc-cell");
  expect(root.querySelector(".sc-storage summary span")?.textContent).toBe(privateOrigin);
  expect(root.querySelector(".sc-storage")?.textContent).not.toContain("Lokalna analitička kopija");
  expect(root.querySelector(".sc-storage p")?.textContent).toContain("tablica i sve njezine veze");
  click("sc-edit-cell");
  root.querySelector<HTMLInputElement>("#ev-value")!.value = "35";
  click("ev-set-value");
  click("ev-calculate");
  expect(root.querySelector(".sc-answer")?.textContent).toContain("27,0");
  expect(root.textContent).toContain("Ulazi su promijenjeni");
  click("sc-save");
  expect(lastWrite().science.saved).toMatchObject([
    { inputs: ["35", "8"], value: "27,0", origin: privateOrigin },
    { inputs: ["20", "8"], value: "12,0", origin: privateOrigin },
  ]);
});

it("keeps the saved origin after removing a private source", () => {
  const { root, data, click, open } = review();
  click("sc-save");
  data.research.sets.length = 0;
  open("reproduce");
  expect(root.querySelector(".sc-storage")).toBeNull();
  expect(root.textContent).toContain(privateOrigin);
});

it("discloses server storage and persists the private origin of a new CSV import", () => {
  const { root, click, lastWrite } = review("evidence");
  click("sc-import");
  expect(root.textContent).toContain("na poslužitelju");
  const disclosure = root.querySelector<HTMLDetailsElement>(".d-card details.sc-storage")!;
  expect(disclosure.open).toBe(false);
  const summary = disclosure.querySelector("summary")!;
  expect(summary.textContent).toContain("bez osobnih podataka");
  expect(summary.textContent).toContain("Privatno na poslužitelju");
  summary.click();
  expect(disclosure.open).toBe(true);
  const notice = disclosure.textContent;
  for (const phrase of ["bez osobnih podataka", "lokalnoj kopiji", "privatne bilješke", "Podaci i dokazi"]) {
    expect(notice).toContain(phrase);
  }
  expect(notice).not.toContain("objema ulogama");
  root.querySelector<HTMLInputElement>("#sc-name")!.value = "Razlike";
  root.querySelector<HTMLTextAreaElement>("#sc-raw")!.value = "Naziv;Broj\nA;18\nB;5";
  click("sc-save-local");
  expect(lastWrite().research.sets[1]).toMatchObject({ name: "Razlike", analytical: true, origin: privateOrigin });
  expect(root.querySelector(".sc-answer")?.textContent).toContain("13,0");
  click("sc-save");
  expect(lastWrite().science.saved[0]).toMatchObject({ inputs: ["18", "5"], value: "13,0", origin: privateOrigin });
});
