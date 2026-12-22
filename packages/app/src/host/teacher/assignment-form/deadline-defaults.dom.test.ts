// @vitest-environment jsdom
// POST-WEB-NASTAVNIK-ZADANO-LOGIKA: the new-assignment form starts from the teacher's defaults and the teacher can change them.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { PersonalSetting, PersonalSettingsPort } from "@/client/personal-settings";
import { createPersonalStore } from "../../settings/personal/store";
import { HostContext, type HostValue } from "../../context";
import AssignmentForm from "./AssignmentForm";
import { assignmentFormHr as f } from "./messages.hr";
import { useTeacherDefaults, type TeacherDefaults } from "./deadline-defaults";

vi.mock("../assignment-facts/publish-recovery", async (importOriginal) => ({
  ...await importOriginal<typeof import("../assignment-facts/publish-recovery")>(),
  readPublishSession: async () => ({ scope: "a".repeat(64), mark: { tag: "b".repeat(64), at: Date.now() } }),
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const HOST = { base: "/aplikacija", page: { path: "/nastavnik/moji-kolegiji" }, role: "teacher" } as unknown as HostValue;
const course = { id: "c1", name: "Ogledni kolegij", academicYear: "2026./2027.", aiPolicy: "partially_allowed" } as const;
const NOW = () => Date.parse("2026-12-19T12:00:00Z");
const row = (key: string, value: PersonalSetting["value"], source: PersonalSetting["source"] = "personal"): PersonalSetting => ({ key, value, source, bound: null, updatedAt: null });

function storeWith(values: PersonalSetting[], save?: PersonalSettingsPort["save"]) {
  const port: PersonalSettingsPort = { read: async () => ({ kind: "ready", values }), save: save ?? (async () => ({ kind: "failed" })) };
  return createPersonalStore(port, null, null);
}

describe("AssignmentForm starts from the defaults of Za nastavu", () => {
  let root: Root | undefined;
  afterEach(() => { act(() => root?.unmount()); document.body.innerHTML = ""; });
  async function mount(props: Record<string, unknown>) {
    const host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    await act(async () => { root?.render(h(HostContext.Provider, { value: HOST }, h(AssignmentForm, { course, now: NOW, loadGroups: async () => ({ kind: "ready", groups: [] }), ...props } as never))); });
    return host;
  }
  const due = () => document.querySelectorAll<HTMLInputElement>('input[type="datetime-local"]')[1]!;
  const typeInto = async (el: HTMLInputElement, value: string) => {
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(el, value);
      el.dispatchEvent(new Event("input", { bubbles: true }));
    });
  };

  it("fills the deadline from days and hour, says so in the hint, and the teacher can change it", async () => {
    await mount({ personalStore: storeWith([row("teacher.default_deadline_days", 14), row("teacher.default_deadline_hour", 18)]) });
    expect(due().value).toBe("2027-01-02T18:00");
    expect(document.body.textContent).toContain(f.fields.duePrefilled);
    await typeInto(due(), "2027-02-01T10:00");
    expect(due().value).toBe("2027-02-01T10:00");
    expect(document.body.textContent).not.toContain(f.fields.duePrefilled);
  });

  it("marks the first calendar-only change to a prefilled deadline as a draft edit", async () => {
    const onDirtyChange = vi.fn();
    const host = await mount({ onDirtyChange, personalStore: storeWith([row("teacher.default_deadline_days", 14), row("teacher.default_deadline_hour", 18)]) });
    expect(onDirtyChange).not.toHaveBeenCalled();
    const opener = host.querySelectorAll<HTMLButtonElement>('#zs-2 + div button[aria-haspopup="dialog"]')[1]!;
    await act(async () => opener.click());
    const day = host.querySelector<HTMLButtonElement>('button[aria-label^="3. siječnja 2027."]')!;
    await act(async () => day.click());
    expect(due().value).toBe("2027-01-03T18:00");
    expect(onDirtyChange).toHaveBeenCalledWith(true);
  });

  it("a deadline the teacher typed before the answer came is kept", async () => {
    let release!: () => void;
    const held: PersonalSettingsPort = { read: () => new Promise((resolve) => { release = () => resolve({ kind: "ready", values: [row("teacher.default_deadline_days", 3), row("teacher.default_deadline_hour", 9)] }); }), save: async () => ({ kind: "failed" }) };
    await mount({ personalStore: createPersonalStore(held, null, null) });
    await typeInto(due(), "2027-03-03T08:00");
    await act(async () => release());
    expect(due().value).toBe("2027-03-03T08:00");
  });

  it("without any answer the deadline stays empty (nothing invented)", async () => {
    await mount({ personalStore: createPersonalStore({ read: async () => ({ kind: "unavailable" }), save: async () => ({ kind: "failed" }) }, null, null) });
    expect(due().value).toBe("");
  });

  it("a chosen late rule fills the rule; the bare default leaves it as it was", async () => {
    await mount({ personalStore: storeWith([row("teacher.default_deadline_days", 7), row("teacher.default_deadline_hour", 23), row("teacher.default_late", "ne_prima")]) });
    expect(document.querySelector<HTMLInputElement>('input[value="no"]:checked')).not.toBeNull();
    act(() => root?.unmount());
    document.body.innerHTML = "";
    await mount({ personalStore: storeWith([row("teacher.default_deadline_days", 7), row("teacher.default_deadline_hour", 23), row("teacher.default_late", "ne_prima", "default")]) });
    expect(document.querySelector<HTMLInputElement>('input[value="yes"]:checked')).not.toBeNull();
  });
});

describe("useTeacherDefaults saving", () => {
  let root: Root | undefined;
  afterEach(() => { act(() => root?.unmount()); });
  function probe(store: ReturnType<typeof storeWith>) {
    const seen: { now: TeacherDefaults | null } = { now: null };
    function P() { seen.now = useTeacherDefaults(store); return null; }
    root = createRoot(document.createElement("div"));
    act(() => root!.render(h(P)));
    return seen;
  }
  it("keeps the old value until the server answers; a refusal stops the run and sets the problem", async () => {
    const sent: unknown[] = [];
    const store = storeWith([row("teacher.default_deadline_days", 7), row("teacher.default_deadline_hour", 23)], async (changes) => { sent.push(changes); return { kind: "refused" }; });
    const seen = probe(store);
    await act(async () => { await Promise.resolve(); });
    expect(seen.now?.deadlineDays.value).toBe(7);
    let outcome = "";
    await act(async () => { outcome = await seen.now!.saveAll({ deadlineDays: 500, deadlineHour: 10 }); });
    expect(outcome).toBe("refused");
    expect(sent).toHaveLength(1);
    expect(seen.now?.deadlineDays).toMatchObject({ value: 7, problem: "refused" });
  });
  it("a value outside the contract is shown as the default, a wrong kind of text as well", async () => {
    const seen = probe(storeWith([row("teacher.default_deadline_days", 900), row("teacher.default_deadline_hour", 23), row("teacher.default_late", "bilo_sto")]));
    await act(async () => { await Promise.resolve(); });
    expect(seen.now?.deadlineDays.value).toBe(7);
    expect(seen.now?.late.value).toBe("ne_prima");
  });
});
