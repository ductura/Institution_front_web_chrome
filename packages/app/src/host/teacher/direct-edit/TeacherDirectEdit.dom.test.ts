// @vitest-environment jsdom
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";

import { ANCHOR, fakeTeacherEditPort, sentEdit } from "./fake-port";
import TeacherDirectEdit, { type TeacherDirectEditProps } from "./TeacherDirectEdit";
import { directEditMessages as text } from "./messages.hr";
import type { TeacherEditPort } from "./model";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function port(enabled: boolean) {
  const p = fakeTeacherEditPort(enabled);
  return { p, submits: p.submits };
}

describe("TeacherDirectEdit sklop (PM2-R04)", () => {
  let root: Root | undefined;
  afterEach(() => { act(() => root?.unmount()); document.body.innerHTML = ""; });
  const mount = async (p: TeacherEditPort, writable?: boolean) => {
    const host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    await act(async () => { root?.render(h(TeacherDirectEdit, { assignmentId: "doc-demo-1", port: p, segments: [], writable })); });
    return host;
  };

  it("student ga nije dopustio: polja nema", async () => {
    const host = await mount(port(false).p);
    expect(host.querySelector("textarea")).toBeNull();
    expect(host.textContent).toContain(text.locked);
  });
  it("dopušteno i s rutom: polje postoji", async () => {
    const host = await mount(port(true).p);
    expect(host.querySelector("textarea")).not.toBeNull();
  });
  it("dopušteno, a ruta za pisanje ne postoji: polja nema i to piše", async () => {
    const { p, submits } = port(true);
    const host = await mount(p, false);
    expect(host.querySelector("textarea")).toBeNull();
    expect(host.textContent).toContain(text.noRoute);
    expect(submits).toEqual([]);
  });
  it("je montirana na stranicu nastavnikova rada", () => {
    const pages = readFileSync(join(import.meta.dirname, "../work/pages.tsx"), "utf8");
    expect(pages).toMatch(/<TeacherDirectEdit\b/);
    // ED-NASTAVNIK-UZIVO: while the server has no write route the dead area is not drawn at all.
    expect(pages).toMatch(/TEACHER_EDIT_WRITABLE\s*\?\s*<TeacherDirectEdit\b/);
    expect(pages).not.toMatch(/writable=\{TEACHER_EDIT_WRITABLE\}/);
  });
});

describe("TeacherDirectEdit: slanje prijedlogom (ARH-E6)", () => {
  let root: Root | undefined;
  let host: HTMLElement;
  afterEach(() => { act(() => root?.unmount()); document.body.innerHTML = ""; });
  const draw = (p: TeacherEditPort, over: Partial<TeacherDirectEditProps> = {}) => act(async () => {
    root?.render(h(TeacherDirectEdit, { assignmentId: "doc-demo-1", port: p, segments: [], anchor: ANCHOR, ...over }));
  });
  const mount = async (p: TeacherEditPort, over?: Partial<TeacherDirectEditProps>) => {
    host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    await draw(p, over);
  };
  const field = () => host.querySelector("textarea")!;
  const button = (name: string) => [...host.querySelectorAll("button")].find((b) => b.textContent?.includes(name));
  const press = (name: string) => act(async () => { button(name)!.click(); });
  const type = (value: string) => act(async () => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(field(), value);
    field().dispatchEvent(new Event("input", { bubbles: true }));
  });

  it("bez označenog dijela polje je samo za čitanje i kaže što učiniti", async () => {
    await mount(port(true).p, { anchor: null });
    expect(field().readOnly).toBe(true);
    expect(host.textContent).toContain(text.selectFirst);
  });

  it("šalje izmijenjenu oznaku i prikazuje je na popisu", async () => {
    const { p, submits } = port(true);
    await mount(p);
    expect(field().value).toBe(ANCHOR.quote);
    expect(button(text.send)!.disabled).toBe(true);
    await type("novi dio");
    await press(text.send);
    expect(submits).toEqual([{ anchor: ANCHOR, text: "novi dio" }]);
    expect(host.textContent).toContain(text.sent);
    expect(host.textContent).toContain(text.waitsToApply);
    expect(field().value).toBe(ANCHOR.quote);
  });

  it("sukob ne briše upisani tekst ni ne šalje ponovno; nova oznaka ga preuzima", async () => {
    const { p } = port(true);
    let calls = 0;
    const stale: TeacherEditPort = { ...p, submitEdit: async () => { calls++; return { kind: "stale" }; } };
    await mount(stale);
    await type("novi dio");
    await press(text.send);
    expect(calls).toBe(1);
    expect(host.textContent).toContain(text.stale);
    expect(field().value).toBe("novi dio");
    const next = { ...ANCHOR, quote: "drugi dio", endHint: 16 };
    await draw(stale, { anchor: next });
    expect(host.querySelector("q")!.textContent).toBe(ANCHOR.quote);
    await press(text.retarget);
    expect(host.querySelector("q")!.textContent).toBe("drugi dio");
    expect(field().value).toBe("novi dio");
  });

  it("nepoznat ishod zaključava slanje dok se popis ne provjeri; kasno pristigla izmjena ne šalje se drugi put", async () => {
    const { p, submits } = port(true);
    let calls = 0;
    const lossy: TeacherEditPort = { ...p, submitEdit: async () => { calls++; throw new Error("mreža"); } };
    await mount(lossy);
    await type("novi dio");
    await press(text.send);
    expect(host.textContent).toContain(text.unknown);
    expect(field().readOnly).toBe(true);
    expect(field().value).toBe("novi dio");
    expect(button(text.send)).toBeUndefined();
    await press(text.check);
    expect(host.textContent).toContain(text.absent);
    expect(field().readOnly).toBe(false);
    // The first request reaches the server only now, and is already applied.
    p.rows.push(sentEdit("late", "novi dio", { state: "accepted" }));
    await press(text.send);
    expect(calls).toBe(1);
    expect(submits).toEqual([]);
    expect(host.textContent).toContain(text.already);
    expect(host.textContent).toContain(text.applied);
  });

  it("opoziv zaključava polje, a upisani tekst ostaje čitljiv", async () => {
    const { p, submits } = port(true);
    await mount(p);
    await type("novi dio");
    await p.write("doc-demo-1", false);
    await press(text.send);
    expect(submits).toEqual([]);
    expect(host.textContent!.split(text.revoked)).toHaveLength(2);
    expect(field().readOnly).toBe(true);
    expect(field().value).toBe("novi dio");
    expect(button(text.send)).toBeUndefined();
  });

  it("isključene izravne izmjene: poslano ostaje prijedlog o kojem odlučuje student", async () => {
    await mount(fakeTeacherEditPort(false, [sentEdit("a", "novi dio")]));
    expect(host.textContent).toContain(text.waitsForStudent);
    expect(host.querySelector("textarea")).toBeNull();
  });

  it("neučitan popis nije prazan popis", async () => {
    await mount({ ...port(true).p, list: async () => ({ kind: "unavailable" }) });
    expect(host.textContent).toContain(text.listFailed);
  });
});
