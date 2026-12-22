// @vitest-environment jsdom
// "Sigurnosne kopije" as it runs in the browser: react-dom/client over a stubbed fetch with invented answers.
import axe from "axe-core";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import BackupsCard from "./BackupsCard";
import { healthMessages } from "./messages.hr";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const t = healthMessages.backups;
let root: Root | null = null;
let host: HTMLElement | null = null;
const settle = () => act(async () => { await new Promise((done) => setTimeout(done, 0)); });
const recent = new Date(Date.now() - 3_600_000).toISOString();
const body = {
  lastSuccess: { at: recent, bytes: 2048, durationMs: 900, databases: 1 },
  offsite: null,
  lastFailure: null,
  lastRestore: { at: recent, ok: true, durationMs: 4000 },
};

async function mount(response: () => Response | Promise<Response>, settled = true) {
  vi.stubGlobal("fetch", async () => response());
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => { root!.render(createElement(BackupsCard)); });
  if (settled) await settle();
}

afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
  root = null; host = null;
  vi.unstubAllGlobals();
});

/** The rows of the copies: a named list, never a table that turns into cards on a phone. */
const list = () => host!.querySelector(`ul[aria-label="${t.table}"]`);

const audit = async () => {
  const r = await axe.run(host!, { rules: { region: { enabled: false }, "color-contrast": { enabled: false } } });
  expect(r.violations.map((v) => v.id)).toEqual([]);
};

describe("Sigurnosne kopije, stanja", () => {
  it("učitavanje: kartica je zauzeta, još nema redaka", async () => {
    await mount(() => new Promise<Response>(() => {}), false);
    expect(list()).toBeNull();
    await audit();
  });

  it("podaci: redci sa zadnjom kopijom i probom povrata, bez upozorenja", async () => {
    await mount(() => Response.json(body));
    expect(list()?.querySelectorAll("li").length).toBeGreaterThan(1);
    expect(host!.textContent).toContain(t.lastCopy);
    expect(host!.textContent).toContain(t.lastRestore);
    expect(host!.textContent).not.toContain("starija");
    expect(host!.querySelectorAll('[data-tone="bad"]').length).toBe(0);
    await audit();
  });

  it("zastarjela kopija: upozorenje riječju", async () => {
    await mount(() => Response.json({ ...body, lastSuccess: { ...body.lastSuccess, at: "2020-01-01T00:00:00.000Z" } }));
    expect(host!.textContent).toContain("starija");
    expect(host!.querySelector('p[role="status"] [data-tone="bad"]')).not.toBeNull();
    await audit();
  });

  it("prazno: poruka, ne redci niti 'u redu'", async () => {
    await mount(() => Response.json({ lastSuccess: null, offsite: null, lastFailure: null, lastRestore: null }));
    expect(host!.textContent).toContain(t.empty);
    expect(list()).toBeNull();
    await audit();
  });

  it("greška: poruka s ponovnim pokušajem, ne prazan popis", async () => {
    await mount(() => Response.json({}, { status: 500 }));
    expect(host!.textContent).toContain(t.unavailable);
    expect(list()).toBeNull();
    expect([...host!.querySelectorAll("button")].some((b) => b.textContent === t.retry)).toBe(true);
    await audit();
  });

  it("odbijeno (403): poruka o odbijanju, bez redaka", async () => {
    await mount(() => Response.json({ code: "forbidden" }, { status: 403 }));
    expect(host!.textContent).toContain(t.denied);
    expect(list()).toBeNull();
    await audit();
  });
});
