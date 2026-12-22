// @vitest-environment jsdom
// The practice publication over a stand-in client: nothing leaves before the confirmation. Invented texts only.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ExerciseRubricPublication } from "./ExerciseRubricPublication";
import { exercisePublicationHr as t } from "./messages.hr";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
HTMLDialogElement.prototype.showModal ??= function showModal(this: HTMLDialogElement) { this.open = true; };
HTMLDialogElement.prototype.close ??= function close(this: HTMLDialogElement) { this.open = false; };

const criteria = [{ id: "tema", title: "Tema vježbe", levels: [0, 1, 2].map((i) => ({ label: `Razina ${i + 1}`, descriptor: "" })) }];

describe("ExerciseRubricPublication", () => {
  let root: Root | undefined;
  afterEach(() => { act(() => root?.unmount()); document.body.innerHTML = ""; });
  const settle = async () => { for (let i = 0; i < 8; i += 1) await act(async () => { await Promise.resolve(); }); };
  const mount = async (write: (body: object) => unknown) => {
    const sent: object[] = [];
    const call = vi.fn(async (_id: string, input: { body?: object }) => {
      if (input.body === undefined) return { ok: true, status: 200, body: { version: 3, criteria } };
      sent.push(input.body);
      return write(input.body);
    });
    root = createRoot(document.body.appendChild(document.createElement("div")));
    const current = () => true;
    act(() => root!.render(h(ExerciseRubricPublication, { documentId: "d1", call: call as never, current })));
    await settle();
    return sent;
  };
  const button = (name: string) => [...document.querySelectorAll("button")].find((b) => b.textContent?.trim() === name)!;
  const click = async (el: HTMLElement) => { act(() => el.click()); await settle(); };
  const publish = async () => {
    await click(document.querySelector<HTMLElement>('input[type=radio][value="1"]')!);
    await click(button(t.publish));
  };

  it("shows what the student will see and sends only after the confirmation", async () => {
    const sent = await mount((body) => ({ ok: true, status: 200, body: { ...body, publishedAt: "2026-10-28T11:00:00.000Z" } }));
    await publish();
    expect(sent).toEqual([]);
    expect(document.querySelector("dialog, [role=dialog]")?.textContent).toContain("Tema vježbe: Razina 2");
    await click(button(t.cancel));
    expect(sent).toEqual([]);
    await click(button(t.publish));
    await click(button(t.confirmSend));
    expect(sent).toEqual([{ rubricVersion: 3, selectedLevels: [{ criterionId: "tema", level: 1 }], feedback: null }]);
    expect(document.body.textContent).toContain(t.published);
    expect(button(t.publish).disabled).toBe(true);
    await click(document.querySelector<HTMLElement>('input[type=radio][value="2"]')!);
    expect(button(t.publish).disabled).toBe(false);
  });

  it("the focus goes to the answer when the button cannot be used after the publication", async () => {
    await mount((body) => ({ ok: true, status: 200, body: { ...body, publishedAt: "2026-10-28T11:00:00.000Z" } }));
    await click(document.querySelector<HTMLElement>('input[type=radio][value="1"]')!);
    button(t.publish).focus();
    await click(button(t.publish));
    await click(button(t.confirmSend));
    expect(document.activeElement?.textContent).toBe(t.published);
  });

  it("a server failure is not called unpublished, a refusal is", async () => {
    let status = 429;
    await mount(() => ({ ok: false, status, code: "x" }));
    await publish();
    await click(button(t.confirmSend));
    expect(document.body.textContent).toContain(t.unavailable);
    status = 503;
    await click(button(t.publish));
    await click(button(t.confirmSend));
    expect(document.body.textContent).toContain(t.unconfirmed);
    expect(button(t.publish).disabled).toBe(true);
  });
});
