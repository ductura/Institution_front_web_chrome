// @vitest-environment jsdom
// NZ-6 on the screen: the filter "Prikaži produljenja za" keeps one student's extensions and those for all, and each
// row says what the student reads; the reason of another teacher is said as hidden. The port is a fake.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { HostContext, type HostValue } from "../../context";
import N13Extensions from "./Extensions";
import { FAKE_DATA, FAKE_EXTENSIONS, fakeN13Port } from "./fake-port";
import { n13Messages as t } from "./messages.hr";
import type { N13Data, N13Port } from "./model";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const HOST = { base: "/aplikacija", page: { path: "/nastavnik" }, role: "teacher" } as unknown as HostValue;

describe("N13Extensions filter (NZ-6)", () => {
  let root: Root | undefined;
  afterEach(() => { act(() => root?.unmount()); root = undefined; document.body.innerHTML = ""; });

  const mount = async (data: N13Data = FAKE_DATA, port = fakeN13Port({ kind: "ready", data })) => {
    const host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    await act(async () => { root?.render(h(HostContext.Provider, { value: HOST }, h(N13Extensions, { assignmentId: "a-1", port }))); });
    return host;
  };
  const selectByLabel = (host: HTMLElement, label: string) => {
    const field = [...host.querySelectorAll("label")].find((l) => l.textContent === label);
    return field?.control as HTMLSelectElement | undefined;
  };
  const choose = async (host: HTMLElement, label: string, value: string) => {
    const select = selectByLabel(host, label)!;
    await act(async () => { select.value = value; select.dispatchEvent(new Event("change", { bubbles: true })); });
  };
  const scopeButtons = (host: HTMLElement) =>
    [...host.querySelectorAll<HTMLButtonElement>(`[role="group"][aria-label="${t.scope}"] button`)];
  const rows = (host: HTMLElement) => [...host.querySelectorAll("table tbody tr")].map((tr) => [tr.querySelector("th")!.textContent, tr.querySelectorAll("td")[0]!.textContent, ...[...tr.querySelectorAll("p")].map((p) => p.textContent)]);

  it("narrows to one student plus the extensions for all, and back", async () => {
    const host = await mount();
    expect(rows(host)).toHaveLength(2);
    await choose(host, t.filter, "s-1");
    expect(rows(host).map((r) => r.slice(0, 2))).toEqual([[t.allStudents, "14. 11. 2026. u 23:59"]]);
    await choose(host, t.filter, "s-4");
    expect(rows(host)).toHaveLength(2);
    await choose(host, t.filter, "");
    expect(rows(host)).toHaveLength(2);
    expect(host.textContent).not.toContain(t.filterEmpty);
  });

  it("shows the old deadline in its own column between the new deadline and the reason", async () => {
    const host = await mount();
    const heads = [...host.querySelectorAll("table thead th")].map((th) => th.textContent);
    expect(heads).toEqual([t.student, t.due, t.oldDue, t.reason]);
    const cells = [...host.querySelectorAll("table tbody tr")[0]!.querySelectorAll("td")].map((td) => td.textContent);
    expect(cells[1]).toBe("8. 11. 2026. u 23:59");
    expect(cells[2]).not.toContain(t.oldDue);
  });

  it("says what the student reads, with the reason or that it is hidden from this teacher", async () => {
    const host = await mount();
    const [own, other] = rows(host);
    expect(own).toContain("Student vidi: Bio 8. 11. 2026. u 23:59, razlog: Opravdan razlog");
    expect(own).not.toContain(t.studentSeesHidden);
    expect(other).toContain("Student vidi: Bio 12. 11. 2026. u 23:59, razlog: (nije prikazano Vama)");
    expect(other).toContain(t.studentSeesHidden);
  });

  it("preserves valid reasons and clears the all-students reason when selecting one student", async () => {
    const host = await mount();
    const [one, all] = scopeButtons(host);
    expect(one?.textContent).toBe(t.scopeOne);
    expect(one?.getAttribute("aria-pressed")).toBe("true");
    await choose(host, t.reason, "technical");
    await act(async () => { all!.focus(); all!.click(); });
    expect(all?.getAttribute("aria-pressed")).toBe("true");
    expect(document.activeElement).toBe(all);
    expect(selectByLabel(host, t.student)).toBeUndefined();
    expect(selectByLabel(host, t.reason)?.value).toBe("technical");

    await choose(host, t.reason, "all");
    await act(async () => { all!.click(); });
    expect(selectByLabel(host, t.reason)?.value).toBe("all");
    await act(async () => { one!.click(); });
    expect(one?.getAttribute("aria-pressed")).toBe("true");
    expect(selectByLabel(host, t.student)).toBeDefined();
    expect(selectByLabel(host, t.reason)?.value).toBe("");
    await act(async () => { all!.click(); });
    expect(selectByLabel(host, t.reason)?.value).toBe("");
  });

  it.each([{ students: null }, { students: [] }])("keeps all students selected when one student cannot be picked (%j)", async ({ students }) => {
    const host = await mount({ ...FAKE_DATA, students });
    const [one, all] = scopeButtons(host);
    expect(one?.disabled).toBe(true);
    expect(all?.getAttribute("aria-pressed")).toBe("true");
    expect(all?.textContent).toBe(t.scopeAll(students?.length ?? null));
    expect(selectByLabel(host, t.student)).toBeUndefined();
    if (students === null) expect(host.textContent).toContain(t.studentsUnavailable);
  });

  it("records both effective scopes with the selected deadline and valid reason", async () => {
    const record = vi.fn<N13Port["record"]>(async () => ({
      kind: "zabiljezeno", extension: FAKE_EXTENSIONS[0]!, existingSubmissionsUnchanged: false,
    }));
    const host = await mount(FAKE_DATA, { ...fakeN13Port(), record });
    const [one, all] = scopeButtons(host);
    const due = host.querySelector<HTMLInputElement>('input[type="datetime-local"]')!;
    const save = [...host.querySelectorAll("button")].find((button) => button.textContent === t.save)!;
    const setDue = async (value: string) => {
      await act(async () => {
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(due, value);
        due.dispatchEvent(new Event("input", { bubbles: true }));
      });
    };

    await act(async () => { all!.click(); });
    await choose(host, t.reason, "all");
    await setDue("2099-12-24T23:59");
    await act(async () => { save.click(); });
    expect(record).toHaveBeenLastCalledWith("a-1", {
      scope: "all", studentId: "", dueAt: "2099-12-24T22:59:00.000Z", reasonId: "all",
    });
    expect(host.textContent).toContain(t.recorded);

    await act(async () => { one!.click(); });
    await choose(host, t.student, "s-1");
    await choose(host, t.reason, "technical");
    await setDue("2099-12-25T23:59");
    await act(async () => { save.click(); });
    expect(record).toHaveBeenLastCalledWith("a-1", {
      scope: "one", studentId: "s-1", dueAt: "2099-12-25T22:59:00.000Z", reasonId: "technical",
    });
    expect(host.textContent).toContain(t.recorded);
    expect(record).toHaveBeenCalledTimes(2);
    expect([...host.querySelectorAll("a")].find((link) => link.textContent === t.cancel)?.getAttribute("href")).toBe("/aplikacija/nastavnik");
  });
  it("NAS-R14: warns with the submission time when a student who already submitted is chosen, and for all", async () => {
    const host = await mount();
    const warn = () => host.querySelector("[data-testid='n13-existing-submission']")?.textContent ?? null;
    expect(warn()).toBeNull();
    const [one, all] = scopeButtons(host);
    await act(async () => { all!.click(); });
    expect(warn()).toContain("Predaja već postoji kod 1 studenta");
    await act(async () => { one!.click(); });
    expect(warn()).toBeNull();
    await choose(host, t.student, "s-2");
    expect(warn()).toContain("Predaja studenta Marko Babić već postoji (zatraženo 8. 11. 2026. u 22:15)");
    await choose(host, t.student, "s-1");
    expect(warn()).toBeNull();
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
    const li = host.querySelector("#ki-h")!.parentElement!.querySelector("li")!;
    expect(li.textContent).toContain("Dora Matić");
    expect(li.textContent).toContain(t.lateMark);
    expect(li.textContent).toContain("Tehnička poteškoća");
    expect(li.textContent).toContain("20. 11. 2026. u 23:59");
  });
  it("says so when the read fails, and says none when there are none", async () => {
    expect((await mount(async () => ({ kind: "nepoznato" }))).textContent).toContain(t.lateUnavailable);
    act(() => root?.unmount()); document.body.innerHTML = "";
    const host = await mount(async () => ({ kind: "ready", exceptions: [] }));
    expect(host.textContent).toContain(t.lateEmpty);
    expect(host.textContent).not.toContain(t.lateUnavailable);
  });
});
