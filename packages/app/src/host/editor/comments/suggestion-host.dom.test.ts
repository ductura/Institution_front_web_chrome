// @vitest-environment jsdom
// ED-D-PRIJEDLOG: a suggestion carried on a comment, decided from the student's Comments card over the
// real client. It is not shown again among the proposals; the text changes only after the server
// confirms; a refusal for a lost sign-in ends the card; a rejection needs no place. Invented texts only.
import { Schema } from "@tiptap/pm/model";
import { EditorState } from "@tiptap/pm/state";
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { IsolatedEdit } from "../../../../../../src/components/editor/isolated-edit.ts";

import { editorSuggestionsHr as s } from "../../../../../../src/components/editor/suggestions/index.ts";
import { CommentsHost, decideSuggestion, decisionMessage } from "./CommentsHost";
import { commentsHr as t } from "./messages.hr";
import { ANCHOR, ORIGIN, fakeRoute } from "./fake-route.test";
import { acceptedSuggestion, isolatedSuggestionEdit } from "../../../../e2e/fixtures/suggestion-edit";

const isolation = vi.hoisted(() => ({ port: null as IsolatedEdit | null }));
vi.mock("../../../../../../src/components/editor/LocalDocument.tsx", async (original) => ({
  ...(await original<typeof import("../../../../../../src/components/editor/LocalDocument.tsx")>()),
  useLocalIsolatedEditIfAny: () => isolation.port,
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const SID = "cccccccc-0000-4000-8000-000000000001";
const OTHER = "cccccccc-0000-4000-8000-000000000002";
const PROPOSED = "kompostiranje u kućanstvu";
const json = (status: number, body?: unknown) => new Response(body === undefined ? null : JSON.stringify(body), { status, headers: body === undefined ? {} : { "content-type": "application/json" } });
const proposal = (id: string, text: string) => ({ suggestionId: id, anchor: ANCHOR, text, state: "pending", isOwn: false, baseHash: "a".repeat(64), createdWindow: "2026-11-20T10:05:00.000Z", decidedWindow: null });
const accepted = () => json(200, acceptedSuggestion());

const schema = new Schema({
  nodes: { doc: { content: "paragraph+" }, text: { group: "inline" }, paragraph: { content: "text*", group: "block", attrs: { nodeId: { default: null } } } },
});
/** An editor holding one invented paragraph with the anchored passage. */
const fakeEditor = (after = "") => {
  let state = EditorState.create({ doc: schema.nodes.doc!.create(null, schema.nodes.paragraph!.create({ nodeId: ANCHOR.nodeId }, schema.text(`Tema je kućno kompostiranje u gradu${after}`))) });
  const editor = { get state() { return state; }, isDestroyed: false, view: { dispatch: (tr: never) => { state = state.apply(tr); } } };
  return { editor, text: () => state.doc.textContent };
};

describe("a suggestion on a comment in the student's card", () => {
  let root: Root | undefined;
  afterEach(() => { act(() => root?.unmount()); root = undefined; isolation.port = null; document.body.innerHTML = ""; vi.unstubAllGlobals(); });

  const mount = async (decide: (action: string) => Response, editor: unknown, proposals = [proposal(SID, PROPOSED)], saveOptions: Parameters<typeof isolatedSuggestionEdit>[1] = {}) => {
    const seen: string[] = [];
    const route = fakeRoute({ suggestion: { suggestionId: SID, text: PROPOSED, state: "pending" } }, (url) => {
      const action = url.split("/").at(-1)!;
      seen.push(action);
      return action === "list-with-reasons" ? json(200, { suggestions: proposals }) : decide(action);
    });
    vi.stubGlobal("location", { origin: ORIGIN, href: `${ORIGIN}/student/radni-prostor/x` });
    vi.stubGlobal("fetch", route.fetchImpl);
    isolation.port = isolatedSuggestionEdit(editor, saveOptions);
    const host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    await act(async () => { root?.render(h(CommentsHost, { editor: editor as never, documentId: "doc-demo-1", session: null, submitted: false })); });
    await act(async () => {}); // the proposals are read once the card has said which suggestions it shows
    return { host, seen, route };
  };
  const button = (host: HTMLElement, label: string) => [...host.querySelectorAll("button")].find((b) => b.textContent === label) as HTMLButtonElement | undefined;
  const proposalsSection = (host: HTMLElement) => host.querySelector(`section[aria-label="${s.title}"]`);

  it("is shown on its comment and not repeated among the proposals; another proposal still is", async () => {
    const { editor } = fakeEditor();
    const alone = await mount(() => json(204), editor);
    expect(alone.host.querySelector("[data-card-quote] ins")?.textContent).toBe(PROPOSED);
    expect(proposalsSection(alone.host)).toBeNull();
    act(() => root?.unmount());
    const both = await mount(() => json(204), editor, [proposal(SID, PROPOSED), proposal(OTHER, "drugačiji ogledni prijedlog")]);
    const section = proposalsSection(both.host);
    expect(section?.textContent).toContain("drugačiji ogledni prijedlog");
    expect(section?.textContent).not.toContain(PROPOSED);
  });

  it("changes the text only once the server confirms the acceptance", async () => {
    const refused = fakeEditor();
    const first = await mount(() => json(409), refused.editor);
    await act(async () => { button(first.host, t.suggestion.accept)!.click(); });
    await vi.waitFor(async () => { await act(async () => {}); expect(first.host.textContent).toContain(s.errors.conflict); });
    expect(first.seen).toContain("accept");
    expect(refused.text()).toBe("Tema je kućno kompostiranje u gradu");
    expect(first.host.textContent).toContain(s.errors.conflict);
    act(() => root?.unmount());

    const confirmed = fakeEditor();
    const second = await mount(() => accepted(), confirmed.editor);
    await act(async () => { button(second.host, t.suggestion.accept)!.click(); });
    await vi.waitFor(async () => { await act(async () => {}); expect(confirmed.text()).toBe(`Tema je ${PROPOSED} u gradu`); });
    expect(confirmed.text()).toBe(`Tema je ${PROPOSED} u gradu`);
    expect(second.host.textContent).toContain(s.toast.accepted);
  });

  it("after an acceptance says where the replaced expression still stands, and nothing after a refusal or when it is gone", async () => {
    const said = (host: HTMLElement) => host.querySelector("[data-same-elsewhere]")?.textContent ?? null;
    const more = ". Kućno kompostiranje traje.";
    const run = async (after: string, answer: () => Response, done: string) => {
      const view = fakeEditor(after);
      const { host } = await mount(answer, view.editor);
      await act(async () => { button(host, t.suggestion.accept)!.click(); });
      await vi.waitFor(async () => { await act(async () => {}); expect(host.textContent).toContain(done); });
      const text = said(host);
      act(() => root?.unmount());
      return text;
    };
    expect(await run(more, () => json(200, acceptedSuggestion(`Tema je kućno kompostiranje u gradu${more}`)), s.toast.accepted)).toContain(t.same.found("kućno kompostiranje", 1));
    expect(await run("", accepted, s.toast.accepted)).toBeNull();
    expect(await run(more, () => json(409), s.errors.conflict)).toBeNull();
  });

  it("says when accepted text is still waiting for its save confirmation", async () => {
    const more = ". Kućno kompostiranje traje.";
    const view = fakeEditor(more);
    const { host } = await mount(() => json(200, acceptedSuggestion(`Tema je kućno kompostiranje u gradu${more}`)), view.editor, [proposal(SID, PROPOSED)], { pending: true });
    await act(async () => { button(host, t.suggestion.accept)!.click(); });
    await vi.waitFor(async () => { await act(async () => {}); expect(host.textContent).toContain(s.toast.pending); });
    expect(view.text()).toBe(`Tema je ${PROPOSED} u gradu${more}`);
    expect(host.textContent).not.toContain(s.toast.accepted);
    expect(host.querySelector("[data-same-elsewhere]")?.textContent).toContain(t.same.found("kućno kompostiranje", 1));
  });

  it("a lost sign-in ends the card: no thread stays on screen", async () => {
    const { editor, text } = fakeEditor();
    const { host } = await mount(() => json(401), editor);
    await act(async () => { button(host, t.suggestion.reject)!.click(); });
    expect(host.textContent).toContain(t.signedOut);
    expect(host.textContent).not.toContain("Tvrdnja traži izvor.");
    expect(text()).toBe("Tema je kućno kompostiranje u gradu");
  });
});

describe("a suggestion whose place is lost, in the real host", () => {
  let root: Root | undefined;
  afterEach(() => { act(() => root?.unmount()); root = undefined; document.body.innerHTML = ""; vi.unstubAllGlobals(); });

  /** An editor whose only paragraph is another one: the anchored passage is not in it. */
  const lostEditor = () => {
    let state = EditorState.create({ doc: schema.nodes.doc!.create(null, schema.nodes.paragraph!.create({ nodeId: "0f8e2a64-1b3c-4d5e-8f60-000000000000" }, schema.text("Sasvim drugi odlomak bez sidra"))) });
    return { editor: { get state() { return state; }, isDestroyed: false, view: { dispatch: (tr: never) => { state = state.apply(tr); } } }, text: () => state.doc.textContent };
  };
  const mount = async (decide: (action: string) => Response) => {
    const calls: { action: string; body: Record<string, unknown> }[] = [];
    const carried = { suggestionId: SID, text: PROPOSED, state: "pending" };
    const route = fakeRoute({ suggestion: carried }, (url, body) => {
      const action = url.split("/").at(-1)!;
      if (action === "list-with-reasons") return json(200, { suggestions: [] });
      calls.push({ action, body });
      const answer = decide(action);
      if (answer.status < 300) carried.state = "rejected"; // the server now holds the decision
      return answer;
    });
    vi.stubGlobal("location", { origin: ORIGIN, href: `${ORIGIN}/student/radni-prostor/x` });
    vi.stubGlobal("fetch", route.fetchImpl);
    const view = lostEditor();
    const host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    await act(async () => { root?.render(h(CommentsHost, { editor: view.editor as never, documentId: "doc-demo-1", session: null, submitted: false })); });
    await act(async () => {});
    return { host, calls, text: view.text };
  };
  const button = (host: HTMLElement, label: string) => [...host.querySelectorAll("button")].find((b) => b.textContent === label) as HTMLButtonElement | undefined;
  const BEFORE = "Sasvim drugi odlomak bez sidra";

  it("offers Odbij, not Prihvati, and sends exactly one rejection for the right suggestion", async () => {
    const { host, calls, text } = await mount(() => json(204));
    expect(host.textContent).toContain(t.textGone);
    expect(button(host, t.suggestion.accept)).toBeUndefined();
    await act(async () => { button(host, t.suggestion.reject)!.click(); });
    const sent = calls.filter((c) => c.action === "reject");
    expect(sent).toHaveLength(1);
    expect(JSON.stringify(sent[0]!.body)).toContain(SID);
    expect(calls.filter((c) => c.action === "accept")).toHaveLength(0);
    expect(text()).toBe(BEFORE);
  });

  it("after the server confirms, the suggestion is rejected once and not repeated", async () => {
    const { host } = await mount(() => json(204));
    await act(async () => { button(host, t.suggestion.reject)!.click(); });
    await act(async () => {});
    expect(host.querySelectorAll("[data-suggestion]")).toHaveLength(1);
    expect(host.querySelector("[data-suggestion]")?.getAttribute("data-suggestion")).toBe("rejected");
    expect(host.textContent).toContain(t.suggestion.rejected);
    expect(button(host, t.suggestion.reject)).toBeUndefined();
    expect(host.textContent).toContain(s.toast.rejected);
  });

  it.each([401, 403, 409] as const)("a %s answer is no false success and changes no text", async (status) => {
    const { host, calls, text } = await mount(() => json(status));
    await act(async () => { button(host, t.suggestion.reject)!.click(); });
    expect(calls.filter((c) => c.action === "reject")).toHaveLength(1);
    expect(host.textContent).not.toContain(s.toast.rejected);
    expect(text()).toBe(BEFORE);
  });

  it("a network error is no false success either", async () => {
    const { host, calls, text } = await mount(() => { throw new TypeError("network"); });
    await act(async () => { button(host, t.suggestion.reject)!.click(); });
    expect(calls.filter((c) => c.action === "reject").length).toBeGreaterThanOrEqual(1);
    expect(host.textContent).not.toContain(s.toast.rejected);
    expect(text()).toBe(BEFORE);
  });
});

describe("decideSuggestion without a place", () => {
  afterEach(() => { vi.unstubAllGlobals(); });
  const stub = () => {
    const seen: string[] = [];
    vi.stubGlobal("location", { origin: ORIGIN, href: `${ORIGIN}/student/radni-prostor/x` });
    vi.stubGlobal("fetch", (async (url: string | URL | Request) => { seen.push(String(url).split("/").at(-1)!); return json(204); }) as typeof fetch);
    return seen;
  };
  const lost = { id: SID, anchor: null, replacement: PROPOSED };

  it("still sends a rejection to the server", async () => {
    const seen = stub();
    const changed = vi.fn();
    const { editor } = fakeEditor();
    expect(await decideSuggestion({ current: editor as never }, lost, "reject", false, () => true, changed)).toBe("ok");
    expect(seen).toHaveLength(1);
    expect(changed).toHaveBeenCalledOnce();
  });

  it("asks nothing for an acceptance and changes no text", async () => {
    const seen = stub();
    const { editor, text } = fakeEditor();
    expect(await decideSuggestion({ current: editor as never }, lost, "accept", false, () => true, () => {})).toBe("invalid");
    expect(seen).toEqual([]);
    expect(text()).toBe("Tema je kućno kompostiranje u gradu");
  });
});

describe("accepted suggestion against its isolated save boundary", () => {
  afterEach(() => { vi.unstubAllGlobals(); });
  const suggestion = { id: SID, anchor: ANCHOR as never, replacement: PROPOSED };
  const replyWith = (body: unknown, onRequest: () => void = () => {}) => {
    vi.stubGlobal("location", { origin: ORIGIN, href: `${ORIGIN}/student/radni-prostor/x` });
    const fetch = vi.fn(async () => { onRequest(); return json(200, body); });
    vi.stubGlobal("fetch", fetch);
    return fetch;
  };

  it("confirms current evidence and live state before accepting, then confirms only the applied transaction", async () => {
    const view = fakeEditor(), calls: string[] = [];
    replyWith(acceptedSuggestion(), () => calls.push("accept-route"));
    const changed = vi.fn();
    expect(await decideSuggestion({ current: view.editor as never }, suggestion, "accept", false, () => true, changed,
      isolatedSuggestionEdit(view.editor, { calls }))).toBe("ok");
    expect(calls).toEqual(["confirmed-live-before", "accept-route", "isolated-edit", "confirmed-after"]);
    expect(view.text()).toBe(`Tema je ${PROPOSED} u gradu`);
    expect(changed).toHaveBeenCalledOnce();
  });

  it.each(["missing", "refused"] as const)("never falls back to the ordinary saver when the boundary is %s", async (kind) => {
    const view = fakeEditor(), fetch = replyWith(acceptedSuggestion());
    const port = kind === "missing" ? null : isolatedSuggestionEdit(view.editor, { refused: true });
    expect(await decideSuggestion({ current: view.editor as never }, suggestion, "accept", false, () => true, () => {}, port)).toBe("unavailable");
    expect(fetch).not.toHaveBeenCalled();
    expect(view.text()).toBe("Tema je kućno kompostiranje u gradu");
  });

  it.each([
    ["another base", (body: ReturnType<typeof acceptedSuggestion>) => ({ ...body, baseHash: "f".repeat(64) })],
    ["another suggestion", (body: ReturnType<typeof acceptedSuggestion>) => ({ ...body, suggestionId: OTHER })],
    ["noncanonical bytes", (body: ReturnType<typeof acceptedSuggestion>) => ({ ...body, text: ` ${body.text}` })],
    ["unrelated text", (body: ReturnType<typeof acceptedSuggestion>) => ({ ...body, text: body.text.replace("u gradu", "u drugom gradu") })],
    ["another change id", (body: ReturnType<typeof acceptedSuggestion>) => ({ ...body, change: { ...body.change, suggestionId: OTHER } })],
    ["another node", (body: ReturnType<typeof acceptedSuggestion>) => ({ ...body, change: { ...body.change, nodeId: OTHER } })],
    ["another start", (body: ReturnType<typeof acceptedSuggestion>) => ({ ...body, change: { ...body.change, start: 7 } })],
    ["another end", (body: ReturnType<typeof acceptedSuggestion>) => ({ ...body, change: { ...body.change, end: 26 } })],
    ["another removal", (body: ReturnType<typeof acceptedSuggestion>) => ({ ...body, change: { ...body.change, removed: "kompostiranje" } })],
    ["another insertion", (body: ReturnType<typeof acceptedSuggestion>) => ({ ...body, change: { ...body.change, inserted: "drugi prijedlog" } })],
  ] as const)("refuses %s without applying anything", async (_label, change) => {
    const view = fakeEditor(), calls: string[] = [];
    replyWith(change(acceptedSuggestion()));
    expect(await decideSuggestion({ current: view.editor as never }, suggestion, "accept", false, () => true, () => {},
      isolatedSuggestionEdit(view.editor, { calls }))).toBe("conflict");
    expect(view.text()).toBe("Tema je kućno kompostiranje u gradu");
    expect(calls).not.toContain("isolated-edit");
  });

  it("says that an acceptance is being sent only when it is: a text changed after the permission sends nothing", async () => {
    const view = fakeEditor(), fetch = replyWith(acceptedSuggestion()), sending = vi.fn();
    const port = isolatedSuggestionEdit(view.editor);
    const change = async () => { view.editor.view.dispatch(view.editor.state.tr.insertText("!", 1) as never); return true; };
    expect(await decideSuggestion({ current: view.editor as never }, suggestion, "accept", false, () => true, () => {}, port, change, sending)).toBe("conflict");
    expect(fetch).not.toHaveBeenCalled();
    expect(sending).not.toHaveBeenCalled();
    expect(await decideSuggestion({ current: view.editor as never }, suggestion, "accept", false, () => true, () => {}, port, async () => true, sending)).toBe("conflict");
    expect(fetch).toHaveBeenCalledOnce();
    expect(sending).toHaveBeenCalledOnce();
  });

  it("does not apply an acceptance returned after the sign-in ends", async () => {
    const view = fakeEditor();
    let current = true;
    replyWith(acceptedSuggestion(), () => { current = false; });
    expect(await decideSuggestion({ current: view.editor as never }, suggestion, "accept", false, () => current, () => {},
      isolatedSuggestionEdit(view.editor))).toBe("signedOut");
    expect(view.text()).toBe("Tema je kućno kompostiranje u gradu");
  });

  it("does not apply a late response to an editor that was replaced", async () => {
    const view = fakeEditor(), replacement = fakeEditor();
    const ref = { current: view.editor as never };
    replyWith(acceptedSuggestion(), () => { ref.current = replacement.editor as never; });
    expect(await decideSuggestion(ref, suggestion, "accept", false, () => true, () => {}, isolatedSuggestionEdit(view.editor))).toBe("conflict");
    expect(view.text()).toBe("Tema je kućno kompostiranje u gradu");
    expect(replacement.text()).toBe("Tema je kućno kompostiranje u gradu");
  });

  it("keeps the applied result separate from a pending confirmation", async () => {
    const view = fakeEditor();
    replyWith(acceptedSuggestion());
    const out = await decideSuggestion({ current: view.editor as never }, suggestion, "accept", false, () => true, () => {},
      isolatedSuggestionEdit(view.editor, { pending: true }));
    expect(out).toBe("pending");
    expect(view.text()).toBe(`Tema je ${PROPOSED} u gradu`);
    expect(decisionMessage("accept", out)).toBe(s.toast.pending);
  });
});

describe("the teacher's direct edit through the card (ARH-E6)", () => {
  let root: Root | undefined;
  afterEach(() => { act(() => root?.unmount()); root = undefined; isolation.port = null; document.body.innerHTML = ""; vi.useRealTimers(); vi.unstubAllGlobals(); });

  type Server = { mode: string | number; state: string; accept: () => Response | Promise<Response> };
  const mount = async (over: Partial<Server> = {}, submitted = false, onComment = false, auto: { autoApplies?: boolean } = { autoApplies: true }) => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
    const server: Server = { mode: "direct", state: "pending", accept: () => { server.state = "accepted"; return accepted(); }, ...over };
    const seen: string[] = [];
    const calls: string[] = [];
    const route = fakeRoute(onComment ? { suggestion: { suggestionId: SID, text: PROPOSED, get state() { return server.state; } } } : {}, () => json(404));
    vi.stubGlobal("location", { origin: ORIGIN, href: `${ORIGIN}/student/radni-prostor/x` });
    vi.stubGlobal("fetch", (async (url: string | URL | Request, init?: RequestInit) => {
      const path = new URL(String(url)).pathname;
      if (path.endsWith("/direct-edit")) {
        seen.push(`${init?.method ?? "GET"} direct-edit`);
        return typeof server.mode === "number" ? json(server.mode, { error: "unavailable" }) : json(200, { mode: server.mode, changedAt: null, record: [] });
      }
      if (path.includes("/suggestions/")) {
        const action = path.split("/").at(-1)!;
        seen.push(action);
        return action === "list-with-reasons" ? json(200, { suggestions: [{ ...proposal(SID, PROPOSED), state: server.state }] }) : server.accept();
      }
      if (path.includes("/live")) seen.push(`${init?.method ?? "GET"} live`);
      return route.fetchImpl(url, init);
    }) as typeof fetch);
    const view = fakeEditor();
    Object.assign(view.editor, { isEditable: true });
    Object.assign(view.editor.view, { composing: false, hasFocus: () => false, focus: () => {} });
    isolation.port = isolatedSuggestionEdit(view.editor, { calls });
    const host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    const render = () => act(async () => { root?.render(h(CommentsHost, { ...auto, editor: view.editor as never, documentId: "doc-demo-1", session: null, submitted })); });
    await render();
    return { host, seen, calls, server, text: view.text };
  };
  /** Hashes of the acceptance still being computed: they are real and finish outside the event loop, in their own time. */
  let hashing = 0;
  beforeEach(() => {
    hashing = 0;
    const digest = crypto.subtle.digest.bind(crypto.subtle);
    vi.spyOn(crypto.subtle, "digest").mockImplementation(async (...args) => {
      hashing += 1;
      try { return await digest(...args); } finally { hashing -= 1; }
    });
  });
  afterEach(() => { vi.restoreAllMocks(); });
  /** Lets the timers run, then the event loop until no hash is being computed and what follows it has settled. */
  const pass = async (ms: number) => {
    await act(async () => { await vi.advanceTimersByTimeAsync(ms); });
    for (let idle = 0; idle < 20; idle = hashing > 0 ? 0 : idle + 1) {
      await act(async () => { await new Promise<void>((resolve) => setImmediate(resolve)); await vi.advanceTimersByTimeAsync(0); });
    }
  };
  const BEFORE = "Tema je kućno kompostiranje u gradu";
  const AFTER = `Tema je ${PROPOSED} u gradu`;

  it("applies it over its own save boundary, tells the student, and never writes the live document itself", async () => {
    const { host, seen, calls, text } = await mount();
    expect(text()).toBe(BEFORE);
    await pass(2_000);
    expect(text()).toBe(AFTER);
    expect(calls).toEqual(["confirmed-live-before", "isolated-edit", "confirmed-after"]);
    expect(seen).toEqual(["list-with-reasons", "GET direct-edit", "GET direct-edit", "accept", "list-with-reasons"]);
    expect(host.textContent).toContain(t.directApplied);
    expect(host.textContent).toContain(s.state.accepted);
  });

  it.each(["suggestions", 503] as const)("with the setting %s it stays an ordinary card", async (mode) => {
    const { host, seen, text } = await mount({ mode });
    await pass(10_000);
    expect(seen).not.toContain("accept");
    expect(text()).toBe(BEFORE);
    expect([...host.querySelectorAll("button")].some((b) => b.textContent === s.accept)).toBe(true);
  });

  it("turned off, as in the application, it applies and sends nothing though the student allows direct edits", async () => {
    const { host, seen, calls, text } = await mount({}, false, false, {});
    await pass(2_000);
    for (let i = 0; i < 4; i += 1) await pass(15_000);
    await act(async () => { window.dispatchEvent(new Event("online")); document.dispatchEvent(new Event("visibilitychange")); });
    await pass(15_000);
    // One read when the card opens: no setting, no second list, no decision, and the editor is never held.
    expect(seen).toEqual(["list-with-reasons"]);
    expect(calls).toEqual([]);
    expect(text()).toBe(BEFORE);
    expect(host.textContent).not.toContain(t.directApplied);
    expect(host.textContent).not.toContain(t.directNotApplied("kućno kompostiranje"));
    const button = (label: string) => [...host.querySelectorAll<HTMLButtonElement>("button")].filter((b) => b.textContent === label);
    expect(button(s.reject)).toHaveLength(1);
    expect(button(s.accept)).toHaveLength(1);
    // The card still works: the student's own acceptance enters the text once.
    await act(async () => { button(s.accept)[0]!.click(); });
    await pass(0);
    expect(text()).toBe(AFTER);
    expect(seen).toEqual(["list-with-reasons", "accept", "list-with-reasons"]);
  });

  it("a submitted work asks for no setting and applies nothing", async () => {
    const { seen, text } = await mount({}, true);
    await pass(60_000);
    expect(seen).toEqual(["list-with-reasons"]);
    expect(text()).toBe(BEFORE);
  });

  it("a lost answer sends no second acceptance, and an edit the server took without its text is named", async () => {
    const { host, seen, server, text } = await mount({ accept: () => { server.state = "accepted"; throw new TypeError("network"); } });
    await pass(2_000);
    for (let i = 0; i < 4; i += 1) await pass(15_000);
    expect(seen.filter((action) => action === "accept")).toHaveLength(1);
    expect(text()).toBe(BEFORE);
    expect(host.textContent).toContain(t.directNotApplied("kućno kompostiranje"));
    expect(host.textContent).not.toContain(t.directApplied);
  });

  it.each([["its own card", false], ["the comment that carries it", true]] as const)("after a failed acceptance the student accepts it by hand on %s: the text enters once and nothing is said to be missing", async (_where, onComment) => {
    let answer!: (response: Response) => void;
    const answers: (() => Response | Promise<Response>)[] = [
      () => json(503, { error: "unavailable" }),
      () => { server.state = "accepted"; return new Promise<Response>((resolve) => { answer = resolve; }); },
    ];
    const { host, seen, server, text } = await mount({ accept: () => answers.shift()!() }, false, onComment);
    await pass(2_000);
    await pass(15_000);
    const accepts = () => seen.filter((action) => action === "accept").length;
    expect(accepts()).toBe(1);
    expect(text()).toBe(BEFORE);
    const buttons = [...host.querySelectorAll<HTMLButtonElement>("button")].filter((b) => b.textContent === (onComment ? t.suggestion.accept : s.accept));
    expect(buttons).toHaveLength(1);
    await act(async () => { buttons[0]!.click(); });
    // The server holds it as accepted while the answer is still on its way: a list read meanwhile claims nothing.
    await pass(15_000);
    expect(accepts()).toBe(2);
    expect(text()).toBe(BEFORE);
    expect(host.textContent).not.toContain(t.directNotApplied("kućno kompostiranje"));
    answer(accepted());
    for (let i = 0; i < 4; i += 1) {
      await pass(i * 15_000);
      expect(text()).toBe(AFTER);
      expect(host.textContent).not.toContain(t.directNotApplied("kućno kompostiranje"));
    }
    expect(accepts()).toBe(2);
  });

  it.each([["its own card", false], ["the comment that carries it", true]] as const)("a rejection that failed on %s is never followed by an acceptance; the student may still accept it by hand", async (_where, onComment) => {
    let taken = false;
    const { host, seen, server, text } = await mount({ accept: () => { if (!taken) return json(503, { error: "unavailable" }); server.state = "accepted"; return accepted(); } }, false, onComment);
    const button = (label: string) => [...host.querySelectorAll<HTMLButtonElement>("button")].filter((b) => b.textContent === label);
    const labels = onComment ? t.suggestion : s;
    expect(button(labels.reject)).toHaveLength(1);
    await act(async () => { button(labels.reject)[0]!.click(); });
    await pass(0);
    taken = true;
    for (let i = 0; i < 4; i += 1) await pass(15_000);
    expect(seen.filter((action) => action === "reject")).toHaveLength(1);
    expect(seen).not.toContain("accept");
    expect(text()).toBe(BEFORE);
    await act(async () => { button(labels.accept)[0]!.click(); });
    await pass(0);
    expect(seen.filter((action) => action === "accept")).toHaveLength(1);
    expect(text()).toBe(AFTER);
  });

  it("carries out an acceptance the server took after the card was closed", async () => {
    let answer!: (response: Response) => void;
    const { seen, text } = await mount({ accept: () => new Promise<Response>((resolve) => { answer = resolve; }) });
    await pass(2_000);
    expect(seen).toContain("accept");
    act(() => root?.unmount());
    answer(accepted());
    await pass(0);
    expect(text()).toBe(AFTER);
  });
});
