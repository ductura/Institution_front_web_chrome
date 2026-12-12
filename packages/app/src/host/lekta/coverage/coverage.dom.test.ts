// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";

import CoveragePage from "./CoveragePage";
import { buildCoverage } from "./model";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const rows = buildCoverage(
  [{ id: "u", name: "Izmišljeno sveučilište", units: [
    { id: "a", name: "Fakultet A", programs: ["Studij Jedan"] },
    { id: "c", name: "Fakultet C", programs: [] },
  ] }],
  [{ id: "a-1", unitId: "a", programs: ["Studij Jedan"], status: "verified" }],
);

let root: Root | null = null;
let host: HTMLElement | null = null;
async function mount() {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => { root!.render(createElement(CoveragePage, { rows })); });
}
afterEach(() => { act(() => root?.unmount()); host?.remove(); root = null; host = null; });

describe("Pokrivenost profila", () => {
  it("shows the summary and an honest, disabled request for an institution without a profile; sends nothing", async () => {
    let fetched = 0;
    globalThis.fetch = (async () => { fetched += 1; return new Response("{}"); }) as typeof fetch;
    await mount();
    expect(host!.textContent).toContain("Ustanova s profilom: 1 od 2");
    const request = [...host!.querySelectorAll("button")].find((b) => b.textContent === "Zatraži svoj fakultet") as HTMLButtonElement;
    expect(request.disabled).toBe(true);
    expect(host!.textContent).toContain("poslužitelj za to još nema vlastitu rutu");
    await act(async () => { request.click(); });
    expect(fetched).toBe(0);
  });
  it("opens and closes the studies of a covered institution", async () => {
    await mount();
    const show = [...host!.querySelectorAll("button")].find((b) => b.textContent === "Prikaži studije") as HTMLButtonElement;
    await act(async () => { show.click(); });
    expect(host!.textContent).toContain("Studij Jedan");
    expect(host!.textContent).toContain("Potvrđeno");
    await act(async () => { show.click(); });
    expect(host!.textContent).not.toContain("Studiji: Fakultet A");
  });
});
