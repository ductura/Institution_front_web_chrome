// @vitest-environment jsdom
// NZ-6 on the screen: the filter "Prikaži produljenja za" (a name typed and picked, Daniel 8. 12.) keeps one student's extensions and those for all, and each
// card says what the student reads (behind its chevron); the reason of another teacher is said as hidden. The port is a fake.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";

import { HostContext, type HostValue } from "../../context";
import N13Extensions from "./Extensions";
import { FAKE_DATA, fakeN13Port } from "./fake-port";
import { besideRetry } from "@ductura/ui";
import { n13Messages as t } from "./messages.hr";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

HTMLDialogElement.prototype.showModal ??= function () { this.setAttribute("open", ""); };
HTMLDialogElement.prototype.close ??= function () { this.removeAttribute("open"); };
const openEditor = async (host: HTMLElement) => {
  await act(async () => [...host.querySelectorAll("button")].find(b => b.textContent === t.formTitle)!.click());
};
const HOST = { base: "/aplikacija", page: { path: "/nastavnik/moji-kolegiji" }, role: "teacher" } as unknown as HostValue;

describe("N13Extensions filter (NZ-6)", () => {
  let root: Root | undefined;
  afterEach(() => { act(() => root?.unmount()); root = undefined; document.body.innerHTML = ""; });

  const mount = async () => {
    const host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    await act(async () => { root?.render(h(HostContext.Provider, { value: HOST }, h(N13Extensions, { assignmentId: "a-1", port: fakeN13Port() }))); });
    return host;
  };
  const cards = (host: HTMLElement) => [...host.querySelectorAll("[data-testid='n13-extension']")];
  /** Each row as [student, line, ...the lines under it]. */
  const rows = async (host: HTMLElement) => {
    return cards(host).map((card) => {
      const body = card.querySelector("summary")!;
      return [body.children[0]!.textContent, body.children[1]!.textContent, ...[...card.querySelectorAll("p")].map((p) => p.textContent)];
    });
  };

  it("narrows to one student plus the extensions for all, and back", async () => {
    const host = await mount();
    expect(await rows(host)).toHaveLength(2);
    await pick(host, "horv", "Ana Horvat", t.filter);
    expect((await rows(host)).map((r) => r[0])).toEqual([t.allStudents]);
    expect((await rows(host))[0]![1]).toContain(`${t.due} 14. 11. 2026. u 23:59`);
    await pick(host, "dora", "Dora Matić", t.filter);
    expect(await rows(host)).toHaveLength(2);
    await type(host, "", t.filter);
    expect(await rows(host)).toHaveLength(2);
    expect(host.textContent).not.toContain(t.filterEmpty);
  });

  it("shows the new deadline and keeps the previous date in the disclosure", async () => {
    const host = await mount();
    const [first] = await rows(host);
    expect(first![1]).toBe(`${t.due} 12. 11. 2026. u 23:59`);
    expect(first![2]).toBe(`${t.oldDue} 8. 11. 2026. u 23:59`);
    expect(first![1]).not.toContain(t.oldDue);
    const details = cards(host)[0]!.querySelector("details")!;
    expect(details.open).toBe(false);
    details.querySelector("summary")!.click();
    expect(details.open).toBe(true);
  });

  it("says what the student reads, with the reason or that it is hidden from this teacher", async () => {
    const host = await mount();
    const [own, other] = await rows(host);
    expect(own).toContain("Student vidi: Bio 8. 11. 2026. u 23:59, razlog: Opravdan razlog");
    expect(own).not.toContain(t.studentSeesHidden);
    expect(other).toContain("Student vidi: Bio 12. 11. 2026. u 23:59, razlog: (nije prikazano Vama)");
    expect(other).toContain(t.studentSeesHidden);
  });

  it("NF-N13-POSTOJECE: says under the field that the chosen student already has an extension, with the latest deadline", async () => {
    const host = await mount();
    await openEditor(host);
    const line = () => host.querySelector("[data-testid='n13-existing-extension']")?.textContent ?? null;
    expect(line()).toBeNull();
    await pick(host, "dora", "Dora Matić");
    expect(line()).toBe("Već ima produljenje do 14. 11. 2026.");
    await type(host, "Dora Mati");
    expect(line()).toBeNull();
  });

  it("NAS-R14: warns with the submission time when a student who already submitted is chosen, and for all", async () => {
    const host = await mount();
    await openEditor(host);
    const warn = () => host.querySelector("[data-testid='n13-existing-submission']")?.textContent ?? null;
    expect(warn()).toBeNull();
    await act(async () => { host.querySelector<HTMLInputElement>("input[value='all']")!.click(); });
    expect(warn()).toContain("Predaja već postoji kod 1 studenta");
    await act(async () => { host.querySelector<HTMLInputElement>("input[value='one']")!.click(); });
    expect(warn()).toBeNull();
    await pick(host, "babic", "Marko Babić");
    expect(warn()).toContain("Predaja studenta Marko Babić već postoji (zatraženo 8. 11. 2026. u 22:15)");
    await pick(host, "ana", "Ana Horvat");
    expect(warn()).toBeNull();
  });
});

