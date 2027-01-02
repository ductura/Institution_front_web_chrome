// @vitest-environment jsdom
// Rubric on the edit page: read with its version, save with expectedVersion, a 409 never overwrites, and the
// "take over from another assignment" action fills the form without saving. Every name and text is invented.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { HostContext, type HostValue } from "../../context";
import { rubricLiveHr as live, rubricTakeHr as take } from "./messages.hr";
import type { Call } from "./port";
import RubricLive from "./RubricLive";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const HOST = { base: "/aplikacija", page: { path: "/nastavnik/moji-kolegiji" }, role: "teacher" } as unknown as HostValue;
const ok = (body: unknown) => ({ ok: true, status: 200, body });
const levels = (p: string) => [1, 2, 3].map((n) => ({ label: `${p} ${n}`, descriptor: "" }));
const crit = (id: string, title: string) => ({ id, title, levels: levels(title) });
const COURSES = { courses: [{ id: "c1", name: "Ogledni kolegij", academicYear: "2026/2027", aiPolicy: "prohibited",
  assignments: [{ id: "A1", title: "Ovaj zadatak" }, { id: "b2", title: "Drugi zadatak" }] }] };

describe("RubricLive", () => {
  let root: Root | undefined;
  afterEach(() => { act(() => root?.unmount()); document.body.innerHTML = ""; });

  async function mount(answer: (id: string, input: { params?: { assignmentId?: string }; body?: unknown }) => unknown) {
    // Like the server: the numbers answer with the version of the criteria read; none unless the test says otherwise.
    const versions = new Map<string, number>();
    const client = vi.fn(async (id: string, input: { params?: { assignmentId?: string }; body?: unknown }) => {
      const source = input.params?.assignmentId ?? "";
      const own = (await answer(id, input)) as { code?: string; body?: { version?: number; scale?: unknown } } | undefined;
      if (id === "teacher.assignment-rubric.get") versions.set(source, own?.body?.version ?? 0);
      if (id !== "teacher.assignment-rubric-scale.get" || own?.body?.scale || own?.code === "unavailable") return own;
      return ok({ version: versions.get(source), scale: [] });
    });
    const host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    await act(async () => { root?.render(h(HostContext.Provider, { value: HOST }, h(RubricLive, { assignmentId: "a1", client: client as unknown as Call }))); });
    return { host, client };
  }
  const button = (label: string) => [...document.querySelectorAll<HTMLButtonElement>("button")].find((b) => b.textContent === label)!;
  const type = async (el: HTMLInputElement | HTMLTextAreaElement, value: string) => {
    await act(async () => {
      const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
      Object.getOwnPropertyDescriptor(proto, "value")!.set!.call(el, value);
      el.dispatchEvent(new Event("input", { bubbles: true }));
    });
  };
  const titleInput = () => document.querySelector<HTMLInputElement>('input[maxlength="120"]')!;

  it("shows the current version and the saved criteria", async () => {
    await mount((id) => (id === "teacher.assignment-rubric.get" ? ok({ version: 3, criteria: [crit("k1", "Tema")] }) : ok({})));
    expect(document.body.textContent).toContain(live.version(3));
    expect(titleInput().value).toBe("Tema");
  });

  it("opens a level's description only when asked, or when it already has text", async () => {
    const own = crit("k1", "Tema");
    own.levels[0]!.descriptor = "Jasno postavljena.";
    await mount((id) => (id === "teacher.assignment-rubric.get" ? ok({ version: 1, criteria: [own] }) : ok({})));
    expect(document.querySelectorAll("textarea")).toHaveLength(1);
    await act(async () => { document.querySelector<HTMLButtonElement>('button[aria-label="Dodaj opis (Kriterij 1, Razina 2)"]')!.click(); });
    expect(document.querySelector('textarea[aria-label="Opis razine (Kriterij 1, Razina 2)"]')).not.toBeNull();
    expect(document.querySelectorAll("textarea")).toHaveLength(2);
  });

  it("saves with the version that was read and shows the new version only after the answer", async () => {
    const { client } = await mount((id, i) => id === "teacher.assignment-rubric.get" ? ok({ version: 3, criteria: [crit("k1", "Tema")] })
      : id === "teacher.assignment-rubric-scale.get" ? ok({ version: 3, scale: [] })
      : ok({ version: 4, criteria: (i.body as { criteria: unknown[] }).criteria }));
    await type(titleInput(), "Nova tema");
    await act(async () => { button(live.save).click(); });
    const put = client.mock.calls.find(([id]) => id === "teacher.assignment-rubric.put")!;
    expect(put[1]).toMatchObject({ params: { assignmentId: "a1" }, body: { expectedVersion: 3 } });
    expect(document.body.textContent).toContain(live.saved(4));
    expect(document.body.textContent).toContain(live.version(4));
  });

  it("locks the criteria while saving, so the confirmation matches what was sent", async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => { release = r; });
    await mount(async (id, i) => {
      if (id === "teacher.assignment-rubric.get") return ok({ version: 3, criteria: [crit("k1", "Tema")] });
      if (id === "teacher.assignment-rubric-scale.get") return ok({ version: 3, scale: [] });
      await gate;
      return ok({ version: 4, criteria: (i.body as { criteria: unknown[] }).criteria });
    });
    await act(async () => { button(live.save).click(); });
    expect(document.querySelector("fieldset")!.disabled).toBe(true);
    expect(titleInput().matches(":disabled")).toBe(true);
    await act(async () => { release(); await gate; });
    expect(titleInput().matches(":disabled")).toBe(false);
    expect(document.body.textContent).toContain(live.saved(4));
  });

  it("on 409 says so, overwrites nothing and reads the rubric again", async () => {
    let reads = 0;
    const { client } = await mount((id) => {
      if (id === "teacher.assignment-rubric.get") { reads += 1; return ok(reads === 1 ? { version: 3, criteria: [crit("k1", "Tema")] } : { version: 5, criteria: [crit("k9", "Tuđa izmjena")] }); }
      return { ok: false, status: 409, code: "conflict" };
    });
    await type(titleInput(), "Moja izmjena");
    await act(async () => { button(live.save).click(); });
    expect(client.mock.calls.filter(([id]) => id === "teacher.assignment-rubric.put")).toHaveLength(1);
    expect(reads).toBe(2);
    expect(titleInput().value).toBe("Tuđa izmjena");
    expect(document.body.textContent).toContain(live.version(5));
  });

  it("does not send an incomplete or an empty rubric", async () => {
    const { client } = await mount((id) => ok(id === "teacher.assignment-rubric.get" ? { version: 0, criteria: [] } : {}));
    expect(document.body.textContent).toContain(live.version(0));
    await act(async () => { button(live.save).click(); });
    expect(document.body.textContent).toContain(live.nothing);
    await act(async () => { button("Dodaj kriterij").click(); });
    await act(async () => { button(live.save).click(); });
    expect(document.body.textContent).toContain(live.summary);
    expect(client.mock.calls.some(([id]) => id === "teacher.assignment-rubric.put")).toBe(false);
  });

  it("a failed read is its own state with a retry, never an empty form", async () => {
    await mount(() => ({ ok: false, status: 503, code: "unavailable" }));
    expect(document.querySelector('[role="alert"]')?.textContent).toBe(live.unavailable);
    expect(document.querySelector("input")).toBeNull();
    expect(button(live.retry)).toBeTruthy();
  });

  it("an unknown assignment reads as missing", async () => {
    await mount(() => ({ ok: false, status: 404, code: "not_found" }));
    expect(document.querySelector('[role="alert"]')?.textContent).toBe(live.missing);
  });

  it("takes the criteria of another assignment into the form without saving, and they stay editable", async () => {
    const { client } = await mount((id, i) => {
      if (id === "teacher.courses.get") return ok(COURSES);
      if (id === "teacher.assignment-rubric.get") return ok(i.params?.assignmentId === "b2" ? { version: 2, criteria: [crit("src", "Iz drugog")] } : { version: 1, criteria: [crit("k1", "Tema")] });
      return ok({});
    });
    await act(async () => { button(take.action).click(); });
    const select = document.querySelector("select")!;
    expect([...select.options].map((o) => o.textContent)).toEqual([take.choose, "Ogledni kolegij: Drugi zadatak"]);
    await act(async () => { select.value = "b2"; select.dispatchEvent(new Event("change", { bubbles: true })); });
    await act(async () => { button(take.take).click(); });
    expect(titleInput().value).toBe("Iz drugog");
    expect(document.body.textContent).toContain(take.taken(1));
    expect(client.mock.calls.some(([id]) => id === "teacher.assignment-rubric.put")).toBe(false);
    await type(titleInput(), "Iz drugog, uređeno");
    expect(titleInput().value).toBe("Iz drugog, uređeno");
  });

  it("cannot save while another rubric is being taken, so the confirmation matches the form", async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => { release = r; });
    const { client } = await mount(async (id, i) => {
      if (id === "teacher.courses.get") return ok(COURSES);
      if (id === "teacher.assignment-rubric.get" && i.params?.assignmentId === "b2") { await gate; return ok({ version: 2, criteria: [crit("src", "Iz drugog")] }); }
      if (id === "teacher.assignment-rubric.get") return ok({ version: 1, criteria: [crit("k1", "Tema")] });
      return ok({ version: 2, criteria: [] });
    });
    await act(async () => { button(take.action).click(); });
    const select = document.querySelector("select")!;
    await act(async () => { select.value = "b2"; select.dispatchEvent(new Event("change", { bubbles: true })); });
    await act(async () => { button(take.take).click(); });
    expect(button(live.save).disabled).toBe(true);
    await act(async () => { button(live.save).click(); });
    expect(client.mock.calls.some(([id]) => id === "teacher.assignment-rubric.put")).toBe(false);
    await act(async () => { release(); await gate; });
    expect(titleInput().value).toBe("Iz drugog");
    expect(button(live.save).disabled).toBe(false);
  });

  it("a source answer that arrives after the page is gone does not touch the form or save anything", async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => { release = r; });
    const { client } = await mount(async (id, i) => {
      if (id === "teacher.courses.get") return ok(COURSES);
      if (id === "teacher.assignment-rubric.get" && i.params?.assignmentId === "b2") { await gate; return ok({ version: 2, criteria: [crit("src", "Iz drugog")] }); }
      return ok({ version: 1, criteria: [crit("k1", "Tema")] });
    });
    await act(async () => { button(take.action).click(); });
    const select = document.querySelector("select")!;
    await act(async () => { select.value = "b2"; select.dispatchEvent(new Event("change", { bubbles: true })); });
    await act(async () => { button(take.take).click(); });
    act(() => root?.unmount());
    root = undefined;
    await act(async () => { release(); await gate; });
    expect(document.body.textContent).not.toContain("Iz drugog");
    expect(client.mock.calls.some(([id]) => id === "teacher.assignment-rubric.put")).toBe(false);
  });

  it("says when the chosen assignment has no rubric and keeps the form as it was", async () => {
    await mount((id, i) => {
      if (id === "teacher.courses.get") return ok(COURSES);
      return ok(i.params?.assignmentId === "b2" ? { version: 0, criteria: [] } : { version: 1, criteria: [crit("k1", "Tema")] });
    });
    await act(async () => { button(take.action).click(); });
    const select = document.querySelector("select")!;
    await act(async () => { select.value = "b2"; select.dispatchEvent(new Event("change", { bubbles: true })); });
    await act(async () => { button(take.take).click(); });
    expect(document.body.textContent).toContain(take.none);
    expect(titleInput().value).toBe("Tema");
  });

  it("an unreadable source list is an error, not an empty list", async () => {
    await mount((id) => (id === "teacher.courses.get" ? { ok: false, status: 503, code: "unavailable" } : ok({ version: 0, criteria: [] })));
    await act(async () => { button(take.action).click(); });
    expect(document.body.textContent).toContain(take.unavailable);
    expect(document.querySelector("select")).toBeNull();
  });

  const scaled = (id: string, i: { body?: unknown }) => id === "teacher.assignment-rubric.get" ? ok({ version: 3, criteria: [crit("k1", "Tema")] })
    : id === "teacher.assignment-rubric-scale.get" ? ok({ version: 3, scale: [{ id: "k1", weight: 30, points: [0, 2.5, 5] }] })
    : ok({ version: 4, criteria: (i.body as { criteria: unknown[] }).criteria });
  const inputOf = (label: string) => document.querySelector<HTMLInputElement>(`input[aria-label="${label}"]`)!;
  const sent = (client: { mock: { calls: unknown[][] } }) => (client.mock.calls.find(([id]) => id === "teacher.assignment-rubric.put")![1] as { body: { scale?: unknown } }).body;

  it("shows the stored weight and points and sends them back as typed, without any sum (OC-4)", async () => {
    const { client } = await mount(scaled);
    expect(inputOf("Težina (%) (Kriterij 1)").value).toBe("30");
    expect(inputOf("Bodovi (Kriterij 1, Razina 2)").value).toBe("2,5");
    await type(inputOf("Težina (%) (Kriterij 1)"), "40");
    await act(async () => { button(live.save).click(); });
    expect(sent(client).scale).toEqual([{ id: "k1", weight: 40, points: [0, 2.5, 5] }]);
    expect(document.body.textContent).not.toMatch(/Ukupno|Zbroj/);
  });

  it("sends nothing while a weight is out of range or a level lacks its points", async () => {
    const { client } = await mount(scaled);
    await type(inputOf("Težina (%) (Kriterij 1)"), "101");
    await type(inputOf("Bodovi (Kriterij 1, Razina 3)"), "");
    await act(async () => { button(live.save).click(); });
    expect(client.mock.calls.some(([id]) => id === "teacher.assignment-rubric.put")).toBe(false);
    expect(document.body.textContent).toContain("Cijeli broj od 1 do 100.");
  });

  it("removes the numbers with an empty list when both boxes are cleared", async () => {
    const { client } = await mount(scaled);
    const boxes = [...document.querySelectorAll<HTMLInputElement>('input[type="checkbox"]')];
    for (const box of boxes) await act(async () => { box.click(); });
    expect(document.body.textContent).toContain("Opisna rubrika, bez bodova.");
    await act(async () => { button(live.save).click(); });
    expect(sent(client).scale).toEqual([]);
  });

  it("allows no edit, take over or save until the numbers are read, then keeps them", async () => {
    let down = true;
    const { client } = await mount((id, i) => id === "teacher.assignment-rubric-scale.get" && down ? { ok: false, status: 503, code: "unavailable" } : scaled(id, i));
    expect(document.body.textContent).toContain(live.scaleUnavailable);
    expect(document.querySelector("input, textarea, select")).toBeNull();
    expect([...document.querySelectorAll("button")].map((b) => b.textContent)).toEqual([live.retry]);
    down = false;
    await act(async () => { button(live.retry).click(); });
    await act(async () => { button(live.save).click(); });
    expect(sent(client).scale).toEqual([{ id: "k1", weight: 30, points: [0, 2.5, 5] }]);
  });

  it("takes nothing over when the source's numbers cannot be read", async () => {
    await mount((id, i) => {
      if (id === "teacher.courses.get") return ok({ courses: [{ name: "Kolegij", assignments: [{ id: "b2", title: "Drugi" }] }] });
      const other = (i as { params?: { assignmentId?: string } }).params?.assignmentId === "b2";
      return id === "teacher.assignment-rubric-scale.get" && other ? { ok: false, status: 503, code: "unavailable" } : scaled(id, i);
    });
    await act(async () => { button(take.action).click(); });
    const select = document.querySelector("select")!;
    await act(async () => { select.value = "b2"; select.dispatchEvent(new Event("change", { bubbles: true })); });
    await act(async () => { button(take.take).click(); });
    expect(document.body.textContent).toContain(take.unavailable);
    expect(inputOf("Težina (%) (Kriterij 1)").value).toBe("30");
  });
});
