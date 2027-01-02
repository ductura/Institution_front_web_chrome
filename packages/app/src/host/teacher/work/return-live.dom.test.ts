// @vitest-environment jsdom
import { act, createElement as h, Fragment } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import type { LiveReaderOptions, LiveView } from "@/client/live-reader";
import LiveText, { useLiveView } from "@/components/teacher/LiveText";
import { messagesHr } from "@/lib/i18n/messages.hr";
import { teacherWorkMessages as t } from "./messages.hr";
import { emptyStudioDraft } from "./pages";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const readers: LiveReaderOptions[] = [];
const stop = vi.fn();
vi.mock("@/client/live-reader", () => ({
  startLiveReader(options: LiveReaderOptions) { readers.push(options); return stop; },
}));
let endSession: (() => void) | undefined;
vi.mock("@/client/session-end", () => ({
  watchSessionEnd(session: unknown, onEnd: () => void) {
    if (session === null) return { ended: () => false, close: vi.fn() };
    let ended = false;
    endSession = () => { ended = true; onEnd(); };
    return { ended: () => ended, close: vi.fn() };
  },
}));
vi.mock("@/components/shell/SheetFrame", () => ({ default: ({ children }: { children: unknown }) => children }));

const empty: LiveView = { document: null, empty: true, hash: null, connection: "live", submitted: false };
const submitted = { ...empty, document: { schemaVersion: 1, nodes: [] }, empty: false, hash: "a".repeat(64), submitted: true } as LiveView;
let resume: (round: number) => void;
function Teacher({ session = null }: { session?: Parameters<typeof useLiveView>[1] }) {
  const { view, resumeReturnedWork } = useLiveView("d1", session);
  resume = resumeReturnedWork;
  return h(Fragment, null,
    h(LiveText, { view, marks: [], pendingReturnNote: view.awaitingPublication ? t.awaitingPublication : undefined,
      renderText: () => view.hash === submitted.hash ? "Prva verzija" : "Dorađena verzija" }),
    view.document && h("textarea", { defaultValue: "Nacrt" }));
}

it("distinguishes confirmed empty live drafts from loading, returned, published or inaccessible work", () => {
  expect(emptyStudioDraft({ ...empty, connection: "loading", empty: false })).toBe(false);
  expect(emptyStudioDraft({ ...empty, connection: "retrying", empty: false })).toBe(false);
  expect(emptyStudioDraft(empty)).toBe(true);
  expect(emptyStudioDraft({ ...empty, connection: "paused" })).toBe(true);
  expect(emptyStudioDraft({ ...empty, connection: "retrying" })).toBe(true);
  expect(emptyStudioDraft({ ...submitted, submitted: false })).toBe(false);
  expect(emptyStudioDraft({ ...empty, submitted: true })).toBe(false);
  expect(emptyStudioDraft({ ...empty, awaitingPublication: true })).toBe(false);
  for (const connection of ["signedOut", "notFound"] as const) {
    expect(emptyStudioDraft({ ...empty, connection })).toBe(false);
    expect(emptyStudioDraft({ ...submitted, connection })).toBe(false);
  }
});

it("starts a fresh reader once per return, retaining verified text and drafts until publication or denial", async () => {
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  const publish = (n: number, view: LiveView) => act(async () => { readers[n]!.onChange(view); });
  try {
    await act(async () => { root.render(h(Teacher)); });
    await publish(0, submitted);
    const draft = host.querySelector("textarea")!;
    expect(host.textContent).toContain(messagesHr.liveView.submittedNote);
    await act(async () => { resume(1); });
    expect(stop).toHaveBeenCalledTimes(1);
    expect(readers).toHaveLength(2);
    await publish(0, submitted); // obsolete reader
    await publish(1, { ...empty, empty: false, connection: "retrying" });
    expect(host.textContent).toContain("Prva verzija");
    expect(host.textContent).toContain(t.awaitingPublication);
    expect(host.textContent).not.toContain(messagesHr.liveView.submittedNote);
    await publish(1, submitted); // the same submitted bytes are still available
    expect(host.textContent).toContain(t.awaitingPublication);
    expect(host.querySelector("textarea")).toBe(draft);
    await publish(1, empty);
    expect(host.textContent).not.toContain("Prva verzija");
    expect(host.textContent).not.toContain(t.awaitingPublication);
    expect(host.querySelector("textarea")).toBeNull();
    await publish(1, { ...submitted, submitted: false, hash: "b".repeat(64) });
    expect(host.textContent).toContain("Dorađena verzija");
    expect(host.querySelector("textarea")).not.toBeNull();
    await publish(1, submitted);
    await act(async () => { resume(1); });
    expect(readers).toHaveLength(2);
    await act(async () => { resume(2); });
    await publish(2, { ...empty, connection: "notFound" });
    expect(host.textContent).not.toContain("Prva verzija");
    expect(host.querySelector("textarea")).toBeNull();
  } finally { act(() => root.unmount()); host.remove(); }
});

it("keeps a late publication off the screen when the session ends during a return", async () => {
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  const firstReader = readers.length;
  try {
    await act(async () => { root.render(h(Teacher, { session: { tag: "synthetic-session", at: 1 } })); });
    await act(async () => { readers[firstReader]!.onChange(submitted); });
    await act(async () => { resume(1); });
    const returnedReader = readers[firstReader + 1]!;
    expect(host.textContent).toContain(t.awaitingPublication);
    const stops = stop.mock.calls.length;
    await act(async () => { endSession!(); });
    expect(stop).toHaveBeenCalledTimes(stops + 1);
    expect(returnedReader.current?.()).toBe(false);
    await act(async () => {
      returnedReader.onChange({ ...submitted, submitted: false, hash: "b".repeat(64) });
    });
    expect(host.textContent).not.toContain("Prva verzija");
    expect(host.textContent).not.toContain("Dorađena verzija");
    expect(host.textContent).not.toContain(t.awaitingPublication);
    expect(host.querySelector("textarea")).toBeNull();
  } finally { act(() => root.unmount()); host.remove(); }
});