/** Types into "Student" (Daniel 8. 12.: the teacher types a name instead of scrolling to it). */
const studentInput = (host: HTMLElement, label: string = t.student) => host.querySelector<HTMLInputElement>(`input[role='combobox'][aria-label='${label}']`)!;
const type = async (host: HTMLElement, value: string, label: string = t.student) => {
  const input = studentInput(host, label);
  await act(async () => {
    input.focus();
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
};
const offered = (host: HTMLElement) => [...host.querySelectorAll("[role='option']")].map((o) => o.textContent);
const pick = async (host: HTMLElement, query: string, name: string, label: string = t.student) => {
  await type(host, query, label);
  const option = [...host.querySelectorAll<HTMLElement>("[role='option']")].find((o) => o.textContent === name)!;
  await act(async () => { option.click(); });
};

describe("N13Extensions student field (typeahead)", () => {
  let root: Root | undefined;
  afterEach(() => { act(() => root?.unmount()); root = undefined; document.body.innerHTML = ""; });
  const mount = async (port = fakeN13Port()) => {
    const host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    await act(async () => { root?.render(h(HostContext.Provider, { value: HOST }, h(N13Extensions, { assignmentId: "a-1", port }))); });
    return host;
  };

  it("tells two students of the same name apart by the group", async () => {
    const students = [
      { studentId: "s-1", name: "Ana Horvat", groupName: "S1" }, { studentId: "s-5", name: "Ana Horvat" },
      { studentId: "s-4", name: "Dora Matić", groupName: "S1" },
    ];
    const host = await mount(fakeN13Port({ kind: "ready", data: { ...FAKE_DATA, students } }));
    await openEditor(host);
    await type(host, "horvat");
    expect(offered(host)).toEqual(["Ana Horvat (S1)", "Ana Horvat (bez grupe)"]);
    await type(host, "matic");
    expect(offered(host)).toEqual(["Dora Matić"]);
  });

  it("narrows the offered students as the teacher types, ignoring case and diacritics", async () => {
    const host = await mount();
    await openEditor(host);
    await type(host, "MATIC");
    expect(offered(host)).toEqual(["Dora Matić"]);
    await type(host, "bab");
    expect(offered(host)).toEqual(["Marko Babić"]);
    await type(host, "nitko");
    expect(offered(host)).toEqual([]);
    expect(host.textContent).toContain(t.studentNone);
  });

  it("records the chosen student and forgets them once the name is changed", async () => {
    const drafts: unknown[] = [];
    const host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    const port = fakeN13Port(undefined, (draft) => { drafts.push(draft); return { kind: "nepoznato" }; });
    await act(async () => { root?.render(h(HostContext.Provider, { value: HOST }, h(N13Extensions, { assignmentId: "a-1", port }))); });
    await openEditor(host);
    await pick(host, "dora", "Dora Matić");
    expect(studentInput(host).value).toBe("Dora Matić");
    await type(host, "Dora Mati");
    const save = [...host.querySelectorAll("button")].find((b) => b.textContent === t.save)!;
    await act(async () => { save.click(); });
    expect(drafts).toEqual([]);
    expect(host.textContent).toContain(t.missing);
  });
});

describe("N13Extensions late exceptions (NZ-5, variant B)", () => {
  let root: Root | undefined;
  afterEach(() => { act(() => root?.unmount()); root = undefined; document.body.innerHTML = ""; });
  const exception = { id: "x-1", studentId: "s-4", untilAt: "2026-11-20T22:59:00.000Z", reasonId: "technical", createdBy: "t-1", createdAt: "2026-11-09T08:00:00.000Z" } as const;
  const mount = async (late: unknown) => {
    const host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    await act(async () => { root?.render(h(HostContext.Provider, { value: HOST }, h(N13Extensions, { assignmentId: "a-1", port: fakeN13Port(), readLate: late as never }))); });
    return host;
  };

  it("lists a recorded exception with the mark „iznimka”, the student and the deadline", async () => {
    const host = await mount(async () => ({ kind: "ready", exceptions: [exception] }));
    const li = host.querySelector(`section[aria-label='${t.lateTitle}']`)!.querySelector("li")!;
    expect(li.textContent).toContain("Dora Matić");
    expect(li.textContent).toContain(t.lateMark);
    expect(li.textContent).toContain("Tehnička poteškoća");
    expect(li.textContent).toContain("20. 11. 2026. u 23:59");
  });
  it("says so when the read fails, and says none when there are none", async () => {
    expect((await mount(async () => ({ kind: "nepoznato" }))).textContent).toContain(besideRetry(t.lateUnavailable));
    act(() => root?.unmount()); document.body.innerHTML = "";
    const host = await mount(async () => ({ kind: "ready", exceptions: [] }));
    expect(host.textContent).toContain(t.lateEmpty);
    expect(host.textContent).not.toContain(besideRetry(t.lateUnavailable));
  });
});

describe("N13Extensions quick steps (+1 / +3 / +7 days)", () => {
  let root: Root | undefined;
  afterEach(() => { act(() => root?.unmount()); root = undefined; document.body.innerHTML = ""; });
  const mount = async (port = fakeN13Port()) => {
    const host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    await act(async () => { root?.render(h(HostContext.Provider, { value: HOST }, h(N13Extensions, { assignmentId: "a-1", port }))); });
    await openEditor(host);
    return host;
  };
  const step = (host: HTMLElement, days: number) => [...host.querySelectorAll<HTMLButtonElement>("[data-testid='n13-quick'] button")].find((b) => b.textContent === t.quickStep(days))!;
  const due = (host: HTMLElement) => host.querySelector<HTMLInputElement>("input[type='datetime-local']")!.value;

  it("offers the three steps, waits for a student when one is needed, and fills the field from the deadline now in force", async () => {
    const host = await mount();
    expect([1, 3, 7].map((d) => step(host, d).textContent)).toEqual(["+1 dan", "+3 dana", "+7 dana"]);
    expect(step(host, 1).disabled).toBe(true);
    await pick(host, "dora", "Dora Matić");
    expect(step(host, 1).disabled).toBe(false);
    expect(host.querySelector("[data-testid='n13-quick']")!.textContent).toContain("14. 11. 2026. u 23:59");
    await act(async () => { step(host, 3).click(); });
    expect(due(host)).toBe("2026-11-17T23:59");
    await act(async () => { step(host, 7).click(); });
    expect(due(host)).toBe("2026-11-21T23:59");
  });

  it("works for all students at once and records exactly the filled deadline", async () => {
    const drafts: unknown[] = [];
    const host = await mount(fakeN13Port(undefined, (draft) => { drafts.push(draft); return { kind: "nepoznato" }; }));
    await act(async () => { host.querySelector<HTMLInputElement>("input[value='all']")!.click(); });
    await act(async () => { step(host, 1).click(); });
    expect(due(host)).toBe("2026-11-15T23:59");
    // the reason is still the teacher's own choice: without it nothing is recorded
    const save = [...host.querySelectorAll("button")].find((b) => b.textContent === t.save)!;
    await act(async () => { save.click(); });
    expect(drafts).toEqual([]);
    expect(host.textContent).toContain(t.missing);
  });

  it("says the steps are unavailable when the read gives no deadline", async () => {
    const host = await mount(fakeN13Port({ kind: "ready", data: { ...FAKE_DATA, context: { task: null, course: null, dueAt: null }, extensions: [] } }));
    expect(host.querySelector("[data-testid='n13-quick'] button")).toBeNull();
    expect(host.querySelector("[data-testid='n13-quick']")!.textContent).toBe(t.quickNone);
  });

  it("hides the steps when the extensions could not be read, instead of using the original deadline", async () => {
    const host = await mount(fakeN13Port({ kind: "ready", data: { ...FAKE_DATA, extensions: null } }));
    expect(host.querySelector("[data-testid='n13-quick'] button")).toBeNull();
    expect(host.querySelector("[data-testid='n13-quick']")!.textContent).toBe(t.quickNone);
  });
});
