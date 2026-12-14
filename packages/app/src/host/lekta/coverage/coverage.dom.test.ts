// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";

import CoveragePage from "./CoveragePage";
import { buildCoverage } from "./model";
import type { ListOutcome, SendOutcome } from "./requests";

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
const none = async (): Promise<ListOutcome> => ({ kind: "ready", requests: [] });
async function mount(props: Record<string, unknown> = {}) {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => { root!.render(createElement(CoveragePage, { rows, readRequests: none, ...props })); });
}
afterEach(() => { act(() => root?.unmount()); host?.remove(); root = null; host = null; });

describe("Pokrivenost profila", () => {
  const requestButton = () => [...host!.querySelectorAll("button")].find((b) => b.textContent === "Zatraži svoj fakultet") as HTMLButtonElement;
  it("pages results and resets to the first match on a search without accents", async () => {
    await mount({ rows: Array.from({ length: 21 }, (_, i) => ({
      ...rows[0]!, unitId: String(i), name: i === 0 ? "Učilište" : "Fakultet " + i,
    })) });
    expect(host!.textContent).not.toContain("Fakultet 20");
    await act(async () => { Array.from(host!.querySelectorAll("button")).find(b => b.textContent === "Sljedeća")!.click(); });
    expect(host!.textContent).toContain("Fakultet 20");
    const input = host!.querySelector<HTMLInputElement>('input[name="institution"]')!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, "uciliste");
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    expect(host!.textContent).toContain("Učilište");
    expect(host!.textContent).not.toContain("Fakultet 20");
  });
  it("sends only the institution's name for an institution without a profile, says it is on the list and reloads the list", async () => {
    const sent: string[] = [];
    let reads = 0;
    await mount({
      send: async (name: string): Promise<SendOutcome> => { sent.push(name); return { kind: "sent" }; },
      readRequests: async (): Promise<ListOutcome> => { reads += 1; return { kind: "ready", requests: reads > 1 ? [{ facultyName: "Fakultet C", studyName: null, requestCount: 1, firstRequestedOn: "2026-12-01", lastRequestedOn: "2026-12-01" }] : [] }; },
    });
    expect(host!.textContent).toContain("Ustanova s profilom: 1 od 2");
    expect(host!.textContent).toContain("Nema zahtjeva na listi čekanja.");
    expect(requestButton().disabled).toBe(false);
    await act(async () => { requestButton().click(); });
    expect(sent).toEqual(["Fakultet C"]);
    expect(host!.textContent).toContain("Zahtjev za ustanovu Fakultet C je na listi čekanja");
    expect(host!.textContent).toContain("Cijela ustanova");
  });
  it("never says sent when the server refuses: too many requests is said as it is", async () => {
    await mount({ send: async (): Promise<SendOutcome> => ({ kind: "tooMany" }) });
    await act(async () => { requestButton().click(); });
    expect(host!.textContent).toContain("Previše zahtjeva");
    expect(host!.textContent).not.toContain("je na listi čekanja. Šalje");
  });
  it("says that the waiting list is for the application's administrator on 403 and offers a retry on failure, not an empty list", async () => {
    await mount({ readRequests: async (): Promise<ListOutcome> => ({ kind: "denied" }) });
    expect(host!.textContent).toContain("vidi samo administrator aplikacije");
    expect(host!.textContent).not.toContain("Nema zahtjeva");
    act(() => root?.unmount()); host?.remove();
    await mount({ readRequests: async (): Promise<ListOutcome> => ({ kind: "unavailable" }) });
    expect(host!.textContent).toContain("nije moguće učitati");
    expect([...host!.querySelectorAll("button")].some((b) => b.textContent === "Pokušaj ponovno")).toBe(true);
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
