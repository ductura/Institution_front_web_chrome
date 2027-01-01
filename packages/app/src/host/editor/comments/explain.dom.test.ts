// @vitest-environment jsdom
// OC-40: a student's comment is resolved after a change of the text or an explanation. Invented texts only.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";

import { CommentsPanel } from "./CommentsPanel";
import { FAKE_COMMENTS, fakeCommentsPort } from "./fake-port";
import { commentsHr as t } from "./messages.hr";
import type { Role } from "./model";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/** Like the server: the student's comment is resolved only when the student's word is the last one. */
function strictPort(comments = [FAKE_COMMENTS[0]!]) {
  const port = fakeCommentsPort(comments, "student");
  const asked: string[] = [];
  return { ...port, asked, async setResolved(workId: string, id: string, resolved: boolean) {
    asked.push(id);
    const last = port.all().find((c) => c.id === id)?.replies.at(-1);
    return last?.role === "student" ? port.setResolved(workId, id, resolved) : { kind: "unexplained" as const };
  } };
}

describe("OC-40 objašnjenje uz riješen komentar", () => {
  let root: Root | undefined;
  afterEach(() => { act(() => root?.unmount()); root = undefined; document.body.innerHTML = ""; });

  const mount = async (port: ReturnType<typeof strictPort>, role: Role = "student") => {
    const host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    await act(async () => { root?.render(h(CommentsPanel, { workId: "w", role, submitted: false, seen: 0, port, selection: () => null, docSize: () => 100, onJump: () => {} })); });
    return host;
  };
  const button = (label: string) => [...document.querySelectorAll("button")].find((b) => b.textContent === label);
  const press = async (label: string) => { await act(async () => { button(label)!.click(); }); };
  const type = async (value: string) => {
    const field = document.querySelector("textarea")!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(field, value);
      field.dispatchEvent(new Event("input", { bubbles: true }));
    });
  };

  it("asks for an explanation, sends it to the mentor and then resolves the comment", async () => {
    const port = strictPort();
    const host = await mount(port);
    await press(t.resolve);
    expect(host.querySelector("[role=status]")?.textContent).toBe(t.unexplained);
    expect(host.textContent).toContain(t.explainLabel);
    expect(port.all()[0]!.resolved).toBe(false);

    await press(t.explainSend);
    expect(port.all()[0]).toMatchObject({ resolved: false, replies: [] });

    await type("Pojam je definiran u prvom poglavlju.");
    await press(t.explainSend);
    expect(port.all()[0]).toMatchObject({ resolved: true, replies: [{ role: "student", text: "Pojam je definiran u prvom poglavlju." }] });
    expect(port.asked).toEqual(["c1", "c1"]);
    expect(document.querySelector("textarea")).toBeNull();
  });

  it("an ordinary reply does not resolve the comment", async () => {
    const port = strictPort();
    await mount(port);
    await press(t.reply);
    expect(document.body.textContent).toContain(t.replyLabel);
    await type("Radim na tome.");
    await press(t.send);
    expect(port.all()[0]).toMatchObject({ resolved: false, replies: [{ text: "Radim na tome." }] });
    expect(port.asked).toEqual([]);
  });

  it("offers opening again only to the teacher", async () => {
    const resolved = { ...FAKE_COMMENTS[0]!, resolved: true };
    await mount(strictPort([resolved]));
    expect(button(t.reopen)).toBeUndefined();
    act(() => root?.unmount()); document.body.innerHTML = "";
    await mount(strictPort([resolved]), "teacher");
    expect(button(t.reopen)).toBeDefined();
  });
});
