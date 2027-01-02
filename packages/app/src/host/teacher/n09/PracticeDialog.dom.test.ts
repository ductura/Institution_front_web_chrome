// @vitest-environment jsdom
import { webcrypto } from "node:crypto";
import { act, createElement as h, type ComponentProps } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest";

import { buildReplayPlayer, type ReplayPlayer } from "@/client/replay-record/replay-player";
import { buildRecordV4, typeAtV4, V4_START_JCS } from "@/client/replay-record/replay-record-v4.fixture";
import { createBrowserReplayStepsV4 } from "@/client/replay-record/replay-steps";
import { ENDED_KEY } from "@/client/session-marks";
import { readReceiptReplay } from "@/components/replay/receipt-read";
import { N09Player } from "./ReplayPage";
import { PracticeDialog } from "./PracticeDialog";
import StudentReplay from "./StudentReplay";
import { n09Messages as m, panelMessages as pm, trackMessages as tm } from "./messages.hr";
import { practiceMessages as t } from "./practice.messages.hr";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
vi.mock("@/client/record-state", () => ({ readRecordState: async () => ({ state: "complete" }) }));
vi.mock("@/components/replay/receipt-read", () => ({ readReceiptReplay: vi.fn() }));
vi.mock("./usePasteThreshold", () => ({ usePasteThreshold: () => null }));
vi.mock("../../editor/page-format/use-page-shape", () => ({ usePageShape: () => undefined }));

let player: Extract<ReplayPlayer, { ok: true }>;
let root: Root;
let host: HTMLElement;
const session = { tag: "practice", at: 1 };
const target = { kind: "step", index: 1 } as const;
const action = () => [...host.querySelectorAll("button")].find(b => b.textContent === t.open);
const field = () => host.querySelector<HTMLElement>("#rp-practice [role=textbox]")!;
const open = () => act(() => action()!.click());

beforeAll(async () => {
  vi.stubGlobal("crypto", webcrypto);
  const built = await buildRecordV4([[typeAtV4(1, "Prvi")], [typeAtV4(5, " drugi")]]);
  const read = await buildReplayPlayer({ startDocument: V4_START_JCS, segments: built.segments, head: built.head, resumeDocuments: {} }, createBrowserReplayStepsV4());
  if (!read.ok) throw new Error(read.reason);
  player = read;
});

beforeEach(() => {
  vi.stubGlobal("crypto", webcrypto);
  vi.stubGlobal("matchMedia", () => ({ matches: true }));
  Object.defineProperty(Element.prototype, "scrollTo", { configurable: true, value: () => undefined });
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  localStorage.clear();
  sessionStorage.clear();
  delete (Element.prototype as { scrollTo?: unknown }).scrollTo;
});

const props = { target, perspective: "student", submitted: 2, practiceCurrent: () => true } as const;
it("pauses and edits only the displayed change, discards on Escape and on leaving the page", () => {
  const original = JSON.stringify(player.documentAt(2));
  act(() => root.render(h(N09Player, { ...props, player })));
  const play = host.querySelector<HTMLButtonElement>("[data-rp-window] [data-play]")!;
  act(() => play.click());
  expect(play.getAttribute("aria-pressed")).toBe("true");
  const fetcher = vi.fn();
  vi.stubGlobal("fetch", fetcher);
  const write = vi.spyOn(Storage.prototype, "setItem");
  open();
  expect(play.getAttribute("aria-pressed")).toBe("false");
  expect(document.activeElement).toBe(field());
  expect(field().querySelector("[role=document]")!.textContent).toContain("Prvi");
  expect(host.querySelector("#rp-practice")!.textContent).toContain(t.note);
  field().textContent = "Vježba";
  field().dispatchEvent(new Event("input", { bubbles: true }));
  act(() => root.render(h(N09Player, { ...props, player, work: "Naslov" })));
  expect(field().textContent).toBe("Vježba");
  const escape = () => act(() => { document.activeElement!.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })); });
  const button = (label: string) => [...host.querySelectorAll<HTMLButtonElement>("#rp-practice button")].find(b => b.textContent === label);
  escape();
  expect(field().textContent).toBe("Vježba");
  expect(document.activeElement).toBe(button(tm.dialogGoOn));
  escape();
  expect(button(tm.dialogGoOn)).toBeUndefined();
  expect(document.activeElement).toBe(field());
  escape();
  act(() => button(tm.dialogDiscard)!.click());
  expect(field()).toBeNull();
  open();
  expect(field().querySelector("[role=document]")!.textContent).toContain("Prvi");
  field().textContent = "Druga vježba";
  act(() => { window.dispatchEvent(new Event("pagehide")); });
  expect(field()).toBeNull();
  expect(JSON.stringify(player.documentAt(2))).toBe(original);
  expect(fetcher).not.toHaveBeenCalled();
  expect(write).not.toHaveBeenCalled();
});

