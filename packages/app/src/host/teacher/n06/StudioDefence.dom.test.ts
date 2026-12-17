// @vitest-environment jsdom
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import type { CommentThread } from "@/client/comments";
import { firstQuestion, withEvidence } from "../../defence";
import { DefenceContext, useDefence } from "./StudioDefence";

const send = vi.hoisted(() => vi.fn(async () => "ok"));
vi.mock("@/client/comments", () => ({ replyComment: send }));
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
HTMLDialogElement.prototype.showModal ??= function () { this.open = true; };
HTMLDialogElement.prototype.close ??= function () { this.open = false; };

it.each([
  { op: "against", prefix: firstQuestion, cancel: "Natrag na obranu", expected: "Suprotni stav?" },
  { op: "discussion", prefix: "Smjernice za doradu\n", cancel: "Natrag u Studio", expected: "Primjena je potvrđena." },
])("verifies the live manuscript at preview and again at confirmation for $op", async ({ op, prefix, cancel, expected }) => {
  send.mockClear();
  const thread: CommentThread = {
    id: "thread", number: 7, revision: 1, state: "answered",
    anchor: { nodeId: "p1" as NonNullable<CommentThread["anchor"]>["nodeId"], quote: "Tvrdnja", prefix: "", suffix: "", startHint: 0, endHint: 7 },
    comments: [
      { id: "1", role: "teacher", isOwn: true, body: prefix + "Navedi dokaz.", createdWindow: "", deletedWindow: null },
      { id: "2", role: "student", isOwn: false, body: withEvidence("Nalaz.", "Razlog.", { paragraph: 2, character: 3 }),
        createdWindow: "", deletedWindow: null },
    ],
  };
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  const passage = { id: "p2", text: "Izmjena." };
  const manuscript = () => [{ id: "p1", text: "Tvrdnja" }, passage];
  const current = () => true;
  function App() {
    const { prepare, dialog } = useDefence(true, { current: null }, manuscript);
    return h("div", {}, h("button", { onClick: () => prepare({
      op, question: expected, body: expected, review: "", number: 7, count: 2, verified: true,
    }) }, "Pregled"), dialog);
  }
  try {
    await act(async () => root.render(h(DefenceContext.Provider, {
      value: { outcome: { kind: "ok", threads: [thread] }, current, submitted: false, refresh: vi.fn() },
    }, h(App))));
    const click = async (label: string) => {
      await act(async () => [...host.querySelectorAll("button")].find(b => b.textContent === label)!.click());
    };
    await click("Pregled");
    expect(host.querySelector("dialog")).toBeNull();
    passage.text = "🌿 Nalaz.";
    await click("Pregled");
    expect(host.querySelector("dialog")).not.toBeNull();
    passage.text = "Novi nalaz.";
    await click("Pošalji studentu");
    expect(send).not.toHaveBeenCalled();
    expect(host.textContent).toContain("Dokaz više ne odgovara tekstu rada.");
    await click(cancel);
    passage.text = "🌿 Nalaz.";
    await click("Pregled");
    await click("Pošalji studentu");
    expect(send).toHaveBeenCalledExactlyOnceWith("thread", expect.stringContaining(expected), current);
  } finally {
    await act(async () => root.unmount());
    host.remove();
  }
});
