// @vitest-environment jsdom
// "Što je novo" as it runs in the browser: react-dom/client over a stubbed fetch with invented answers.
import axe from "axe-core";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import ReleaseCard from "./ReleaseCard";
import { healthMessages } from "./messages.hr";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const t = healthMessages.release;
let root: Root | null = null;
let host: HTMLElement | null = null;
const settle = () => act(async () => { await new Promise((done) => setTimeout(done, 0)); });
const body = {
  apiVersion: "1.154.0",
  serverVersion: "1.154.0",
  minClientVersion: "0.1.0",
  release: { tag: "v1.154.0", commit: "3114d6703c71aabbccdd", builtAt: "2026-12-18T10:30:00.000Z" },
};

async function mount(response: () => Response | Promise<Response>, settled = true) {
  vi.stubGlobal("fetch", async () => response());
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => { root!.render(createElement(ReleaseCard)); });
  if (settled) await settle();
}

afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
  root = null; host = null;
  vi.unstubAllGlobals();
});

const audit = async () => {
  const r = await axe.run(host!, { rules: { region: { enabled: false }, "color-contrast": { enabled: false } } });
  expect(r.violations.map((v) => v.id)).toEqual([]);
};

describe("Što je novo, stanja", () => {
  it("učitavanje: kartica je zauzeta, još nema redaka", async () => {
    await mount(() => new Promise<Response>(() => {}), false);
    expect(host!.querySelector("ul")).toBeNull();
    await audit();
  });

  it("podaci: redci s oznakom izdanja i skraćenim zapisom", async () => {
    await mount(() => Response.json(body));
    expect(host!.querySelectorAll(`ul[aria-label="${t.table}"] > li`)).toHaveLength(3);
    expect(host!.textContent).toContain("v1.154.0");
    expect(host!.querySelector('[data-appearance-field="release-note"]')?.textContent).toBe(t.note);
    expect(host!.textContent).toContain("3114d67");
    expect(host!.textContent).not.toContain("3114d6703c71aabbccdd");
    await audit();
  });

  it("prazno: poruka, a nenavedeno se kaže riječju", async () => {
    await mount(() => Response.json({ ...body, release: { tag: null, commit: null, builtAt: null } }));
    expect(host!.textContent).toContain(t.empty);
    expect(host!.textContent).toContain(t.notReported);
    await audit();
  });

  it("greška: poruka s ponovnim pokušajem, ne prazan popis", async () => {
    await mount(() => Response.json({}, { status: 500 }));
    expect(host!.textContent).toContain(t.unavailable);
    expect(host!.querySelector("ul")).toBeNull();
    expect([...host!.querySelectorAll("button")].some((b) => b.textContent === t.retry)).toBe(true);
    await audit();
  });

  it("odbijeno (403): poruka o odbijanju, bez popisa", async () => {
    await mount(() => Response.json({ code: "forbidden" }, { status: 403 }));
    expect(host!.textContent).toContain(t.denied);
    expect(host!.querySelector("ul")).toBeNull();
    await audit();
  });
});
