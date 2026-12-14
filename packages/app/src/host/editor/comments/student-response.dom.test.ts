// @vitest-environment jsdom
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { topicPrefixes } from "../../studio-discussion";
import { CommentsPanel } from "./CommentsPanel";
import { FAKE_COMMENTS, fakeCommentsPort } from "./fake-port";
import { commentsHr as t } from "./messages.hr";
import type { Comment, Role } from "./model";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

describe("student replies to Studio comments", () => {
  let root: Root;
  afterEach(() => { act(() => root.unmount()); document.body.innerHTML = ""; });

  const prompt = (id: keyof typeof topicPrefixes): Comment => ({
    ...FAKE_COMMENTS[0]!, id, text: topicPrefixes[id] + "Pitanje o postupku.",
  });
  const mount = async (comments: Comment[], role: Role = "student", submitted = false) => {
    const port = fakeCommentsPort(comments);
    const send = vi.spyOn(port, "reply");
    root = createRoot(document.body.appendChild(document.createElement("div")));
    await act(async () => {
      root.render(h(CommentsPanel, { workId: "w", role, submitted, port, selection: () => null, docSize: () => 100, onJump: () => {} }));
    });
    return send;
  };
  const button = (id: string, label: string) => [...document.querySelectorAll<HTMLButtonElement>(`[data-cid="${id}"] button`)].find(b => b.textContent === label);
  const press = async (id: string, label: string) => { await act(async () => { button(id, label)!.click(); }); };
  const area = () => document.querySelector<HTMLTextAreaElement>("[data-cid] textarea")!;
  const level = () => document.querySelector<HTMLSelectElement>("[data-cid] select")!;
  const choose = async (value: string) => {
    await act(async () => {
      level().value = value;
      level().dispatchEvent(new Event("change", { bubbles: true }));
    });
  };
  const type = async (text: string) => {
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(area(), text);
      area().dispatchEvent(new Event("input", { bubbles: true }));
    });
  };

  it.each([
    ["standards", "Što iz ovog primjera možeš primijeniti u radu?"],
    ["method", "Osvrt na procjenu metodologije"],
    ["understanding", "Što želim reći ovim odlomkom?"],
  ] as const)("sends only the written response to %s on explicit submission", async (id, label) => {
    const send = await mount([prompt(id)]);
    await press(id, t.reply);
    expect(area().labels![0]!.textContent).toBe(label);
    expect(area().value).toBe("");
    await type("Odgovor svojim riječima.");
    expect(send).not.toHaveBeenCalled();
    await press(id, t.send);
    expect(send).toHaveBeenCalledExactlyOnceWith("w", id, "Odgovor svojim riječima.");
  });

  it("keeps the rating and explanation across a thread switch and failed submission", async () => {
    const send = await mount([prompt("rubric"), prompt("method")]);
    await press("rubric", t.reply);
    await choose("Dopuniti");
    await press("rubric", t.send);
    await type("Navodim razlog.");
    await choose("Djelomično");
    await press("method", t.reply);
    expect(area().value).toBe("");
    await press("rubric", t.reply);
    expect(level().value).toBe("Djelomično");
    expect(area().value).toBe("Navodim razlog.");
    expect(send).not.toHaveBeenCalled();
    send.mockResolvedValueOnce({ kind: "rejected" });
    await press("rubric", t.send);
    expect(area().value).toBe("Navodim razlog.");
    expect(level().value).toBe("Djelomično");
    await press("rubric", t.send);
    expect(send).toHaveBeenLastCalledWith("w", "rubric", "Samoprocjena: Djelomično\n\nNavodim razlog.");
    await press("rubric", t.reply);
    expect(area().value).toBe("");
    expect(level().value).toBe("");
  });

  it("requires a level and respects the total comment limit without cutting text", async () => {
    const send = await mount([prompt("rubric")]);
    await press("rubric", t.reply);
    await type("Tekst");
    await press("rubric", t.send);
    await choose("Ispunjeno");
    await type("a".repeat(2000));
    await press("rubric", t.send);
    expect(send).not.toHaveBeenCalled();
    expect(area().value).toHaveLength(2000);
    await choose("Odgovor bez procjene");
    await act(async () => { area().dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", ctrlKey: true, bubbles: true })); });
    expect(send).toHaveBeenCalledExactlyOnceWith("w", "rubric", "a".repeat(2000));
  });

  it("keeps quick replies separate from ratings", async () => {
    const send = await mount([prompt("rubric")]);
    await press("rubric", t.reply);
    await choose("Dopuniti");
    await type("Tekst samoprocjene.");
    await press("rubric", t.cancel);
    await press("rubric", t.quick.clarify);
    expect(area().value).toBe(t.quickPrefix.clarify);
    await type(t.quickPrefix.clarify + "Koji odlomak?");
    await press("rubric", t.send);
    expect(send).toHaveBeenCalledExactlyOnceWith("w", "rubric", t.quickPrefix.clarify + "Koji odlomak?");
    await press("rubric", t.reply);
    expect(level().value).toBe("Dopuniti");
    expect(area().value).toBe("Tekst samoprocjene.");
  });

  it.each(["teacher", "collaborator"] as const)("does not offer student controls to %s", async role => {
    await mount([prompt("rubric")], role);
    await press("rubric", t.reply);
    expect(area().labels![0]!.textContent).toBe(t.replyLabel);
    expect(level()).toBeNull();
  });

  it("preserves read-only mode", async () => {
    await mount([prompt("understanding")], "student", true);
    expect(button("understanding", t.reply)).toBeUndefined();
  });
});
