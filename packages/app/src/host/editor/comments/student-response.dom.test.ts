// @vitest-environment jsdom
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { topicPrefixes } from "../../studio-discussion";
import { CommentsPanel } from "./CommentsPanel";
import { FAKE_COMMENTS, fakeCommentsPort } from "./fake-port";
import { commentsHr as t } from "./messages.hr";
import type { Comment, Role, Selection } from "./model";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

describe("student replies to Studio comments", () => {
  let root: Root;
  afterEach(() => { act(() => root.unmount()); document.body.innerHTML = ""; vi.useRealTimers(); });

  const prompt = (id: keyof typeof topicPrefixes): Comment => ({
    ...FAKE_COMMENTS[0]!, id, text: topicPrefixes[id] + "Pitanje o postupku.",
  });
  const mount = async (comments: Comment[], role: Role = "student", submitted = false, selection: () => Selection | null = () => null) => {
    const port = fakeCommentsPort(comments);
    const send = vi.spyOn(port, "reply");
    root = createRoot(document.body.appendChild(document.createElement("div")));
    await act(async () => {
      root.render(h(CommentsPanel, { workId: "w", role, submitted, port, selection, docSize: () => 100, onJump: () => {} }));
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
    ["practice", "Sažmi svoj odgovor"],
    ["whatIf", "Sažmi svoj odgovor"],
    ["hints", "Odgovor na smjernice"],
    ["readiness", "Osvrt na pripremu za pregled"],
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

  it.each(["practice", "whatIf"] as const)("keeps %s drafting independent of the voluntary timer", async id => {
    vi.useFakeTimers({ toFake: ["Date", "setInterval", "clearInterval"] });
    const send = await mount([prompt(id)]);
    const clock = () => document.querySelector('[role="timer"]')?.textContent;
    const advance = async (ms: number) => { await act(async () => { await vi.advanceTimersByTimeAsync(ms); }); };
    await press(id, t.reply);
    await type("Vježbam odgovor.");
    await advance(1000);
    expect(clock()).toBe("1:30");
    await press(id, "Pokreni probu");
    await advance(31_000);
    expect(clock()).toBe("0:59");
    await press(id, "Pauza");
    await advance(12_000);
    expect(clock()).toBe("0:59");
    await press(id, "Nastavi");
    await advance(2000);
    expect(clock()).toBe("0:57");
    await press(id, "Ispočetka");
    await advance(1000);
    expect(clock()).toBe("1:30");
    await press(id, "Pokreni probu");
    await advance(90_000);
    expect(clock()).toBe("0:00");
    expect(document.body.textContent).toContain("Odgovor možeš dovršiti bez ograničenja.");
    expect(send).not.toHaveBeenCalled();
    expect(area().value).toBe("Vježbam odgovor.");
    expect(area().readOnly).toBe(false);
    await type("Obrazlažem rezultat.");
    await press(id, t.send);
    expect(send).toHaveBeenCalledExactlyOnceWith("w", id, "Obrazlažem rezultat.");
    expect(clock()).toBeUndefined();
  });

  it("prepares a hint request, leaves it editable and waits for explicit send", async () => {
    const send = await mount([prompt("hints")]);
    await press("hints", t.reply);
    await press("hints", "Zatraži sljedeći trag");
    expect(area().value).toBe("Molim sljedeći trag.");
    expect(send).not.toHaveBeenCalled();
    await type("Još pokušavam.");
    expect(button("hints", "Zatraži sljedeći trag")?.disabled).toBe(true);
    await type("");
    await press("hints", "Zatraži sljedeći trag");
    await press("hints", t.send);
    expect(send).toHaveBeenCalledExactlyOnceWith("w", "hints", "Molim sljedeći trag.");
    await press("hints", t.reply);
    expect(button("hints", "Zatraži sljedeći trag")?.disabled).toBe(true);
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

  it("preserves evidence and ordinary replies across threads and clears only a successfully sent mode", async () => {
    const defence = { ...FAKE_COMMENTS[0]!, id: "defence", text: "Vježba obrane, obrana tvrdnje\nKako to znaš?" };
    const other = { ...FAKE_COMMENTS[1]!, id: "other" };
    const send = await mount([defence, other], "student", false, () => ({
      from: 52, to: 62, at: Date.now(), sameParagraph: true, quote: "Uzorak 120",
      evidencePosition: () => ({ paragraph: 2, character: 1 }),
    }));
    await press("defence", t.reply);
    await type("Navodim broj sudionika.");
    await press("defence", "Dodaj označeni dokaz iz rada");
    const argument = "Dokaz iz rada, odlomak 2, znak 1\n„Uzorak 120”\n\nObrazloženje\nNavodim broj sudionika.";
    expect(area().value).toBe(argument);
    await press("other", t.reply);
    expect(area().value).toBe("");
    await type("Moj drugi odgovor.");
    await press("defence", t.quick.clarify);
    expect(area().value).toBe(t.quickPrefix.clarify);
    await type("Treba li navesti izvor?");
    await press("other", t.quick.disagree);
    expect(area().value).toBe(t.quickPrefix.disagree);
    await press("defence", t.reply);
    expect(area().value).toBe(argument);
    send.mockResolvedValueOnce({ kind: "rejected" });
    await press("defence", t.send);
    await press("other", t.reply);
    expect(area().value).toBe("Moj drugi odgovor.");
    await press("defence", t.reply);
    expect(area().value).toBe(argument);
    await press("defence", t.send);
    expect(send).toHaveBeenLastCalledWith("w", "defence", argument);
    await press("defence", t.reply);
    expect(area().value).toBe("");
    await press("other", t.reply);
    expect(area().value).toBe("Moj drugi odgovor.");
    await press("defence", t.quick.clarify);
    expect(area().value).toBe("Treba li navesti izvor?");
  });

  it("keeps the plain reply inline, rejects invalid lengths and resumes the quick draft independently", async () => {
    const id = "plain";
    const send = await mount([{ ...FAKE_COMMENTS[0]!, id, text: "Pitanje o postupku." }]);
    await press(id, t.reply);
    await press(id, t.send);
    expect(document.body.textContent).toContain(t.replyEmpty);
    await type("a".repeat(2001));
    await press(id, t.send);
    expect(document.body.textContent).toContain(t.replyLong);
    await type("Odgovor.");
    act(() => { area().dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", ctrlKey: true, isComposing: true, bubbles: true })); });
    expect(send).not.toHaveBeenCalled();
    act(() => { area().dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })); });
    expect(document.body.textContent).toContain(t.unsentReply);
    await press(id, t.quick.clarify);
    await type("Treba li navesti izvor?");
    await press(id, t.cancel);
    await press(id, t.resumeReply + " · " + t.quick.clarify);
    expect(area().value).toBe("Treba li navesti izvor?");
    await press(id, t.cancel);
    await press(id, t.reply);
    expect(area().value).toBe("Odgovor.");
    const event = new KeyboardEvent("keydown", { key: "Enter", ctrlKey: true, bubbles: true, cancelable: true });
    await act(async () => { area().dispatchEvent(event); });
    expect(event.defaultPrevented).toBe(true);
    expect(send).toHaveBeenCalledExactlyOnceWith("w", id, "Odgovor.");
    expect(document.querySelector('[data-reply-draft="reply"]')).toBeNull();
    expect(document.querySelector('[data-reply-draft="clarify"]')).not.toBeNull();
  });

  it.each(["rejected", "offline", "old reply"] as const)("returns to the unsent reply after %s without sending again", async (failure) => {
    const comment = FAKE_COMMENTS[1]!;
    const text = comment.replies[0]!.text;
    const send = await mount([comment]);
    await press(comment.id, t.reply);
    await type(text);
    area().setSelectionRange(2, 4);
    if (failure === "rejected") send.mockResolvedValueOnce({ kind: "rejected" });
    else if (failure === "offline") send.mockRejectedValueOnce(new TypeError("offline"));
    else send.mockResolvedValueOnce({ kind: "ok", comment });
    button(comment.id, t.send)!.focus();
    await press(comment.id, t.send);
    expect(document.activeElement).toBe(area());
    expect(area().value).toBe(text);
    expect([area().selectionStart, area().selectionEnd]).toEqual([2, 4]);
    expect(document.querySelector("[data-reply-recovery]")?.textContent).toContain(
      failure === "rejected" ? t.replyRetained : t.replyUnconfirmed);
    if (failure !== "rejected") await press(comment.id, t.refresh);
    expect(send).toHaveBeenCalledTimes(1);
    expect(area().value).toBe(text);
    await type("Dodat ću detaljnije objašnjenje.");
    await press(comment.id, t.send);
    expect(send).toHaveBeenCalledTimes(2);
    expect(document.querySelector("[data-reply-recovery]")).toBeNull();
    expect(document.querySelector("[data-reply-editor]")).toBeNull();
  });

  it("does not steal focus or show a late error under a different thread", async () => {
    const send = await mount([prompt("method"), prompt("practice")]);
    let reject!: () => void;
    send.mockImplementationOnce(() => new Promise(resolve => { reject = () => resolve({ kind: "rejected" }); }));
    await press("method", t.reply);
    await type("Moja metoda.");
    await press("method", t.send);
    await press("practice", t.reply);
    const other = area();
    await act(async () => { reject(); });
    expect(document.activeElement).toBe(other);
    expect(document.querySelector("[data-reply-recovery]")).toBeNull();
    await press("method", t.reply);
    expect(area().value).toBe("Moja metoda.");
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
