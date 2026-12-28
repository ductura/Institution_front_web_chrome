// @vitest-environment jsdom
import { webcrypto } from "node:crypto";
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";

import { recordV4 } from "@/client/replay-record/replay-compatibility.fixture";
import { buildReplayPlayer } from "@/client/replay-record/replay-player";
import { createBrowserReplayStepsV4 } from "@/client/replay-record/replay-steps";
import { Essentials, type CurrentWork } from "./Essentials";
import { readCurrentDeclaration } from "./current-declaration";
import { essentialsMessages as m } from "./essentials.messages.hr";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
vi.mock("./current-declaration", () => ({ readCurrentDeclaration: vi.fn() }));

const read = vi.mocked(readCurrentDeclaration);
const teacher: CurrentWork = { target: { role: "teacher", documentId: "ogledni-v4" }, current: () => true };
const student: CurrentWork = { target: { role: "student", assignmentId: "zadatak", documentId: "ogledni-v4" }, current: () => true };
let root: Root;
afterEach(() => {
  act(() => root?.unmount());
  document.body.replaceChildren();
  read.mockReset();
  vi.unstubAllGlobals();
});

async function mount(work: CurrentWork | undefined, sent = new Map([[2, 1]])) {
  vi.stubGlobal("crypto", webcrypto);
  const player = await buildReplayPlayer(recordV4, createBrowserReplayStepsV4());
  if (!player.ok) throw new Error(player.reason);
  const host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  const onOpen = vi.fn();
  act(() => root.render(h(Essentials, {
    player, spans: [], texts: new Map([[1, { inserted: "Izvor" }]]), sent, submissions: [], work, onOpen,
  })));
  const details = host.querySelector("details")!;
  const toggle = (open: boolean) => act(() => {
    details.open = open;
    details.dispatchEvent(new Event("toggle"));
  });
  const button = (label: string) => [...details.querySelectorAll("button")].find(b => b.textContent === label)!;
  return { details, toggle, button, onOpen };
}

it.each([teacher, student])("starts closed and keeps the declaration private until requested for $target.role", async work => {
  read.mockResolvedValue("unused");
  const { details, toggle, button } = await mount(work);
  expect(details.open).toBe(false);
  expect(details.firstElementChild?.tagName).toBe("SUMMARY");
  expect(details.firstElementChild?.textContent).toBe("Priča rada");
  toggle(true);
  expect(read).not.toHaveBeenCalled();
  await act(async () => button(m.read).click());
  expect(read).toHaveBeenCalledExactlyOnceWith(work.target, expect.any(Function));
  expect(details.querySelector("[role=status]")?.textContent).toBe(m.unused);
  toggle(false);
  expect(details.textContent).toBe(m.title);
  toggle(true);
  expect(button(m.read).getAttribute("aria-expanded")).toBe("false");
  expect(details.textContent).not.toContain(m.unused);
  expect(read).toHaveBeenCalledTimes(1);
});

it("hands the focused opener and the recorded step to the player without reading a declaration", async () => {
  const { details, toggle, button, onOpen } = await mount(teacher);
  expect(details.querySelector("summary")?.textContent).toBe(m.title);
  expect(details.querySelector("button")).toBeNull();
  toggle(true);
  for (const [from, index] of [
    [button(m.first), 1], [button(m.last), 2], [details.querySelector<HTMLButtonElement>('[data-moment="submission"]')!, 2],
  ] as const) {
    act(() => { from.focus(); from.click(); });
    expect(document.activeElement).toBe(from);
    expect(onOpen).toHaveBeenLastCalledWith(from, index);
  }
  expect(read).not.toHaveBeenCalled();
});

it("only reads on request and keeps the anonymous result distinct from either declaration", async () => {
  read.mockResolvedValue("withheld");
  const { details, toggle, button } = await mount(teacher);
  toggle(true);
  const trigger = button(m.read);
  expect(trigger.getAttribute("aria-expanded")).toBe("false");
  expect(read).not.toHaveBeenCalled();
  await act(async () => { trigger.focus(); trigger.click(); });
  expect(read).toHaveBeenCalledExactlyOnceWith(teacher.target, expect.any(Function));
  expect(document.activeElement).toBe(trigger);
  expect(details.querySelector("[role=status]")?.textContent).toBe(m.withheld);
  expect(button(m.hide).getAttribute("aria-expanded")).toBe("true");
  act(() => trigger.click());
  expect(details.querySelector("[role=status]")?.textContent).toBe("");
  expect(read).toHaveBeenCalledTimes(1);
});

it("invalidates an outstanding read on close, even after reopening the same work", async () => {
  let finish!: (value: "used") => void;
  read.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; })).mockResolvedValueOnce("withheld");
  const { details, toggle, button } = await mount(teacher);
  toggle(true);
  act(() => button(m.read).click());
  const active = read.mock.calls[0]![1];
  expect(active()).toBe(true);
  expect(details.querySelector("[role=status]")?.textContent).toBe(m.loading);
  toggle(false);
  expect(active()).toBe(false);
  toggle(true);
  await act(async () => button(m.read).click());
  await act(async () => finish("used"));
  expect(active()).toBe(false);
  expect(details.querySelector("[role=status]")?.textContent).toBe(m.withheld);
  expect(read).toHaveBeenCalledTimes(2);
});

it.each([
  { reason: "no current work", work: undefined, sent: new Map([[2, 1]]) },
  { reason: "no submission", work: teacher, sent: new Map<number, number>() },
  { reason: "only an earlier submission", work: teacher, sent: new Map([[1, 1]]) },
])("offers no declaration with $reason", async ({ work, sent }) => {
  const { details, toggle, button } = await mount(work, sent);
  toggle(true);
  expect(button(m.first)).toBeDefined();
  expect(details.textContent).not.toContain(m.declaration);
  expect(button(m.read)).toBeUndefined();
  expect(read).not.toHaveBeenCalled();
});

it.each(["waiting", "scrolled", "left", "closed", "stale"])("only reveals the answer for the reader still waiting at the button: %s", async (mode) => {
  let finish!: (value: "unused") => void;
  let current = true;
  read.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
  const { details, toggle, button } = await mount({ ...teacher, current: () => current });
  toggle(true);
  const trigger = button(m.read);
  const answer = details.querySelector<HTMLElement>("[role=status]")!;
  const reveal = vi.fn();
  answer.scrollIntoView = reveal;
  Object.defineProperty(answer, "getClientRects", { value: () => [new DOMRect(16, 772, 328, 41)] });
  vi.stubGlobal("scrollY", 0);
  act(() => { trigger.focus(); trigger.click(); });
  expect(reveal).not.toHaveBeenCalled();
  if (mode === "scrolled") vi.stubGlobal("scrollY", 120);
  if (mode === "left") button(m.first).focus();
  if (mode === "closed") toggle(false);
  if (mode === "stale") current = false;
  const focused = document.activeElement;
  await act(async () => finish("unused"));
  expect(document.activeElement).toBe(focused);
  if (mode === "waiting") {
    expect(reveal).toHaveBeenCalledExactlyOnceWith({ block: "nearest", behavior: "instant" });
    act(() => trigger.click());
    expect(reveal).toHaveBeenCalledTimes(1);
  } else {
    expect(reveal).not.toHaveBeenCalled();
  }
});
