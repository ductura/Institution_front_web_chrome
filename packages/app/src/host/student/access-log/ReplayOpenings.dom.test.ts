// @vitest-environment jsdom
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";
import { accessLogDaysOf } from "./days";
import { readAccessLogPage, type AccessLogRead } from "./read";
import { studentHostHr } from "../i18n/messages.hr";
import { ReplayOpenings } from "./ReplayOpenings";

vi.mock("@/client/api", () => ({ createApi: () => ({}) }));
vi.mock("./read", () => ({ readAccessLogPage: vi.fn() }));
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const read = vi.mocked(readAccessLogPage);
const t = studentHostHr.accessLog;
const at = "2026-10-10T12:05:00.000Z";
const sessions = [{ number: 2, startedAt: at, endedAt: at, firstIndex: 1, lastIndex: 1 }];
const next = { beforeId: "row", beforeAt: at };
const page: AccessLogRead = { kind: "ok", continued: false, next, days: accessLogDaysOf([
  { id: "row", at, surface: "replay", role: "teacher", reader: { givenName: "Ana", familyName: "Primjer" } },
]) };
let root: Root;
const mount = (documentId: string, current = () => true) =>
  act(() => root.render(h(ReplayOpenings, { documentId, current, sessions })));
async function open() {
  const panel = document.querySelector("details")!;
  await act(async () => { panel.open = true; panel.dispatchEvent(new Event("toggle")); });
}
async function click(label: string) {
  const button = Array.from(document.querySelectorAll("button")).find(b => b.textContent === label)!;
  await act(async () => button.click());
}
afterEach(() => {
  act(() => root.unmount());
  document.body.innerHTML = "";
  read.mockReset();
});

it("loads on demand, keeps writing distinct from the opening and replaces pages", async () => {
  root = createRoot(document.body.appendChild(document.createElement("div")));
  read.mockResolvedValueOnce(page).mockResolvedValueOnce({ kind: "ok", continued: true, days: [], next: null }).mockResolvedValueOnce(page);
  mount("a");
  expect(read).not.toHaveBeenCalled();
  await open();
  expect(read).toHaveBeenCalledWith({}, "a", null);
  expect(document.querySelectorAll("section ul")).toHaveLength(1);
  const items = document.querySelectorAll("li");
  // The opening of the work carries its time and the reader's role.
  expect(items[0]!.textContent).toBe("14:05–14:10Ana Primjernastavnik kolegijaReprodukcija");
  expect(items[1]!.textContent).toBe("14:05Početak sesije 2");
  await click(t.older);
  expect(read).toHaveBeenLastCalledWith({}, "a", next);
  expect(document.body.textContent).toContain(t.noOlder);
  expect(document.body.textContent).not.toContain("Ana");
  await click(t.newest);
  expect(document.body.textContent).toContain("Ana Primjer");
});

it("discards a late reply on work change and retries only the current document", async () => {
  root = createRoot(document.body.appendChild(document.createElement("div")));
  let finish!: (value: AccessLogRead) => void;
  read.mockReturnValueOnce(new Promise(resolve => { finish = resolve; })).mockRejectedValueOnce(new Error()).mockResolvedValueOnce({kind:"ok", days:[], continued:false, next:null});
  mount("a");
  await open();
  await mount("b");
  await act(async () => finish(page));
  expect(document.body.textContent).not.toContain("Ana");
  expect(document.body.textContent).toContain(t.unavailable);
  await click(t.retry);
  expect(read).toHaveBeenLastCalledWith({}, "b", null);
  expect(document.body.textContent).toContain(t.empty);
});

it("shows the writing sessions and says that nobody opened the work", async () => {
  root = createRoot(document.body.appendChild(document.createElement("div")));
  read.mockResolvedValueOnce({ kind: "ok", continued: false, days: [], next: null });
  mount("a");
  await open();
  expect(document.querySelector("[role=status]")!.textContent).toBe(t.empty);
  expect([...document.querySelectorAll("li")].map(li => li.textContent)).toEqual(["14:05Početak sesije 2"]);
});

it("does not reveal a response after sign-out", async () => {
  root = createRoot(document.body.appendChild(document.createElement("div")));
  let live = true;
  read.mockImplementationOnce(async () => { live = false; return page; });
  mount("a", () => live);
  await open();
  expect(read).toHaveBeenCalledOnce();
  expect(document.body.textContent).not.toContain("Ana");
});

it("distinguishes both Zagreb hours separately for writing and five-minute openings", async () => {
  root = createRoot(document.body.appendChild(document.createElement("div")));
  const times = ["2028-10-29T00:10:00.000Z", "2028-10-29T01:10:00.000Z", "2028-10-29T00:55:00.000Z", "2028-03-26T00:55:00.000Z"];
  const days = accessLogDaysOf(times.map((at, i) => ({ id: String(i), at, role: "unknown", reader: null, surface: "unknown" })));
  read.mockResolvedValueOnce({ kind: "ok", continued: false, next: null, days });
  const starts = times.slice(0, 2).map((startedAt, i) => ({ number: i + 1, startedAt, endedAt: startedAt, firstIndex: i, lastIndex: i }));
  act(() => root.render(h(ReplayOpenings, { documentId: "a", current: () => true, sessions: starts })));
  await open();
  const lists = document.querySelectorAll("section ul");
  const shown = (index: number) => [...lists[index]!.querySelectorAll("time")].map(node => node.textContent);
  expect(shown(0)).toEqual(["02:10–02:15 zimsko", "02:10 zimsko", "02:55 ljetno – 02:00 zimsko", "02:10–02:15 ljetno", "02:10 ljetno"]);
  expect(shown(1)).toEqual(["01:55 zimsko – 03:00 ljetno"]);
  expect(document.body.textContent).toContain("5 minuta");
  expect(document.body.textContent).toContain("zagrebačkom vremenu");
  expect(read).toHaveBeenCalledTimes(1);
});
