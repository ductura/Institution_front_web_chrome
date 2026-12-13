// @vitest-environment jsdom
// NAST-4: the revision plan over the in-memory example port. Invented text only.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";

import DoradaPlan from "./DoradaPlan";
import { buildProof, confirmPlan, itemState, openCount, versionChips, type DoradaData } from "./model";
import { examplePort } from "./port";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
let host: HTMLElement | null = null;
afterEach(() => { act(() => root?.unmount()); host?.remove(); root = null; host = null; });

async function mount() {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => { root!.render(h(DoradaPlan, { documentId: "izmisljeni-rad", port: examplePort() })); });
  return host;
}
const click = async (el: Element | undefined) => { await act(async () => { (el as HTMLElement).click(); }); };
const button = (name: string) => [...host!.querySelectorAll("button")].find((b) => b.textContent === name);

describe("model", () => {
  const data = examplePort().read("x");
  it("derives the item state from the newest proof", async () => {
    const d = await data;
    expect(d.items.map((i) => itemState(i, d.proofs))).toEqual(["waiting", "open", "open"]);
    expect(openCount(d)).toBe(2);
  });
  it("needs an open item and a future deadline to confirm", async () => {
    const d = await data;
    expect(confirmPlan(d, "", "2026-12-13")).toEqual({ ok: false, error: "dueRequired" });
    expect(confirmPlan(d, "2026-12-01", "2026-12-13")).toEqual({ ok: false, error: "pastDue" });
    expect(confirmPlan(d, "2026-12-20", "2026-12-13")).toEqual({ ok: true, due: "2026-12-20" });
    const none: DoradaData = { ...d, items: [] };
    expect(confirmPlan(none, "2026-12-20", "2026-12-13")).toEqual({ ok: false, error: "emptyPlan" });
  });
  it("keeps the last four versions as chips", () => {
    expect(versionChips(6, 6).map((c) => c.label)).toEqual(["V3", "V4", "V5", "V6"]);
    expect(versionChips(2, 2).map((c) => c.label)).toEqual(["V1", "V2"]);
  });
  it("asks for a reason, and for a changed passage unless the text is kept", () => {
    expect(buildProof({ kind: "keep", why: " ", after: "", before: "" })).toEqual({ ok: false, error: "emptyWhy" });
    expect(buildProof({ kind: "edit", why: "x", after: "", before: "" })).toEqual({ ok: false, error: "emptyAfter" });
    expect(buildProof({ kind: "keep", why: "Tako je ispravno.", after: "", before: "" })).toEqual({ ok: true, why: "Tako je ispravno." });
  });
});

describe("DoradaPlan", () => {
  it("shows the plan, version chips and evidence states without a dot or a bar", async () => {
    const el = await mount();
    expect(el.querySelector("h2")?.textContent).toBe("Plan dorade");
    expect([...el.querySelectorAll("ol li")].map((l) => l.textContent)).toEqual(["V1", "V2", "V3"]);
    expect(el.textContent).toContain("Čeka pregled");
    expect(el.textContent).toContain("Otvoreno");
    expect(el.textContent).not.toMatch(/[·•]/);
  });
  it("accepts a waiting revision and returns it only with a reason", async () => {
    const el = await mount();
    await click(button("Vrati na doradu"));
    expect(el.querySelector("[role=alert]")?.textContent).toContain("što još treba doraditi");
    await click(button("Prihvati doradu"));
    expect(el.textContent).toContain("Prihvaćeno");
  });
  it("sends Zadrži tekst for an open item and then waits for review", async () => {
    const el = await mount();
    await click(button("Zadrži tekst"));
    await click([...el.querySelectorAll("button")].filter((b) => b.textContent === "Zatraži pregled").at(-1));
    expect(el.textContent).toContain("Dodaj kratko obrazloženje");
  });
  it("pins an item and confirms the plan with a deadline", async () => {
    const el = await mount();
    await click(button("Uvrsti u plan dorade"));
    expect(button("Uvrsti u plan dorade")).toBeUndefined();
    await click(button("Potvrdi plan"));
    expect(el.textContent).toContain("Upišite rok za doradu");
    expect(el.textContent).toContain("za sada se ne spremaju");
  });
});
