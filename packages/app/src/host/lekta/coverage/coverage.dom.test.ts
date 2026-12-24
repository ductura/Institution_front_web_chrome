// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import CoveragePage from "./CoveragePage";
import { buildCoverage } from "./model";
import type { SendOutcome } from "./requests";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const rows = buildCoverage(
  [{ id: "u", name: "Ogledno sveučilište", units: [
    { id: "a", name: "Fakultet A", programs: ["Studij Jedan"] },
    { id: "c", name: "Fakultet C", programs: [] },
  ] }],
  [{ id: "a-1", unitId: "a", programs: ["Studij Jedan"], status: "verified" }],
);

let root: Root | null = null;
let host: HTMLElement | null = null;
async function mount(props: Record<string, unknown> = {}) {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => { root!.render(createElement(CoveragePage, { rows, ...props })); });
}
afterEach(() => { act(() => root?.unmount()); host?.remove(); root = null; host = null; vi.unstubAllGlobals(); });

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
  it("sends only the institution's name for an institution without a profile and says it is on the list", async () => {
    const sent: string[] = [];
    await mount({ send: async (name: string): Promise<SendOutcome> => { sent.push(name); return { kind: "sent" }; } });
    expect(host!.textContent).toContain("Ustanova s profilom: 1 od 2");
    expect(requestButton().disabled).toBe(false);
    await act(async () => { requestButton().click(); });
    expect(sent).toEqual(["Fakultet C"]);
    expect(host!.textContent).toContain("Zahtjev za ustanovu Fakultet C je na listi čekanja");
  });
  it("never says sent when the server refuses: too many requests is said as it is", async () => {
    await mount({ send: async (): Promise<SendOutcome> => ({ kind: "tooMany" }) });
    await act(async () => { requestButton().click(); });
    expect(host!.textContent).toContain("Previše zahtjeva");
    expect(host!.textContent).not.toContain("je na listi čekanja. Šalje");
  });
  it("says the outcome is not known when the answer is lost, and lets the same request be sent again", async () => {
    await mount({ send: async (): Promise<SendOutcome> => ({ kind: "unconfirmed" }) });
    await act(async () => { requestButton().click(); });
    expect(host!.textContent).toContain("Nije poznato je li zahtjev zaprimljen.");
    expect(host!.textContent).not.toContain("je na listi čekanja. Šalje");
    expect(requestButton().disabled).toBe(false);
  });
  it("never calls app-admin.*: opening makes no request, and the button only lekta.faculty-requests.post", async () => {
    const calls: string[] = [];
    vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
      calls.push(`${init?.method ?? "GET"} ${new URL(input instanceof Request ? input.url : String(input), "http://localhost").pathname}`);
      return new Response(null, { status: 204 });
    });
    await mount();
    expect(calls).toEqual([]);
    await act(async () => { requestButton().click(); });
    expect(calls).toEqual(["POST /api/v1/lekta/faculty-requests"]);
    expect(host!.textContent).not.toContain("Zahtjevi za profil na listi čekanja");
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
