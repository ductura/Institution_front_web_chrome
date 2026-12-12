// @vitest-environment jsdom
// ED-D-PRIJEDLOG: a suggestion carried on a comment, decided from the student's Comments card over the
// real client. It is not shown again among the proposals; the text changes only after the server
// confirms; a refusal for a lost sign-in ends the card; a rejection needs no place. Invented texts only.
import { Schema } from "@tiptap/pm/model";
import { EditorState } from "@tiptap/pm/state";
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { editorSuggestionsHr as s } from "../../../../../../src/components/editor/suggestions/index.ts";
import { CommentsHost, decideSuggestion } from "./CommentsHost";
import { commentsHr as t } from "./messages.hr";
import { ANCHOR, ORIGIN, fakeRoute } from "./fake-route.test";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const SID = "cccccccc-0000-4000-8000-000000000001";
const OTHER = "cccccccc-0000-4000-8000-000000000002";
const PROPOSED = "kompostiranje u kućanstvu";
const json = (status: number, body?: unknown) => new Response(body === undefined ? null : JSON.stringify(body), { status, headers: body === undefined ? {} : { "content-type": "application/json" } });
const proposal = (id: string, text: string) => ({ suggestionId: id, anchor: ANCHOR, text, state: "pending", isOwn: false, baseHash: "a".repeat(64), createdWindow: "2026-11-20T10:05:00.000Z", decidedWindow: null });
const accepted = json.bind(null, 200, { suggestionId: SID, state: "accepted", baseHash: "a".repeat(64), text: "x", change: { source: "teacher-suggestion", suggestionId: SID, nodeId: ANCHOR.nodeId, start: 8, end: 27, removed: "", inserted: "" } });

const schema = new Schema({
  nodes: { doc: { content: "paragraph+" }, text: { group: "inline" }, paragraph: { content: "text*", group: "block", attrs: { nodeId: { default: null } } } },
});
/** An editor holding one invented paragraph with the anchored passage. */
const fakeEditor = () => {
  let state = EditorState.create({ doc: schema.nodes.doc!.create(null, schema.nodes.paragraph!.create({ nodeId: ANCHOR.nodeId }, schema.text("Tema je kućno kompostiranje u gradu"))) });
  const editor = { get state() { return state; }, isDestroyed: false, view: { dispatch: (tr: never) => { state = state.apply(tr); } } };
  return { editor, text: () => state.doc.textContent };
};

describe("a suggestion on a comment in the student's card", () => {
  let root: Root | undefined;
  afterEach(() => { act(() => root?.unmount()); root = undefined; document.body.innerHTML = ""; vi.unstubAllGlobals(); });

  const mount = async (decide: (action: string) => Response, editor: unknown, proposals = [proposal(SID, PROPOSED)]) => {
    const seen: string[] = [];
    const route = fakeRoute({ suggestion: { suggestionId: SID, text: PROPOSED, state: "pending" } }, (url) => {
      const action = url.split("/").at(-1)!;
      seen.push(action);
      return action === "list" ? json(200, { suggestions: proposals }) : decide(action);
    });
    vi.stubGlobal("location", { origin: ORIGIN, href: `${ORIGIN}/student/radni-prostor/x` });
    vi.stubGlobal("fetch", route.fetchImpl);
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
    expect(alone.host.querySelector("[data-suggestion] ins")?.textContent).toBe(PROPOSED);
    expect(proposalsSection(alone.host)).toBeNull();
    act(() => root?.unmount());
    const both = await mount(() => json(204), editor, [proposal(SID, PROPOSED), proposal(OTHER, "drugačiji izmišljeni prijedlog")]);
    const section = proposalsSection(both.host);
    expect(section?.textContent).toContain("drugačiji izmišljeni prijedlog");
    expect(section?.textContent).not.toContain(PROPOSED);
  });

  it("changes the text only once the server confirms the acceptance", async () => {
    const refused = fakeEditor();
    const first = await mount(() => json(409), refused.editor);
    await act(async () => { button(first.host, t.suggestion.accept)!.click(); });
    expect(first.seen).toContain("accept");
    expect(refused.text()).toBe("Tema je kućno kompostiranje u gradu");
    expect(first.host.textContent).toContain(s.errors.conflict);
    act(() => root?.unmount());

    const confirmed = fakeEditor();
    const second = await mount(() => accepted(), confirmed.editor);
    await act(async () => { button(second.host, t.suggestion.accept)!.click(); });
    expect(confirmed.text()).toBe(`Tema je ${PROPOSED} u gradu`);
    expect(second.host.textContent).toContain(s.toast.accepted);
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
      if (action === "list") return json(200, { suggestions: [] });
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
