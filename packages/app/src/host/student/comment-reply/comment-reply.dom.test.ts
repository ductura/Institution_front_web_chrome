// @vitest-environment jsdom
// IDE-T2: the short answer on a phone, over collaboration.comments.post. Invented work and text; no real person.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { readUnsent } from "../../shared/unsent/unsent-text";
import { inboxRoute } from "../../shell/notifications/inbox";

const calls: { action: string; body: unknown }[] = [];
let replyStatus = 200;
const stamp = "2026-11-20T10:00:00.000Z";
const comment = (id: string, role: string, body: string) => ({ id, role, isOwn: role === "student", body, createdWindow: stamp, deletedWindow: null });
let comments = [comment("c1", "teacher", "Objasni izbor uzorka.")];

const left: string[] = [];
vi.mock("../../../../../../src/client/api.ts", async (original) => ({ ...await original<object>(), goToSignIn: (here: string) => left.push(here) }));
vi.mock("../../shell-session", () => ({ shellScope: () => "izmisljena-osoba" }));
vi.mock("../../context", () => ({ useHost: () => ({ base: "/aplikacija" }) }));
vi.mock("../other", () => ({ useWorkDocument: () => ({ kind: "document", assignmentId: "a", documentId: "izmisljeni-rad", title: "Ogledni rad" }) }));
vi.mock("../../../../../../src/client/comments.ts", () => ({
  listComments: async () => ({ kind: "ok", threads: [{ id: "t1", number: 1, state: "open", anchor: { quote: "ogledni uzorak" }, revision: null, comments }] }),
  replyComment: async (threadId: string, body: string) => {
    calls.push({ action: "reply", body: { threadId, body } });
    if (replyStatus !== 200) return replyStatus === 401 ? "signedOut" : "unavailable";
    comments = [...comments, comment("c2", "student", body)];
    return "ok";
  },
}));

const { default: CommentReplyPage } = await import("./CommentReplyPage");

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const A = "33333333-3333-4333-8333-333333333333";

describe("the short answer to the mentor's comment (IDE-T2)", () => {
  let root: Root;
  let host: HTMLDivElement;
  const tick = () => act(async () => { await new Promise((done) => setTimeout(done, 0)); });
  const field = () => host.querySelector("textarea")!;
  const type = (value: string) => act(async () => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(field(), value);
    field().dispatchEvent(new Event("input", { bubbles: true }));
  });
  const send = async () => {
    await act(async () => { [...host.querySelectorAll("button")].find((b) => b.textContent === "Pošalji")!.click(); });
    await tick();
  };
  beforeEach(async () => {
    calls.length = 0;
    left.length = 0;
    localStorage.clear();
    replyStatus = 200;
    comments = [comment("c1", "teacher", "Objasni izbor uzorka.")];
    host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    await act(async () => { root.render(h(CommentReplyPage, { assignmentId: A })); });
    await tick();
  });
  afterEach(() => { act(() => root.unmount()); document.body.innerHTML = ""; });

  it("shows the comment with its passage and sends the answer over the existing route", async () => {
    expect(host.textContent).toContain("Objasni izbor uzorka.");
    expect(host.querySelector("blockquote")?.textContent).toBe("ogledni uzorak");
    await type("Uzorak je namjeran.");
    await send();
    expect(calls).toEqual([{ action: "reply", body: { threadId: "t1", body: "Uzorak je namjeran." } }]);
    expect(host.textContent).toContain("Odgovor je poslan.");
    expect(host.textContent).toContain("Uzorak je namjeran.");
    expect(field().value).toBe("");
  });

  it("sends nothing empty and keeps the words of an answer that was not confirmed", async () => {
    await send();
    expect(calls).toEqual([]);
    expect(host.textContent).toContain("Upiši odgovor prije slanja.");
    replyStatus = 503;
    await type("Uzorak je namjeran.");
    await send();
    expect(field().value).toBe("Uzorak je namjeran.");
    expect(host.textContent).toContain("Slanje nije potvrđeno.");
  });

  it("keeps the typed answer before an expired session sends the student to sign in", async () => {
    replyStatus = 401;
    await type("Uzorak je namjeran.");
    await send();
    expect(left).toHaveLength(1);
    const [copy] = readUnsent(localStorage, "izmisljena-osoba");
    expect(copy?.copy.fields).toEqual([{ label: "Vaš odgovor na komentar 1", text: "Uzorak je namjeran.", fill: true }]);
  });

  it("is where a comment notification leads on a phone, and only there", () => {
    const item = { kind: "comment_posted" as const, targetId: A };
    expect(inboxRoute(item, false, true)).toBe(`/student/radni-prostor/${A}/komentari`);
    expect(inboxRoute(item, false)).toBe(`/student/radni-prostor/${A}`);
  });
});