it("keeps the text when a selection is let go beside the dialog, and closes on a press begun there", () => {
  act(() => root.render(h(N09Player, { ...props, player })));
  open();
  const dialog = host.querySelector<HTMLElement>("#rp-practice")!;
  // jsdom gives the dialog an empty box at 0,0, so a point at 5,5 lies beside it.
  const beside = { bubbles: true, clientX: 5, clientY: 5 };
  const press = (from: HTMLElement) => act(() => {
    from.dispatchEvent(new MouseEvent("pointerdown", beside));
    dialog.dispatchEvent(new MouseEvent("click", beside));
  });
  press(field());
  expect(field()).not.toBeNull();
  press(dialog);
  expect(field()).toBeNull();
});

it("does not offer practice in another role, a live or interrupted record, a gap, comparison or before view", () => {
  const render = (over: Partial<Parameters<typeof N09Player>[0]>) => act(() => root.render(h(N09Player, { ...props, player, ...over })));
  render({ perspective: "teacher" });
  expect(action()).toBeUndefined();
  render({ practiceCurrent: undefined });
  expect(action()).toBeUndefined();
  render({ submitted: null });
  expect(action()).toBeUndefined();
  render({ player: { ...player, end: "stopped" } });
  expect(action()).toBeUndefined();
  render({ player: { ...player, entries: [{ entry: "gap", gap: "starts_later", beforeIndex: 1 }, ...player.entries] } });
  expect(action()).toBeUndefined();
  render({});
  expect(action()).toBeDefined();
  const compare = host.querySelector<HTMLButtonElement>(`[aria-label="${m.barCompareLabel}"]`)!;
  act(() => compare.click());
  expect(action()).toBeUndefined();
  act(() => compare.click());
  expect(action()).toBeDefined();
  act(() => host.querySelector<HTMLButtonElement>(`[data-rp-drawer] li button[aria-label="${pm.beforeLabel}"]`)!.click());
  expect(action()).toBeUndefined();
});

it("keeps the caption preview separate from practice", () => {
  act(() => root.render(h(N09Player, { ...props, player, target: null })));
  act(() => host.querySelector<HTMLButtonElement>('[aria-describedby="rp-caption-hint"]')!.click());
  expect(host.querySelector("[data-review-caption]")).not.toBeNull();
  expect(action()).toBeUndefined();
});

it("clears the student's copy on another work and on sign-out in another tab", async () => {
  vi.mocked(readReceiptReplay).mockResolvedValue({ kind: "ok", player, sessions: [] });
  const show = async (documentId: string) => {
    await act(async () => {
      root.render(h(StudentReplay, { documentId, session, target, submitted: { assignmentId: "assignment", revision: 2 } }));
      await vi.dynamicImportSettled();
    });
    await vi.waitFor(() => expect(action()).toBeDefined());
  };
  await show("one");
  open();
  const previous = field();
  previous.textContent = "Privremeno";
  await show("two");
  expect(previous.textContent).toBe("");
  expect(field()).toBeNull();
  open();
  const next = field();
  expect(next.querySelector("[role=document]")!.textContent).toContain("Prvi");
  next.textContent = "Privremeno";
  localStorage.setItem(ENDED_KEY, JSON.stringify([session.tag]));
  await act(async () => { window.dispatchEvent(new StorageEvent("storage", { key: ENDED_KEY })); });
  expect(next.textContent).toBe("");
  expect(action()).toBeUndefined();
  expect(field()).toBeNull();
});

const sheet = (text: string) => ({ nodes: [{ id: "p", type: "paragraph", children: [{ type: "text", text, marks: [] }] }], sources: [] }) as unknown as ComponentProps<typeof PracticeDialog>["sheet"];

it("changes the example only on request, protects edits and forgets the checklist on close", () => {
  const close = () => root.render(null);
  const show = (late = false) => act(() => root.render(h(PracticeDialog, {
    step: 3, sheet: sheet("Treći"), readStep: n => n === 1 ? sheet("Prvi") : null, onClose: close,
    moments: () => late ? [] : [{ id: "first", step: 1, kind: "session" }, { id: "paste", step: 2, kind: "paste" }] as const,
  })));
  show();
  const select = () => host.querySelector("select")!;
  const tick = () => host.querySelector<HTMLInputElement>('input[type="checkbox"]')!;
  const choose = (n: number) => act(() => {
    select().value = String(n);
    select().dispatchEvent(new Event("change", { bubbles: true }));
  });
  act(() => tick().click());
  choose(1);
  show(true);
  expect(select().value).toBe("1");
  expect(field().querySelector("[role=document]")!.textContent).toContain("Prvi");
  expect(tick().checked).toBe(false);
  choose(2);
  expect(host.textContent).toContain(t.unavailable);
  expect(field().querySelector("[role=document]")!.textContent).toContain("Prvi");
  act(() => {
    field().textContent = "Misao";
    field().dispatchEvent(new Event("input", { bubbles: true }));
  });
  expect(select().disabled).toBe(true);
  act(() => [...host.querySelectorAll("button")].find(b => b.textContent === t.restore)!.click());
  expect(field().querySelector("[role=document]")!.textContent).toContain("Prvi");
  expect(select().disabled).toBe(false);
  expect(document.activeElement).toBe(select());
  choose(3);
  expect(tick().checked).toBe(true);
  expect(field().querySelector("[role=document]")!.textContent).toContain("Treći");
  act(close);
  show();
  expect(tick().checked).toBe(false);
});
