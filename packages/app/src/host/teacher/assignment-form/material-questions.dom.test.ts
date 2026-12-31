// @vitest-environment jsdom
// OC-273: the questions about course material show before publishing and never stop it.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { HostContext, type HostValue } from "../../context";
import AssignmentForm from "./AssignmentForm";
import { assignmentFormHr as f } from "./messages.hr";
import { materialQuestionsHr as q } from "../publish/messages.hr";

vi.mock("../assignment-facts/publish-recovery", async (importOriginal) => ({
  ...await importOriginal<typeof import("../assignment-facts/publish-recovery")>(),
  readPublishSession: async () => ({ scope: "a".repeat(64), mark: { tag: "b".repeat(64), at: Date.now() } }),
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
afterEach(() => sessionStorage.clear());
const HOST = { base: "/aplikacija", page: { path: "/nastavnik/moji-kolegiji" }, role: "teacher" } as unknown as HostValue;
const course = { id: "c1", name: "Ogledni kolegij", academicYear: "2026./2027.", aiPolicy: "partially_allowed" } as const;
const groups = { kind: "ready", groups: [{ id: "g1", name: "Grupa A" }, { id: "g2", name: "Grupa B" }] } as const;

describe("AssignmentForm questions before publishing (OC-273)", () => {
  let root: Root | undefined;
  afterEach(() => { act(() => root?.unmount()); document.body.innerHTML = ""; });

  async function mount(props: Record<string, unknown>) {
    const host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    await act(async () => { root?.render(h(HostContext.Provider, { value: HOST }, h(AssignmentForm, { course, ...props } as never))); });
    return host;
  }
  const typeInto = async (el: HTMLInputElement, value: string) => {
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(el, value);
      el.dispatchEvent(new Event("input", { bubbles: true }));
    });
  };
  const click = async (el: Element) => { await act(async () => { (el as HTMLElement).click(); }); };
  const button = (label: string) => [...document.querySelectorAll<HTMLButtonElement>("button")].find((b) => b.textContent === label)!;
  const fillBasics = async (host: HTMLElement) => {
    await typeInto([...host.querySelectorAll("input")].find((i) => i.maxLength === 160)!, "Ogledni seminar");
    const when = host.querySelectorAll<HTMLInputElement>('input[type="datetime-local"]');
    await typeInto(when[0]!, "2027-01-10T10:00");
    await typeInto(when[1]!, "2027-01-30T16:00");
  };

  it("asks them on the review step only, and publishing stays possible without an answer", async () => {
    const publish = vi.fn(async () => new Promise<never>(() => {}));
    const host = await mount({ publish, loadGroups: async () => groups });
    expect(host.textContent).not.toContain(q.title);
    await fillBasics(host);
    await click(button(f.review));
    expect(host.textContent).toContain(q.title);
    for (const question of q.questions) expect(host.textContent).toContain(question);
    expect(host.querySelectorAll("[aria-labelledby='mq-h'] input, [aria-labelledby='mq-h'] button")).toHaveLength(0);
    expect(button(f.publish).disabled).toBe(false);
    await click(button(f.publish));
    expect(publish).toHaveBeenCalledTimes(1);
  });
});
